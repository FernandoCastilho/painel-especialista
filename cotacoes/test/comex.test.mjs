import test from 'node:test'
import assert from 'node:assert/strict'
import { COMEX_API, buildComex, collectComex, detailQuery, isComexFile, parseComexRows, selectProducts, staleComex, totalsQuery } from '../scripts/comex-lib.mjs'
import { comexUrl, filtrarProdutos, fmtMilhoes, fmtPct, fmtUsdKg, fretePctFob, fretePorKg, linhasComex, periodoTexto, validarComex } from '../src/comexStat.js'
import { CEN_VIEWS } from '../src/cenariosViews.js'

// Dados fictícios no formato das respostas reais do Comex Stat (ver test/fixtures/pulp-comex): códigos e métricas em texto.
const ok = (list) => ({ data: { list }, success: true, message: null, processo_info: null, language: 'pt' })
const publication = (updated = '2026-11-06', monthNumber = '10') => ({ data: { updated, year: '2026', monthNumber }, success: true, message: null, processo_info: null, language: 'pt' })
const sh = (i) => String(1000 + i).padStart(4, '0')
const row = (code, fob, kg, frete, extra = {}) => ({ headingCode: code, heading: `Produto fictício ${code}`, metricFOB: String(fob), metricKG: kg == null ? kg : String(kg), ...(frete === undefined ? {} : { metricFreight: frete == null ? frete : String(frete) }), ...extra })
const NOW = new Date('2026-12-12T12:00:00Z')

// 120 produtos importados (FOB decrescente) e 5 exportados; cada produto tem 3 portos e 12 países que somam o total.
function cenario({ quebrar, faltar } = {}) {
  const imp = Array.from({ length: 120 }, (_, i) => ({ code: sh(i), fob: 12000 * (130 - i), kg: 1200 * (130 - i), frete: 1200 * (130 - i) }))
  const exp = [{ code: '9001', fob: 5e9, kg: 4e9 }, { code: sh(0), fob: 1200, kg: 100 }, { code: '9002', fob: 4e9, kg: 3e9 }, { code: '9003', fob: 3e9, kg: 2e9 }, { code: '9004', fob: 2e9, kg: 1e9 }]
  const split = (t, n, nome, comFrete) => Array.from({ length: n }, (_, k) => row(t.code, t.fob / n, t.kg / n, comFrete ? t.frete / n : undefined, { [nome.dim]: `${nome.label} ${k + 1}` }))
  const urfImp = imp.flatMap((t) => split(t, 3, { dim: 'urf', label: 'Porto fictício' }, true))
  const paisImp = imp.flatMap((t) => split(t, 12, { dim: 'country', label: 'País fictício' }, true))
  if (quebrar) paisImp.pop()
  // Registros sem porto identificado: a soma por porto fica um pouco abaixo do total (como na coleta real de dez/2026).
  if (faltar) { const r = urfImp[0], t = imp[0]; r.metricFOB = String(Math.round(Number(r.metricFOB) - t.fob * faltar)); r.metricKG = String(Math.round(Number(r.metricKG) - t.kg * faltar)) }
  return {
    responses: [
      publication(),
      ok(imp.map((t) => row(t.code, t.fob, t.kg, t.frete))),
      ok(exp.map((t) => row(t.code, t.fob, t.kg))),
      ok(urfImp), ok(paisImp),
      ok(exp.flatMap((t) => split(t, 2, { dim: 'urf', label: 'Porto fictício' }, false))),
      ok(exp.flatMap((t) => split(t, 4, { dim: 'country', label: 'País fictício' }, false))),
    ],
  }
}
const fakeGet = (responses) => { const calls = []; return { calls, get: async (url, body) => { calls.push({ url, body }); return responses[calls.length - 1] } } }

