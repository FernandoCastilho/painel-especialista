// Necessidade do Cliente pelo ciclo financeiro (desenho de Fernando, 23/12/2026; ajustes do Auditor Independente).
// Bases separadas: estoque e fornecedores sobre CMV/compras; recebimento sobre faturamento a prazo. Ano de 360 dias.
const num = v => (Number.isFinite(v) ? v : null)
const faixa = (v, min, max) => v !== null && v >= min && v <= max

export function necessidadeCiclo(input = {}) {
  const faturamentoAnual = num(input.faturamentoAnual)
  const cmvPct = num(input.cmvPct)
  const prazoPct = num(input.prazoPct)
  const estoqueDias = num(input.estoqueDias)
  const recebimentoDias = num(input.recebimentoDias)
  const fornecedoresDias = num(input.fornecedoresDias)
  const gap = num(input.gap)
  const dividaAtual = num(input.dividaAtual)
  const parcelaAtual = num(input.parcelaAtual)
  const caixaLivreMensal = input.caixaLivreMensal == null ? null : num(input.caixaLivreMensal) ?? NaN
  const taxaMensalPct = num(input.taxaMensalPct)
  const carenciaMeses = num(input.carenciaMeses) === null ? null : Math.round(num(input.carenciaMeses))
  const substitui = !!input.substitui

  const erros = []
  if (!(faturamentoAnual !== null && faturamentoAnual > 0)) erros.push('Informe o faturamento anual maior que zero.')
  if (!faixa(cmvPct, 0, 200)) erros.push('Informe o CMV/compras entre 0% e 200% do faturamento.')
  if (!faixa(prazoPct, 0, 100)) erros.push('Informe as vendas a prazo entre 0% e 100%.')
  for (const [rotulo, dias] of [['estoque', estoqueDias], ['recebimento', recebimentoDias], ['fornecedores', fornecedoresDias]]) {
    if (!faixa(dias, 0, 3650)) erros.push(`Informe os dias de ${rotulo} entre 0 e 3.650.`)
  }
  if (!(gap !== null && gap >= 0)) erros.push('Informe o gap de caixa já existente, zero ou maior.')
  if (!(dividaAtual !== null && dividaAtual >= 0)) erros.push('Informe a dívida total atual, zero ou maior.')
  if (!(parcelaAtual !== null && parcelaAtual >= 0)) erros.push('Informe a parcela mensal atual, zero ou maior.')
  if (!(carenciaMeses !== null && carenciaMeses >= 0)) erros.push('Informe a carência sugerida em meses, zero ou maior.')
  if (caixaLivreMensal !== null && !(caixaLivreMensal >= 0)) erros.push('Informe o caixa livre mensal válido, zero ou maior, ou deixe vazio.')
  if (!faixa(taxaMensalPct, 0, 20)) erros.push('Informe a taxa estimada entre 0% e 20% ao mês.')
  if (erros.length) return { ok: false, erros }

  const faturamentoMensal = faturamentoAnual / 12
  const cmvAnual = faturamentoAnual * cmvPct / 100
  const vendasPrazoAnual = faturamentoAnual * prazoPct / 100
  const estoqueValor = cmvAnual / 360 * estoqueDias
  const recebimentoValor = vendasPrazoAnual / 360 * recebimentoDias
  const fornecedoresValor = cmvAnual / 360 * fornecedoresDias
  const cicloOperacionalDias = estoqueDias + recebimentoDias
  const descasamentoDias = cicloOperacionalDias - fornecedoresDias
  // Necessidade do ciclo pode ser negativa (fornecedor financia o ciclo): folga abate o gap, sem esconder a parcela.
  const necessidadeCicloValor = estoqueValor + recebimentoValor - fornecedoresValor
  const necessidadeTotal = Math.max(0, necessidadeCicloValor + gap)
  const vezesFaturamentoMensal = necessidadeTotal / faturamentoMensal

  const prazoSugeridoMeses = necessidadeTotal > 0 ? Math.max(6, Math.ceil(2 * Math.max(descasamentoDias, 0) / 30)) : 0
  if (necessidadeTotal > 0 && carenciaMeses >= prazoSugeridoMeses) {
    return { ok: false, erros: [`A carência de ${carenciaMeses} meses precisa ser menor que o prazo sugerido de ${prazoSugeridoMeses} meses.`] }
  }
  const mesesAmortizacao = Math.max(1, prazoSugeridoMeses - carenciaMeses)
  const taxa = taxaMensalPct / 100
  // Price sobre o saldo após a carência capitalizada; estimativa da sugestão, IOF/tarifas/CET ficam no comparador.
  const saldoAposCarencia = necessidadeTotal * Math.pow(1 + taxa, carenciaMeses)
  const parcelaEstimada = necessidadeTotal > 0
    ? (taxa > 0 ? saldoAposCarencia * taxa / (1 - Math.pow(1 + taxa, -mesesAmortizacao)) : saldoAposCarencia / mesesAmortizacao)
    : 0
  const parcelaSobreFaturamentoMensal = faturamentoMensal > 0 ? parcelaEstimada / faturamentoMensal * 100 : null
  const caixaDisponivel = caixaLivreMensal === null ? null : caixaLivreMensal + (substitui ? parcelaAtual : 0)
  const caixaCobreParcela = caixaDisponivel === null ? null : caixaDisponivel >= parcelaEstimada

  const dividaDepois = substitui ? Math.max(0, dividaAtual - necessidadeTotal) + necessidadeTotal : dividaAtual + necessidadeTotal
  const parcelaDepois = substitui ? parcelaEstimada : parcelaAtual + parcelaEstimada
  const alavancagemAntes = dividaAtual / faturamentoAnual
  const alavancagemDepois = dividaDepois / faturamentoAnual

  return {
    ok: true, erros: [], faturamentoMensal, cmvAnual, vendasPrazoAnual,
    estoqueValor, recebimentoValor, fornecedoresValor,
    cicloOperacionalDias, descasamentoDias, necessidadeCicloValor, gap, necessidadeTotal,
    vezesFaturamentoMensal, prazoSugeridoMeses, carenciaMeses, mesesAmortizacao,
    parcelaEstimada, parcelaSobreFaturamentoMensal, caixaCobreParcela, caixaLivreMensal, caixaDisponivel,
    dividaAtual, parcelaAtual, dividaDepois, parcelaDepois, substitui,
    alavancagemAntes, alavancagemDepois,
  }
}
