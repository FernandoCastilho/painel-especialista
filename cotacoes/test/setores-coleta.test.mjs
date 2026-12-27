import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { atualizarSerie, coletarSetores, juntarBases, lerSerie, periodoIso, recortar, SERIES } from '../scripts/setores-lib.mjs'

const cab = { V: 'Valor', D3C: 'Mês (Código)', D4C: 'Atividade (Código)' }
const l = (p, V, D4C = 'a') => ({ D3C: p, V, D4C })
const spec = { tipo: 'mes', desde: '2024-01', chave: 'D4C', consulta: 'ultimo', serie: 'tudo' }
const agora = Date.parse('2027-01-07T13:00:00Z')
const base = { ultimo: '2026-10', valores: { a: { '2026-10': 1 } }, visto: {}, lidoEm: '2027-01-06T12:00:00Z', conferidoEm: '2027-01-06T20:00:00Z', erro: null }

test('período do SIDRA vira ano, mês ou trimestre, e formato estranho é recusado', () => {
  assert.equal(periodoIso('202610', 'mes'), '2026-10')
  assert.equal(periodoIso('202603', 'tri'), '2026-T3')
  assert.equal(periodoIso('2025', 'ano'), '2025')
  for (const [c, t] of [['202613', 'mes'], ['202605', 'tri'], ['202601', 'ano']]) assert.throws(() => periodoIso(c, t))
})
test('ausência é omitida e nunca vira zero; valor estranho, cabeçalho trocado e repetição param a leitura', () => {
  assert.deepEqual(lerSerie([cab, l('202609', '-0.4'), l('202610', '...'), l('202608', '-')], spec), { ultimo: '2026-09', valores: { a: { '2026-09': -0.4 } } })
  assert.throws(() => lerSerie([cab, l('202609', '1,5')], spec), /valor inesperado/)
  assert.throws(() => lerSerie([{ ...cab, D3C: 'Variável (Código)' }, l('202609', '1')], spec), /formato/)
  assert.throws(() => lerSerie([cab, l('202609', '1'), l('202609', '1')], spec), /repetido/)
  assert.throws(() => lerSerie([cab], spec), /nenhum valor/)
})
test('recorte por dezembro guarda os dezembros e o último mês', () => {
  const r = recortar({ ultimo: '2026-10', valores: { a: { '2023-12': 1, '2024-12': 2, '2025-11': 3, '2025-12': 4, '2026-10': 5 } } }, { ...spec, dezembro: true })
  assert.deepEqual(Object.keys(r.valores.a), ['2024-12', '2025-12', '2026-10'])
})
test('sem período novo, só confere; com período novo, relê a base inteira e guarda o dia em que viu', async () => {
  const pedidos = []
  const fonte = (ultimo, tudo) => async (u) => { pedidos.push(u); return u === 'ultimo' ? ultimo : tudo }
  const igual = await atualizarSerie(spec, base, fonte([cab, l('202610', '1')]), agora)
  assert.deepEqual(pedidos, ['ultimo'])
  assert.equal(igual.valores, base.valores)
  const novo = await atualizarSerie(spec, base, fonte([cab, l('202611', '7')], [cab, l('202610', '0.9'), l('202611', '7')]), agora)
  assert.deepEqual(novo.valores.a, { '2026-10': 0.9, '2026-11': 7 }, 'a correção do mês antigo também entra')
  assert.deepEqual(novo.visto, { '2026-11': '2027-01-07' })
})
test('conferência recente não consulta de novo; base com mais de 7 dias é relida', async () => {
  const recente = { ...base, conferidoEm: '2027-01-07T10:00:00Z' }
  assert.equal(await atualizarSerie(spec, recente, () => assert.fail('não consultar'), agora), recente)
  let tudo = 0
  await atualizarSerie(spec, { ...base, lidoEm: '2026-12-30T12:00:00Z' }, async (u) => { if (u === 'tudo') tudo++; return [cab, l('202610', '1')] }, agora)
  assert.equal(tudo, 1)
})
test('falha, período que volta atrás e série que some preservam o último valor e registram o erro', async () => {
  for (const f of [async () => { throw new Error('HTTP 503') }, async () => [cab, l('202609', '1')], async (u) => u === 'ultimo' ? [cab, l('202611', '1')] : [cab, l('202611', '1', 'b')], async () => [cab, l('202611', '1')]]) {
    const r = await atualizarSerie(spec, base, f, agora)
    assert.deepEqual(r.valores, base.valores)
    assert.equal(r.conferidoEm, base.conferidoEm)
    assert.ok(r.erro)
  }
  assert.equal(await atualizarSerie(spec, null, async () => { throw new Error('x') }, agora), null)
})
test('uma fonte fora do ar não derruba as outras, e a hora do arquivo mostra o atraso', async () => {
  const r = await coletarSetores({ anterior: { series: { x: base, y: base } }, agora, series: { x: { ...spec, consulta: 'cai' }, y: spec }, getJson: async (u) => { if (u === 'cai') throw new Error('fora'); return [cab, l('202610', '1')] } })
  assert.ok(r.series.x.erro)
  assert.equal(r.series.y.erro, null)
  assert.equal(r.generatedAt, Date.parse(base.conferidoEm))
})
test('data marcada pela fonte vale mais que o dia em que o Painel viu o número', async () => {
  const r = await atualizarSerie(spec, base, async () => [cab, l('202610', '1'), l('202611', '7')], Date.parse('2027-01-20T13:00:00Z'), [['2027-01-07', '2026-11']])
  assert.deepEqual(r.visto, { '2026-11': '2027-01-07' })
  const dois = await atualizarSerie(spec, base, async () => [cab, l('202610', '1'), l('202611', '7'), l('202612', '8')], Date.parse('2027-02-20T13:00:00Z'), [['2027-01-07', '2026-11'], ['2027-02-03', '2026-12']])
  assert.deepEqual(dois.visto, { '2026-11': '2027-01-07', '2026-12': '2027-02-03' }, 'período superado entre duas leituras também ganha data')
})
test('entre a base do código e a que está no ar, vale a mais nova de cada série; empate fica com a que está no ar', () => {
  const s = (conferidoEm, de) => ({ conferidoEm, de })
  const r = juntarBases({ series: { a: s('2', 'ar'), b: s('1', 'ar'), c: s('1', 'ar') } }, { series: { a: s('1', 'cod'), b: s('2', 'cod'), c: s('1', 'cod'), d: s('1', 'cod') } })
  assert.deepEqual(Object.fromEntries(Object.entries(r.series).map(([k, v]) => [k, v.de])), { a: 'ar', b: 'cod', c: 'ar', d: 'cod' })
  assert.deepEqual(juntarBases(null, null), { series: {} })
})
test('passou do prazo da rodada: para de consultar e mantém o que havia', async () => {
  const r = await coletarSetores({ anterior: { series: { x: base } }, agora, series: { x: spec }, prazo: 0, getJson: () => assert.fail('não consultar') })
  assert.equal(r.series.x, base)
})
// Lê a cópia fixa: na publicação, public/setores.json é o arquivo do site, que pode ter uma série a mais ou a menos que o código.
test('a base de estreia cobre todas as séries e as categorias que os gráficos usam', () => {
  const ler = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'))
  const semente = ler('test/fixtures/setores-2712.json'), registro = ler('src/idadeSetores.json')
  assert.deepEqual(Object.keys(semente.series).sort(), Object.keys(SERIES).sort())
  assert.deepEqual(Object.keys(registro.series).sort(), Object.keys(SERIES).sort())
  for (const i of Object.values(registro.estudos).flat()) {
    if (i.vivo) assert.ok(semente.series[i.vivo.serie].valores[i.vivo.cat], i.oQue)
    if (i.serie) assert.ok(SERIES[i.serie], i.oQue)
  }
})
