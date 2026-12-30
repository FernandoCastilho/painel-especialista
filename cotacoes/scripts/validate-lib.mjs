// Validação cruzada dos dados publicados (quotes, history, intraday e PTAX). Devolve achados; nunca lança.
// Objetivo: pegar dado errado ou ausente (ex.: uma ponta do cruzamento CNH) antes de o usuário ver.
import { MOEDAS_CATALOG } from './moedas-lib.mjs'
import { BNDES_SERIES } from './bndes-lib.mjs'
import { fluxoAtrasado, proximaDivulgacaoFluxo } from './fluxo-cambial-lib.mjs'
import { isJump } from '../src/jumps.js'
import { CNH_MAX_LEG_GAP_MS, PAIR_DEFASADO_MS } from '../src/quoteSafety.js'
import { fxSessionOpen, FX_ABERTURA, b3ClosedDay, saoPauloParts } from './data-schedules.mjs'
const PAIRS = { USD: 'USDBRL', EUR: 'EURBRL', JPY: 'JPYBRL' }
const CODES = ['USD', 'EUR', 'JPY', 'CNH']
const pos = (v) => Number.isFinite(Number(v)) && Number(v) > 0
const num = Number
// Faixas largas de plausibilidade (uma cotação fora delas é erro de fonte, não mercado).
const RANGE = { USD: [2, 12], EUR: [2, 14], JPY: [0.01, 0.1], CNH: [0.3, 2.5] }
const PTAX_TOL = 0.03 // cotação ao vivo × PTAX do mesmo par
const JUMP = { daily: 0.12, intraday: 0.06 } // salto máximo entre pontos consecutivos

// Entre amostras muito espaçadas (fim de semana, pausa da coleta) vale o limite diário, não o de 5 min.
const GAP_MS = 30 * 60000
const hours = (ms) => Math.round(ms / 36e5 * 10) / 10
const QUOTES_STALE_MS = 6 * 36e5
const DAY_MS = 864e5
const BRASILIA_OFFSET_MS = 3 * 36e5

function quotesCollectionStopped(now, age) {
  if (age <= QUOTES_STALE_MS) return false
  // Maior pausa prevista: sexta 20h a segunda 4h = 56 h. Acima de 62 h há
  // necessariamente mais de seis horas de coleta (issue #819).
  if (age > QUOTES_STALE_MS + 56 * 36e5) return true

  // Horário fixo UTC−3 do cron em quotes.yml. O alerta de pregão é separado.
  const localNow = now - BRASILIA_OFFSET_MS
  const localStart = localNow - age
  const localToday = Math.floor(localNow / DAY_MS) * DAY_MS
  // Janela de coleta: dias úteis das 4h às 20h de Brasília. Fim de semana e
  // silêncio noturno (20h-4h) não contam como parada (issue #819, 15/12/2026).
  let collectionAge = age
  for (let day = localToday; day + DAY_MS > localStart; day -= DAY_MS) {
    const weekday = new Date(day).getUTCDay()
    const quiet = weekday === 0 || weekday === 6
      ? [[day, day + DAY_MS]]
      : [[day, day + 4 * 36e5], [day + 20 * 36e5, day + DAY_MS]]
    for (const [from, to] of quiet) {
      collectionAge -= Math.max(0, Math.min(to, localNow) - Math.max(from, localStart))
    }
  }
  return collectionAge > QUOTES_STALE_MS
}