test('Comex: consultas do ano corrente; frete só na importação; detalhe por URF e país sem filtro de produto', () => {
  const period = { from: '2026-01', to: '2026-10' }
  assert.deepEqual(totalsQuery('import', period).metrics, ['metricFOB', 'metricKG', 'metricFreight'])
  assert.deepEqual(totalsQuery('export', period).metrics, ['metricFOB', 'metricKG'])
  assert.deepEqual(detailQuery('import', period, 'urf').details, ['heading', 'urf'])
  assert.deepEqual(detailQuery('export', period, 'country').filters, [])
  assert.throws(() => detailQuery('import', period, 'state'), /não previsto/)
})

test('Comex: lê métricas em texto e deixa ausente como null, nunca zero', () => {
  const rows = parseComexRows(ok([row('0201', 1000, null, undefined, { urf: 'Porto fictício' }), row('8703', 50, '', null, { urf: 'Aduana fictícia' })]), 'urf')
  assert.deepEqual(rows[0], { sh4: '0201', nome: 'Produto fictício 0201', local: 'Porto fictício', fob: 1000, kg: null, frete: null })
  assert.equal(rows[1].kg, null); assert.equal(rows[1].frete, null)
  assert.equal(parseComexRows(ok([row('0201', 0, 0, 0)]))[0].frete, 0) // zero publicado pela fonte continua zero
})

test('Comex: recusa resposta sem sucesso, código ou nome inválido, local ausente, duplicidade e número inválido', () => {
  assert.throws(() => parseComexRows({ success: false }), /sem lista/)
  assert.equal(parseComexRows(ok([row('201', 1, 1)]))[0].sh4, '0201') // capítulos 01 a 09 sem o zero à esquerda
  assert.throws(() => parseComexRows(ok([row('20', 1, 1)])), /SH4 inválido/)
  assert.throws(() => parseComexRows(ok([{ ...row('0201', 1, 1), heading: ' ' }])), /sem nome/)
  assert.throws(() => parseComexRows(ok([row('0201', 1, 1)]), 'country'), /sem country/)
  assert.throws(() => parseComexRows(ok([row('0201', 1, 1, 1, { urf: 'A' }), row('0201', 2, 2, 2, { urf: 'A' })]), 'urf'), /duplicado/)
  assert.throws(() => parseComexRows(ok([row('0201', '-3', 1)])), /FOB inválido/)
  assert.throws(() => parseComexRows(ok([row('0201', '1.5', 1)])), /FOB inválido/)
  assert.throws(() => parseComexRows(ok([{ ...row('0201', 1, 1), metricFOB: null }])), /sem valor FOB/)
})

test('Comex: produtos = maiores na importação + maiores na exportação que faltam', () => {
  const t = (code, fob) => ({ sh4: code, fob })
  assert.deepEqual(selectProducts([t('0001', 5), t('0002', 9), t('0003', 1)], [t('0003', 1), t('0009', 8), t('0002', 7)], { imports: 2, exports: 2 }), ['0002', '0001', '0009'])
})

test('Comex: coleta completa, recorte de 10 locais, exportação sem frete e produto só exportado', async () => {
  const { responses } = cenario()
  const { calls, get } = fakeGet(responses)
  const { file, changed } = await collectComex(get, null, NOW)
  assert.equal(changed, true)
  assert.equal(calls.length, 7)
  assert.equal(calls[0].url, `${COMEX_API}/general/dates/updated`); assert.equal(calls[0].body, undefined)
  assert.deepEqual(calls[1].body.period, { from: '2026-01', to: '2026-10' })
  assert.ok(isComexFile(file))
  assert.deepEqual(file.period, { from: '2026-01', to: '2026-10' }); assert.equal(file.releaseDate, '2026-11-06')
  assert.equal(file.source.name, 'Comex Stat (MDIC)')
  assert.equal(file.produtos.length, 124) // 120 importados + 4 só exportados
  const top = file.produtos[0]
  assert.equal(top.sh4, '1000'); assert.equal(top.imp.fob, 12000 * 130); assert.equal(top.imp.frete, 1200 * 130)
  assert.equal(top.imp.urf.length, 3); assert.equal(top.imp.pais.length, 10)
  assert.equal(top.imp.pais[0].length, 4); assert.equal(top.exp.urf[0].length, 3) // exportação: [local, FOB, kg], sem frete
  assert.ok(file.nomes.includes(file.nomes[top.imp.urf[0][0]]))
  const soExport = file.produtos.find((p) => p.sh4 === '9001')
  assert.equal(soExport.imp, null); assert.equal(soExport.exp.fob, 5e9)
  assert.equal(file.produtos.find((p) => p.sh4 === '1050').exp, null)
})

