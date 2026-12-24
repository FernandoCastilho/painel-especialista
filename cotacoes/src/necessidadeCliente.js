// Necessidade do Cliente pelo ciclo financeiro (desenho de Fernando, 23/12/2026; ajustes do Auditor Independente).
// Entram valores do balanço: CMV do ano e saldo de contas a receber (23/12/2026). O percentual do CMV e os dias de recebimento
// saem daqui. O saldo a receber já é o caixa preso nas vendas a prazo: não se multiplica por prazo de novo.
// Dias de recebimento = contas a receber ÷ faturamento × 360, sobre a venda total. Estoque e fornecedores, sobre o CMV. Ano de 360 dias.
// Estoque e fornecedores entram pelo saldo do balanço (24/12/2026), e os dias saem daqui, ou direto em dias, como antes.
// Balanço de menos de 12 meses: faturamento e CMV são do período e viram ano (× 12 ÷ meses). Saldos são fotografia: não mudam.
const num = v => (Number.isFinite(v) ? v : null)
const faixa = (v, min, max) => v !== null && v >= min && v <= max

// Saldo ↔ dias sobre o CMV de 12 meses. Sem CMV não há dias.
export const saldoEmDias = (saldo, cmvAnual) => (cmvAnual > 0 ? saldo / cmvAnual * 360 : 0)
export const diasEmSaldo = (dias, cmvAnual) => cmvAnual / 360 * dias

