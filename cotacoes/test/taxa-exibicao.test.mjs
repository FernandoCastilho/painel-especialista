import assert from 'node:assert/strict'
import test from 'node:test'
import { taxaExibida } from '../src/taxaExibicao.js'

test('exibe juros com duas casas, sem confundir casas decimais e porcentagem', () => {
  assert.equal(taxaExibida(1.4), '1,40%')
  assert.equal(taxaExibida(12.345678), '12,35%')
  assert.equal(taxaExibida(-0.001), '0,00%')
  assert.equal(taxaExibida(-0.005), '-0,01%')
  assert.equal(taxaExibida(null), '—')
  assert.equal(taxaExibida(NaN), '—')
  assert.equal(taxaExibida(1.225, { cet: true }), '1,22%')
})
