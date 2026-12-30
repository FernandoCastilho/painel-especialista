// Liberação revisada da trava comum do robots.txt do gov.br (16/11/2026).
// Solta só a trava comum: voltam ANP, ANM, CVM e ANS; quem tem bloqueio próprio continua parado.
import test from 'node:test'
import assert from 'node:assert/strict'
import { APPROVED_SOURCE_RELEASES, planSourceRelease, validSourceRelease } from '../scripts/sector-news-safe/source-release.mjs'
import { runSourceRelease } from '../scripts/sector-news-source-release.mjs'
import { createSimulationState, validateState, validateTransition, digest, STATE_REF } from '../scripts/sector-news-safe/state.mjs'
import { createFixtureTransport, createFixturePublisher } from '../scripts/sector-news-safe/fixtures.mjs'
import { runSectorNewsSimulation, previousFeedAfterParserCollection } from '../scripts/sector-news-safe/runner.mjs'
import { makeSectorNewsFile, mergeSectorSourceStates } from '../scripts/sector-news-lib.mjs'
import { SECTOR_NEWS_SOURCES, CC_BY_ND_3 } from '../src/sectorNews.js'

const ROBOTS = 'https://www.gov.br/robots.txt', SITE = 'https://www.gov.br'
const GRANT = APPROVED_SOURCE_RELEASES.find(g => g.reviewId === 'gov-robots-shared-release-20261230')
const BLOCK = { code: 'operation_outcome_uncertain', detectedAt: '2026-11-16T03:14:24.242Z' }
const RESUMES = ['anp', 'anm', 'cvm', 'ans']
const NOW = Date.parse(GRANT.reviewedAt) + 2 * 3600_000
const prod = { allowProduction: true }

// Retrato dos bloqueios lidos no journal em 28/12/2026 (revisão 7687).
function locked(environment = 'production') {
  const s = createSimulationState({ approvedIds: ['mapa', 'antt', 'mdic', 'anp', 'anm', 'ana', 'cvm', 'ans', 'ipen'], now: Date.parse('2026-11-08T13:25:21.515Z'), storeId: 'fixture' })
  s.environment = environment; s.revision = 7687; s.updatedAt = '2026-11-16T03:14:38.018Z'
  s.sharedBlocks[ROBOTS] = { ...BLOCK }
  const own = (id, code, detectedAt) => Object.assign(s.sources[id], { status: 'suspended', block: { code, detectedAt }, reason: code })
  own('mdic', BLOCK.code, BLOCK.detectedAt); own('mapa', BLOCK.code, '2026-11-10T18:06:33.856Z'); own('antt', BLOCK.code, '2026-11-09T19:26:07.089Z')
  own('ana', BLOCK.code, '2026-11-12T10:38:22.927Z'); own('ipen', 'parser_requires_review', '2026-11-15T21:26:45.266Z')
  for (const id of RESUMES) Object.assign(s.sources[id], { checkedAt: '2026-11-16T02:09:17.055Z', lastCollectedAt: '2026-11-16T02:09:25.215Z', lastSuccessAt: '2026-11-16T02:09:25.215Z' })
  return s
}
const ready = s => Object.keys(s.sources).filter(id => s.sources[id].status === 'ready').sort()

test('solta só a trava comum: nenhuma fonte muda e só as quatro revisadas podem coletar', () => {
  const before = locked(), after = planSourceRelease(before, GRANT, NOW)
  assert.deepEqual(after.sharedBlocks, { [SITE]: null, [ROBOTS]: null })
  assert.deepEqual(after.sources, before.sources)
  assert.deepEqual(ready(after), [...RESUMES].sort())
  for (const id of ['anatel', 'mec', 'ibge', 'anvisa', 'mdic', 'mapa', 'antt', 'ana', 'ipen', 'bcb']) assert.equal(after.sources[id].status, 'suspended', id)
  validateTransition(before, after, prod)
  validateState(after, prod)
})

test('recusa outra trava, recusa do site, lista de fontes diferente, rodada em voo e repetição', () => {
  const later = locked(); later.sharedBlocks[ROBOTS].detectedAt = '2026-11-16T03:14:30.000Z'
  assert.throws(() => planSourceRelease(later, GRANT, NOW), /shared_block_changed/)
  const denied = locked(); denied.sharedBlocks[SITE] = { code: 'access_challenge', detectedAt: BLOCK.detectedAt }
  assert.throws(() => planSourceRelease(denied, GRANT, NOW), /source_release_shared_block$/)
  const extra = locked(); Object.assign(extra.sources.mdic, { status: 'ready', block: null })
  assert.throws(() => planSourceRelease(extra, GRANT, NOW), /resumes_changed/)
  const fewer = locked(); Object.assign(fewer.sources.ans, { status: 'suspended', block: { ...BLOCK } })
  assert.throws(() => planSourceRelease(fewer, GRANT, NOW), /resumes_changed/)
  const busy = locked(); busy.run = { id: 'r-1', status: 'in_flight', startedAt: BLOCK.detectedAt, requests: 0, sourceIds: ['anp'] }
  assert.throws(() => planSourceRelease(busy, GRANT, NOW), /inflight/)
  assert.throws(() => planSourceRelease(locked(), GRANT, Date.parse(GRANT.reviewedAt) - 3600_000), /time_regression/)
  const after = planSourceRelease(locked(), GRANT, NOW)
  assert.throws(() => planSourceRelease(after, GRANT, NOW + 1000), /already_applied/)
})

