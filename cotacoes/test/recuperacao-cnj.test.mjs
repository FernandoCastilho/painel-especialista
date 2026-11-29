import test from 'node:test'
import assert from 'node:assert/strict'
import { CNJ_TRIBUNAL, cnjMonths, cnjMonthOf, validateCnj, cnjSummary, cnjRanking, cnjChange, cnjAvailableUfs } from '../src/recuperacaoCnj.js'
import { buildQuery, tally, collectionOrder, trimState, REFRESH_MS } from '../scripts/recuperacao-cnj-lib.mjs'

test('janela usa só meses fechados, no horário de Brasília', () => {
  const m = cnjMonths(Date.parse('2026-11-29T14:00:00Z'))
  assert.equal(m.length, 24); assert.equal(m[0], '2024-11'); assert.equal(m.at(-1), '2026-10')
  assert.equal(cnjMonths(Date.parse('2026-12-01T02:00:00Z')).at(-1), '2026-10') // ainda 30/11 em Brasília
  assert.equal(cnjMonths(Date.parse('2027-01-01T04:00:00Z')).at(-1), '2026-12')
})

test('data de ajuizamento compacta ou ISO vira mês; lixo vira null', () => {
  assert.equal(cnjMonthOf('20160122190924'), '2016-01')
  assert.equal(cnjMonthOf('2025-03-04T10:00:00.000Z'), '2025-03')
  for (const v of ['2025-13-01', 'abc', null, 20250101]) assert.equal(cnjMonthOf(v), null)
})

test('consulta pede só os campos necessários e cobre as duas formas de data', () => {
  const q = buildQuery(['2024-11', '2024-12', '2025-01'], [123])
  assert.deepEqual(q.query.bool.filter[0], { terms: { 'classe.codigo': [129, 108] } })
  const [iso, compact] = q.query.bool.filter[1].bool.should.map(s => s.range.dataAjuizamento)
  assert.deepEqual(iso, { gte: '2024-11-01', lt: '2025-02-01' })
  assert.deepEqual(compact, { gte: 20241101000000, lt: 20250201000000 })
  assert.ok(!q._source.includes('movimentos')); assert.deepEqual(q.search_after, [123])
  assert.equal(buildQuery(['2024-12'], null, { withRange: false }).query.bool.filter.length, 1)
  assert.equal(CNJ_TRIBUNAL.DF, 'tjdft'); assert.equal(CNJ_TRIBUNAL.SP, 'tjsp')
})

test('contagem: processo único de 1º grau, dentro da janela, sem superendividamento', () => {
  const doc = (n, data, codigo = 129, extra = {}) => ({ _source: { numeroProcesso: n, dataAjuizamento: data, classe: { codigo }, grau: 'G1', orgaoJulgador: { nome: 'CURITIBA - 1ª VARA', codigoMunicipioIBGE: 4106902 }, ...extra } })
  const r = tally([
    doc('1', '20250115100000'), doc('1', '20250115100000'), doc('2', '2025-02-01T00:00:00Z'),
    doc('3', '20250120000000', 108), doc('4', '20240101000000'), doc('5', '20250110000000', 129, { grau: 'G2' }),
    doc('6', '20250112000000', 129, { assuntos: [{ codigo: 15048 }] }), doc('7', '20250112000000', 999),
  ], ['2025-01', '2025-02'])
  assert.deepEqual(r.rj, { '2025-01': 1, '2025-02': 1 }); assert.deepEqual(r.falencia, { '2025-01': 1, '2025-02': 0 })
  assert.equal(r.excluded, 1)
  assert.deepEqual(r.varas, [{ name: 'CURITIBA - 1ª VARA', ibge: 4106902, count: 2 }])
})

test('rodízio: SP, MG e PR primeiro; estado recente e completo não é relido', () => {
  const months = ['2025-01'], now = Date.parse('2026-11-29T12:00:00Z')
  const fresh = { checkedAt: new Date(now - 3600000).toISOString(), stale: false, rj: { '2025-01': 1 }, falencia: { '2025-01': 0 } }
  const old = { ...fresh, checkedAt: new Date(now - REFRESH_MS).toISOString() }
  assert.deepEqual(collectionOrder(['AC', 'BA', 'MG', 'SP', 'RJ'], { AC: fresh, BA: old, MG: fresh, RJ: { ...fresh, stale: true } }, months, now), ['SP', 'BA', 'RJ'])
  assert.deepEqual(collectionOrder(['AC'], { AC: fresh }, ['2025-01', '2025-02'], now), ['AC'])
  assert.deepEqual(trimState({ ...fresh, rj: { '2024-12': 3, '2025-01': 1 } }, months).rj, { '2025-01': 1 })
})

const months = cnjMonths(Date.parse('2026-11-29T14:00:00Z'))
const series = v => Object.fromEntries(months.map((m, i) => [m, typeof v === 'function' ? v(i) : v]))
const sample = () => ({
  schemaVersion: 1, generatedAt: '2026-11-29T14:00:00.000Z', months,
  states: { SP: { checkedAt: '2026-11-29T13:00:00Z', stale: false, rj: series(i => i < 12 ? 10 : 12), falencia: series(2) },
    MG: { checkedAt: '2026-11-29T13:00:00Z', stale: false, rj: series(5), falencia: series(1) } },
  varas: { SP: [{ name: '1ª Vara de Falências', city: 'São Paulo', count: 40 }] },
})

test('validação recusa base malformada', () => {
  assert.ok(validateCnj(sample()))
  assert.throws(() => validateCnj({ ...sample(), months: months.slice(1) }))
  assert.throws(() => validateCnj({ ...sample(), states: { XX: sample().states.SP } }))
  assert.throws(() => validateCnj({ ...sample(), states: { SP: { ...sample().states.SP, rj: { [months[0]]: -1 } } } }))
  assert.throws(() => validateCnj({ ...sample(), varas: { SP: [{ name: '', city: null, count: 1 }] } }))
})

test('resumo soma estados, compara 12 meses e o mesmo mês do ano anterior; total incompleto vira null', () => {
  const data = sample()
  const s = cnjSummary(data, 'rj', ['SP', 'MG'])
  assert.equal(s.last, 17); assert.equal(s.sameLastYear, 15); assert.equal(s.last12, 204); assert.equal(s.prev12, 180)
  assert.equal(cnjChange(s.last12, s.prev12), (204 - 180) / 180)
  assert.equal(cnjSummary(data, 'rj', ['SP', 'PR']).last12, null)
  assert.equal(cnjChange(5, 0), null)
  const rank = cnjRanking(data, 'rj', months.slice(-1))
  assert.deepEqual(rank.rows, [{ uf: 'SP', count: 12 }, { uf: 'MG', count: 5 }]); assert.equal(rank.missing.length, 25)
  assert.deepEqual(cnjAvailableUfs(data), ['MG', 'SP'])
})
