// Liberação revisada de fontes suspensas por resultado incerto do próprio executor.
// Cada concessão fixa, por fonte, o bloqueio exato (código e instante). Se a fonte foi
// suspensa de novo depois da revisão, o bloqueio é outro e a concessão não vale.
// Só libera operation_outcome_uncertain e, por fonte, parser_requires_review exato revisado:
// negação do site, desafio, robots ou licença nunca entram por aqui. Trava comum só libera
// operation_outcome_uncertain. O registro da concessão fica no estado e não pode mudar depois.
const RELEASABLE = ['operation_outcome_uncertain', 'parser_requires_review']
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}$/

// 10/11/2026 (Fernando autorizou): ANTT parou em 09/11 num link com espaços que o transporte recusa antes de
// qualquer acesso (corrigido no extrator); MAPA ficou suspenso pelo encerramento da rodada github-42846100438-1.
export const APPROVED_SOURCE_RELEASES = Object.freeze([Object.freeze({
  reviewId: 'antt-mapa-uncertain-release-20261110',
  reviewedAt: '2026-11-10T19:15:00.000Z',
  sources: Object.freeze([
    Object.freeze({ id: 'antt', block: Object.freeze({ code: 'operation_outcome_uncertain', detectedAt: '2026-11-09T19:26:07.089Z' }) }),
    Object.freeze({ id: 'mapa', block: Object.freeze({ code: 'operation_outcome_uncertain', detectedAt: '2026-11-10T18:06:33.856Z' }) }),
  ]),
}),
// 30/12/2026 (Fernando autorizou publicar às 15h04, horário de Brasília; `reviewedAt` é a hora desse Sim).
// Em 16/11 a leitura do robots.txt do gov.br, na vez do MDIC, terminou sem resultado confirmado e travou todas as fontes.
// Solta só essa trava comum. MDIC e as demais fontes continuam com o próprio bloqueio.
Object.freeze({
  reviewId: 'gov-robots-shared-release-20261230',
  reviewedAt: '2026-12-30T18:04:35.000Z',
  shared: Object.freeze({ scope: 'https://www.gov.br/robots.txt', block: Object.freeze({ code: 'operation_outcome_uncertain', detectedAt: '2026-11-16T03:14:24.242Z' }) }),
  resumes: Object.freeze(['anp', 'anm', 'cvm', 'ans']),
}),
// RASCUNHO aguardando o Sim de Fernando: preencher reviewedAt com a hora exata desse Sim.
// Enquanto for null, a concessão é inválida e nada libera. Bloqueios exatos em 30/12/2026:
// CVM e ANS, lista lida e zero manchetes do tema, suspensas como parser_requires_review
// (ANS às 17h23 de Brasília, journal revisões 7748-7749; só a lista foi pedida).
Object.freeze({
  reviewId: 'cvm-parser-zero-topic-release-20261230',
  reviewedAt: null,
  sources: Object.freeze([
    Object.freeze({ id: 'cvm', block: Object.freeze({ code: 'parser_requires_review', detectedAt: '2026-12-30T19:29:15.476Z' }) }),
    Object.freeze({ id: 'ans', block: Object.freeze({ code: 'parser_requires_review', detectedAt: '2026-12-30T20:23:27.647Z' }) }),
  ]),
})])

// Trava comum: só a do robots.txt, nunca a do site inteiro (`https://www.gov.br`), que nasce de recusa ou desafio.
const RELEASABLE_SHARED_SCOPES = ['https://www.gov.br/robots.txt']
const exactBlock = block => block && Object.keys(block).sort().join('|') === 'code|detectedAt' && block.code === 'operation_outcome_uncertain' && Number.isFinite(Date.parse(block.detectedAt))
const validSharedShape = review => Object.keys(review).sort().join('|') === 'resumes|reviewId|reviewedAt|shared' &&
  review.shared && Object.keys(review.shared).sort().join('|') === 'block|scope' && RELEASABLE_SHARED_SCOPES.includes(review.shared.scope) &&
  exactBlock(review.shared.block) && Date.parse(review.reviewedAt) > Date.parse(review.shared.block.detectedAt) &&
  Array.isArray(review.resumes) && review.resumes.length > 0 && new Set(review.resumes).size === review.resumes.length && review.resumes.every(id => typeof id === 'string' && ID.test(id))

