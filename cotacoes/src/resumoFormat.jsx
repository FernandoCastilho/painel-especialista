import { fullWindow, fromInput } from './useHistory.js'
import { marketDate } from './marketReturns.js'

export const brl = (v, d = 4) => !Number.isFinite(v) ? '—' : `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}`
export const pct = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2).replace('.', ',')}%`
export const p2 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const bps = (d) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(Math.round(d * 100))} bps`
export const SPARK = [
  { id: 'day', label: 'Dia', days: 1, intraday: true },
  { id: 'week', label: 'Semana', days: 7 },
  { id: 'month', label: 'Mês', days: 30 },
  { id: 'year', label: 'Ano', days: 359 },
]
export const toneOf = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : 'flat')
export const NAMES = { USD: 'Dólar', EUR: 'Euro', JPY: 'Iene', CNH: 'Yuan' }

// Janela do minigráfico: recorte do histórico de 360 dias que já está em cache (sem consulta nova).
export function useWindow(spark) {
  if (spark.range) return spark.range
  const days = spark.days
  const win = fullWindow(fromInput(marketDate(Date.now())))
  return { start: new Date(win.end.getTime() - days * 864e5), end: win.end }
}

export function Arrow({ v }) {
  return <span aria-hidden="true">{v > 0 ? '▲' : v < 0 ? '▼' : '■'}</span>
}
