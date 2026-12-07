// Centavos. Calcular juros só sobre o saldo de principal, sem o carrego.
export function liquidarParcelaFlexCpr({ saldo, carrego, juros, amortizacao = null, pagamento = null, intermediaria = false, ultima = false }) {
  if ([saldo, carrego, juros].some(v => typeof v !== 'bigint' || v < 0n) || saldo === 0n)
    throw new Error('Saldo ou juros inválidos para a CPR flexível.')
  if (pagamento !== null && (typeof pagamento !== 'bigint' || pagamento < 0n))
    throw new Error('Informe um pagamento válido em centavos.')
  if (pagamento === 0n) {
    if (!intermediaria || ultima) throw new Error('Só é possível zerar uma parcela intermediária.')
    return { pagamento: 0n, amortizacao: 0n, jurosPagos: 0n, carregoAnteriorPago: 0n, carregoNovo: juros, carregoFinal: carrego + juros, saldo }
  }
  const exigivel = carrego + juros
  const principalPago = pagamento === null ? amortizacao : pagamento - exigivel
  if (typeof principalPago !== 'bigint' || principalPago < 0n)
    throw new Error('O pagamento precisa cobrir os juros do período e os juros carregados.')
  if (principalPago > saldo) throw new Error('O pagamento não pode exceder o saldo e os juros.')
  if (ultima && principalPago !== saldo) throw new Error('A última parcela precisa quitar o saldo e os juros.')
  if (!ultima && principalPago === saldo) throw new Error('O ajuste não pode deixar parcelas depois da quitação.')
  const total = principalPago + exigivel
  if (total === 0n) throw new Error('Cada parcela não zerada precisa ter um pagamento positivo.')
  return { pagamento: total, amortizacao: principalPago, jurosPagos: juros, carregoAnteriorPago: carrego, carregoNovo: 0n, carregoFinal: 0n, saldo: saldo - principalPago }
}
