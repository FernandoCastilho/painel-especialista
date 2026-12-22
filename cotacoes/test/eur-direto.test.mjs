// reserva: EURBRL: AwesomeAPI parada -> Yahoo EURBRL=X no mesmo formato dos demais;
// sem direto fresco, última direta sinalizada. Cruzamento nunca é cotação. Sem rede.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collect, parseYahooEur } from '../scripts/quotes-lib.mjs'
import { pairDefasado } from '../src/quoteSafety.js'
import { validateQuotes } from '../scripts/validate-lib.mjs'
import { quotesAlertDecision, quotesWatchDecision, LIMITE_MIN } from '../scripts/quotes-watch.mjs'

const now = Date.parse('2026-12-17T16:10:00Z') // 13h10 BRT, pregão aberto
const ts = (ms) => String(Math.floor(ms / 1000))
const q = (bid, at, extra = {}) => ({ bid: String(bid), ask: String(bid * 1.0004), high: String(bid * 1.004), low: String(bid * 0.996), pctChange: '0.1', varBid: '0.001', timestamp: ts(at), ...extra })
const yahoo = (at = now - 60000) => ({ chart: { result: [{
  meta: { regularMarketPrice: 6.1143, regularMarketDayHigh: 6.1743, regularMarketDayLow: 6.1036, chartPreviousClose: 6.0, regularMarketTime: Math.floor(at / 1000) },
  timestamp: [Math.floor((at - 86400000) / 1000), Math.floor((at - 300000) / 1000), Math.floor(at / 1000)],
  indicators: { quote: [{ close: [6.1548, 6.12, 6.1143], high: [6.16, 6.1743, 6.13], low: [6.15, 6.11, 6.1036] }] },
}] } })
const api = (eurAt, { yahooAt = now - 60000, yahooOk = true } = {}) => async (url) => {
  if (String(url).includes('query1.finance.yahoo.com')) return yahooOk
    ? { ok: true, status: 200, json: async () => yahoo(yahooAt) }
    : { ok: false, status: 429, json: async () => ({}) }
  if (String(url).includes('/EUR-USD')) return { ok: true, status: 200, json: async () => ({ EURUSD: q(1.07, now - 60000) }) }
  return { ok: true, status: 200, json: async () => ({
    USDBRL: q(5.7377, now - 60000), EURBRL: q(6.1547, eurAt), JPYBRL: q(0.0355, now - 60000),
    USDCNH: q(6.7138, now - 60000), EURUSD: q(1.07, now - 60000),
  }) }
}

test('parseYahooEur: direto com máxima/mínima e variação vs fechamento anterior', () => {
  const { quote, points } = parseYahooEur(yahoo(), now)
  assert.equal(quote.bid, '6.1143'); assert.equal(quote.ask, '6.1143')
  assert.equal(quote.high, '6.1743'); assert.equal(quote.low, '6.1036')
  assert.ok(Math.abs(Number(quote.pctChange) - -0.658) < 0.001)
  assert.ok(Math.abs(Number(quote.varBid) - (6.1143 - 6.1548)) < 1e-9)
  assert.equal(quote.directSource, 'Yahoo Finance'); assert.equal(points.length, 3)
})

test('pairDefasado: pregão ou outro par fresco; pausa de todos juntos não é parada', () => {
  const old = (now - 21 * 3600000) / 1000
  assert.equal(pairDefasado(old, now, { sessionOpen: true }), true)
  assert.equal(pairDefasado(old, now, { sessionOpen: false, newestOtherSec: now / 1000 }), true)
  assert.equal(pairDefasado(old, now, { sessionOpen: false, newestOtherSec: old }), false)
})

test('coleta: AwesomeAPI parada -> EUR direto Yahoo, sem eur cruzado, intraday direto', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eur-'))
  const r = await collect({ dir, fetchFn: api(now - 21 * 3600000), now, tries: 1 })
  assert.equal(r.ok, true)
  const f = JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
  assert.equal(f.eur, undefined)
  assert.equal(f.quotes.EURBRL.bid, '6.1143')
  assert.equal(f.quotes.EURBRL.stale, undefined)
  assert.equal(f.rejected.EURBRL, undefined)
  assert.match(f.source, /Yahoo Finance \(reserva: EURBRL\)/)
  const intra = JSON.parse(await readFile(join(dir, 'intraday.json'), 'utf8'))
  assert.deepEqual(intra.series.EUR.points.at(-1), [now - 60000, 6.1143])
})

