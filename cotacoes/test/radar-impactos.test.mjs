import test from 'node:test'
import assert from 'node:assert/strict'
import { collectRadar, parseWasdeReleases, updateRadar } from '../scripts/radar-impactos-lib.mjs'
import { radarView } from '../src/radarImpactos.js'
const now = Date.parse('2026-12-03T02:00:00Z')
const good = '<a href="/sites/default/release-files/796142/wasde1126.pdf" class="usa-tag"><span><time datetime="2026-11-10T12:00:00Z">Nov 10 2026</time> - </span>pdf</a>'
const future = '<a href="/sites/default/release-files/777/wasde1226.pdf">Dec 10 2026 - pdf</a>'
const spoof = '<a href="https://example.org/sites/default/release-files/796142/wasde1126.pdf">Nov 10 2026 - pdf</a>'
const malformed = '<a href="https://%ZZ">Nov 10 2026 - pdf</a>'
const header = '<h1>World Agricultural Supply and Demand Estimates</h1>'
const html = header + good + good + future + spoof + malformed

test('o arquivo oficial exclui publicação futura, duplicata e links externos', () => {
  const items = parseWasdeReleases(html, now)
  assert.equal(items.length, 1)
  assert.equal(items[0].date, '2026-11-10')
  assert.throws(() => parseWasdeReleases(header + spoof, now))
})
test('falha preserva a última confirmação e o alerta vence sem novo sucesso', async () => {
  const items = parseWasdeReleases(html, now)
  const previous = updateRadar(null, { items }, now)
  const failed = await collectRadar(previous, { fetcher: async () => ({ ok: false, status: 503 }), now: () => now + 3600000, log: () => {} })
  assert.equal(failed.confirmedAt, previous.confirmedAt)
  assert.deepEqual(failed.items, previous.items)
  assert.equal(failed.status, 'erro')
  assert.deepEqual(radarView(failed, Date.parse('2026-12-16T12:00:00Z')).items, [])
})
test('coleta repetida mantém a confirmação já registrada no dia e distingue falha de vazio', () => {
  const items = parseWasdeReleases(html, now)
  const previous = updateRadar(null, { items }, now)
  assert.strictEqual(updateRadar(previous, { items }, now + 3600000), previous)
  assert.equal(updateRadar(previous, { items: [] }, now + 3600000).status, 'sem-registro')
  assert.equal(updateRadar(previous, {}, now + 3600000).status, 'erro')
})
