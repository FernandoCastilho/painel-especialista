import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { linhaCambio, linhaDoCartao, linhaIbov } from '../src/linhaDoDia.js'
import { ibovSpark, kpiItems } from '../src/terminal.js'

const sp = (s) => Date.parse(`${s}:00-03:00`)
const q = (source, bid, delta, pct, at, extra = {}) => ({ source, bid, ask: bid, high: bid * 1.01, low: bid * 0.99, delta, pct, timestamp: sp(at), ...extra })
const p = (at, bid) => ({ t: sp(at), bid })
// Cotações e amostras publicadas pela coleta em 25/12/2026.
const quotes = {
  USD: q('USD', 5.6436, 0.0016, 0.0283587, '2026-12-25T19:10'),
  EUR: q('EUR', 6.0628, 0.0166, 0.274556, '2026-12-25T19:03'),
  EURUSD: q('EURUSD', 1.0698, -0.00019, -0.017761, '2026-12-25T04:24'),
}
const amostras = {
  USD: [p('2026-12-24T09:30', 5.6487), p('2026-12-24T19:05', 5.642), p('2026-12-25T09:03', 5.6474), p('2026-12-25T19:10', 5.6436)],
  EUR: [p('2026-12-24T19:00', 6.0471), p('2026-12-24T22:03', 6.0453), p('2026-12-25T06:58', 6.0433), p('2026-12-25T19:03', 6.0628)],
  EURUSD: [p('2026-12-24T11:47', 1.07029), p('2026-12-24T22:15', 1.06961), p('2026-12-25T04:24', 1.0698)],
}
const item = (key, qs = quotes, ibov = null) => kpiItems(qs, [], null, ibov).find((i) => i.key === key)
const variacao = (l) => (l.points.at(-1).bid / l.base - 1) * 100

test('a linha parte do fechamento usado na variação e termina no valor do cartão', () => {
  for (const key of ['USDBRL', 'EURBRL', 'EURUSD']) {
    const i = item(key), l = linhaCambio(i, quotes, amostras)
    assert.equal(l.points.at(-1).bid, i.raw, key)
    assert.ok(Math.abs(variacao(l) - i.change) < 0.005, `${key}: ${variacao(l)} x ${i.change}`)
  }
  const usd = linhaCambio(item('USDBRL'), quotes, amostras)
  assert.ok(Math.abs(usd.base - 5.642) < 1e-9)
  assert.deepEqual(usd.points.map((x) => x.bid), [5.6474, 5.6436])
})

test('só entra amostra posterior ao fechamento das 21h; nada é repetido nem inventado', () => {
  const l = linhaCambio(item('EURBRL'), quotes, amostras)
  assert.deepEqual(l.points.map((x) => x.bid), [6.0453, 6.0433, 6.0628])
})

test('reserva do Yahoo: o fechamento pode ser a última barra do dia em Brasília, e nada anterior a ele entra', () => {
  const am = { EUR: [p('2026-12-22T21:05', 6.0557), p('2026-12-22T23:25', 6.0524), p('2026-12-23T00:15', 6.049), p('2026-12-23T09:00', 6.03)] }
  const yahoo = { directSource: 'Yahoo Finance' }
  const manha = { EUR: q('EUR', 6.0282, -0.0242, -0.39984, '2026-12-23T09:30', yahoo) }
  assert.deepEqual(linhaCambio(item('EURBRL', manha), manha, am).points.map((x) => x.bid), [6.049, 6.03, 6.0282])
  const noite = { EUR: q('EUR', 6.0524, 0.0221, 0.36648, '2026-12-22T23:25', yahoo) }
  assert.deepEqual(linhaCambio(item('EURBRL', noite), noite, am).points.map((x) => x.bid), [6.0557, 6.0524])
})

test('EUR/USD: direto usa a série direta; cruzado usa euro ÷ dólar do mesmo dia da cotação', () => {
  const cruzado = item('EURUSD')
  assert.equal(cruzado.direct, false)
  const l = linhaCambio(cruzado, quotes, amostras)
  assert.equal(l.day, '2026-12-25')
  assert.equal(l.points.length, 1, 'às 9h03 a última amostra do euro tinha mais de 30 min')
  assert.ok(Math.abs(l.base - 6.0462 / 5.642) < 1e-9)
  const qs = { ...quotes, EURUSD: q('EURUSD', 1.0698, -0.00019, -0.017761, '2026-12-25T19:03') }
  const direto = item('EURUSD', qs)
  assert.equal(direto.direct, true)
  const d = linhaCambio(direto, qs, amostras)
  assert.deepEqual(d.points.map((x) => x.bid), [1.06961, 1.0698, 1.0698])
  assert.ok(Math.abs(d.base - 1.06999) < 1e-9)
})

test('sem fechamento confiável não há base; a série disponível vai em cinza', () => {
  const sem = { ...quotes, USD: { ...quotes.USD, delta: null } }
  assert.equal(linhaCambio(item('USDBRL', sem), sem, amostras), null)
  const preview = { points: amostras.USD.slice(-2), day: '2026-12-25' }
  const l = linhaDoCartao(item('USDBRL', sem), { quotes: sem, amostras, preview })
  assert.equal(l.base, undefined); assert.equal(l.tone, 'flat'); assert.equal(l.points, preview.points)
  assert.equal(linhaDoCartao(item('USDBRL', sem), { quotes: sem, amostras: {} }), null)
  // Horários distintos: o Painel não calcula a variação do cruzamento, então também não há linha.
  const longe = { USD: quotes.USD, EUR: { ...quotes.EUR, timestamp: sp('2026-12-25T15:00') } }
  assert.equal(linhaCambio(item('EURUSD', longe), longe, amostras), null)
})

test('sem amostras, a linha tem só os dois valores da conta', () => {
  const l = linhaCambio(item('USDBRL'), quotes, {})
  assert.equal(l.points.length, 1); assert.ok(variacao(l) > 0)
})

test('Ibovespa: do fechamento anterior às barras do mesmo pregão; sem barras, 30 fechamentos em cinza', () => {
  const file = { series: { ibov: { points: [[sp('2026-12-22T10:00'), 1000], [sp('2026-12-23T10:00'), 1006]],
    intraday: [null, [sp('2026-12-22T17:50'), 1001], [sp('2026-12-23T10:00'), 998], [sp('2026-12-23T17:50'), 1005]] } } }
  const l = linhaIbov(file), i = item('IBOV', quotes, file)
  assert.equal(l.base, 1000)
  assert.deepEqual(l.points.map((x) => x.bid), [998, 1005, 1006])
  assert.equal(l.points.at(-1).t, sp('2026-12-23T17:55'))
  assert.ok(Math.abs(variacao(l) - i.change) < 1e-9)
  const semBarras = { series: { ibov: { points: file.series.ibov.points } } }
  assert.equal(linhaIbov(semBarras), null)
  const cinza = linhaDoCartao(i, { ibov: semBarras, spark: ibovSpark(semBarras) })
  assert.equal(cinza.tone, 'flat'); assert.match(cinza.note, /últimos 30 fechamentos/)
})

test('régua de mínima e máxima sem âmbar', () => {
  const css = readFileSync(new URL('../src/Terminal.css', import.meta.url), 'utf8')
  const barra = css.match(/\.kpi-range-fill \{[^}]*\}/g)
  assert.equal(barra.length, 1); assert.match(barra[0], /background: var\(--mut\)/)
})
