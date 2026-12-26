import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rollPlan } from '../src/rollNumber.js'

test('número que rola termina exatamente no texto novo e mantém o formato', () => {
  const p = rollPlan('5,7731', '5,7751')
  assert.equal(p.up, true)
  assert.equal(p.at(0), '5,7731')
  assert.equal(p.at(0.5), '5,7741')
  assert.equal(p.at(1), '5,7751')
  assert.equal(rollPlan('169.812', '169.500').at(0.5), '169.656')
  assert.equal(rollPlan('169.812', '169.500').up, false)
  assert.equal(rollPlan('4,63%', '4,71%').at(0.5), '4,67%')
  assert.equal(rollPlan('0,03623', '0,03625').at(1), '0,03625')
})

test('número só rola entre textos de mesmo formato', () => {
  assert.equal(rollPlan('5,7731', '5,7731'), null)
  assert.equal(rollPlan('—', '5,7731'), null)
  assert.equal(rollPlan('5,77', '5,7731'), null)
  assert.equal(rollPlan('4,63%', '4,63'), null)
  assert.equal(rollPlan(undefined, '5,7731'), null)
})