test('Comex: detalhamento que não soma o total do produto é recusado (resposta parcial)', async () => {
  const { get } = fakeGet(cenario({ quebrar: true }).responses)
  await assert.rejects(collectComex(get, null, NOW), /não confere com o total/)
})

test('Comex: soma por porto até 1% abaixo do total é aceita; acima de 1% é recusada', async () => {
  const pequena = fakeGet(cenario({ faltar: 0.0002 }).responses)
  const { file, changed } = await collectComex(pequena.get, null, NOW)
  assert.equal(changed, true); assert.ok(isComexFile(file))
  const grande = fakeGet(cenario({ faltar: 0.02 }).responses)
  await assert.rejects(collectComex(grande.get, null, NOW), /não confere com o total/)
})

test('Comex: importação sem nenhum frete é recusada (métrica com outro nome não vira tela vazia)', async () => {
  const { responses } = cenario()
  responses[1] = ok(responses[1].data.list.map((r) => ({ ...r, metricFreight: undefined })))
  await assert.rejects(collectComex(fakeGet(responses).get, null, NOW), /importação sem frete/)
})

test('Comex: sem mês novo, mantém a base e não faz as consultas pesadas; competência anterior é recusada', async () => {
  const { file } = await collectComex(fakeGet(cenario().responses).get, null, NOW)
  const same = fakeGet([publication()])
  const again = await collectComex(same.get, file, NOW)
  assert.equal(again.changed, false); assert.equal(again.file, file); assert.equal(same.calls.length, 1)
  await assert.rejects(collectComex(fakeGet([publication('2026-10-06', '09')]).get, file, NOW), /anterior à já publicada/)
  // base marcada como não confirmada é refeita mesmo sem mês novo
  const retry = fakeGet(cenario().responses)
  assert.equal((await collectComex(retry.get, staleComex(file, 'HTTP 503', NOW), NOW)).changed, true)
})

test('Comex: falha preserva a base anterior com aviso e data da conferência', () => {
  const prev = { schemaVersion: 1, period: { from: '2026-01', to: '2026-09' }, produtos: [{}], nomes: [], stale: false, error: null, checkedAt: 'x' }
  const s = staleComex(prev, 'HTTP 429', NOW)
  assert.equal(s.stale, true); assert.equal(s.error, 'HTTP 429'); assert.equal(s.checkedAt, NOW.toISOString()); assert.equal(s.period.to, '2026-09')
})

test('Comex: poucos produtos na importação não publica', () => {
  assert.throws(() => buildComex({ publication: { period: '2026-10', releaseDate: '2026-11-06' }, importTotals: [], exportTotals: [], details: {} }, NOW), /cobertura não confirmada/)
})

