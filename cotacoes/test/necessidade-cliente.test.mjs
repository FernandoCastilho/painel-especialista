import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { necessidadeCiclo } from '../src/necessidadeCliente.js'

const exemplo = {
  faturamento: 60_000_000, cmv: 42_000_000, contasReceber: 10_000_000,
  estoque: 45, fornecedores: 30,
  gap: 1_000_000, dividaAtual: 12_000_000, parcelaAtual: 450_000,
  taxaMensalPct: 1.5, carenciaMeses: 0, substitui: false,
}

test('exemplo do Auditor: bases separadas somam R$ 12.750.000', () => {
  const r = necessidadeCiclo(exemplo)
  assert.equal(r.ok, true)
  assert.equal(r.cmvPct, 70)
  assert.equal(r.recebimentoDias, 60)
  assert.equal(r.descasamentoDias, 75)
  assert.equal(r.estoqueValor, 5_250_000)
  assert.equal(r.recebimentoValor, 10_000_000)
  assert.equal(r.fornecedoresValor, 3_500_000)
  assert.equal(r.necessidadeCicloValor, 11_750_000)
  assert.equal(r.necessidadeTotal, 12_750_000)
  assert.equal(r.vezesFaturamentoMensal, 2.55)
  assert.equal(r.prazoSugeridoMeses, 6)
  assert.ok(r.parcelaEstimada > 0)
  assert.ok(Math.abs(r.parcelaSobreFaturamentoMensal - r.parcelaEstimada / 5_000_000 * 100) < 1e-9)
  assert.equal(r.caixaCobreParcela, null)
  assert.equal(r.alavancagemAntes, 0.2)
  assert.equal(r.dividaDepois, 24_750_000)
})

test('descasamento negativo vira folga e abate o gap sem esconder parcela', () => {
  const r = necessidadeCiclo({ ...exemplo, estoque: 10, contasReceber: 60_000_000 / 360 * 20, fornecedores: 90, gap: 500_000 })
  assert.equal(r.ok, true)
  assert.ok(Math.abs(r.descasamentoDias + 60) < 1e-9)
  assert.ok(r.necessidadeCicloValor < 0)
  assert.equal(r.necessidadeTotal, Math.max(0, r.necessidadeCicloValor + 500_000))
})

test('substituição de dívida e caixa livre', () => {
  const r = necessidadeCiclo({ ...exemplo, substitui: true, caixaLivreMensal: 10_000_000 })
  assert.equal(r.dividaDepois, 12_750_000)
  assert.equal(r.parcelaDepois, r.parcelaEstimada)
  assert.equal(r.caixaCobreParcela, true)
  const semCaixa = necessidadeCiclo({ ...exemplo, caixaLivreMensal: 1 })
  assert.equal(semCaixa.caixaCobreParcela, false)
})

test('validações visíveis em vez de corte silencioso', () => {
  const r = necessidadeCiclo({ ...exemplo, faturamento: 0, contasReceber: -5, gap: -1 })
  assert.equal(r.ok, false)
  assert.ok(r.erros.length >= 3)
})

