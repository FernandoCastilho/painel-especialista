// Publication cadence and collector freshness are separate from observation age.
import { addDays } from './holidays.js'

// Próxima publicação marcada pela EIA. Data a mais de 21 dias da última publicação é erro de página: vale o teto de 21 dias.
const DIA = /^\d{4}-\d{2}-\d{2}$/
export function proximaEia(data) {
  if (!DIA.test(data?.nextReleaseDate ?? '')) return null
  const teto = DIA.test(data.releaseDate ?? '') ? addDays(data.releaseDate, 21) : null
  return teto && data.nextReleaseDate > teto ? teto : data.nextReleaseDate
}
// A EIA publica uma vez por semana e informa a data da próxima publicação: até lá, o último número é o mais novo que existe.
// Sem essa data, vale a regra antiga, de 4 dias desde a observação.
export function brentAtrasado(data, now = new Date()) {
  const proxima = proximaEia(data)
  if (proxima) return now.toISOString().slice(0, 10) > proxima
  return now.getTime() - Date.parse(`${data?.observationDate}T12:00:00Z`) > 4 * 864e5
}
export function oilStatus(data, failed = false, now = new Date()) {
  if (!data) return { pending: failed, label: failed ? 'Referência indisponível' : 'Carregando referência…' }
  const checked = Date.parse(data.generatedAt)
  const age = now.getTime() - checked
  const missedCollection = !Number.isFinite(checked) || age < 0 || age > 26 * 60 * 60 * 1000
  const overdue = !data.nextReleaseDate || brentAtrasado(data, now)
  const pending = failed || !!data.stale || missedCollection || overdue
  return { pending, label: pending ? 'Último dado · atualização pendente' : 'EIA · publicação semanal · sem intraday' }
}
