// CVM 30/12/2026: lista lida com links de notícia e zero manchetes do tema não suspende;
// falha só de parser suspende a fonte e a rodada segue; recusa/desafio/robots/redirect/
// licença/incerto/orçamento param a rodada. Liberação exata da CVM e da ANS com a hora do Sim de 30/12.
import test from 'node:test'
import assert from 'node:assert/strict'
import { SECTOR_NEWS_SOURCES, CC_BY_ND_3 } from '../src/sectorNews.js'
import { makeSectorNewsFile, extractGovArticleLinks } from '../scripts/sector-news-lib.mjs'
import { createSimulationState, validateTransition, STATE_REF } from '../scripts/sector-news-safe/state.mjs'
import { createFixtureTransport, createFixturePublisher } from '../scripts/sector-news-safe/fixtures.mjs'
import { runSectorNewsSimulation } from '../scripts/sector-news-safe/runner.mjs'
import { APPROVED_SOURCE_RELEASES, planSourceRelease, validSourceRelease } from '../scripts/sector-news-safe/source-release.mjs'

const NOW = Date.parse('2026-12-30T20:00:00Z')
const cvm = SECTOR_NEWS_SOURCES.find(s => s.id === 'cvm')
const mapa = SECTOR_NEWS_SOURCES.find(s => s.id === 'mapa')
const cvmOffTopic = `${cvm.articlePrefix}sessao-de-julgamento-realizada-em-dezembro`
const cvmOnTopic = `${cvm.articlePrefix}credito-para-bancos-e-fintechs-em-dezembro`
const mapaLink = `${mapa.articlePrefix}2026/dezembro/agricultura-publica-regra-para-safra`
const mapaArticle = `<h1>Agricultura publica regra para safra</h1><meta property="article:published_time" content="2026-12-30T09:00:00Z">${CC_BY_ND_3}`
const baseFixtures = () => ({
  [cvm.robotsUrl]: { status: 200, body: 'User-agent: *\nDisallow:\nCrawl-delay: 1' },
  [cvm.url]: { status: 200, body: `<a href="${cvmOffTopic}">Sessão de Julgamento em 30/12</a>${CC_BY_ND_3}` },
  [mapa.url]: { status: 200, body: `<a href="${mapaLink}">Agricultura publica regra para safra</a>${CC_BY_ND_3}` },
  [mapaLink]: { status: 200, body: mapaArticle },
})
function setup(response = baseFixtures()) {
  let now = NOW, state = createSimulationState({ approvedIds: ['cvm', 'mapa'], now: NOW }), token = `v${state.revision}`
  const store = { ref: STATE_REF,
    get state() { return structuredClone(state) },
    async read() { return { state: structuredClone(state), token, ref: STATE_REF, confirmed: true } },
    async compareAndSwap(expected, next) {
      assert.equal(expected, token); validateTransition(state, next)
      state = structuredClone(next); token = `v${state.revision}`
      return { token, state: structuredClone(state), confirmed: true, ref: STATE_REF }
    } }
  const transport = createFixtureTransport(response), publisher = createFixturePublisher()
  const run = () => runSectorNewsSimulation({ mode: 'simulation', store, transport, publisher,
    previousFeed: makeSectorNewsFile({ now }), sourceIds: ['cvm', 'mapa'], runId: 'cvm-test',
    clock: () => now, sleep: async ms => { now += ms } })
  return { store, transport, run }
}

test('extrator: tema não ampliado; includeOffTopic só conta links válidos da lista', () => {
  const html = `<a href="${cvmOffTopic}">Sessão de Julgamento em 30/12</a>`
  assert.equal(extractGovArticleLinks(html, cvm).length, 0)
  assert.equal(extractGovArticleLinks(html, cvm, { includeOffTopic: true }).length, 1)
})

test('lista com links e zero do tema: coleta vazia verificada, sem suspender, submotivo registrado e próxima coleta', async () => {
  const x = setup(), result = await x.run()
  assert.equal(result.status, 'simulated')
  assert.deepEqual(result.failures, [])
  const entry = x.store.state.sources.cvm
  assert.equal(entry.status, 'ready'); assert.equal(entry.block, null)
  assert.equal(entry.reason, 'no_verified_articles:listing_no_topic_candidates')
  assert.ok(entry.lastSuccessAt, 'lista lida conta como coleta verificada')
  assert.equal(result.feed.sourceStates.cvm.accessSuspended, false)
  assert.equal(result.feed.sourceStates.cvm.reason, 'no_verified_articles:listing_no_topic_candidates')
  assert.ok(x.transport.calls.includes(mapaLink), 'próxima fonte coletou')
  assert.ok(!x.transport.calls.includes(cvmOffTopic), 'artigo fora do tema não é pedido')
})

test('zero links de notícia: parser_requires_review suspende só a fonte e a rodada segue', async () => {
  const response = baseFixtures(); response[cvm.url].body = `<h1>Notícias</h1>${CC_BY_ND_3}`
  const x = setup(response), result = await x.run()
  assert.equal(result.status, 'partial')
  assert.deepEqual(result.failures, [{ sourceId: 'cvm', code: 'parser_requires_review' }])
  assert.equal(x.store.state.sources.cvm.status, 'suspended')
  assert.equal(x.store.state.sources.cvm.block.code, 'parser_requires_review')
  assert.ok(x.transport.calls.includes(mapaLink), 'próxima fonte coletou')
  assert.equal(x.store.state.sources.mapa.status, 'ready')
})