test('tela: ciclo antes da demanda, ? em bullets, sem aviso de selo no fechamento', () => {
  const tela = readFileSync(new URL('../src/NecessidadeCiclo.jsx', import.meta.url), 'utf8')
  const comparador = readFileSync(new URL('../src/CreditComparison.jsx', import.meta.url), 'utf8')
  assert.ok(comparador.indexOf('<NecessidadeCiclo') < comparador.indexOf('<SharedFields'))
  assert.match(tela, /<ul>\{itens\.map/)
  assert.match(tela, /dívida líquida ÷ EBITDA/)
  assert.doesNotMatch(tela, /sem selo de melhor/i)
  assert.doesNotMatch(tela, /type="range"/)
})

test('campo vazio ou inválido é erro visível, nunca zero silencioso', () => {
  for (const campo of ['cmv', 'contasReceber', 'estoque', 'gap', 'dividaAtual', 'parcelaAtual']) {
    const r = necessidadeCiclo({ ...exemplo, [campo]: null })
    assert.equal(r.ok, false, campo)
    assert.ok(r.erros.length >= 1, campo)
  }
})

test('taxa ou carência com problema tira só a parcela, com o motivo; a necessidade continua', () => {
  assert.ok(necessidadeCiclo({ ...exemplo, carenciaMeses: 2 }).parcelaEstimada > 0)
  for (const [campo, valor, motivo] of [['carenciaMeses', 6, /carência de 6 meses/], ['carenciaMeses', null, /carência sugerida/], ['taxaMensalPct', null, /taxa estimada/], ['taxaMensalPct', 21, /taxa estimada/]]) {
    const r = necessidadeCiclo({ ...exemplo, caixaLivreMensal: 1, [campo]: valor })
    assert.equal(r.ok, true)
    assert.equal(r.necessidadeTotal, 12_750_000)
    assert.match(r.avisoParcela, motivo)
    assert.deepEqual([r.parcelaEstimada, r.parcelaSobreFaturamentoMensal, r.caixaCobreParcela, r.parcelaDepois], [null, null, null, null])
  }
})

test('contas a receber entra pelo saldo, sem contar o prazo duas vezes', () => {
  // Metade das vendas a prazo, recebidas em 60 dias: 60 mi × 50% ÷ 360 × 60 = 5 mi de saldo, 30 dias sobre a venda total.
  const r = necessidadeCiclo({ ...exemplo, contasReceber: 5_000_000 })
  assert.equal(r.recebimentoValor, 5_000_000)
  assert.equal(r.recebimentoDias, 30)
  assert.equal(r.necessidadeCicloValor, 5_250_000 + 5_000_000 - 3_500_000)
  assert.equal(r.descasamentoDias, 45)
})

test('valores de períodos trocados viram aviso', () => {
  assert.match(necessidadeCiclo({ ...exemplo, cmv: 130_000_000 }).erros[0], /CMV/)
  assert.match(necessidadeCiclo({ ...exemplo, contasReceber: 61_000_000 }).erros[0], /contas a receber/)
})

test('centavo no saldo não acrescenta um mês ao prazo sugerido', () => {
  const r = necessidadeCiclo({ ...exemplo, faturamento: 47_000_000, cmv: 30_000_000, contasReceber: 3_916_666.67, estoque: 90, fornecedores: 0 })
  assert.equal(r.prazoSugeridoMeses, 8)
})

test('tela: campo de dinheiro vazio chega vazio à conta, não como zero', () => {
  const tela = readFileSync(new URL('../src/NecessidadeCiclo.jsx', import.meta.url), 'utf8')
  assert.match(tela, /if \(!texto\.trim\(\)\) return null/)
})

test('saldos do balanço dão o mesmo resultado que os dias equivalentes', () => {
  const r = necessidadeCiclo({ ...exemplo, estoqueEmSaldo: true, fornecedoresEmSaldo: true, estoque: 5_250_000, fornecedores: 3_500_000 })
  assert.deepEqual([r.estoqueDias, r.fornecedoresDias, r.descasamentoDias], [45, 30, 75])
  assert.deepEqual([r.estoqueValor, r.fornecedoresValor, r.necessidadeTotal], [5_250_000, 3_500_000, 12_750_000])
})

test('balanço de 9 meses: faturamento e CMV viram ano, saldos não mudam', () => {
  const r = necessidadeCiclo({ ...exemplo, mesesPeriodo: 9, faturamento: 45_000_000, cmv: 31_500_000, estoqueEmSaldo: true, fornecedoresEmSaldo: true, estoque: 5_250_000, fornecedores: 3_500_000 })
  const ano = necessidadeCiclo({ ...exemplo, estoqueEmSaldo: true, fornecedoresEmSaldo: true, estoque: 5_250_000, fornecedores: 3_500_000 })
  assert.deepEqual(r, ano)
  for (const mesesPeriodo of [0, 13, 1.5, NaN]) assert.match(necessidadeCiclo({ ...exemplo, mesesPeriodo }).erros[0], /período do balanço/)
})

test('saldo sem CMV ou fora de proporção vira aviso; tudo zerado continua válido', () => {
  const saldo = { ...exemplo, estoqueEmSaldo: true, fornecedoresEmSaldo: true, estoque: 5_250_000, fornecedores: 0 }
  assert.match(necessidadeCiclo({ ...saldo, cmv: 0 }).erros[0], /CMV está zerado/)
  assert.match(necessidadeCiclo({ ...saldo, estoque: 500_000_000 }).erros[0], /dez anos de CMV/)
  assert.match(necessidadeCiclo({ ...saldo, estoque: null }).erros[0], /saldo de estoque/)
  const servico = necessidadeCiclo({ ...saldo, cmv: 0, estoque: 0 })
  assert.equal(servico.ok, true)
  assert.equal(servico.descasamentoDias, 60)
})
