import test from 'node:test'
import assert from 'node:assert/strict'
import { aggregateFluxo, parseFluxo } from '../scripts/fluxo-cambial-lib.mjs'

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
