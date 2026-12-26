// Coleta central de cotações: consulta a AwesomeAPI uma vez (todas as moedas) e grava, em `dir`:
//  - quotes.json: as cotações atuais, lidas por todos os usuários da página;
//  - intraday.json: pontos acumulados a cada coleta (5 dias), que formam o gráfico de intraday.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { mergeSnapshots, parseYahoo, yahooUrl } from './intraday-lib.mjs'
import { RAW_PAIRS, rawQuoteError, cnhCross, cnhQuoteError, cnhTimingError, withCnhVariation, pairDefasado } from '../src/quoteSafety.js'
import { fxSessionOpen } from './data-schedules.mjs'

export const ALL = 'USD-BRL,EUR-BRL,JPY-BRL,USD-CNH,EUR-USD'
const SNAP = { USD: 'USDBRL', EUR: 'EURBRL', JPY: 'JPYBRL' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return null
  }
}

// O endpoint em lote pode reter um par enquanto outro já avançou. Tenta uma vez
// cada endpoint individual; só substitui o lote por duas pontas válidas e alinhadas.
async function refreshCnhLegs(incoming, { key, fetchFn, now, previous }) {
  if (!cnhTimingError(incoming.USDBRL, incoming.USDCNH) ||
      rawQuoteError(incoming.USDBRL, 'USDBRL', now) || rawQuoteError(incoming.USDCNH, 'USDCNH', now)) return incoming
  const pairs = [['USD-BRL', 'USDBRL'], ['USD-CNH', 'USDCNH']]
  const fresh = await Promise.all(pairs.map(async ([path, pair]) => {
    try {
      const res = await fetchFn(`https://economia.awesomeapi.com.br/json/last/${path}${key ? `?token=${encodeURIComponent(key)}` : ''}`, {
        headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)' }, signal: AbortSignal.timeout(15000),
      })
      const quote = res.ok ? (await res.json())?.[pair] : null
      const old = previous?.quotes?.[pair]
      const oldest = Math.max(Number(incoming[pair].timestamp), old && !rawQuoteError(old, pair, now) ? Number(old.timestamp) : 0)
      return !rawQuoteError(quote, pair, now) && Number(quote.timestamp) >= oldest ? quote : null
    } catch { return null }
  }))
  return fresh.every(Boolean) && cnhCross(fresh[0], fresh[1], now)
    ? { ...incoming, USDBRL: fresh[0], USDCNH: fresh[1] } : incoming
}
// EUR/BRL direto de reserva (Yahoo EURBRL=X), usado só quando a AwesomeAPI para ou
// invalida o par. É cotação direta do par, nunca cruzamento: preço, máxima/mínima
// do dia e variação da última cotação contra o fechamento anterior vêm da fonte.
export const YAHOO_PAIR_SYMBOL = { USDBRL: 'BRL=X', EURBRL: 'EURBRL=X', JPYBRL: 'JPYBRL=X', USDCNH: 'CNH=X' }

