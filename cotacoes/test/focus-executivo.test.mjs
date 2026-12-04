import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from "node:fs/promises"
import { focusExecutive } from '../src/focusExecutivo.js'

const focus = { date: '2026-11-27', release: '2026-11-30', rows: [
  { label: 'IPCA', values: { 2027: { median: 5.1885 } } },
  { label: 'PIB', values: { 2027: { median: 0.8988 } } },
  { label: 'Selic', values: { 2027: { median: 13 } } },
  { label: 'Câmbio', values: { 2027: { median: 5.50 } } },
] }
const start = Date.parse('2025-12-05')
const weekly = Array.from({ length: 52 }, (_, i) => ({ d: new Date(start + i * 7 * 864e5).toISOString().slice(0, 10), v: 3.8 }))
weekly[50] = { d: '2026-11-19', v: 5.1214 }
weekly[51] = { d: '2026-11-27', v: 5.1885 }

test('compares rounded official figures within the same forecast year', () => {
  const r = focusExecutive(focus, { series: { IPCA: { 2027: weekly, 2026: [{ d: '2025-12-05', v: 1 }] } } }, '2027')
  const ipca = r.find(x => x.id === 'ipca')
  assert.equal(ipca.current, 5.19)
  assert.equal(ipca.week, 0.07)
  assert.equal(ipca.history.delta, 1.39)
  assert.equal(ipca.history.count, 52)
  assert.equal(ipca.history.start.d, '2025-12-05')
  assert.equal(ipca.history.max, 5.19)
})
test('never claims a weekly change or full window from mismatched, partial or stale data', () => {
  for (const series of [weekly.slice(0,-1), [...weekly.slice(0,-1), { d: '2026-11-27', v: 99 }]]) {
    const r = focusExecutive(focus, { series: { IPCA: { 2027: series } } }, '2027').find(x => x.id === 'ipca')
    assert.equal(r.week, null)
    assert.equal(r.history, null)
  }
  const r = focusExecutive(focus, { series: { IPCA: { 2027: weekly.slice(-2) } } }, '2027').find(x => x.id === 'ipca')
  assert.equal(r.week, 0.07)
  assert.equal(r.history, null)
})
test('missing medians are not converted to zero and missing previous week is not bridged', () => {
  const points = [{ d: '2026-11-13', v: 5.10 }, weekly[51]]
  assert.equal(focusExecutive(focus, { series: { IPCA: { 2027: points } } }, '2027').find(x => x.id === 'ipca').week, null)
  assert.ok(focusExecutive(focus, {}, '2026').every(x => x.current === null))
})

test('callout executivo começa recolhido e mantém 2026 como ano inicial', async () => {
  const src = await readFile(new URL('../src/FocusExecutivo.jsx', import.meta.url), 'utf8')
  assert.match(src, /const FOCUS_DEFAULT_YEAR = '2026'/)
  assert.match(src, /\[selected, setSelected\] = useState\(FOCUS_DEFAULT_YEAR\)/)
  assert.match(src, /\[expanded, setExpanded\] = useState\(false\)/)
})
