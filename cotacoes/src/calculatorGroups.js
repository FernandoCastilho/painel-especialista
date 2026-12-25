export const CALCULATOR_CATALOG = [
  { id: 'finame-materiais', title: 'BNDES', sub: 'Simular Finame, comparar custos e consultar taxas', icon: 'FinameIcon', component: 'BndesWorkspace', group: 'credito-giro', order: 0, featured: true },
  { id: 'comparador-credito', title: 'Necessidade do Cliente', sub: 'De 1 a 5 operações: cotação, custo, CET e fluxo', icon: 'CreditIcon', component: 'CreditComparison', group: 'credito-giro', order: 1, featured: true },
  { id: 'jornada-credito', title: 'Da necessidade à proposta', sub: 'Seis telas: necessidade, linhas que cabem, comparação e proposta', icon: 'CreditIcon', component: 'JornadaCredito', group: 'credito-giro', order: 1.5 },
  { id: 'cbs-caixa', title: 'Reforma tributária · caixa', sub: 'CBS, IBS, créditos e necessidade adicional de giro', icon: 'CbsIcon', component: 'CbsCaixa', group: 'planejamento', order: 2 },
  { id: 'conta-garantida', title: 'Conta Garantida', sub: 'Juros e IOF sobre saldos', icon: 'ContaGarantidaIcon', component: 'ContaGarantida', group: 'credito-giro', order: 5 },
  { id: 'dividendos-emprestimo', title: 'Dividendos via empréstimo', sub: 'Lucro real: eficiência de pagar o dividendo com crédito na empresa', icon: 'DividendosEmprestimoIcon', component: 'DividendosEmprestimo', group: 'planejamento', order: 1 },
  { id: 'emprestimo-4131', title: 'Empréstimo externo (4131)', sub: 'No formato da cotação: dólar ou euro, parcelas e NDF', icon: 'Emprestimo4131Icon', component: 'Emprestimo4131', group: 'internacional', order: 1 },
  { id: 'cambio-futuro', title: 'Câmbio futuro', sub: 'Bullet ou parcelado, com comissões e TIR base 252', icon: 'CambioFuturoIcon', component: 'CambioFuturoFluxo', group: 'internacional', order: 2 },
  { id: 'finimp', title: 'FINIMP', sub: 'Compare propostas e atinja sua meta', icon: 'FinimpIcon', component: 'FinimpComparacao', group: 'internacional', order: 0 },
  { id: 'giro', title: 'Capital de Giro', sub: 'Parcelas, juros e total a pagar', icon: 'GiroIcon', component: 'CapitalDeGiro', group: 'credito-giro', order: 2, featured: true },   { id: 'ciclo-financeiro', title: 'Ciclo financeiro', sub: 'Estoque, recebimento, fornecedores e descasamento em dias', icon: 'GiroIcon', component: 'CicloFinanceiro', group: 'credito-giro', order: 3, featured: true },
  { id: 'cdc', title: 'CDC', sub: 'Financiamento de veículo: parcela, IOF e cronograma', icon: 'CdcIcon', component: 'Cdc', group: 'credito-giro', order: 3 },
  { id: 'cpr', title: 'CPR', sub: 'Prévia da cotação de CPR Financeira em reais', icon: 'CreditIcon', component: 'CprCotacao', group: 'credito-giro', order: 4 },
  { id: 'analise-desconto', title: 'Análise de desconto', sub: 'Compare títulos com giro Price', icon: 'DescontoIcon', component: 'AnaliseDesconto', group: 'credito-giro', order: 6 },
  { id: 'investimentos', title: 'Investimentos', sub: 'Compare rentabilidade e risco de ativos', icon: 'InvestimentosIcon', component: 'Investimentos', group: 'investimentos', order: 0 },
  { id: 'caixa-minimo', title: 'Caixa mínimo', sub: 'Teste de estresse, projeção de fluxo de caixa, reserva e atrasos nos recebimentos', icon: 'CaixaMinimoIcon', component: 'CaixaMinimo', group: 'planejamento', order: 0.5 },
  { id: 'faturamento', title: 'Faturamento', sub: 'Cole o faturamento e o endividamento e compare com o ano anterior', icon: 'FaturamentoIcon', component: 'Faturamento', group: 'planejamento', order: 0 },
]

const grupos = [
  {
    id: 'credito-giro', title: 'Crédito e capital de giro',
    description: 'Simule financiamentos, necessidades de caixa e antecipação de recebíveis.',
  },
  {
    id: 'internacional', title: 'Crédito internacional',
    description: 'Avalie importações e empréstimos em moeda estrangeira.',
  },
  {
    id: 'planejamento', title: 'Planejamento e análise',
    description: 'Analise faturamento, distribuição de lucros e impactos tributários no caixa.',
  },
  {
    id: 'investimentos', title: 'Investimentos',
    description: 'Compare ativos, fundos e índices de referência.',
  },
]

export const CALCULATOR_GROUPS = grupos.map(grupo => ({
  ...grupo,
  calculators: CALCULATOR_CATALOG.filter(calc => calc.group === grupo.id)
    .sort((a, b) => a.order - b.order)
    .map(calc => calc.id),
}))