test('Comex: arquivo no tamanho máximo do recorte fica abaixo de 1,5 MB', () => {
  const imp = Array.from({ length: 1200 }, (_, i) => ({ sh4: String(i).padStart(4, '0'), nome: `Nome longo de produto fictício do sistema harmonizado número ${i}, exceto os demais`, local: null, fob: 40 * (1e7 - i), kg: 40 * 1e6, frete: 40 * 1e5 }))
  const det = (dim, n, comFrete) => imp.flatMap((t) => Array.from({ length: n }, (_, k) => ({ ...t, local: `${dim === 'urf' ? 'ALF - Porto fictício de nome comprido' : 'República fictícia'} ${k}`, fob: t.fob / n, kg: t.kg / n, frete: comFrete ? t.frete / n : null })))
  const file = buildComex({ publication: { period: '2026-10', releaseDate: '2026-11-06' }, importTotals: imp, exportTotals: imp.map((t) => ({ ...t, frete: null })), details: { import: { urf: det('urf', 20, true), country: det('country', 40, true) }, export: { urf: det('urf', 20, false), country: det('country', 40, false) } } }, NOW)
  assert.equal(file.produtos.length, 300)
  const bytes = Buffer.byteLength(JSON.stringify(file))
  assert.ok(bytes < 1.5e6, `${bytes} bytes`)
})

test('Comex na tela: frete por kg e % do FOB com ausente como "—", filtros digitáveis e período', () => {
  assert.equal(fretePorKg(500, 1000), 0.5); assert.equal(fretePorKg(null, 1000), null); assert.equal(fretePorKg(5, 0), null); assert.equal(fretePorKg(5, null), null)
  assert.equal(fretePctFob(50, 1000), 5); assert.equal(fretePctFob(50, 0), null); assert.equal(fretePctFob(null, 10), null)
  assert.equal(fmtPct(5), '5,00%'); assert.equal(fmtPct(null), '—'); assert.equal(fmtUsdKg(0.0425), '0,043'); assert.equal(fmtMilhoes(12345678), '12,35'); assert.equal(fmtMilhoes(null), '—')
  const produtos = [{ sh4: '0201', nome: 'Carnes de animais da espécie bovina' }, { sh4: '8703', nome: 'Automóveis de passageiros' }]
  assert.deepEqual(filtrarProdutos(produtos, 'automoveis').map((p) => p.sh4), ['8703'])
  assert.deepEqual(filtrarProdutos(produtos, '0201').map((p) => p.sh4), ['0201'])
  assert.equal(filtrarProdutos(produtos, '').length, 2)
  const produto = { imp: { urf: [[0, 1000, 200, 50], [1, 500, null, null]] }, exp: { pais: [[2, 900, 300]] } }
  const nomes = ['Porto de Santos (fictício)', 'Aeroporto (fictício)', 'País fictício']
  const [a, b] = linhasComex(produto, 'imp', 'urf', nomes)
  assert.equal(a.freteKg, 0.25); assert.equal(a.fretePct, 5); assert.equal(b.freteKg, null); assert.equal(b.fretePct, null)
  assert.deepEqual(linhasComex(produto, 'imp', 'urf', nomes, 'santos').map((l) => l.nome), ['Porto de Santos (fictício)'])
  assert.equal(linhasComex(produto, 'exp', 'pais', nomes)[0].frete, null)
  assert.deepEqual(linhasComex(produto, 'exp', 'urf', nomes), [])
  assert.equal(periodoTexto({ from: '2026-01', to: '2026-10' }), 'jan a out/2026'); assert.equal(periodoTexto({ from: '2026-01', to: '2026-01' }), 'jan/2026')
})

test('Comex na tela: endereço na branch comex-data e formato conferido', () => {
  assert.equal(comexUrl('https://raw.githubusercontent.com/dono/repo/data'), 'https://raw.githubusercontent.com/dono/repo/comex-data/comex.json')
  assert.equal(comexUrl(undefined), null)
  assert.throws(() => validarComex({ schemaVersion: 2 }), /Formato/)
  assert.throws(() => validarComex({ schemaVersion: 1, produtos: [], nomes: [], period: { from: '2026-01', to: '2026-10' } }), /Formato/)
})

test('Comércio exterior fica em Cenários logo depois de Commodities', () => {
  const ids = CEN_VIEWS.map((v) => v.id)
  assert.equal(ids[ids.indexOf('commodities') + 1], 'comercio-exterior')
  assert.equal(CEN_VIEWS.find((v) => v.id === 'comercio-exterior').label, 'Comércio exterior')
})