export function validateQuotes(file, now = Date.now()) {
  const out = []
  const add = (area, message) => out.push({ area, message })
  const q = file?.quotes
  if (!q) return [{ area: 'quotes', message: 'quotes.json ausente ou inválido' }]
  const age = now - num(file.generatedAt)
  if (!Number.isFinite(age)) add('quotes', 'quotes.json sem data de coleta')
  else if (quotesCollectionStopped(now, age)) add('quotes', `coleta de cotações parada há ${hours(age)} h (mais de seis horas na janela de coleta)`)
  for (const key of ['USDBRL', 'EURBRL', 'JPYBRL', 'USDCNH']) {
    const r = q[key]
    if (!r) { add('quotes', `${key} ausente`); continue }
    for (const f of ['bid', 'ask', 'high', 'low', 'timestamp']) if (!pos(r[f])) add('quotes', `${key}: campo ${f} ausente ou inválido`)
    if (r.pctChange == null || r.pctChange === '' || !Number.isFinite(num(r.pctChange))) add('quotes', `${key}: pctChange ausente`)
    if (pos(r.bid) && pos(r.ask) && num(r.bid) > num(r.ask) * 1.001) add('quotes', `${key}: compra maior que venda`)
    if (pos(r.bid) && pos(r.high) && pos(r.low) && (num(r.bid) > num(r.high) * 1.0005 || num(r.bid) < num(r.low) * 0.9995)) add('quotes', `${key}: cotação fora da máxima/mínima do dia`)
    if (r.varBid !== '' && r.varBid != null && Number.isFinite(num(r.varBid)) && Number.isFinite(num(r.pctChange)) && pos(r.bid)) {
      const implied = num(r.varBid) / (num(r.bid) - num(r.varBid)) * 100
      if (Math.abs(implied - num(r.pctChange)) > 0.2) add('quotes', `${key}: variação absoluta (${r.varBid}) incoerente com a % (${r.pctChange})`)
    }
  }
  if (pos(q.USDBRL?.bid) && pos(q.USDCNH?.ask)) {
    const cnh = num(q.USDBRL.bid) / num(q.USDCNH.ask)
    if (cnh < RANGE.CNH[0] || cnh > RANGE.CNH[1]) add('quotes', `CNH/BRL cruzado fora do plausível (${cnh.toFixed(4)})`)
    const gap = Math.abs(num(q.USDBRL.timestamp) - num(q.USDCNH.timestamp))
    if (gap * 1000 > CNH_MAX_LEG_GAP_MS && !(file.rejected?.CNH && (!file.cnh || file.cnh.stale))) add('quotes', `pontas do CNH com ${Math.round(gap / 60)} min de diferença (cruzamento distorcido)`)
  }
  for (const [code, key] of Object.entries(PAIRS)) {
    const r = q[key]; const [lo, hi] = RANGE[code]
    if (pos(r?.bid) && (num(r.bid) < lo || num(r.bid) > hi)) add('quotes', `${code}/BRL fora do plausível (${r.bid})`)
  }
  // Idade por par: arquivo novo não basta — um par pode parar sozinho na fonte
  // (EUR-BRL em 16/12/2026, 21 h) enquanto os outros andam. No pregão, par com
  // mais de 1 h é achado: nenhum cruzamento cobre a tela do euro.
  if (fxSessionOpen(now)) {
    // Abertura de hoje (Brasília, UTC-3 fixo): par com carimbo anterior a ela
    // (sexta/feriado) só conta defasagem a partir da abertura — 1 h de tolerância
    // para a fonte trazer a primeira cotação do dia (issue #864, seg 21/12/2026:
    // alarme às 9h19 com dado de sexta, normalizado às 10h01).
    const localNow = now - BRASILIA_OFFSET_MS
    const sessionOpenMs = Math.floor(localNow / DAY_MS) * DAY_MS + FX_ABERTURA * 60000 + BRASILIA_OFFSET_MS
    const sessionAgeMs = (tsMs) => now - Math.max(tsMs, sessionOpenMs)
    for (const key of ['USDBRL', 'EURBRL', 'JPYBRL', 'USDCNH', 'EURUSD']) {
      const r = q[key]
      if (!r || !pos(r.timestamp)) continue
      const ageMs = now - num(r.timestamp) * 1000
      if (sessionAgeMs(num(r.timestamp) * 1000) > PAIR_DEFASADO_MS) add('quotes', `${key} defasado há ${hours(ageMs)} h na fonte`)
    }
    if (file.cnh && !file.cnh.stale && pos(file.cnh.timestamp) && sessionAgeMs(num(file.cnh.timestamp)) > PAIR_DEFASADO_MS) add('quotes', `CNH/BRL cruzado defasado há ${hours(now - num(file.cnh.timestamp))} h`)
  }
  if (pos(q.EURBRL?.bid) && pos(q.USDBRL?.bid)) {
    const eurusd = num(q.EURBRL.bid) / num(q.USDBRL.bid)
    if (eurusd < 0.8 || eurusd > 1.6) add('quotes', `EUR/USD implícito fora do plausível (${eurusd.toFixed(4)})`)
  }
  return out
}

// PTAX publicada × cotação ao vivo do mesmo par: divergência grande indica erro em uma das fontes.
export function validateAgainstPtax(file, macro) {
  const out = []
  for (const [code, key] of Object.entries(PAIRS)) {
    const bid = num(file?.quotes?.[key]?.bid), sell = num(macro?.ptax?.[code]?.sell)
    if (!(bid > 0) || !(sell > 0)) continue
    const d = Math.abs(bid / sell - 1)
    if (d > PTAX_TOL) out.push({ area: 'ptax', message: `${code}/BRL ${bid} difere ${(d * 100).toFixed(1)}% da PTAX ${sell}` })
  }
  return out
}

