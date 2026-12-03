export const RADAR_SOURCES = Object.freeze({ usda: 'https://esmis.nal.usda.gov/publication/world-agricultural-supply-and-demand-estimates', portwatch: 'https://portwatch.imf.org/' })
export const RADAR_VALIDITY_DAYS = 35
export const RADAR_LIMIT = 3
const DAY = 864e5
const DAY_BRT = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })

export const validRadarDate = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date
export function validWasdeLink(url, date) {
  if (!validRadarDate(date) || typeof url !== 'string') return false
  return /^https:\/\/esmis\.nal\.usda\.gov\/sites\/default\/release-files\/\d+\/wasde\d{4}\.pdf$/.test(url) && url.endsWith(`/wasde${date.slice(5, 7)}${date.slice(2, 4)}.pdf`)
}

export function radarView(data, now = Date.now()) {
  const today = Date.parse(DAY_BRT.format(new Date(now)))
  const items = new Map()
  for (const row of Array.isArray(data?.items) ? data.items : []) {
    if (!validWasdeLink(row?.url, row?.date)) continue
    const age = today - Date.parse(row.date)
    const id = `usda-wasde-${row.date.slice(0, 7)}`
    if (age < 0 || age >= RADAR_VALIDITY_DAYS * DAY || (items.get(id)?.date ?? '') >= row.date) continue
    items.set(id, { id, date: row.date, url: row.url })
  }
  const stamp = typeof data?.confirmedAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(data.confirmedAt) ? Date.parse(data.confirmedAt) : NaN
  return {
    items: [...items.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RADAR_LIMIT),
    confirmedAt: stamp <= now ? new Date(stamp).toISOString() : null,
    status: data?.status === 'erro' ? 'erro' : data?.status === 'ok' ? 'ok' : 'sem-registro',
  }
}
