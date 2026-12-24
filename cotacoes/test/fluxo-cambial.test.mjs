import test from 'node:test'
import assert from 'node:assert/strict'
import { aggregateFluxo, historicoMensal, parseFluxo } from '../scripts/fluxo-cambial-lib.mjs'

const rows = (pairs) => pairs.map(([data, valor]) => ({ data, valor: String(valor) }))
const series = () => ({
  total: parseFluxo(rows([['30/11/2026', -100], ['01/12/2026', 300], ['04/12/2026', 200], ['05/01/2026', 1000]]), 'total'),
  exportacao: parseFluxo(rows([['30/11/2026', 250], ['01/12/2026', 500], ['04/12/2026', 400], ['05/01/2026', 1000]]), 'exportacao'),
  importacao: parseFluxo(rows([['30/11/2026', 200], ['01/12/2026', 200], ['04/12/2026', 100], ['05/01/2026', 200]]), 'importacao'),
  comercial: parseFluxo(rows([['30/11/2026', 50], ['01/12/2026', 300], ['04/12/2026', 300], ['05/01/2026', 800]]), 'comercial'),
  compras: parseFluxo(rows([['30/11/2026', 100], ['01/12/2026', 900], ['04/12/2026', 800], ['05/01/2026', 500]]), 'compras'),
  vendas: parseFluxo(rows([['30/11/2026', 250], ['01/12/2026', 900], ['04/12/2026', 900], ['05/01/2026', 300]]), 'vendas'),
  financeiro: parseFluxo(rows([['30/11/2026', -150], ['01/12/2026', 0], ['04/12/2026', -100], ['05/01/2026', 200]]), 'financeiro'),
})

test('fluxo cambial: mês parcial, ano e mês anterior fechado', () => {
  const agg = aggregateFluxo(series())
  assert.equal(agg.ate, '2026-12-04')
  assert.equal(agg.mes, '2026-12')
  assert.equal(agg.mesAnterior, '2026-11')
  assert.equal(agg.total.saldo, 500)
  assert.equal(agg.total.saldoAno, 1400)
  assert.equal(agg.total.mesAnterior, -100)
  assert.deepEqual(agg.comercial, { entrada: 900, saida: 300, saldo: 600, saldoAno: 1450 })
  assert.deepEqual(agg.financeiro, { entrada: 1700, saida: 1800, saldo: -100, saldoAno: -50 })
})

test('fluxo cambial: identidade quebrada é recusada', () => {
  const s = series()
  s.comercial.set('2026-12-04', 999)
  assert.throws(() => aggregateFluxo(s), /não fecha/)
})

test('fluxo cambial: linha inválida é recusada', () => {
  assert.throws(() => parseFluxo(rows([['04/12/2026', '']]), 'total'), /inválida/)
  assert.throws(() => parseFluxo([], 'total'), /poucas linhas/)
})

const mapa = (pares) => new Map(pares)
const historico = () => ({
  total: mapa([['2026-10-05', 100], ['2026-10-30', -40], ['2026-11-30', -30], ['2026-12-04', 10]]),
  comercial: mapa([['2026-10-05', 80], ['2026-10-30', 0], ['2026-11-30', 20], ['2026-12-04', 15]]),
  financeiro: mapa([['2026-10-05', 20], ['2026-10-30', -40], ['2026-11-30', -50], ['2026-12-04', -5]]),
  // 31/12 fecha depois do último dado do fluxo: não pode entrar na variação do mês parcial.
  dolar: mapa([['2026-09-30', 5], ['2026-10-30', 5.5], ['2026-11-27', 6], ['2026-11-30', 5.225], ['2026-12-04', 5.33], ['2026-12-31', 9]]),
})

test('histórico: soma do mês e dólar do fim do mês contra o fim do mês anterior', () => {
  const h = historicoMensal(historico(), 2)
  assert.equal(h.ate, '2026-12-04')
  assert.deepEqual(h.meses.map((l) => [l.m, l.total, l.comercial, l.financeiro, l.dolar, l.dolarEm]), [
    ['2026-10', 60, 80, -20, 5.5, '2026-10-30'], ['2026-11', -30, 20, -50, 5.225, '2026-11-30'], ['2026-12', 10, 15, -5, 5.33, '2026-12-04'],
  ])
  assert.deepEqual(h.meses.map((l) => l.varDolar), [10, -5, 2.0096])
})

test('histórico: buraco, cobertura desigual ou soma que não fecha são recusados', () => {
  assert.throws(() => historicoMensal(historico(), 3), /sem 2026-09/)
  const falta = historico(); falta.financeiro.delete('2026-11-30')
  assert.throws(() => historicoMensal(falta, 2), /cobertura diferente \(financeiro\)/)
  const quebra = historico(); quebra.comercial.set('2026-11-30', 999)
  assert.throws(() => historicoMensal(quebra, 2), /não fecha/)
  const semDolar = historico(); semDolar.dolar.delete('2026-09-30')
  assert.throws(() => historicoMensal(semDolar, 2), /dólar sem 2026-10/)
})
