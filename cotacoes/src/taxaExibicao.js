import { cetPct, nf } from './format.js'

// Formata pontos percentuais na interface sem alterar dados de origem ou entradas do motor.
export function taxaExibida(valor, { cet = false } = {}) {
  if (!Number.isFinite(valor)) return '—'
  return (cet ? cetPct(valor) : nf(Math.abs(valor) < 0.005 ? 0 : valor)) + '%'
}