function checkSeries(area, code, pts, jump, now, maxAgeH, minPoints, tOf, vOf) {
  const out = []
  if (!Array.isArray(pts) || pts.length < minPoints) return [{ area, message: `${code}: série com ${pts?.length ?? 0} pontos (mínimo ${minPoints})` }]
  const last = tOf(pts.at(-1))
  if (!Number.isFinite(last) || now - last > maxAgeH * 36e5) out.push({ area, message: `${code}: último ponto há ${Number.isFinite(last) ? hours(now - last) : '?'} h` })
  const [lo, hi] = RANGE[code] ?? [0, Infinity]
  let bad = 0, jumps = 0, unordered = 0, first = ''
  for (let i = 0; i < pts.length; i++) {
    const v = vOf(pts[i])
    if (!(v > 0) || v < lo || v > hi) bad++
    if (i && !(tOf(pts[i]) >= tOf(pts[i - 1]))) unordered++
    if (i && v > 0 && vOf(pts[i - 1]) > 0 && Math.abs(v / vOf(pts[i - 1]) - 1) > (tOf(pts[i]) - tOf(pts[i - 1]) <= GAP_MS ? jump : JUMP.daily)) { if (!jumps++) first = ` (primeiro: ${vOf(pts[i - 1])} → ${v} em ${new Date(tOf(pts[i])).toISOString().slice(0, 16)}Z)` }
  }
  if (bad) out.push({ area, message: `${code}: ${bad} ponto(s) inválido(s) ou fora do plausível` })
  if (unordered) out.push({ area, message: `${code}: ${unordered} ponto(s) fora de ordem cronológica` })
  if (jumps) out.push({ area, message: `${code}: ${jumps} salto(s) acima do limite entre pontos consecutivos${first}` })
  return out
}

export function validateHistory(file, now = Date.now()) {
  if (!file?.series) return [{ area: 'history', message: 'history.json ausente ou inválido' }]
  return CODES.flatMap((code) => checkSeries('history', code, file.series[code]?.points, JUMP.daily, now, 5 * 24, 250, (p) => p?.t, (p) => p?.bid))
}

// Limite de idade do intraday pelo calendário da B3, como nas séries diárias (stale-lib):
// tempo desde as 17h do último dia de pregão (Brasília) mais 12 h de margem. Limite fixo de
// 72 h abria alarme todo Natal/virada de ano, sem fonte quebrada (issue #928, 27/12/2026).
export function intradayLimitHours(now = Date.now()) {
  const p = saoPauloParts(now)
  const todayMin = Number(p.hour) * 60 + Number(p.minute)
  const today = Date.parse(`${p.date}T12:00:00Z`)
  if (!Number.isFinite(today)) return 72
  if (b3ClosedDay(now) === false && todayMin >= 17 * 60) return (todayMin - 17 * 60) / 60 + 12
  for (let i = 1; i <= 10; i++) {
    const closed = b3ClosedDay(today - i * 864e5)
    if (closed === null) return 72
    if (closed === false) return i * 24 + (todayMin - 17 * 60) / 60 + 12
  }
  return 72
}

export function validateIntraday(file, now = Date.now()) {
  if (!file?.series) return [{ area: 'intraday', message: 'intraday.json ausente ou inválido' }]
  return CODES.flatMap((code) => checkSeries('intraday', code, file.series[code]?.points, JUMP.intraday, now, intradayLimitHours(now), 20, (p) => p?.[0], (p) => p?.[1]))
}

