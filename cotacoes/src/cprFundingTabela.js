import { fundingVencido } from './cdcFunding.js'

const CHAVE = 'cpr-funding-tabela-v1'
const vazio = () => ({ tabela: null, validoAte: null })

export function carregarFundingCpr(hoje, storage) {
  try {
    const loja = storage ?? globalThis.localStorage
    const salvo = JSON.parse(loja.getItem(CHAVE))
    if (!salvo || !/^\d{4}-\d{2}-\d{2}$/.test(salvo.validoAte) || !Array.isArray(salvo.tabela) || !salvo.tabela.length ||
      !salvo.tabela.every(v => v && typeof v.id === 'string' && typeof v.label === 'string' &&
        typeof v.inicio === 'string' && v.taxas && Object.values(v.taxas).every(Number.isFinite))) return vazio()
    if (fundingVencido(salvo.validoAte, hoje)) { loja.removeItem(CHAVE); return vazio() }
    return salvo
  } catch { return vazio() }
}

export function guardarFundingCpr(tabela, validoAte, storage) {
  try {
    const loja = storage ?? globalThis.localStorage
    if (tabela) loja.setItem(CHAVE, JSON.stringify({ tabela, validoAte })); else loja.removeItem(CHAVE)
  } catch { /* indisponível: o cadastro funciona na tela atual */ }
}

export function referenciasFundingCpr(cadastro, hoje) {
  if (!cadastro.validoAte || fundingVencido(cadastro.validoAte, hoje)) return []
  return (cadastro.tabela ?? []).filter(v => v.inicio <= hoje && (!v.fim || hoje <= v.fim))
    .flatMap(v => Object.entries(v.taxas).filter(([, taxa]) => taxa > 0 && taxa <= 100).map(([meses, taxa]) => ({
      id: v.id + ':' + meses, meses, label: v.label, taxa,
    })))
}
