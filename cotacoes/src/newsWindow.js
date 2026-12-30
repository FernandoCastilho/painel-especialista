// One publication window for news only. Indicator histories and event dates are unrelated.
export const NEWS_WINDOW_DAYS = 5
export const NEWS_WINDOW_HOURS = 120
export const NEWS_WINDOW_MS = NEWS_WINDOW_HOURS * 60 * 60 * 1000

// Inclusive endpoints: [now - 120 hours, now]. No future-date tolerance.
export function inNewsWindow(t, now = Date.now(), windowMs = NEWS_WINDOW_MS) {
  return Number.isFinite(now) && Number.isFinite(t) && t > 0 && t >= now - Math.min(windowMs, NEWS_WINDOW_MS) && t <= now
}

// Legacy RSS items store the original pubDate in t. Collection/generation/event dates
// must never be used to revive an expired or undated article.
export const recentNews = (items, now = Date.now(), windowMs = NEWS_WINDOW_MS) =>
  (Array.isArray(items) ? items : []).filter(item => inNewsWindow(item?.t, now, windowMs))

export function newsCollectionStale(data, now = Date.now()) {
  const generated = typeof data?.generatedAt === 'number' ? data.generatedAt : Date.parse(data?.generatedAt)
  const stale = data?.stale
  return Boolean((stale && (typeof stale !== 'object' || Object.keys(stale).length)) || data?.error || data?.errors?.length || !Number.isFinite(generated) || generated > now || now - generated > 3 * 3600000)
}

// Manchetes (news.json): "sem manchete nova" não é falha. O yuan passa dias sem notícia, sobretudo em feriado, e acendia o aviso
// da lista toda. O aviso vale quando o arquivo está atrasado, quando uma moeda ficou sem novas porque a busca dela falhou ou
// quando nenhuma lista trouxe novidade. A linha "Sem manchete nova sobre..." continua dizendo qual ficou sem.
export function manchetesIncompletas(data, now = Date.now()) {
  if (newsCollectionStale({ ...data, stale: typeof data?.stale === 'object' ? null : data?.stale, errors: null }, now)) return true
  const listas = Object.keys(data.news ?? {})
  const semNovas = listas.filter((k) => k in (data.stale ?? {}) || !data.news[k]?.length) // reaproveitada ou vazia
  if (semNovas.length === listas.length) return true
  return semNovas.some((k) => data.errors?.some((e) => String(e).startsWith(`${k}/`)))
}

// Temas (temas.json): a falha de uma busca avisa só no tema dela; erro que não diz o tema avisa em todos.
export function temaIncompleto(data, id, now = Date.now()) {
  const doTema = (e) => Object.keys(data?.temas ?? {}).find((k) => String(e).startsWith(`${k}: `))
  const errors = (data?.errors ?? []).filter((e) => [undefined, id].includes(doTema(e)))
  return newsCollectionStale({ ...data, errors }, now)
}
