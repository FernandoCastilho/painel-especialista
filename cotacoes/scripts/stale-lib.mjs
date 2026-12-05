// Quais blocos conservam dados anteriores além do limiar de cada indicador.
// Retenção não comprova indisponibilidade da fonte: algumas coletas estão desativadas.
// Limiares por indicador, da regra de divulgação de cada fonte — ver DATA-SCHEDULES.md.
// Séries diárias em dias úteis usam o calendário da B3: o limiar é o tempo desde as 17h do
// último dia útil (Brasília) mais 12 h de margem, para fim de semana e feriado não gerarem alerta.
import { BNDES_SERIES } from './bndes-lib.mjs'
import { MOEDAS_CATALOG, SOURCE_STATUS } from './moedas-lib.mjs'
import { b3ClosedDay, saoPauloParts } from './data-schedules.mjs'
const LABELS = {
  macro: { cdi: 'CDI', selic: 'Selic', sofr: 'SOFR', sofrAvg: 'médias da SOFR', focus: 'Boletim Focus', ptax: 'PTAX' },
  curves: { br: 'DI x pré', cc: 'cupom cambial', us: 'Treasuries' },
  indexadores: { TR: 'TR', TBF: 'TBF', TLP: 'TLP' },
  bndes: { ...Object.fromEntries(BNDES_SERIES.map((s) => [s.key, `TFB ${s.prazo} meses, liberação em ${s.liberacao} dias`])), TLP: 'TLP (BNDES)' },
  moedas: Object.fromEntries(MOEDAS_CATALOG.map((c) => [c.id, `${c.name} (${c.id})`])),
  news: { USD: 'notícias do USD', EUR: 'notícias do EUR', JPY: 'notícias do JPY', CNH: 'notícias do CNH' },
}

// Limiar fixo (horas) por arquivo e indicador, da regra de divulgação da fonte:
// LD1 trimestral (90 dias), TLP mensal (35 dias), TFBD semanal (8 dias).
export const STALE_LIMIT_HOURS = {
  moedas: { LD1: 2160, TD1: 192, TD2: 192, TD3: 192 },
  bndes: { TLP: 840 },
  indexadores: { TLP: 840 },
}
// Arquivos de séries diárias em dias úteis (BNDES): sem limiar fixo, o limiar segue o calendário.
const DAILY_FILES = new Set(['bndes', 'moedas', 'indexadores'])
const BUSINESS_DAY_MARGIN_HOURS = 12
const BUSINESS_DAY_CLOSE_MIN = 17 * 60
const DAILY_FALLBACK_HOURS = 72

// Limiar (horas) das séries diárias: tempo desde as 17h do último dia útil (Brasília) até
// `now`, mais a margem. Devolve null quando o calendário do ano não está verificado.
export function businessDayLimitHours(now = Date.now()) {
  const p = saoPauloParts(now)
  const todayMin = Number(p.hour) * 60 + Number(p.minute)
  const today = Date.parse(`${p.date}T12:00:00Z`)
  if (!Number.isFinite(today)) return null
  if (b3ClosedDay(now) === false && todayMin >= BUSINESS_DAY_CLOSE_MIN) return (todayMin - BUSINESS_DAY_CLOSE_MIN) / 60 + BUSINESS_DAY_MARGIN_HOURS
  for (let i = 1; i <= 10; i++) {
    const d = today - i * 864e5
    const closed = b3ClosedDay(d)
    if (closed === null) return null
    if (closed === false) return i * 24 + (todayMin - BUSINESS_DAY_CLOSE_MIN) / 60 + BUSINESS_DAY_MARGIN_HOURS
  }
  return null
}

export function staleLimitHours(file, key, now = Date.now(), hours = 6) {
  const fixed = STALE_LIMIT_HOURS[file]?.[key]
  if (Number.isFinite(fixed)) return fixed
  if (DAILY_FILES.has(file)) return businessDayLimitHours(now) ?? DAILY_FALLBACK_HOURS
  return hours
}

export function describeStaleItem(item, hours = 6) {
  const age = item.hours == null ? 'data da coleta desconhecida' : `${item.hours} h sem atualizar`
  const limit = item.limitHours != null && item.limitHours !== hours ? ` (limite ${item.limitHours} h)` : ''
  if (item.collectionDisabled) return `${item.label}: ${item.reason}; ${age}${limit}. O dado anterior foi preservado; este alerta não comprova falha da fonte.`
  return `${item.label}: ${age}${limit}`
}

// files = conteúdo dos JSON gerados. O alerta inclui o motivo quando a coleta
// está deliberadamente desativada. A idade e o limiar não são suprimidos.
export function staleReport(files, now = Date.now(), hours = 6) {
  const items = []
  for (const [file, labels] of Object.entries(LABELS)) {
    for (const [key, since] of Object.entries(files?.[file]?.stale ?? {})) {
      const h = since ? (now - since) / 36e5 : Infinity
      const limit = staleLimitHours(file, key, now, hours)
      if (h > limit) {
        const policy = file === 'moedas' ? SOURCE_STATUS[key] : null
        const item = { file, key, label: labels[key] ?? key, since: since ?? null, hours: Number.isFinite(h) ? Math.round(h * 10) / 10 : null, limitHours: Math.round(limit * 10) / 10 }
        if (policy?.automaticCollectionEnabled === false) {
          item.collectionDisabled = true
          item.reason = policy.reason
        }
        item.detail = describeStaleItem(item, hours)
        items.push(item)
      }
    }
  }
  return items
}