test('trava por recusa, por desafio ou do site inteiro nunca entra numa concessão', () => {
  const variant = change => { const g = structuredClone(GRANT); change(g); return validSourceRelease(g, [g]) }
  assert.equal(variant(() => {}), true)
  for (const code of ['http_403', 'access_challenge', 'robots_requires_review']) assert.equal(variant(g => { g.shared.block.code = code }), false, code)
  assert.equal(variant(g => { g.shared.scope = SITE }), false)
  assert.equal(variant(g => { g.resumes = [] }), false)
  assert.equal(variant(g => { g.reviewedAt = '2026-11-15T00:00:00.000Z' }), false, 'revisão anterior à trava')
  assert.equal(variant(g => { g.sources = [] }), false)
  const altered = structuredClone(GRANT); altered.resumes.push('mdic')
  assert.throws(() => planSourceRelease(locked(), altered, NOW), /not_approved/)
})

test('transição comum continua sem poder tirar a trava comum nem aproveitar a liberação para mudar outra coisa', () => {
  const before = locked(), plain = structuredClone(before)
  plain.revision++; plain.updatedAt = new Date(NOW).toISOString(); plain.sharedBlocks[ROBOTS] = null
  assert.throws(() => validateTransition(before, plain, prod), /shared_block_cannot_be_cleared/)
  const smuggled = planSourceRelease(before, GRANT, NOW)
  Object.assign(smuggled.sources.mdic, { status: 'ready', block: null })
  assert.throws(() => validateTransition(before, smuggled, prod), /unrelated_change/)
})

test('plano só lê e mostra a trava e as quatro fontes; aplicar grava uma vez', async () => {
  let state = locked(), token = 'a'.repeat(40), writes = 0
  const service = { store: { read: async () => ({ state: structuredClone(state), token, confirmed: true, ref: STATE_REF }) },
    applySourceRelease: async (t, review, now) => { writes++; state = planSourceRelease(state, review, now); token = 'b'.repeat(40); return { state, token, confirmed: true, ref: STATE_REF } } }
  const grants = APPROVED_SOURCE_RELEASES.filter(grant => Date.parse(grant.reviewedAt) <= NOW)
  const plan = await runSourceRelease({ mode: 'plan', service, grants, clock: () => NOW })
  assert.deepEqual([plan.applied, plan.sharedScope, plan.sources, writes], [false, ROBOTS, RESUMES, 0])
  assert.equal((await runSourceRelease({ mode: 'apply', service, grants, clock: () => NOW })).applied, true)
  assert.equal(writes, 1)
})

function simulate(state, fixtures) {
  let now = NOW + 60_000, saved = structuredClone(state), n = 0
  const store = { ref: STATE_REF, read: async () => ({ state: structuredClone(saved), token: `t-${n}`, confirmed: true, ref: STATE_REF }),
    compareAndSwap: async (token, next) => { assert.equal(token, `t-${n}`); validateTransition(saved, next); saved = structuredClone(next); n++; return { state: structuredClone(saved), token: `t-${n}`, confirmed: true, ref: STATE_REF } } }
  const transport = createFixtureTransport(fixtures), publisher = createFixturePublisher()
  const run = () => runSectorNewsSimulation({ mode: 'simulation', store, transport, publisher, previousFeed: makeSectorNewsFile({ now }), sourceIds: ['mdic', ...RESUMES], runId: `r-${n}`, clock: () => now, sleep: async ms => { now += ms } })
  return { run, transport, get state() { return saved } }
}

test('sem a liberação nada é acessado; com ela, a primeira leitura é o robots.txt e uma nova dúvida trava de novo', async () => {
  const still = simulate(locked('simulation-only'), {})
  assert.equal((await still.run()).status, 'suspended'); assert.equal(still.transport.calls.length, 0)

  const again = simulate(planSourceRelease(locked('simulation-only'), GRANT, NOW), { [ROBOTS]: { error: 'network_reset' } })
  await again.run()
  assert.deepEqual(again.transport.calls, [ROBOTS], 'uma leitura só, sem insistir')
  assert.equal(again.state.sharedBlocks[ROBOTS].code, 'operation_outcome_uncertain')
  assert.notEqual(again.state.sharedBlocks[ROBOTS].detectedAt, BLOCK.detectedAt)
  assert.throws(() => planSourceRelease(again.state, GRANT, NOW + 3600_000), /already_applied/)
  assert.equal((await again.run()).status, 'suspended'); assert.equal(again.transport.calls.length, 1)

  const refused = simulate(planSourceRelease(locked('simulation-only'), GRANT, NOW), { [ROBOTS]: { status: 403, body: '' } })
  await refused.run()
  assert.ok(refused.state.sharedBlocks[SITE], 'recusa do site trava o site inteiro')
})

