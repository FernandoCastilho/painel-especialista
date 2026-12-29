// Product age guard, not a provider SLA or a market-open/closed detector.
export const QUOTE_AGE_LIMIT_MS = 10 * 60000
// Atraso relevante do câmbio em dia útil: acima de 30 min. Entre 10 e 30 min o selo fica neutro.
export const QUOTE_DELAY_RELEVANT_MS = 30 * 60000
export function quoteAgeState(quote, now = Date.now()) {
  if (!quote) return 'Sem dado'
  if (quote.stale) return 'Pendente'
  if (quote.fallback) return 'Reserva diária'
  if (!Number.isFinite(quote.timestamp) || quote.timestamp <= 0 || quote.timestamp > now + 60000) return 'Horário inválido'
  return now - quote.timestamp > QUOTE_AGE_LIMIT_MS ? 'Dado antigo' : ''
}

// Janela de coleta intensiva do câmbio no painel: dias úteis, 9h05 às 18h de Brasília (UTC−3). É o relógio da coleta, não do mercado.
const HOUR = 3600000, DAY = 24 * HOUR, OPEN_MIN = 9 * 60 + 5, CLOSE_MIN = 18 * 60
const brasilia = (t) => { const d = new Date(t - 3 * HOUR); return { day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes(), midnight: Math.floor((t - 3 * HOUR) / DAY) * DAY + 3 * HOUR } }
export function inCollectionWindow(now = Date.now()) {
  const { day, min } = brasilia(now)
  return day >= 1 && day <= 5 && min >= OPEN_MIN && min < CLOSE_MIN
}
// Fim da última janela de coleta já encerrada.
export function lastCollectionEnd(now = Date.now()) {
  let { day, min, midnight } = brasilia(now)
  if (!(day >= 1 && day <= 5 && min >= CLOSE_MIN)) do { midnight -= DAY; day = (day + 6) % 7 } while (day === 0 || day === 6)
  return midnight + CLOSE_MIN * 60000
}
// Referência do fim da última janela, vista fora do horário de coleta: é o esperado, não um atraso.
export function offHoursReference(quote, now = Date.now()) {
  if (!quote || inCollectionWindow(now) || !Number.isFinite(quote.timestamp) || quote.timestamp > now + 60000) return false
  return quote.timestamp >= lastCollectionEnd(now) - HOUR
}
const shortStamp = (t) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t).replace(',', '')
const dayStamp = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
// A reserva diária informa a data. O horário interno é um marcador, não horário da cotação.
export function quoteTimestampShort(quote, now = Date.now()) {
  const time = quote?.timestamp
  if (!Number.isFinite(time) || time <= 0 || time > now + 60000) return null
  return quote.fallback ? dayStamp.format(time) : shortStamp(time)
}
// Só apresentação: a regra de idade (quoteAgeState) não muda. Fora da janela de coleta, mostra o horário da referência em tom neutro.
export function ageTextMs(ageMs) {
  if (!Number.isFinite(ageMs) || ageMs < 0) return ''
  const min = Math.floor(ageMs / 60000)
  if (min < 60) return `há ${Math.max(min, 1)} min`
  const h = Math.floor(min / 60)
  return h < 48 ? `há ${h} h` : `há ${Math.floor(h / 24)} dias`
}
export function quoteAgeLabel(quote, now = Date.now()) {
  const state = quoteAgeState(quote, now)
  if (state === 'Dado antigo' && offHoursReference(quote, now)) return { text: 'Referência de ' + shortStamp(quote.timestamp).replace(' ', '\u00a0'), tone: 'neutral', state, level: 'leve' }
  if (state === 'Dado antigo') {
    const age = now - quote.timestamp
    const relevant = age > QUOTE_DELAY_RELEVANT_MS
    return { text: `Dado antigo · ${ageTextMs(age)}`, tone: relevant ? 'alert' : 'neutral', state, level: relevant ? 'relevante' : 'leve' }
  }
  return { text: state, tone: state ? 'alert' : '', state, level: '' }
}
