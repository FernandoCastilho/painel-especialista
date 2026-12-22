import test from 'node:test'
import assert from 'node:assert/strict'
import { calcularCotacaoMesa, quantidadeCotacao, alterarVencimento } from '../src/cambioFuturoJornada.js'

const inicio = '2026-11-16'
const linha = (id = 1, vencimento = '2027-11-16') => ({
  id, vencimento, principal: 100000, juros: 11229.01,
  spotUsd: 5.916, futuroUsd: 6.5027, spotAlvo: 6.4933, futuroAlvo: 7.2529,
})

test('CET anual e mensal equivalentes usam o líquido informado, sem alterar TIR ou pagamentos', () => {
  const semLiquido = calcularCotacaoMesa(inicio, [linha()])
  assert.equal(semLiquido.cet.usd.anual, null)
  const r = calcularCotacaoMesa(inicio, [linha()], 586600)
  const esperado = 723288.88 / 586600
  assert.ok(Math.abs(r.cet.usd.anual - (esperado - 1) * 100) < 1e-6)
  assert.ok(Math.abs(r.cet.usd.mensal - (esperado ** (1 / 12) - 1) * 100) < 1e-6)
  assert.equal(r.usd.tirComTravaPct, semLiquido.usd.tirComTravaPct)
  assert.equal(r.usd.totalComTravaBrl, semLiquido.usd.totalComTravaBrl)
  assert.equal(calcularCotacaoMesa(inicio, [linha()], 0).cet.usd.anual, null)
  assert.equal(calcularCotacaoMesa(inicio, [linha(), { ...linha(2), futuroUsd: null }], 1170000).cet.usd.mensal, null)
  assert.ok(calcularCotacaoMesa(inicio, [linha()], 586600).cet.alvo.anual > r.cet.usd.anual)
})

test('reconcilia principal, juros e liquidação USD da planilha; cruzamento é indicativo', () => {
  const r = calcularCotacaoMesa(inicio, [linha()])
  assert.equal(r.desembolso, 591600)
  assert.equal(r.linhas[0].comJuros, 111229.01)
  assert.equal(r.usd.totalComTravaBrl, 723288.88)
  assert.ok(Math.abs(r.usd.tirComTravaPct - (723288.88 / 591600 - 1) * 100) < .000001)
  assert.ok(r.linhas[0].equivalente > 101000 && r.linhas[0].equivalente < 102000)
  assert.ok(r.alvo.totalComTravaBrl > r.usd.totalComTravaBrl)
})

test('bullet independe de quantidade; parcelado admite um a cinco', () => {
  assert.equal(quantidadeCotacao('bullet', 5), 1)
  assert.equal(quantidadeCotacao('parcelado', 1), 1)
  assert.equal(quantidadeCotacao('parcelado', 5), 5)
})

test('fluxo de cinco vencimentos usa o valor recebido uma vez e não totaliza cotação parcial', () => {
  const linhas = Array.from({ length: 5 }, (_, i) => linha(i + 1, `2027-0${i + 1}-16`))
  const r = calcularCotacaoMesa(inicio, linhas)
  assert.equal(r.desembolso, 2958000)
  assert.equal(r.usd.totalComTravaBrl, 3616444.4)
  assert.ok(r.usd.tirComTravaPct > 0)
  linhas[4].futuroUsd = null
  const p = calcularCotacaoMesa(inicio, linhas)
  assert.equal(p.usd.totalComTravaBrl, null)
  assert.equal(p.usd.tirComTravaPct, null)
  assert.ok(p.alvo.totalComTravaBrl > 0)
})

test('não usa vencimento inválido nem custos ausentes como juros zero', () => {
  for (const l of [{ ...linha(), vencimento: inicio }, { ...linha(), juros: null }]) {
    const r = calcularCotacaoMesa(inicio, [l])
    assert.equal(r.desembolso, null)
    assert.equal(r.usd.totalComTravaBrl, null)
  }
  assert.ok(calcularCotacaoMesa(inicio, [{ ...linha(), juros: 0 }]).desembolso > 0)
})

test('alterar vencimento invalida somente a cotação daquele vencimento', () => {
  const anterior = linha()
  const alterada = alterarVencimento(anterior, '2027-10-01')
  assert.equal(alterada.principal, anterior.principal)
  assert.equal(alterada.juros, anterior.juros)
  for (const k of ['spotUsd','futuroUsd','spotAlvo','futuroAlvo','produtoUsd','produtoAlvo']) assert.equal(alterada[k], '')
  assert.equal(alterarVencimento(anterior, anterior.vencimento), anterior)
})

test('IOF-câmbio no desembolso estimado pelo prazo médio; bullet de 365 dias não paga', () => {
  const bullet = calcularCotacaoMesa(inicio, [linha()])
  assert.equal(bullet.prazoMedioDias, 365)
  assert.equal(bullet.iofRate, 0)
  assert.equal(bullet.iofBrl, 0)
  assert.equal(bullet.desembolsoLiquido, bullet.desembolso)
  const linhas = Array.from({ length: 5 }, (_, i) => linha(i + 1, `2027-0${i + 1}-16`))
  const r = calcularCotacaoMesa(inicio, linhas)
  assert.equal(r.prazoMedioDias, 121) // média de 61, 92, 120, 151 e 181 dias, principal igual
  assert.equal(r.iofRate, 3.5)
  assert.equal(r.iofBrl, 103530) // 3,5% do desembolso estimado de 2.958.000
  assert.equal(r.desembolsoLiquido, 2854470)
})
