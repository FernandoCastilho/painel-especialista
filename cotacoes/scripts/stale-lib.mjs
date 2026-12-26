// Quais blocos conservam dados anteriores além do limiar de cada indicador.
// Retenção não comprova indisponibilidade da fonte: algumas coletas estão desativadas.
// Limiares por indicador, da regra de divulgação de cada fonte — ver DATA-SCHEDULES.md.
// Séries diárias em dias úteis usam o calendário da B3: o limiar é o tempo desde as 17h do
// último dia útil (Brasília) mais 12 h de margem, para fim de semana e feriado não gerarem alerta.
import { BNDES_SERIES } from './bndes-lib.mjs'
import { MOEDAS_CATALOG, SOURCE_STATUS } from './moedas-lib.mjs'
import { b3ClosedDay, saoPauloParts } from './data-schedules.mjs'
import { COMMODITIES, EIA_DAILY } from './commodities-lib.mjs'
import { addDays } from '../src/holidays.js'
import { proximaEia } from '../src/oilStatus.js'
import { proximoTarget } from './estr-lib.mjs'
const LABELS = {
  macro: { cdi: 'CDI', selic: 'Selic', sofr: 'SOFR', sofrAvg: 'médias da SOFR', focus: 'Boletim Focus', ptax: 'PTAX' },
  curves: { br: 'DI x pré', cc: 'cupom cambial', us: 'Treasuries' },
  indexadores: { TR: 'TR', TBF: 'TBF', TLP: 'TLP' },
  bndes: { ...Object.fromEntries(BNDES_SERIES.map((s) => [s.key, `TFB ${s.prazo} meses, liberação em ${s.liberacao} dias`])), TLP: 'TLP (BNDES)' },
  moedas: Object.fromEntries(MOEDAS_CATALOG.map((c) => [c.id, `${c.name} (${c.id})`])),
  oil: { brent: 'petróleo Brent (EIA)' },
  commodities: Object.fromEntries(COMMODITIES.filter((c) => c.id in EIA_DAILY).map((c) => [c.id, `${c.label} (EIA)`])),
  estr: { estr: '€STR (Banco Central Europeu)' },
  news: { USD: 'notícias do USD', EUR: 'notícias do EUR', JPY: 'notícias do JPY', CNH: 'notícias do CNH' },
}

// Limiar fixo (horas) por arquivo e indicador, da regra de divulgação da fonte:
// LD1 trimestral (90 dias), TLP mensal (35 dias), TFBD semanal (8 dias).
export const STALE_LIMIT_HOURS = {
  moedas: { LD1: 2160, TD1: 192, TD2: 192, TD3: 192 },
  bndes: { TLP: 840 },
  indexadores: { TLP: 840 },
}
// Arquivos de séries diárias em dias úteis: sem limiar fixo, o limiar segue o calendário.
const DAILY_FILES = new Set(['bndes', 'moedas', 'indexadores', 'oil', 'commodities', 'estr'])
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

// Brent, demais séries da EIA e €STR guardam a falha dentro do próprio arquivo, não em `stale: { chave: instante }`.
// Traduz para o mesmo formato: instante da última leitura que deu certo. Entre 18 e 26/12/2026 a EIA recusou a coleta
// e ninguém foi avisado, porque estes arquivos não eram olhados aqui.
// Também conta como parada a EIA que responde, mas passou 2 dias da data que ela mesma marcou sem publicar.
export function staleDosArquivos(files, now = Date.now()) {
  const { oil, commodities, estr } = files ?? {}
  const hoje = saoPauloParts(now).date
  const parado = (d) => !!d && (d.stale === true || (!!proximaEia(d) && hoje > addDays(proximaEia(d), 2)))
  const desde = (d, lido) => d.stale === true ? Date.parse(lido) || null : Date.parse(`${proximaEia(d)}T12:00:00Z`)
  return {
    oil: parado(oil) ? { brent: desde(oil, oil.generatedAt) } : {},
    commodities: Object.fromEntries((commodities?.commodities ?? []).filter((c) => c.id in EIA_DAILY && parado(c)).map((c) => [c.id, desde(c, c.checkedAt)])),
    // Falha de leitura conta mesmo quando o último número ainda é o atual (series.error); some na primeira leitura boa.
    // Série velha (stale) conta desde a data do número que falta. Com as duas coisas juntas, vale o instante mais antigo.
    estr: (estr?.series?.error || estr?.series?.stale) && estr.series.points?.length ? { estr: Math.min(
      estr.series.error ? Date.parse(estr.series.checkedAt) || 0 : Infinity,
      estr.series.stale ? Date.parse(`${proximoTarget(estr.series.points.at(-1).date)}T12:00:00Z`) : Infinity) || null } : {},
  }
}

// files = conteúdo dos JSON gerados. O alerta inclui o motivo quando a coleta
// está deliberadamente desativada. A idade e o limiar não são suprimidos.
export function staleReport(files, now = Date.now(), hours = 6) {
  const items = []
  const proprios = staleDosArquivos(files, now)
  for (const [file, labels] of Object.entries(LABELS)) {
    for (const [key, since] of Object.entries(proprios[file] ?? files?.[file]?.stale ?? {})) {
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
