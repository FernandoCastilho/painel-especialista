import test from 'node:test'
import assert from 'node:assert/strict'
import * as along from '../src/alongamento.js'

test('estima juros de uso já decorrido por dias corridos, sem capitalizar', () => {
  const estimate = days => along.estimateUsedCgInterest({ balance: 100000, rate: 3, days })
  assert.deepEqual(estimate(10), { ok: true, days: 10, interest: 1000 })
  assert.deepEqual(estimate(1), { ok: true, days: 1, interest: 100 })
  assert.deepEqual(estimate(0), { ok: true, days: 0, interest: 0 })
  for (const bad of [null, -1, 1.5, 3661, '7']) assert.equal(estimate(bad).ok, false)
  assert.equal(along.estimateUsedCgInterest({ balance: 100000, rate: null, days: 10 }).ok, false)
  assert.equal(along.estimateUsedCgInterest({ balance: 0, rate: 3, days: 10 }).ok, false)
})
