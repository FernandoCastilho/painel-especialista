// EUR/BRL parado na fonte (16/12/2026, 13h45 BRT, 21 h): cruzamento identificado,
// direto sinalizado, alerta por par e saúde por par. Nada aqui usa a rede.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collect } from '../scripts/quotes-lib.mjs'
import { eurCross, eurCrossError, pairDefasado } from '../src/quoteSafety.js'
import { validateQuotes } from '../scripts/validate-lib.mjs'
import { quotesAlertDecision } from '../scripts/quotes-watch.mjs'

const now = Date.parse('2026-12-17T14:20:00Z') // 11h20 BRT, pregão aberto
const ts = (ms) => String(Math.floor(ms / 1000))
const q = (bid, at, extra = {}) => ({ bid: String(bid), ask: String(bid * 1.0004), high: String(bid * 1.004), low: String(bid * 0.996), pctChange: '0.1', varBid: '0.001', timestamp: ts(at), ...extra })

test('eurCross: multiplica as pontas, sem máxima/mínima/variação inventadas', () => {
  const cross = eurCross(q(1.06981, now - 60000), q(5.7377, now - 120000), now)
  assert.ok(cross)
  assert.equal(cross.cross, true)
  assert.ok(Math.abs(cross.bid - 1.06981 * 5.7377) < 1e-9)
  assert.equal(cross.high, null); assert.equal(cross.low, null)
  assert.equal(cross.pct, null); assert.equal(cross.delta, null)
  assert.equal(cross.timestamp, now - 120000)
  assert.equal(eurCrossError(cross, now), '')
  assert.equal(eurCross(q(1.07, now - 2 * 3600000), q(5.74, now), now), null)
})

test('pairDefasado: pregão ou outro par fresco; pausa de todos juntos não é parada', () => {
  const old = (now - 21 * 3600000) / 1000
  assert.equal(pairDefasado(old, now, { sessionOpen: true }), true)
  assert.equal(pairDefasado(old, now, { sessionOpen: false, newestOtherSec: now / 1000 }), true)
  assert.equal(pairDefasado(old, now, { sessionOpen: false, newestOtherSec: old }), false)
  assert.equal(pairDefasado(now / 1000 - 600, now, { sessionOpen: true }), false)
})

const apiParado = (eurAt, { eurusdAt = now - 60000, usdAt = now - 60000 } = {}) => async (url) => {
  if (String(url).includes('/EUR-USD')) return { ok: true, status: 200, json: async () => ({ EURUSD: q(1.06981, eurusdAt) }) }
  return { ok: true, status: 200, json: async () => ({
    USDBRL: q(5.7377, usdAt), EURBRL: q(6.1547, eurAt), JPYBRL: q(0.0355, now - 60000),
    USDCNH: q(6.7138, now - 60000), EURUSD: q(1.06981, eurusdAt),
  }) }
}

test('coleta: EUR direto parado vira cruzamento identificado e direto sinalizado', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eur-'))
  const r = await collect({ dir, fetchFn: apiParado(now - 21 * 3600000), now, tries: 1 })
  assert.equal(r.ok, true)
  const f = JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
  assert.ok(f.eur && f.eur.cross)
  assert.ok(Math.abs(f.eur.bid - 1.06981 * 5.7377) < 1e-9)
  assert.equal(f.quotes.EURBRL.stale, true)
  assert.match(f.rejected.EURBRL, /defasada.*cruzamento/)
  assert.equal(f.quotes.USDBRL.stale, undefined)
  const intra = JSON.parse(await readFile(join(dir, 'intraday.json'), 'utf8'))
  assert.equal(intra.series.EUR.points.at(-1)[1], f.eur.bid)
})

test('coleta: pontas velhas não cruzam; direto antigo fica preservado e sinalizado', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eur-'))
  const velho = now - 21 * 3600000
  await collect({ dir, fetchFn: apiParado(velho, { eurusdAt: velho, usdAt: now - 60000 }), now, tries: 1 })
  const f = JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
  assert.equal(f.eur, null)
  assert.equal(f.quotes.EURBRL.stale, true)
  assert.match(f.rejected.EURBRL, /defasada.*preservado/)
  assert.equal(f.quotes.EURBRL.bid, '6.1547')
})

test('coleta: EUR direto fresco não cruza nem sinaliza', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eur-'))
  await collect({ dir, fetchFn: apiParado(now - 60000), now, tries: 1 })
  const f = JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
  assert.equal(f.eur, null)
  assert.equal(f.quotes.EURBRL.stale, undefined)
  assert.deepEqual(f.rejected, {})
})

test('validação: par defasado no pregão é achado mesmo com arquivo novo e cruzamento', () => {
  const file = { generatedAt: now - 300000, eur: { cross: true, timestamp: now - 120000 }, quotes: {
    USDBRL: q(5.7377, now - 60000), EURBRL: q(6.1547, now - 21 * 3600000),
    JPYBRL: q(0.0355, now - 60000), USDCNH: q(6.7138, now - 60000), EURUSD: q(1.06981, now - 60000),
  } }
  const achados = validateQuotes(file, now)
  assert.ok(achados.some((i) => /EURBRL defasado há 21 h.*cruzamento/.test(i.message)), JSON.stringify(achados))
})

test('vigia: par velho sem stale alerta; euro com cruzamento fresco não alerta o dono', () => {
  const quotes = { USDBRL: q(5.7377, now - 60000), EURBRL: q(6.1547, now - 21 * 3600000), JPYBRL: q(0.0355, now - 60000) }
  const semCross = quotesAlertDecision({ generatedAt: now - 120000, quotes, now })
  assert.equal(semCross.alert, true)
  assert.match(semCross.reason, /euro está parada/)
  const comCross = quotesAlertDecision({ generatedAt: now - 120000, quotes, eur: { cross: true, timestamp: now - 120000 }, now })
  assert.equal(comCross.alert, false)
})