test('artigo do tema ilegível: parser suspende a fonte e a rodada segue', async () => {
  const response = baseFixtures()
  response[cvm.url].body = `<a href="${cvmOnTopic}">Crédito para bancos e fintechs em dezembro</a>${CC_BY_ND_3}`
  response[cvmOnTopic] = { status: 200, body: `<h1>Crédito</h1>${CC_BY_ND_3}` }
  const x = setup(response), result = await x.run()
  assert.deepEqual(result.failures, [{ sourceId: 'cvm', code: 'parser_requires_review' }])
  assert.equal(x.store.state.sources.cvm.status, 'suspended')
  assert.ok(x.transport.calls.includes(mapaLink))
})

for (const [name, change, code] of [
  ['401', f => { f[cvm.url].status = 401 }, 'http_401'],
  ['403', f => { f[cvm.url].status = 403 }, 'http_403'],
  ['429', f => { f[cvm.url].status = 429 }, 'http_429'],
  ['desafio', f => { f[cvm.url].body = 'Testing whether you are a human. Your support ID is 42' }, 'access_challenge'],
  ['robots', f => { f[cvm.robotsUrl].body = 'User-agent: *\nDisallow: /' }, 'robots_requires_review'],
  ['redirect', f => { f[cvm.url].status = 302 }, 'redirect_requires_review'],
  ['licença', f => { f[cvm.url].body = '<h1>Notícias</h1>' }, 'license_requires_review'],
  ['incerto', f => { f[cvm.url] = { error: 'network_timeout' } }, 'operation_outcome_uncertain'],
  ['orçamento', f => { f[cvm.url] = { error: 'run_budget_exhausted' } }, 'budget_exhausted'],
]) test(`${name}: para a rodada, próxima fonte não é acessada`, async () => {
  const response = baseFixtures(); change(response)
  const x = setup(response), result = await x.run()
  assert.deepEqual(result.failures, [{ sourceId: 'cvm', code }])
  assert.equal(x.store.state.sources.cvm.status, 'suspended')
  assert.ok(!x.transport.calls.includes(mapa.url), 'rodada parou')
  assert.equal(x.store.state.sources.mapa.checkedAt, null)
})

test('liberação CVM e ANS: bloqueios exatos e hora do Sim registrada; libera só esses bloqueios', () => {
  const grant = APPROVED_SOURCE_RELEASES.find(g => g.reviewId === 'cvm-parser-zero-topic-release-20261230')
  assert.equal(grant.reviewId, 'cvm-parser-zero-topic-release-20261230')
  assert.equal(grant.reviewedAt, '2026-12-30T21:27:50.000Z', 'hora exata do Sim de 30/12 às 18h27')
  assert.deepEqual(structuredClone(grant.sources), [
    { id: 'cvm', block: { code: 'parser_requires_review', detectedAt: '2026-12-30T19:29:15.476Z' } },
    { id: 'ans', block: { code: 'parser_requires_review', detectedAt: '2026-12-30T20:23:27.647Z' } },
  ])
  assert.equal(validSourceRelease(grant), true)

  const before = { ...createSimulationState({ approvedIds: ['cvm', 'ans', 'mapa'], now: NOW }), environment: 'production' }
  before.updatedAt = '2026-12-30T21:28:00.000Z'
  Object.assign(before.sources.cvm, { status: 'suspended', block: { code: 'parser_requires_review', detectedAt: '2026-12-30T19:29:15.476Z' }, reason: 'parser_requires_review' })
  Object.assign(before.sources.ans, { status: 'suspended', block: { code: 'parser_requires_review', detectedAt: '2026-12-30T20:23:27.647Z' }, reason: 'parser_requires_review' })
  const withoutSimTime = { ...structuredClone(grant), reviewedAt: null }
  assert.equal(validSourceRelease(withoutSimTime), false, 'sem a hora do Sim nada libera')
  assert.throws(() => planSourceRelease(before, withoutSimTime, Date.parse('2026-12-30T21:29:00Z')), /not_approved/)

  const filled = structuredClone(grant)
  assert.equal(validSourceRelease(filled), true)
  const after = planSourceRelease(before, filled, Date.parse('2026-12-30T21:29:00Z'))
  for (const id of ['cvm', 'ans']) { assert.equal(after.sources[id].status, 'ready', id); assert.equal(after.sources[id].block, null, id) }
  assert.deepEqual(after.sources.mapa, before.sources.mapa)

  const otherBlock = structuredClone(before); otherBlock.sources.cvm.block.detectedAt = '2026-12-30T19:30:00.000Z'
  assert.throws(() => planSourceRelease(otherBlock, filled, Date.parse('2026-12-30T21:29:00Z'), [filled]), /block_changed:cvm/)
  const otherAnsBlock = structuredClone(before); otherAnsBlock.sources.ans.block.detectedAt = '2026-12-30T20:24:00.000Z'
  assert.throws(() => planSourceRelease(otherAnsBlock, filled, Date.parse('2026-12-30T21:29:00Z'), [filled]), /block_changed:ans/)
  const denial = { ...filled, sources: [{ id: 'cvm', block: { code: 'http_403', detectedAt: '2026-12-30T19:29:15.476Z' } }] }
  assert.equal(validSourceRelease(denial, [denial]), false, 'recusa nunca libera por aqui')
})
