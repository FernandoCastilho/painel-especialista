import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { MARKET_CODES, MARKET_GROUPS, MARKET_INDICATORS, fmtMonths, fmtPp, marketStat, monthName, parseMarket } from '../src/mediaMercado.js'

test('séries do SGS: lê mês e valor, ordena, guarda só os últimos 13 meses e recusa linha inválida', () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({ data: `01/${String((i % 12) + 1).padStart(2, '0')}/${2025 + Math.floor(i / 12)}`, valor: String(20 + i / 10) })).reverse()
  const points = parseMarket(rows)
  assert.equal(points.length, 13)
  assert.deepEqual(points[0], ['2025-03', 20.2])
  assert.deepEqual(points.at(-1), ['2026-03', 21.4])
  assert.throws(() => parseMarket([]), /sem dados/)
  assert.throws(() => parseMarket([{ data: '01/10/2026', valor: '' }]), /inválida/)
  assert.throws(() => parseMarket([{ data: '15/10/2026', valor: '1' }]), /inválida/)
  assert.throws(() => parseMarket([{ data: '01/10/2026', valor: '-1' }]), /inválida/)
})

test('variação em 12 meses compara com o mesmo mês do ano anterior; sem ele, fica vazia', () => {
  const s = marketStat([['2025-10', 21.66], ['2026-09', 19.4], ['2026-10', 21.29]])
  assert.equal(s.period, '2026-10'); assert.equal(s.value, 21.29); assert.ok(Math.abs(s.year - -0.37) < 1e-9)
  assert.equal(marketStat([['2026-09', 1], ['2026-10', 2]]).year, null)
  assert.deepEqual(marketStat(undefined), { period: null, value: null, year: null })
  assert.equal(fmtPp(-0.37), '−0,37 p.p.'); assert.equal(fmtPp(1.5), '+1,50 p.p.')
  assert.equal(fmtMonths(62.07), '62,1 meses'); assert.equal(fmtMonths(1), '1,0 mês'); assert.equal(fmtMonths(-2.5, true), '−2,5 meses')
  assert.equal(monthName('2026-10'), 'outubro de 2026')
})

test('linhas da média do mercado: códigos únicos, empresas começam pelo total PJ (20715) e pessoas pelo total PF (20716)', () => {
  assert.equal(new Set(MARKET_CODES).size, MARKET_CODES.length)
  assert.equal(MARKET_GROUPS.pj[0][1][0][1], 20715)
  assert.equal(MARKET_GROUPS.pf[0][1][0][1], 20716)
  assert.deepEqual(MARKET_INDICATORS, { pj: { spread: 20784, npl: 21083 }, pf: { spread: 20785, npl: 21084 } })
})

// Na publicação, public/ recebe a base já publicada antes dos testes; a semente com os valores conferidos fica no git.
const seedFile = () => {
  try {
    return execFileSync('git', ['show', 'HEAD:cotacoes/public/taxas-juros.json'], { cwd: new URL('..', import.meta.url), encoding: 'utf8', maxBuffer: 64 << 20 })
  } catch {
    return readFile(new URL('../public/taxas-juros.json', import.meta.url), 'utf8')
  }
}

test('semente da base traz todas as séries até outubro de 2026, com valores do Banco Central', async () => {
  const { market } = JSON.parse(await seedFile())
  assert.ok(market.checkedAt > 0)
  for (const code of MARKET_CODES) assert.equal(market.series[code]?.at(-1)?.[0], '2026-10', String(code))
  assert.deepEqual(market.series[20715].at(-1), ['2026-10', 21.29]) // taxa média PJ
  assert.deepEqual(market.series[20736].at(-1), ['2026-10', 6.08]) // ACC
  assert.deepEqual(market.series[20784].at(-1), ['2026-10', 9.13]) // spread PJ
})

test('base em public/: a média do mercado, quando já existe, tem meses e taxas válidos', async () => {
  const { market } = JSON.parse(await readFile(new URL('../public/taxas-juros.json', import.meta.url), 'utf8'))
  if (!market) return // base publicada antes da primeira coleta da média do mercado; a tela mostra o aviso de sem dados
  assert.ok(market.checkedAt > 0)
  for (const [code, points] of Object.entries(market.series)) {
    assert.ok(MARKET_CODES.includes(Number(code)), code)
    assert.ok(points.length > 0 && points.length <= 13, code)
    for (const [month, value] of points) assert.ok(/^\d{4}-\d{2}$/.test(month) && Number.isFinite(value) && value >= 0 && value <= 1000, code)
  }
})

test('coletor da média do mercado: tenta de novo, não volta mês e guarda a série anterior quando falha', async () => {
  const source = await readFile(new URL('../scripts/fetch-taxas-juros.mjs', import.meta.url), 'utf8')
  assert.match(source, /MARKET_CODES/)
  assert.match(source, /mês anterior ao guardado/)
  assert.match(source, /if \(kept\?\.length\) series\[code\] = kept/)
  assert.match(source, /6 \* 3600000/)
})
