import assert from 'node:assert/strict'
import test from 'node:test'
import { displayedVariation, variationTone } from '../src/variationTone.js'

test('positive variations are up and negative variations are down', () => {
  assert.equal(variationTone(0.01), 'up')
  assert.equal(variationTone(-0.01), 'down')
})

test('zero stays neutral; missing and invalid observations receive no direction', () => {
  assert.equal(variationTone(0), 'flat')
  assert.equal(variationTone(-0), 'flat')
  for (const value of [null, undefined, '', '1', NaN, Infinity, -Infinity]) {
    assert.equal(variationTone(value), null)
  }
})

test('small values shown as zero do not acquire a sign or a direction', () => {
  for (const value of [-0.004, 0, 0.004]) {
    assert.equal(displayedVariation(value), 0)
    assert.equal(variationTone(displayedVariation(value)), 'flat')
  }
  assert.equal(displayedVariation(-0.005), -0.01)
  assert.equal(displayedVariation(0.005), 0.01)
  assert.equal(displayedVariation(0.004, 3), 0.004)
  assert.equal(displayedVariation(null), null)
})

test('cor com sentido: alta de inadimplência, inflação ou desemprego fica vermelha; queda, verde', async () => {
  const { meaningTone } = await import('../src/variationTone.js')
  assert.equal(meaningTone(0.14, 'higher-worse', 2), 'down')
  assert.equal(meaningTone(-0.1, 'higher-worse', 2), 'up')
  assert.equal(meaningTone(1200, 'higher-better'), 'up')
  assert.equal(meaningTone(-3, 'higher-better'), 'down')
})

test('cor com sentido: zero fica cinza; sem sentido claro ou sem dado, sem cor', async () => {
  const { meaningTone, meaningColor } = await import('../src/variationTone.js')
  assert.equal(meaningTone(0.004, 'higher-worse', 2), 'flat')
  assert.equal(meaningTone(1.25), null)
  assert.equal(meaningTone(-1.25, undefined, 2), null)
  for (const value of [null, undefined, NaN]) assert.equal(meaningTone(value, 'higher-worse'), null)
  assert.equal(meaningColor(0.5, 'higher-worse', 2), 'var(--down)')
  assert.equal(meaningColor(0.5), 'currentColor')
})