test('coleta: Yahoo velho/falho preserva última direta sinalizada, sem cruzar', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eur-'))
  await collect({ dir, fetchFn: api(now - 21 * 3600000, { yahooOk: false }), now, tries: 1 })
  const f = JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
  assert.equal(f.eur, undefined)
  assert.equal(f.quotes.EURBRL.bid, '6.1547')
  assert.equal(f.quotes.EURBRL.stale, true)
  assert.match(f.rejected.EURBRL, /defasada.*preservado/)
})

test('coleta: EUR AwesomeAPI fresco não chama Yahoo nem sinaliza', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eur-'))
  let yahooCalls = 0
  const base = api(now - 60000)
  await collect({ dir, fetchFn: async (url, o) => { if (String(url).includes('yahoo')) yahooCalls++; return base(url, o) }, now, tries: 1 })
  const f = JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
  assert.equal(yahooCalls, 0); assert.equal(f.quotes.EURBRL.stale, undefined); assert.deepEqual(f.rejected, {})
})

test('validação e vigia: euro velho é achado/alerta; vigia religa com 10 min', () => {
  const file = { generatedAt: now - 300000, quotes: {
    USDBRL: q(5.7377, now - 60000), EURBRL: q(6.1547, now - 21 * 3600000),
    JPYBRL: q(0.0355, now - 60000), USDCNH: q(6.7138, now - 60000), EURUSD: q(1.07, now - 60000),
  } }
  assert.ok(validateQuotes(file, now).some((i) => /EURBRL defasado há 21 h na fonte$/.test(i.message)))
  const a = quotesAlertDecision({ generatedAt: now - 120000, quotes: file.quotes, now })
  assert.equal(a.alert, true); assert.match(a.reason, /euro está parada/)
  assert.equal(LIMITE_MIN, 10)
  assert.equal(quotesWatchDecision({ generatedAt: now - 11 * 60000, running: false, now }).run, true)
  assert.equal(quotesWatchDecision({ generatedAt: now - 9 * 60000, running: false, now }).run, false)
})

test('validação: segunda de manhã com dado de sexta não alarma na primeira hora (issue #864)', () => {
  const sexta = Date.parse('2026-12-18T21:00:00Z') // 18h BRT
  const seg0919 = Date.parse('2026-12-21T12:19:00Z') // 9h19 BRT, pregão aberto há 14 min
  const file = { generatedAt: seg0919 - 300000, quotes: {
    USDBRL: q(5.6782, sexta), EURBRL: q(6.089, sexta),
    JPYBRL: q(0.0355, sexta), USDCNH: q(6.71, sexta), EURUSD: q(1.07, sexta),
  } }
  assert.equal(validateQuotes(file, seg0919).filter((i) => /defasado/.test(i.message)).length, 0)
  const seg1030 = Date.parse('2026-12-21T13:30:00Z') // 10h30 BRT: tolerância vencida, alarma
  assert.ok(validateQuotes(file, seg1030).some((i) => /USDBRL defasado/.test(i.message)))
})

test('troca de fonte em 15 min: par defasado usa reserva Yahoo', async () => {
  assert.equal(pairDefasado(ts(now - 14 * 60000), now, { sessionOpen: true, newestOtherSec: Number(ts(now - 60000)) }), false)
  assert.equal(pairDefasado(ts(now - 16 * 60000), now, { sessionOpen: true, newestOtherSec: Number(ts(now - 60000)) }), true)
  const dir = await mkdtemp(join(tmpdir(), 'quotes-'))
  const fetchFn = async (url) => {
    if (String(url).includes('query1.finance.yahoo.com')) return { ok: true, status: 200, json: async () => yahoo(now - 60000) }
    if (String(url).includes('/EUR-USD')) return { ok: true, status: 200, json: async () => ({ EURUSD: q(1.07, now - 60000) }) }
    return { ok: true, status: 200, json: async () => ({
      USDBRL: q(5.7377, now - 16 * 60000), EURBRL: q(6.1547, now - 60000),
      JPYBRL: q(0.0355, now - 60000), USDCNH: q(6.7138, now - 60000), EURUSD: q(1.07, now - 60000),
    }) }
  }
  await collect({ dir, fetchFn, now })
  const payload = JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
  assert.equal(payload.quotes.USDBRL.directSource, 'Yahoo Finance')
  assert.match(payload.source, /reserva: USDBRL/)
})