// TFB, TFC e moedas contratuais do BNDES: série ausente, sem dado novo, valor implausível ou salto recente (últimas observações).
// `stale` (coleta falhou e o arquivo reaproveitou o dado anterior) vai pelo relatório de dados desatualizados.
const MAX_AGE_DAYS = { default: 6, '024': 120, LD1: 120, 236: 50, TR1: 40, TR2: 40, TLP: 40 }
const RECENT = 3 // variações das últimas observações que entram na checagem de salto (o alerta se resolve sozinho quando saem da janela)
const ptNum = (v, d = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
const brDay = (iso) => iso.split('-').reverse().join('/')
const todaySP = (now) => new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

function checkBndesSeries(area, code, points, { kind, id }, now) {
  const out = []
  const today = todaySP(now)
  const pts = Array.isArray(points) ? points.filter((p) => p[0] <= today) : []
  if (!pts.length) return [{ area, message: `${code}: sem observação até hoje` }]
  const [lastDay, lastValue] = pts.at(-1)
  const age = Math.floor((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${lastDay}T12:00:00Z`)) / 864e5)
  const max = MAX_AGE_DAYS[id] ?? MAX_AGE_DAYS.default
  if (age > max) out.push({ area, message: `${code}: último dado de ${brDay(lastDay)}, há ${age} dias (limite ${max})` })
  if (kind === 'rate' && !((id === 'LD1' ? lastValue > -100 : lastValue > 0) && lastValue <= 100)) out.push({ area, message: `${code}: valor fora do plausível (${lastValue})` })
  if (kind === 'level' && !(lastValue > 0)) out.push({ area, message: `${code}: valor fora do plausível (${lastValue})` })
  for (let i = Math.max(1, pts.length - RECENT); i < pts.length; i++) {
    const [d, v] = pts[i], [, prev] = pts[i - 1]
    const diff = kind === 'level' ? (prev ? (v / prev - 1) * 100 : NaN) : v - prev
    if (isJump(kind, diff, id)) out.push({ area, message: `${code}: salto de ${diff > 0 ? '+' : '−'}${ptNum(Math.abs(diff))}${kind === 'level' ? '%' : ' p.p.'} em ${brDay(d)} (${ptNum(prev, 4)} → ${ptNum(v, 4)}); confira a fonte do BNDES` })
  }
  return out
}

export function validateBndes({ bndes, moedas }, now = Date.now()) {
  const out = []
  if (!bndes?.series) out.push({ area: 'bndes', message: 'bndes.json ausente ou inválido' })
  else {
    for (const s of BNDES_SERIES) {
      if (!bndes.series[s.key]) out.push({ area: 'bndes', message: `${s.key}: série ausente` })
      else out.push(...checkBndesSeries('bndes', s.key, bndes.series[s.key].points, { kind: 'rate', id: s.key }, now))
    }
    if (!bndes.tlp) out.push({ area: 'bndes', message: 'TLP: série ausente' })
    else out.push(...checkBndesSeries('bndes', 'TLP', bndes.tlp.points, { kind: 'rate', id: 'TLP' }, now))
  }
  if (!moedas?.series) out.push({ area: 'moedas', message: 'moedas.json ausente ou inválido' })
  else {
    for (const c of MOEDAS_CATALOG) {
      if (!moedas.series[c.id]) out.push({ area: 'moedas', message: `${c.name} (${c.id}): série ausente` })
      else out.push(...checkBndesSeries('moedas', `${c.name} (${c.id})`, moedas.series[c.id].points, c, now))
    }
  }
  return out
}

// Fluxo cambial (BCB, preliminar): fonte oficial única. O aviso automático aponta arquivo ausente,
// coleta retida (stale/erro) e divulgação semanal que passou da data sem chegar (mesma regra do coletor).
export function validateFluxoCambial(file, now = Date.now()) {
  const serie = file?.series
  if (!serie?.ate) return [{ area: 'fluxo-cambial', message: 'fluxo-cambial.json ausente ou sem último dado' }]
  const out = []
  if (serie.stale || serie.error) out.push({ area: 'fluxo-cambial', message: `fluxo cambial retido no último dado de ${brDay(serie.ate)}${serie.error ? ` (${serie.error})` : ''}` })
  if (fluxoAtrasado(serie.ate, todaySP(now))) out.push({ area: 'fluxo-cambial', message: `fluxo cambial: último dado de ${brDay(serie.ate)}; a divulgação esperada para ${brDay(proximaDivulgacaoFluxo(serie.ate))} não chegou` })
  return out
}

export function validateAll(input, now = Date.now()) {
  const { quotes, history, intraday, macro } = input
  const base = [...validateQuotes(quotes, now), ...validateAgainstPtax(quotes, macro), ...validateHistory(history, now), ...validateIntraday(intraday, now)]
  // BNDES e moedas só entram quando quem chama passa os arquivos (null = não coletado, vira achado)
  const comBndes = 'bndes' in input || 'moedas' in input ? [...base, ...validateBndes({ bndes: input.bndes, moedas: input.moedas }, now)] : base
  return 'fluxoCambial' in input ? [...comBndes, ...validateFluxoCambial(input.fluxoCambial, now)] : comBndes
}
