import { radarView, RADAR_SOURCES, validWasdeLink } from '../src/radarImpactos.js'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function parseWasdeReleases(html, now) {
  if (typeof html !== 'string' || html.length > 3_000_000 || !/World Agricultural Supply and Demand Estimates/i.test(html)) {
    throw new Error('Página USDA não reconhecida')
  }
  const candidates = []
  for (const anchor of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])([^"']+)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    const label = anchor[3].replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\s+/g, ' ').trim()
    const metadata = label.match(/^(?:World Agricultural Supply and Demand Estimates\s*-\s*)?([A-Za-z]{3})\.?\s+(\d{1,2}),?\s+(\d{4})\s*-\s*pdf$/i)
    if (!metadata) continue
    const month = MONTHS.findIndex(m => m.toLowerCase() === metadata[1].toLowerCase()) + 1
    if (!month) continue
    const date = `${metadata[3]}-${String(month).padStart(2, '0')}-${metadata[2].padStart(2, '0')}`
    let url
    try { url = new URL(anchor[2], RADAR_SOURCES.usda).href } catch { continue }
    if (validWasdeLink(url, date)) candidates.push({ date, url })
  }
  if (!candidates.length) throw new Error('Nenhum link PDF com data verificável no arquivo WASDE')
  return radarView({ items: candidates }, now).items
}

export function updateRadar(previous, outcome, now = Date.now()) {
  const stamp = new Date(now).toISOString()
  const old = radarView(previous, now)
  const incoming = Array.isArray(outcome.items) ? radarView({ items: outcome.items }, now).items : null
  // HTTP 200 também pode devolver arquivo antigo, incompleto ou uma agenda futura.
  // Qualquer edição ainda válida ausente (ou com data regredida) impede carimbar nova confirmação.
  const regrediu = incoming && old.items.some(oldItem =>
    !incoming.some(newItem => newItem.id === oldItem.id && newItem.date >= oldItem.date))
  const results = regrediu ? null : incoming
  const status = results ? (results.length ? 'ok' : 'sem-registro') : 'erro'
  const items = results ?? old.items
  const unchanged = previous?.status === status && JSON.stringify(previous?.items) === JSON.stringify(items)
  const sameDay = old.confirmedAt?.slice(0, 10) === stamp.slice(0, 10)
  if (unchanged && (status === 'erro' || sameDay)) return previous
  return { generatedAt: stamp, confirmedAt: status === 'erro' ? old.confirmedAt : stamp, status, items }
}

export async function collectRadar(previous, { fetcher = fetch, now = Date.now, log = console.warn } = {}) {
  try {
    const response = await fetcher(RADAR_SOURCES.usda, { redirect: 'error', signal: AbortSignal.timeout(12000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const html = await response.text()
    const checkedAt = now()
    return updateRadar(previous, { items: parseWasdeReleases(html, checkedAt) }, checkedAt)
  } catch (error) {
    log(`Radar USDA: ${error.message}; preservando registros confirmados ainda válidos.`)
    return updateRadar(previous, {}, now())
  }
}