test('com o gov.br respondendo, coleta só as quatro fontes', async () => {
  const fixtures = { [ROBOTS]: { status: 200, body: 'User-agent: *\nDisallow: /mre/' } }
  const titles = { anp: 'Produção de petróleo e gás natural cresce em novembro', anm: 'ANM publica regra para mineração de minério de ferro', cvm: 'CVM publica norma sobre fundos de investimento em direitos creditórios', ans: 'ANS amplia cobertura obrigatória dos planos de saúde para cirurgias em hospitais' }
  for (const id of RESUMES) {
    const source = SECTOR_NEWS_SOURCES.find(s => s.id === id), link = `${source.articlePrefix}2026/dezembro/orgao-publica-nova-regra-para-o-setor`
    fixtures[source.url] = { status: 200, body: `${CC_BY_ND_3}<a href="${link}">${titles[id]}</a>` }
    fixtures[link] = { status: 200, body: `<h1>${titles[id]}</h1><meta property="article:published_time" content="${GRANT.reviewedAt}">${CC_BY_ND_3}` }
  }
  const x = simulate(planSourceRelease(locked('simulation-only'), GRANT, NOW), fixtures), result = await x.run()
  assert.deepEqual(result.failures, []); assert.deepEqual(result.skipped, ['mdic'])
  for (const id of RESUMES) assert.ok(Date.parse(x.state.sources[id].lastSuccessAt) > NOW, id)
  assert.equal(x.state.sources.mdic.block.detectedAt, BLOCK.detectedAt)
  assert.ok(x.transport.calls.every(url => !/mdic/.test(url)))
})

test('a tela deixa de marcar a fonte como suspensa só depois de uma coleta confirmada após a revisão', () => {
  const feed = { sourceStates: Object.fromEntries(['anp', 'mdic', 'anatel'].map(id => [id, { accessSuspended: true, status: 'failed', checkedAt: '2026-11-16T02:07:40.478Z' }])), topics: {} }
  const released = planSourceRelease(locked(), GRANT, NOW)
  assert.equal(previousFeedAfterParserCollection(feed, released).sourceStates.anp.accessSuspended, true, 'antes da coleta')
  const at = new Date(NOW + 60_000).toISOString(), collected = structuredClone(released)
  collected.updatedAt = at; Object.assign(collected.sources.anp, { checkedAt: at, lastCollectedAt: at, lastSuccessAt: at })
  const cleaned = previousFeedAfterParserCollection(feed, collected)
  assert.equal(cleaned.sourceStates.anp.accessSuspended, false)
  assert.equal(mergeSectorSourceStates(cleaned.sourceStates, { anp: { accessSuspended: false, status: 'partial', checkedAt: at } }).anp.accessSuspended, false)
  for (const id of ['mdic', 'anatel']) assert.equal(cleaned.sourceStates[id].accessSuspended, true, id)
  const relocked = structuredClone(collected); relocked.sharedBlocks[ROBOTS] = { code: 'operation_outcome_uncertain', detectedAt: at }
  assert.equal(previousFeedAfterParserCollection(feed, relocked).sourceStates.anp.accessSuspended, true, 'travou de novo')
  assert.equal(digest(feed.sourceStates.anp), digest({ accessSuspended: true, status: 'failed', checkedAt: '2026-11-16T02:07:40.478Z' }), 'entrada intacta')
})

test('marca de suspensão só sai com sucesso estritamente posterior à revisão', () => {
  const reviewedAt = Date.parse(GRANT.reviewedAt)
  const feed = { sourceStates: { anp: { accessSuspended: true, status: 'failed', checkedAt: '2026-11-16T02:07:40.478Z' } }, topics: {} }
  const released = planSourceRelease(locked(), GRANT, reviewedAt + 1000)
  for (const [offset, suspended] of [[-1, true], [0, true], [1, false]]) {
    const state = structuredClone(released), at = new Date(reviewedAt + offset).toISOString()
    state.updatedAt = new Date(reviewedAt + 1000).toISOString()
    Object.assign(state.sources.anp, { checkedAt: new Date(reviewedAt + 1000).toISOString(), lastCollectedAt: at, lastSuccessAt: at })
    assert.equal(previousFeedAfterParserCollection(feed, state).sourceStates.anp.accessSuspended, suspended, `${offset} ms`)
  }
})
