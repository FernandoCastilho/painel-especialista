/** Color the direction of a signed variation, not whether that move is desirable. */
// Apenas apresentação: usa a mesma precisão do número lido na tela.
export function displayedVariation(value, digits = 2) {
  if (!Number.isFinite(value)) return value
  return Number(value.toLocaleString('en-US', { maximumFractionDigits: digits, useGrouping: false })) || 0
}

export function variationTone(value, digits) {
  if (digits != null) value = displayedVariation(value, digits)
  if (!Number.isFinite(value)) return null
  return value > 0 ? 'up' : value < 0 ? 'down' : 'flat'
}

export function variationColor(value, digits) {
  const tone = variationTone(value, digits)
  return tone === 'up' ? 'var(--up)' : tone === 'down' ? 'var(--down)' : 'var(--mut)'
}

// Cor pelo sentido para quem lê: verde quando o movimento é bom, vermelho quando é ruim.
// polarity: 'higher-worse' (inadimplência, inflação, desemprego, dívida) ou 'higher-better' (emprego, atividade, confiança).
// Sem sentido claro (preços, juros, projeções), não passar polarity: o número fica sem cor e a seta ou o sinal dão a direção.
// Devolve a classe usada no CSS: 'up' pinta de verde, 'down' de vermelho, 'flat' de cinza.
export function meaningTone(value, polarity, digits) {
  const direction = variationTone(value, digits)
  if (direction == null || !polarity) return null
  if (direction === 'flat') return 'flat'
  return (direction === 'up') === (polarity === 'higher-better') ? 'up' : 'down'
}

export function meaningColor(value, polarity, digits) {
  const tone = meaningTone(value, polarity, digits)
  return tone === 'up' ? 'var(--up)' : tone === 'down' ? 'var(--down)' : tone === 'flat' ? 'var(--mut)' : 'currentColor'
}
