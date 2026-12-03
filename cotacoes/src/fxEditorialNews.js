// Conversores indexados como manchetes no RSS: quantidade + par de símbolos +
// descrição utilitária repetida. Não filtrar por fonte nem por "tempo real" isolado.
const PAIR_CONVERTER = /^(?:converter\s+)?\d+(?:[.,]\d+)?\s+[a-z0-9][a-z0-9._-]{1,23}\s+(?:em|para|to)\s+[a-z0-9][a-z0-9._-]{1,23}\s*[:—–-]\s*(?:taxa de cambio em tempo real|cotacao em tempo real|live exchange rate)(?=$|\s*[-—–|])/i

export function isFxConverterPage(title) {
  const normalized = String(title ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  return PAIR_CONVERTER.test(normalized)
}