export function necessidadeCiclo(input = {}) {
  const mesesPeriodo = input.mesesPeriodo ?? 12
  const periodoValido = Number.isInteger(mesesPeriodo) && mesesPeriodo >= 1 && mesesPeriodo <= 12
  const anualizar = v => (num(v) === null || !periodoValido ? null : v * 12 / mesesPeriodo)
  const faturamentoAnual = anualizar(input.faturamento)
  const cmvAnual = anualizar(input.cmv)
  const contasReceber = num(input.contasReceber)
  const estoqueEmSaldo = !!input.estoqueEmSaldo
  const fornecedoresEmSaldo = !!input.fornecedoresEmSaldo
  const estoque = num(input.estoque)
  const fornecedores = num(input.fornecedores)
  const gap = num(input.gap)
  const dividaAtual = num(input.dividaAtual)
  const parcelaAtual = num(input.parcelaAtual)
  const caixaLivreMensal = input.caixaLivreMensal == null ? null : num(input.caixaLivreMensal) ?? NaN
  const taxaMensalPct = num(input.taxaMensalPct)
  const carenciaMeses = num(input.carenciaMeses) === null ? null : Math.round(num(input.carenciaMeses))
  const substitui = !!input.substitui

  const erros = []
  if (!periodoValido) return { ok: false, erros: ['Informe o período do balanço, de 1 a 12 meses.'] }
  if (!(faturamentoAnual !== null && faturamentoAnual > 0)) erros.push('Informe o faturamento maior que zero.')
  if (!(cmvAnual !== null && cmvAnual >= 0)) erros.push('Informe o CMV do balanço em reais, sem o sinal de menos.')
  else if (faturamentoAnual > 0 && cmvAnual > 2 * faturamentoAnual) erros.push('O CMV/compras passa de duas vezes o faturamento. Confira se os dois valores são do mesmo período.')
  if (!(contasReceber !== null && contasReceber >= 0)) erros.push('Informe o saldo de contas a receber, zero ou maior.')
  else if (faturamentoAnual > 0 && contasReceber > faturamentoAnual) erros.push('O contas a receber passa do faturamento de um ano. Confira os dois valores.')
  for (const [rotulo, valor, emSaldo] of [['estoque', estoque, estoqueEmSaldo], ['fornecedores', fornecedores, fornecedoresEmSaldo]]) {
    if (!emSaldo && !faixa(valor, 0, 3650)) erros.push(`Informe os dias de ${rotulo} entre 0 e 3.650.`)
    if (emSaldo && !(valor !== null && valor >= 0)) erros.push(`Informe o saldo de ${rotulo} em reais, zero ou maior.`)
    else if (emSaldo && valor > 0 && cmvAnual === 0) erros.push(`Há saldo de ${rotulo}, mas o CMV está zerado. Informe o CMV para calcular os dias.`)
    else if (emSaldo && cmvAnual > 0 && valor / cmvAnual * 360 > 3650) erros.push(`O saldo de ${rotulo} passa de dez anos de CMV. Confira os dois valores.`)
  }
  if (!(gap !== null && gap >= 0)) erros.push('Informe o gap de caixa já existente, zero ou maior.')
  if (!(dividaAtual !== null && dividaAtual >= 0)) erros.push('Informe a dívida total atual, zero ou maior.')
  if (!(parcelaAtual !== null && parcelaAtual >= 0)) erros.push('Informe a parcela mensal atual, zero ou maior.')
  if (caixaLivreMensal !== null && !(caixaLivreMensal >= 0)) erros.push('Informe o caixa livre mensal válido, zero ou maior, ou deixe vazio.')
  if (erros.length) return { ok: false, erros }

  const faturamentoMensal = faturamentoAnual / 12
  const cmvPct = cmvAnual / faturamentoAnual * 100
  const recebimentoDias = contasReceber / faturamentoAnual * 360
  const estoqueDias = estoqueEmSaldo ? saldoEmDias(estoque, cmvAnual) : estoque
  const fornecedoresDias = fornecedoresEmSaldo ? saldoEmDias(fornecedores, cmvAnual) : fornecedores
  const estoqueValor = estoqueEmSaldo ? estoque : diasEmSaldo(estoqueDias, cmvAnual)
  const recebimentoValor = contasReceber
  const fornecedoresValor = fornecedoresEmSaldo ? fornecedores : diasEmSaldo(fornecedoresDias, cmvAnual)
  const cicloOperacionalDias = estoqueDias + recebimentoDias
  const descasamentoDias = cicloOperacionalDias - fornecedoresDias
  // Necessidade do ciclo pode ser negativa (fornecedor financia o ciclo): folga abate o gap, sem esconder a parcela.
  const necessidadeCicloValor = estoqueValor + recebimentoValor - fornecedoresValor
  const necessidadeTotal = Math.max(0, necessidadeCicloValor + gap)
  const vezesFaturamentoMensal = necessidadeTotal / faturamentoMensal

  const prazoSugeridoMeses = necessidadeTotal > 0 ? Math.max(6, Math.ceil(2 * Math.max(descasamentoDias, 0) / 30 - 1e-6)) : 0
  // Taxa e carência vêm da demanda, mais abaixo na tela: com problema nelas, só a parcela fica sem número, com o motivo.
  const avisoParcela = necessidadeTotal === 0 ? null
    : !faixa(taxaMensalPct, 0, 20) ? 'Informe a taxa estimada, entre 0% e 20% ao mês, na demanda do cliente.'
      : !(carenciaMeses !== null && carenciaMeses >= 0) ? 'Informe a carência sugerida, em meses, na demanda do cliente.'
        : carenciaMeses >= prazoSugeridoMeses ? `A carência de ${carenciaMeses} meses precisa ser menor que o prazo sugerido de ${prazoSugeridoMeses} meses.` : null
  const mesesAmortizacao = Math.max(1, prazoSugeridoMeses - carenciaMeses)
  const taxa = taxaMensalPct / 100
  // Price sobre o saldo após a carência capitalizada; estimativa da sugestão, IOF/tarifas/CET ficam no comparador.
  const saldoAposCarencia = necessidadeTotal * Math.pow(1 + taxa, carenciaMeses)
  const parcelaEstimada = avisoParcela ? null : necessidadeTotal > 0
    ? (taxa > 0 ? saldoAposCarencia * taxa / (1 - Math.pow(1 + taxa, -mesesAmortizacao)) : saldoAposCarencia / mesesAmortizacao)
    : 0
  const parcelaSobreFaturamentoMensal = parcelaEstimada !== null ? parcelaEstimada / faturamentoMensal * 100 : null
  const caixaDisponivel = caixaLivreMensal === null ? null : caixaLivreMensal + (substitui ? parcelaAtual : 0)
  const caixaCobreParcela = caixaDisponivel === null || parcelaEstimada === null ? null : caixaDisponivel >= parcelaEstimada

  const dividaDepois = substitui ? Math.max(0, dividaAtual - necessidadeTotal) + necessidadeTotal : dividaAtual + necessidadeTotal
  const parcelaDepois = parcelaEstimada === null ? null : substitui ? parcelaEstimada : parcelaAtual + parcelaEstimada
  const alavancagemAntes = dividaAtual / faturamentoAnual
  const alavancagemDepois = dividaDepois / faturamentoAnual

  return {
    ok: true, erros: [], faturamentoAnual, cmvAnual, faturamentoMensal, cmvPct, estoqueDias, recebimentoDias, fornecedoresDias,
    estoqueValor, recebimentoValor, fornecedoresValor,
    cicloOperacionalDias, descasamentoDias, necessidadeCicloValor, gap, necessidadeTotal,
    vezesFaturamentoMensal, prazoSugeridoMeses, carenciaMeses, mesesAmortizacao,
    avisoParcela, parcelaEstimada, parcelaSobreFaturamentoMensal, caixaCobreParcela, caixaLivreMensal, caixaDisponivel,
    dividaAtual, parcelaAtual, dividaDepois, parcelaDepois, substitui,
    alavancagemAntes, alavancagemDepois,
  }
}
