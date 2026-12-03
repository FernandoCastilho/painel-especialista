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
  assert.equal(updateRadar(null, { items: [] }, now + 3600000).status, 'sem-registro')
  assert.equal(updateRadar(previous, {}, now + 3600000).status, 'erro')
})

test('HTTP 200 parcial, antigo ou só futuro não apaga uma edição válida nem avança confirmação', async () => {
  const previous = updateRadar(null, { items: parseWasdeReleases(html, now) }, now)
  const old = '<a href="/sites/default/release-files/700/wasde1026.pdf">Oct 9 2026 - pdf</a>'
  for (const partial of [old, future, old + future]) {
    const result = await collectRadar(previous, {
      fetcher: async () => ({ ok: true, text: async () => header + partial }),
      now: () => now + 3600000, log: () => {},
    })
    assert.equal(result.status, 'erro')
    assert.equal(result.confirmedAt, previous.confirmedAt)
    assert.deepEqual(result.items, previous.items)
  }
  const outdatedSameMonth = '<a href="/sites/default/release-files/701/wasde1126.pdf">Nov 9 2026 - pdf</a>'
  assert.equal(updateRadar(previous, { items: parseWasdeReleases(header + outdatedSameMonth, now) }, now).status, 'erro')
})

test('registro pode expirar sem transformar falha em atualização bem-sucedida', () => {
  const previous = updateRadar(null, { items: parseWasdeReleases(html, now) }, now)
  const late = Date.parse('2026-12-20T12:00:00Z')
  const result = updateRadar(previous, {}, late)
  assert.deepEqual(result.items, [])
  assert.equal(result.confirmedAt, previous.confirmedAt)
  assert.equal(result.status, 'erro')
})

test('resumo editorial vinculado à edição exata, sem reutilizar fatos em outro boletim', () => {
  const items = parseWasdeReleases(html, now)
  const current = radarView(updateRadar(null, { items }, now), now).items[0]
  assert.match(current.editorial.title, /milho do Brasil/)
  assert.match(current.editorial.summary, /141 milhões/)
  assert.match(current.editorial.summary, /123,5 milhões/)
  assert.match(current.editorial.impact, /preços/)
  const unknown = { ...items[0], url: 'https://esmis.nal.usda.gov/sites/default/release-files/777/wasde1126.pdf' }
  assert.equal(radarView({ items: [unknown] }, now).items[0].editorial, null)
})
