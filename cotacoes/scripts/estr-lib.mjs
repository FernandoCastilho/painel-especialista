import { addDays, dow, easter } from '../src/holidays.js'

// €STR (euro short-term rate): taxa overnight do Banco Central Europeu, média ponderada aparada, dias úteis TARGET, desde out/2019.
export const ESTR_SOURCE = 'https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_short-term_rate/html/index.en.html'
export const ESTR_API = 'https://data-api.ecb.europa.eu/service/data/EST/B.EU000A2X2A25.WT?startPeriod=2019-10-01&format=csvdata'

// BCE demora: em 22 a 25/12/2026 várias respostas levaram 25 a 30 s e a coleta desistia em 30 s. Espera 60 s e tenta de novo uma vez.
export async function buscarBce(url, { fetchFn = fetch, tries = 2, timeout = 60000, espera = 3000 } = {}) {
  let erro
  for (let i = 1; i <= tries; i++) {
    try {
      const response = await fetchFn(url, { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)', accept: 'text/csv' }, signal: AbortSignal.timeout(timeout) })
      if (!response.ok) throw new Error(`BCE HTTP ${response.status}`)
      return await response.text()
    } catch (e) {
      erro = e
      if (i < tries) await new Promise((r) => setTimeout(r, espera))
    }
  }
  throw erro
}

// Dias sem publicação do BCE (calendário TARGET): fim de semana, 1º/1, Sexta-feira Santa, segunda de Páscoa, 1º/5, 25 e 26/12.
export function targetFechado(date) {
  const y = Number(date.slice(0, 4)), e = easter(y)
  return [0, 6].includes(dow(date)) || ['01-01', '05-01', '12-25', '12-26'].includes(date.slice(5)) || date === addDays(e, -2) || date === addDays(e, 1)
}
const diaTarget = (date) => { let d = date; while (targetFechado(d)) d = addDays(d, -1); return d }

// Primeiro dia TARGET depois de `date`: o número que falta quando a série para nessa data.
export const proximoTarget = (date) => { let d = addDays(date, 1); while (targetFechado(d)) d = addDays(d, 1); return d }

// Última data de €STR que já deveria estar publicada: o BCE divulga às 8h de Frankfurt, em dia TARGET, a taxa do dia TARGET anterior.
// Conta a partir das 9h, hora até a qual o BCE pode corrigir o número.
export function estrEsperado(now = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map((x) => [x.type, x.value]))
  const hoje = `${p.year}-${p.month}-${p.day}`
  const publicado = diaTarget(Number(p.hour) >= 9 ? hoje : addDays(hoje, -1))
  return diaTarget(addDays(publicado, -1))
}

// Falha de leitura: guarda a série anterior. Só marca atraso se já deveria existir número mais novo; em feriado europeu e
// fim de semana o último valor continua sendo o atual. `checkedAt` não muda, então falha seguida continua aparecendo.
export function estrRetido(previous, error, now = Date.now()) {
  const ultimo = previous.series.points.at(-1).date
  return { ...previous, series: { ...previous.series, stale: ultimo < estrEsperado(now), error: error.message } }
}

// Uma linha de CSV, com aspas (o BCE põe o título da série entre aspas, com vírgulas).
function cells(line) {
  const out = []
  let cur = '', q = false
  for (const ch of line) {
    if (ch === '"') q = !q
    else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out
}

// CSV do Data Portal do BCE -> [{ date: 'AAAA-MM-DD', value }] em ordem. Valor pode ser negativo (o €STR foi negativo até jul/2022).
export function parseEstr(csv) {
  const lines = String(csv ?? '').split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) throw new Error('BCE devolveu poucas linhas')
  const head = cells(lines[0]), iDate = head.indexOf('TIME_PERIOD'), iVal = head.indexOf('OBS_VALUE')
  if (iDate < 0 || iVal < 0) throw new Error('Formato do BCE inesperado')
  const byDate = new Map()
  for (const line of lines.slice(1)) {
    const c = cells(line), date = c[iDate], raw = c[iVal]
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || new Date(`${date}T12:00:00Z`).toISOString().slice(0, 10) !== date) throw new Error(`Data inválida do BCE: ${date}`)
    if (raw === '' || raw == null) continue // dia sem observação: não vira zero
    const value = Number(raw)
    if (!Number.isFinite(value) || value < -2 || value > 20) throw new Error(`Valor fora do esperado para o €STR em ${date}`)
    if (byDate.has(date)) throw new Error(`Data repetida do BCE: ${date}`)
    byDate.set(date, value)
  }
  const points = [...byDate].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }))
  if (points.length < 100) throw new Error('Série do €STR incompleta')
  return points
}

export function estrFile(points, checkedAt, { stale = false, error } = {}) {
  return { schemaVersion: 1, generatedAt: checkedAt, series: { id: 'estr', sourceName: 'Banco Central Europeu · €STR', sourceUrl: ESTR_SOURCE, checkedAt, stale, error, points } }
}
