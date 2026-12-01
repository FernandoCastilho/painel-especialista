import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { countPlan } from '../src/rollNumber.js'

test('contagem termina exatamente no texto original', () => {
  for (const v of ['1.234', '12,5%', 'R$ 3.456,78', '-2,40 p.p.', '0,8%']) {
    const plan = countPlan(v)
    assert.ok(plan, v)
    assert.equal(plan.at(1), v)
  }
})

test('contagem começa do zero no mesmo formato', () => {
  assert.equal(countPlan('1.234').at(0), '0')
  assert.equal(countPlan('12,5%').at(0), '0,0%')
  assert.equal(countPlan('1.234').at(0.5), '617')
})

test('sem número, zero ou traço: aparece pronto, sem contar', () => {
  for (const v of ['—', '', '0', 'n/d', undefined]) assert.equal(countPlan(v), null, String(v))
})

test('movimentos ficam abaixo de 1 s, sem laço, e somem com reduzir movimento', () => {
  const css = readFileSync(new URL('../src/Movimento.css', import.meta.url), 'utf8')
  assert.doesNotMatch(css, /infinite/)
  const ms = [...css.matchAll(/(\d+)ms/g)].map((m) => Number(m[1]))
  assert.ok(ms.every((n) => n < 1000), ms.join())
  const anim = css.indexOf('animation:'), media = css.indexOf('@media (prefers-reduced-motion: no-preference)')
  assert.ok(media > -1 && anim > media)
  assert.match(readFileSync(new URL('../src/CountUp.jsx', import.meta.url), 'utf8'), /reduceMotion\(\)/)
})