export function parseYahooEur(json, now = Date.now(), pair = 'EURBRL') {
  const r = json?.chart?.result?.[0]
  const meta = r?.meta ?? {}
  const points = parseYahoo(json)
  const last = points.at(-1)
  const bid = Number(meta.regularMarketPrice) || last?.[1]
  const timestamp = Number(meta.regularMarketTime) || (last ? last[0] / 1000 : NaN)
  const q = r?.indicators?.quote?.[0] ?? {}
  const day = new Date(timestamp * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  // Fechamento anterior de verdade: previousClose da fonte ou último ponto de dia
  // anterior (Brasília). chartPreviousClose é o fechamento antes do range de 5 dias
  // pedido na URL — não serve como base da variação do dia (Auditor, 17/12/2026).
  const prevDayClose = points.filter(([t]) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) < day).at(-1)?.[1]
  const previous = Number(meta.previousClose) > 0 ? Number(meta.previousClose) : Number(prevDayClose)
  const sameDay = (r?.timestamp ?? []).map((t, i) => [t * 1000, q.high?.[i], q.low?.[i]])
    .filter(([t]) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) === day)
  const high = Number(meta.regularMarketDayHigh) || Math.max(...sameDay.map(([, h]) => Number(h)).filter(Number.isFinite))
  const low = Number(meta.regularMarketDayLow) || Math.min(...sameDay.map(([, , l]) => Number(l)).filter(Number.isFinite))
  if (!(bid > 0) || !(previous > 0) || !(high >= bid) || !(low > 0 && low <= bid)) return null
  const quote = {
    bid: String(bid), ask: String(bid), high: String(high), low: String(low),
    varBid: String(bid - previous), pctChange: String((bid / previous - 1) * 100),
    timestamp: String(Math.floor(timestamp)), directSource: 'Yahoo Finance', symbol: YAHOO_PAIR_SYMBOL[pair],
  }
  return rawQuoteError(quote, pair, now) ? null : { quote, points }
}
async function fetchYahooPair(fetchFn, now, pair) {
  const symbol = YAHOO_PAIR_SYMBOL[pair]
  if (!symbol) return null
  try {
    const res = await fetchFn(yahooUrl(symbol), { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)' }, signal: AbortSignal.timeout(10000) })
    return res.ok ? parseYahooEur(await res.json(), now, pair) : null
  } catch { return null }
}

export async function collect({ dir, key, fetchFn = fetch, now = Date.now(), tries = 3 }) {
  const url = `https://economia.awesomeapi.com.br/json/last/${ALL}${key ? `?token=${encodeURIComponent(key)}` : ''}`
  let quotes = null
  let lastError = ''
  for (let i = 1; i <= tries && !quotes; i++) {
    try {
      const res = await fetchFn(url, { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)' }, signal: AbortSignal.timeout(10000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const j = await res.json()
      if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('resposta sem cotação')
      quotes = j
    } catch (e) {
      lastError = e.message
      if (i < tries) await sleep(2000 * i)
    }
  }
  if (!quotes) return { ok: false, error: lastError }

  await mkdir(dir, { recursive: true })
  const previous = await readJson(join(dir, 'quotes.json'))
  const accepted = {}
  const rejected = {}
  const incoming = await refreshCnhLegs(quotes, { key, fetchFn, now, previous })
  quotes = {}
  for (const pair of RAW_PAIRS) {
    const old = previous?.quotes?.[pair]
    const oldValid = old && !rawQuoteError(old, pair, now)
    const raw = incoming[pair]
    const reason = rawQuoteError(raw, pair, now) || (oldValid && Number(raw.timestamp) < Number(old.timestamp) ? pair + ': horário anterior à última referência válida' : '')
    if (reason) {
      rejected[pair] = reason
      if (oldValid) quotes[pair] = { ...old, stale: true, error: reason }
    } else {
      // Somente um registro aceito libera novamente a atualização deste par.
      const clean = { ...raw }
      delete clean.stale
      delete clean.error
      quotes[pair] = clean
      accepted[pair] = clean
    }
  }
  // Par aceito mas velho (a fonte parou só nele, ex.: EUR-BRL em 16/12/2026): sem
  // esta régua ele entrava como fresco a cada coleta, sem rejeição nem alerta.
  // Marca retido/defasado; EURBRL tenta a cotação direta de reserva logo abaixo.
  const sessionOpen = fxSessionOpen(now)
  const newestOther = (pair) => Math.max(0, ...RAW_PAIRS.filter((x) => x !== pair).map((x) => Number(incoming[x]?.timestamp) || 0))
  for (const pair of RAW_PAIRS) {
    if (!accepted[pair]) continue
    if (pairDefasado(accepted[pair].timestamp, now, { sessionOpen, newestOtherSec: newestOther(pair) })) {
      const h = Math.round((now - Number(accepted[pair].timestamp) * 1000) / 36000) / 100
      rejected[pair] = `${pair}: fonte defasada há ${h} h; último valor preservado e sinalizado`
      quotes[pair] = { ...accepted[pair], stale: true, error: rejected[pair] }
      delete accepted[pair]
    }
  }
  // EUR/USD direto (paridade de mercado, usada na Paridade para a Finimp e no cruzamento do euro).
  // Vem no lote; o endpoint individual é reserva (já devolveu cache velho com o lote fresco).
  // Fica o válido mais novo; falha não derruba as moedas em reais e retém o último válido.
  let eurusd = null
  const eurCandidates = []
  if (incoming.EURUSD) eurCandidates.push(incoming.EURUSD)
  const batchEurOk = incoming.EURUSD && !rawQuoteError(incoming.EURUSD, 'EURUSD', now) &&
    !pairDefasado(incoming.EURUSD.timestamp, now, { sessionOpen, newestOtherSec: Number(incoming.USDBRL?.timestamp) || 0 })
  if (!batchEurOk) {
    try {
      const res = await fetchFn(`https://economia.awesomeapi.com.br/json/last/EUR-USD${key ? `?token=${encodeURIComponent(key)}` : ''}`, { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)' }, signal: AbortSignal.timeout(10000) })
      const raw = res.ok ? (await res.json())?.EURUSD : null
      if (raw) eurCandidates.push(raw)
      else if (!eurCandidates.length) rejected.EURUSD = `EURUSD: HTTP ${res.status}`
    } catch (e) {
      if (!eurCandidates.length) rejected.EURUSD = 'EURUSD: ' + e.message
    }
  }
  {
    const old = previous?.quotes?.EURUSD
    const oldValid = old && !rawQuoteError(old, 'EURUSD', now)
    const valid = eurCandidates.filter((c) => !rawQuoteError(c, 'EURUSD', now))
      .sort((a, b) => Number(b.timestamp) - Number(a.timestamp))
    const best = valid[0]
    if (best && (!oldValid || Number(best.timestamp) >= Number(old.timestamp))) {
      eurusd = { ...best }; delete eurusd.stale; delete eurusd.error
      if (pairDefasado(eurusd.timestamp, now, { sessionOpen, newestOtherSec: Number(incoming.USDBRL?.timestamp) || 0 })) {
        rejected.EURUSD = 'EURUSD: fonte defasada; último valor preservado e sinalizado'
        eurusd = { ...eurusd, stale: true, error: rejected.EURUSD }
      } else delete rejected.EURUSD
    } else if (oldValid) {
      rejected.EURUSD = rejected.EURUSD || rawQuoteError(best, 'EURUSD', now) || 'EURUSD: horário anterior à última referência válida'
      eurusd = { ...old, stale: true, error: rejected.EURUSD }
    } else if (!rejected.EURUSD) rejected.EURUSD = rawQuoteError(best, 'EURUSD', now) || 'EURUSD: cotação ausente'
  }
  if (eurusd) quotes.EURUSD = eurusd
  // Euro: AwesomeAPI parada/inválida -> EUR/BRL direto do Yahoo, no mesmo formato
  // dos demais pares. Sem direto fresco, fica a última direta sinalizada (a PTAX
  // diária segue na tabela oficial); cruzamento não é exibido como cotação.
  let eurPoints = null
  const yahooPairs = []
  for (const pair of RAW_PAIRS) {
    if (accepted[pair]) continue
    const yahoo = await fetchYahooPair(fetchFn, now, pair)
    const currentTs = Number(quotes[pair]?.timestamp) || 0
    // Mesmo horário do valor guardado = a reserva confirmou que ele continua sendo o mais novo.
    if (yahoo && Number(yahoo.quote.timestamp) >= currentTs &&
        !pairDefasado(yahoo.quote.timestamp, now, { sessionOpen, newestOtherSec: newestOther(pair) })) {
      quotes[pair] = yahoo.quote
      accepted[pair] = yahoo.quote
      if (pair === 'EURBRL') eurPoints = yahoo.points
      yahooPairs.push(pair)
      delete rejected[pair]
    }
  }
  // Yuan: calculado só depois da reserva, com as mesmas pontas que vão para a tela. Antes, com o dólar da AwesomeAPI
  // parado (noite e feriado), o yuan ficava preso no valor velho mesmo com o dólar já atualizado pelo Yahoo (noite de 24/12 e 25/12/2026).
  // O cruzamento tem seu próprio último valor válido: nunca mistura uma ponta nova com outra rejeitada.
  let cnh = accepted.USDBRL && accepted.USDCNH ? cnhCross(accepted.USDBRL, accepted.USDCNH, now) : null
  if (!cnh) {
    rejected.CNH = cnhTimingError(quotes.USDBRL, quotes.USDCNH) || rejected.USDBRL || rejected.USDCNH || 'CNH: cruzamento inválido'
    let previousCnh = previous?.cnh
    if (cnhQuoteError(previousCnh, now) || (!previousCnh?.legTimestamps && cnhTimingError(previous?.quotes?.USDBRL,previous?.quotes?.USDCNH))) {
      const oldLegRetained = previous?.quotes?.USDBRL?.stale || previous?.quotes?.USDCNH?.stale
      previousCnh = oldLegRetained ? null : cnhCross(previous?.quotes?.USDBRL, previous?.quotes?.USDCNH, now)
    }
    if (previousCnh) cnh = { ...withCnhVariation(previousCnh), stale: true, error: rejected.CNH }
  } else if (previous?.cnh && cnh.timestamp < previous.cnh.timestamp && !cnhQuoteError(previous.cnh, now)) {
    rejected.CNH = 'CNH: horário anterior à última referência válida'
    cnh = { ...withCnhVariation(previous.cnh), stale: true, error: rejected.CNH }
  }
  await writeFile(join(dir, 'quotes.json'), JSON.stringify({ generatedAt: now, source: yahooPairs.length ? 'AwesomeAPI + Yahoo Finance (reserva: ' + yahooPairs.join(', ') + ')' : 'AwesomeAPI', quotes, cnh, rejected }))

  // Só observações novas e aceitas entram no intraday. Retenção não vira um novo ponto.
  const prev = await readJson(join(dir, 'intraday.json'))
  const snaps = {}
  for (const [code, pair] of Object.entries(SNAP)) {
    const q = accepted[pair]
    if (q) snaps[code] = [Number(q.timestamp) * 1000, Number(q.bid)]
  }
  if (cnh && !cnh.stale) snaps.CNH = [cnh.timestamp, cnh.bid]
  if (eurusd && !eurusd.stale) snaps.EURUSD = [Number(eurusd.timestamp) * 1000, Number(eurusd.bid)]
  const series = mergeSnapshots(prev?.series, snaps, 5 * 864e5, now)
  if (eurPoints?.length) {
    const byTime = new Map([...(series.EUR?.points ?? []), ...eurPoints].filter(([t]) => now - t <= 5 * 864e5))
    series.EUR = { ...(series.EUR ?? {}), points: [...byTime.entries()].sort((a, b) => a[0] - b[0]) }
  }
  await writeFile(join(dir, 'intraday.json'), JSON.stringify({ generatedAt: now, source: 'AwesomeAPI (coleta central a cada 5 min)', resolution: '5 min', series }))
  return { ok: true, pairs: Object.keys(accepted).length, rejected, points: Object.values(series).reduce((n, s) => n + s.points.length, 0) }
}

// ---- Histórico diário (360 dias) por moeda: lido por todos os usuários; a chave da API fica só aqui ----
const HIST_SOURCES = { USD: ['USD'], EUR: ['EUR'], JPY: ['JPY'] } // o yuan (CNH) sai do cruzamento USD/BRL ÷ USD/CNH
export const HISTORY_TTL = 6 * 3600e3
const ymd = (t) => new Date(t).toISOString().slice(0, 10)

// Resposta de /json/daily -> pontos { t, bid, high, low } por dia, em ordem.
export function parseDaily(rows) {
  const byDay = new Map()
  for (const r of Array.isArray(rows) ? rows : []) {
    const t = Number(r.timestamp) * 1000
    const bid = Number(r.bid)
    if (Number.isFinite(t) && bid > 0) byDay.set(ymd(t), { t, bid, high: Number(r.high), low: Number(r.low) })
  }
  return [...byDay.values()].sort((a, b) => a.t - b.t)
}

// Dias de histórico guardados: ~2 anos, para comparar um trecho com o mesmo trecho do ano anterior.
export const HISTORY_KEEP_DAYS = 800
const BACKFILL_RETRY = 24 * 3600e3
const compact = (t) => ymd(t).replaceAll('-', '')

// Une pontos antigos e novos por dia (o novo vence), em ordem e dentro da janela guardada.
export function mergePoints(old, fresh, now) {
  const byDay = new Map()
  for (const p of [...(old ?? []), ...(fresh ?? [])]) byDay.set(ymd(p.t), p)
  return [...byDay.values()].filter((p) => p.t >= now - HISTORY_KEEP_DAYS * 864e5).sort((a, b) => a.t - b.t)
}

// Yuan offshore: dólar em reais ÷ dólar em yuan (CNH), dia a dia
export function cnhPoints(usd, cnhRows) {
  const cnh = new Map(parseDaily(cnhRows).map((p) => [ymd(p.t), p]))
  return (usd ?? [])
    .filter((p) => cnh.has(ymd(p.t)))
    .map((p) => {
      const c = cnh.get(ymd(p.t))
      return { t: p.t, bid: p.bid / c.bid, high: p.high / c.low, low: p.low / c.high }
    })
}

// `range`: janela de datas { start, end } (AAAAMMDD) para trás; sem ela, os últimos 360 dias.
async function getDaily(pair, { key, fetchFn, range }) {
  const q = new URLSearchParams()
  if (range) { q.set('start_date', range.start); q.set('end_date', range.end) }
  if (key) q.set('token', key)
  const url = `https://economia.awesomeapi.com.br/json/daily/${pair}/360${q.size ? `?${q}` : ''}`
  const res = await fetchFn(url, { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)' }, signal: AbortSignal.timeout(10000) })
  if (!res.ok) throw new Error(`${pair}: HTTP ${res.status}`)
  return res.json()
}

// Janela recente (360 dias) a cada 6 h; janela anterior (o ano de trás) uma vez, repetida a cada 24 h só se falhou.
// Falha de uma moeda mantém a anterior; os pontos antigos são preservados.
export async function collectHistory({ dir, key, fetchFn = fetch, now = Date.now(), ttl = HISTORY_TTL }) {
  const file = join(dir, 'history.json')
  const prev = await readJson(file)
  const needRecent = !(prev?.generatedAt && now - prev.generatedAt < ttl && prev.series?.CNH?.source === 'CNH')
  const needBack = !prev?.backfill?.ok && !(prev?.backfill?.at && now - prev.backfill.at < BACKFILL_RETRY)
  if (!needRecent && !needBack) return { ok: true, skipped: true }
  const series = { ...(prev?.series ?? {}) }
  const errors = []
  const windows = []
  if (needRecent) windows.push({ name: 'recente', range: null })
  if (needBack) {
    const end = now - 358 * 864e5
    windows.push({ name: 'anterior', range: { start: compact(end - 359 * 864e5), end: compact(end) } })
  }
  let backOk = true
  for (const w of windows) {
    const fresh = {}
    for (const code of Object.keys(HIST_SOURCES)) {
      try {
        const points = parseDaily(await getDaily(`${code}-BRL`, { key, fetchFn, range: w.range }))
        if (points.length < 30) throw new Error(`${code}: poucos dados (${w.name})`)
        fresh[code] = points
        series[code] = { source: code, points: mergePoints(series[code]?.points, points, now) }
      } catch (e) {
        errors.push(e.message)
        if (w.range) backOk = false
      }
      await sleep(500)
    }
    try {
      const usd = fresh.USD ?? (w.range ? null : series.USD?.points)
      if (!usd) throw new Error(`CNH: sem dólar na janela ${w.name}`)
      const points = cnhPoints(usd, await getDaily('USD-CNH', { key, fetchFn, range: w.range }))
      if (points.length < 30) throw new Error(`CNH: poucos dados (${w.name})`)
      series.CNH = { source: 'CNH', points: mergePoints(series.CNH?.points, points, now) }
    } catch (e) {
      errors.push(e.message)
      if (w.range) backOk = false
    }
  }
  if (!Object.keys(series).length) return { ok: false, error: errors.join(' | ') }
  const backfill = needBack ? { ok: backOk, at: now } : prev?.backfill
  await mkdir(dir, { recursive: true })
  await writeFile(file, JSON.stringify({ generatedAt: needRecent && !errors.length ? now : (prev?.generatedAt ?? now), source: 'AwesomeAPI', backfill, series }))
  return { ok: true, series: Object.keys(series).length, errors }
}