// Fontes que voltam a poder coletar por causa desta revisão.
export const releasedSourceIds = review => review.resumes || review.sources.map(s => s.id)

export function validSourceRelease(review, grants = APPROVED_SOURCE_RELEASES) {
  if (review?.shared) return Boolean(typeof review.reviewId === 'string' && ID.test(review.reviewId) && typeof review.reviewedAt === 'string' && Number.isFinite(Date.parse(review.reviewedAt)) &&
    validSharedShape(review) && grants.some(grant => same(grant, review)))
  return Boolean(review && Object.keys(review).sort().join('|') === 'reviewId|reviewedAt|sources' &&
    ID.test(review.reviewId) && typeof review.reviewedAt === 'string' && Number.isFinite(Date.parse(review.reviewedAt)) &&
    Array.isArray(review.sources) && review.sources.length > 0 &&
    new Set(review.sources.map(s => s?.id)).size === review.sources.length &&
    review.sources.every(s => s && Object.keys(s).sort().join('|') === 'block|id' && ID.test(s.id) &&
      s.block && Object.keys(s.block).sort().join('|') === 'code|detectedAt' && RELEASABLE.includes(s.block.code) && Number.isFinite(Date.parse(s.block.detectedAt))) &&
    grants.some(grant => same(grant, review)))
}

export function planSourceRelease(before, review, now, grants = APPROVED_SOURCE_RELEASES) {
  if (!validSourceRelease(review, grants)) throw Error('source_release_not_approved')
  const previous = before.sourceReleases || []
  if (previous.some(r => r.reviewId === review.reviewId)) throw Error('source_release_already_applied')
  if (before.run || ['prepared', 'in_flight'].includes(before.feed?.status)) throw Error('source_release_inflight')
  const scope = review.shared?.scope
  if (Object.entries(before.sharedBlocks).some(([key, block]) => block && key !== scope)) throw Error('source_release_shared_block')
  if (scope) {
    if (!same(before.sharedBlocks[scope], review.shared.block)) throw Error('source_release_shared_block_changed')
    // Quem volta é exatamente quem foi revisado: nenhuma fonte a mais, nenhuma a menos.
    const held = Object.entries(before.sources).filter(([, s]) => s.status === 'ready' && !s.block).map(([id]) => id)
    if (!same(held.sort(), [...review.resumes].sort())) throw Error('source_release_resumes_changed')
  } else for (const { id, block } of review.sources) {
    const s = before.sources[id]
    if (!s || s.status !== 'suspended' || s.activeRun || s.request || !same(s.block, block)) throw Error(`source_release_block_changed:${id}`)
  }
  if (!Number.isSafeInteger(now) || now < Date.parse(before.updatedAt) || now < Date.parse(review.reviewedAt)) throw Error('source_release_time_regression')
  const after = structuredClone(before)
  after.revision++; after.updatedAt = new Date(now).toISOString()
  after.sourceReleases = [...structuredClone(previous), structuredClone(review)]
  if (scope) after.sharedBlocks[scope] = null
  else for (const { id } of review.sources) {
    Object.assign(after.sources[id], { status: 'ready', block: null, reason: `Liberada pela revisão ${review.reviewId}; aguarda a primeira coleta confirmada.` })
  }
  return after
}

// Usado na validação de toda transição (inclusive ao reler o histórico).
// Devolve as fontes (ou a trava comum) liberadas nesta transição, ou [] quando não há liberação.
export function exactSourceRelease(before, after, grants = APPROVED_SOURCE_RELEASES) {
  const old = before.sourceReleases || [], next = after.sourceReleases || []
  if (next.length === old.length) {
    if (!same(old, next)) throw Error('state_invalid: source_release_immutable')
    return []
  }
  if (next.length !== old.length + 1 || !same(next.slice(0, old.length), old)) throw Error('state_invalid: source_release_immutable')
  const review = next.at(-1)
  const expected = planSourceRelease(before, review, Date.parse(after.updatedAt), grants)
  if (!same(after, expected)) throw Error('state_invalid: source_release_unrelated_change')
  return review.shared ? [review.shared.scope] : review.sources.map(s => s.id)
}
