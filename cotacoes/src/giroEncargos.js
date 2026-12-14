// Composição dos encargos do Capital de Giro (13/12/2026, pedido do Fernando a partir do protótipo do
// Stitch): Fee, TAC, Registro / Avaliação, Seguro prestamista e Outros, cada um com o seu campo e a sua
// forma de pagamento (à vista ou financiado). Antes, registro e seguro moravam juntos em "Outros".
// Só compõe a entrada: o total que entra no CET e no líquido é o mesmo de antes para os mesmos valores,
// porque o motor (giroConta) continua recebendo só fees (à vista) e financedFees (financiados).
// Percentual (Fee em % e Seguro prestamista) é sobre o valor solicitado, arredondado a centavos
// (giroFee); daí em diante é igual ao encargo em R$.
import { parseDecimal } from './emprestimo.js'
import { giroFee } from './giroConta.js'
import { parseMoneyInput } from './moneyInput.js'

export const GIRO_ENCARGOS = Object.freeze([
  { id: 'fee', label: 'Fee' },
  { id: 'tac', label: 'TAC' },
  { id: 'registro', label: 'Registro / Avaliação' },
  { id: 'seguro', label: 'Seguro prestamista' },
  { id: 'other', label: 'Outros' },
])

// Percentual válido: vazio vale zero (campo opcional); fora de 0% a 100% do valor solicitado, erro.
const percentual = (texto, principal, rotulo) => {
  const pct = parseDecimal(texto)
  const valid = String(texto ?? '').trim() === '' || (pct !== null && pct <= 100)
  return valid
    ? { ok: true, value: pct && Number.isFinite(principal) && principal > 0 ? giroFee(principal, pct) : 0, pct: pct ?? 0 }
    : { ok: false, value: 0, pct: null, error: `Informe ${rotulo} entre 0% e 100% do valor solicitado.` }
}

// costs: { fee, tac, registro, seguro, other } em texto, como digitado. feeUnit: 'brl' | 'pct'.
// principal: valor solicitado em número (NaN quando o campo ainda não é um valor).
// Devolve um item por encargo, na ordem da tela: { id, label, parsed: { ok, value, error? }, pct? }.
export function giroEncargos({ costs, feeUnit, principal }) {
  return GIRO_ENCARGOS.map(({ id, label }) => {
    if (id === 'seguro') {
      const parsed = percentual(costs.seguro, principal, 'o Seguro prestamista')
      return { id, label, parsed, pct: parsed.pct }
    }
    if (id === 'fee' && feeUnit === 'pct') {
      const parsed = percentual(costs.fee, principal, 'o Fee')
      return { id, label, parsed, pct: parsed.pct }
    }
    return { id, label, parsed: parseMoneyInput(costs[id], { optional: true }) }
  })
}

// Totais que o motor recebe: fees = encargos à vista (abatidos na liberação);
// financedFees = encargos financiados (compõem o saldo). timings: { [id]: true = financiado }.
export function giroEncargosTotais(itens, timings) {
  const soma = financiado => itens.reduce((total, item) =>
    total + (!!timings[item.id] === financiado ? item.parsed.value || 0 : 0), 0)
  return { fees: soma(false), financedFees: soma(true) }
}
