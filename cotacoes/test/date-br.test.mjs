import test from 'node:test'
import assert from 'node:assert/strict'
import { displayDateBr, maskDateBr, parseDateBr } from '../src/dateBr.js'

test('data brasileira: mostra dd/mm/aaaa e aceita digitação sem depender do idioma', () => {
  assert.equal(displayDateBr('2026-12-29'), '29/12/2026')
  assert.equal(displayDateBr(''), '')
  assert.equal(parseDateBr('29/12/2026'), '2026-12-29')
  assert.equal(parseDateBr('29122026'), '2026-12-29')
  assert.equal(parseDateBr('29.12.2026'), '2026-12-29')
  assert.equal(parseDateBr('2026-12-29'), '2026-12-29')
  assert.equal(parseDateBr('31/02/2026'), '')
  assert.equal(parseDateBr(''), '')
  assert.equal(maskDateBr('2912'), '29/12')
  assert.equal(maskDateBr('29122026'), '29/12/2026')
})
