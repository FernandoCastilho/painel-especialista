// Percentuais legais, nunca parâmetros editáveis. Histórico anterior requer outro regime.
export const IOF_SOURCE = 'https://www2.camara.leg.br/legin/fed/decret/2007/decreto-6306-14-dezembro-2007-566561-normaatualizada-pe.html'

// Regra geral de IOF de crédito para pessoa jurídica (Decreto 6.306/2007, art. 7º,
// alíquotas do Decreto 12.499/2025, em vigor a partir de 17/07/2025): adicional fixo de
// 0,38% uma vez, sobre o valor da operação, + 0,0082% ao dia sobre o principal, com
// teto de 365 dias. É a regra que vale para os clientes do painel (faturamento acima
// de R$ 30 milhões/ano, fora do Simples Nacional).
// Precisão de fonte (parecer do Auditor, 12/12/2026): o adicional de 0,38% vigente é
// o da redação de 2008 do § 15 do art. 7º — a redação de 2025 segue suspensa pelo
// STF (ADC 96, cautelar de 16/07/2025). O valor numérico é idêntico; nada muda na conta.
export const IOF_PJ_GERAL = Object.freeze({ additional: 0.38, daily: 0.0082, maxDays: 365 })
// Alíquota diária reduzida (0,00274% ao dia): só para optante do Simples Nacional/MEI
// em operação de até R$ 30 mil, com declaração de optante (Decreto 6.306/2007, art. 7º,
// VI, e art. 45, II). O adicional de 0,38% não muda: é o mesmo nas duas hipóteses.
export const IOF_SIMPLES_REDUZIDA = Object.freeze({ additional: 0.38, daily: 0.00274, maxDays: 365 })
export const IOF_SIMPLES_LIMITE_REAIS = 30000
export const IOF_SIMPLES_LIMITE_CENTAVOS = 3000000

// A redução do Simples/MEI só existe quando o valor total da operação é de até R$ 30 mil.
export function iofSimplesDisponivel(operationValue) {
  return Number.isFinite(operationValue) && operationValue > 0 && operationValue <= IOF_SIMPLES_LIMITE_REAIS
}

// Textos da regra, sempre os mesmos em todas as calculadoras.
export const IOF_PJ_ALIQUOTAS = '0,38% + 0,0082% ao dia, teto de 365 dias'
export const IOF_REGRA_GERAL_TEXTO = `IOF: ${IOF_PJ_ALIQUOTAS} — PJ regime geral (Decreto 6.306/2007, art. 7º)`
export const IOF_SIMPLES_TEXTO = 'Simples/MEI: 0,00274% ao dia só em operação de até R$ 30 mil, com enquadramento confirmado'

export function resolveCreditIof({ date, profile = 'pj', operationValue, eligible = false }) {
  const parsed = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T00:00:00Z') : null
  if (!parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < '2025-07-17') return { ok: false, error: 'Informe data a partir de 17/07/2025. O histórico tributário anterior não é simulado.' }
  if (!Number.isFinite(operationValue) || operationValue < 0) return { ok: false, error: 'Informe o valor total da operação para determinar o IOF.' }
  if (!['pj', 'simples'].includes(profile)) return { ok: false, error: 'Selecione o enquadramento tributário.' }
  if (profile === 'simples' && !eligible) return { ok: false, error: 'Confirme a opção pelo Simples Nacional/MEI para determinar o enquadramento.' }
  const reduzida = profile === 'simples' && Math.round(operationValue * 100) <= IOF_SIMPLES_LIMITE_CENTAVOS
  const aliquotas = reduzida ? IOF_SIMPLES_REDUZIDA : IOF_PJ_GERAL
  return { ok: true, daily: aliquotas.daily, additional: aliquotas.additional, maxDays: aliquotas.maxDays, source: IOF_SOURCE }
}

// O adicional incide sobre o principal. O diário segue a amortização do principal original por vencimento.
export function creditFlowIof(principal, rows, tax) {
  const iofFixed = principal * tax.additional / 100
  const iofDaily = rows.reduce((sum, row) => sum + row.originalAmortization * Math.min(row.days, tax.maxDays) * tax.daily / 100, 0)
  return { iofFixed, iofDaily }
}
