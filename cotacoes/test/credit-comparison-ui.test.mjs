import test from 'node:test'
import { withCalcBack } from './helpers/calcBack.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { hookRenderer } from './helpers/hooks.mjs'
import * as model from '../src/creditComparison.js'
import * as modalities from '../src/creditModalities.js'
import * as finimp from '../src/finimpComparison.js'
import * as money from '../src/moneyInput.js'
import { CALCULATOR_CATALOG } from '../src/calculatorGroups.js'
import * as loan from '../src/emprestimo.js'
import * as dates from '../src/contaGarantida.js'
import * as iof from '../src/iofRules.js'
import * as aplicacao from '../src/aplicacaoPj.js'
import * as praca from '../src/pracaContrato.js'
const require = createRequire(import.meta.url)
const nodes = el => Array.isArray(el) ? el.flatMap(nodes) : el && typeof el === 'object' ? [el, ...nodes(el.props?.children)] : []
const text = el => Array.isArray(el) ? el.map(text).join('') : el && typeof el === 'object' ? text(el.props?.children) : typeof el === 'string' || typeof el === 'number' ? String(el) : ''
async function setup(t, options = {}) {
  try { globalThis.sessionStorage?.removeItem('painel-linha-mestra') } catch { /* ambiente sem armazenamento */ }
  const deps = { './ChartFullscreen.jsx': ({ children }) => children, react: React, './format.js': await import('../src/format.js'), './pracaContrato.js': praca, './CreditComparison.css': {}, './CalcPattern-comparador.css': {}, './LinhaMestra.css': {}, './Roteiro.css': {}, './centavosDaTela.js': await import('../src/centavosDaTela.js'), './ReferenciaMercado.jsx': function ReferenciaMercado() { return null }, './FluxoPagamentos.jsx': function FluxoPagamentos() { return null }, './creditEml.js': await import('../src/creditEml.js'), './emlOutlook.js': await import('../src/emlOutlook.js'), './comparadorRoteiro.js': await import('../src/comparadorRoteiro.js'), './linhaMestra.js': await import('../src/linhaMestra.js'), './creditComparison.js': model, './creditModalities.js': modalities, './finimpComparison.js': finimp, './moneyInput.js': money, './emprestimo.js': loan, './numeroBr.js': await import('../src/numeroBr.js'), './iofRules.js': iof, './contaGarantida.js': { ...dates, cgToday: () => '2026-11-10' }, './useDataFile.js': { useDataFile: () => ({ data: { cdi: [[Date.now() - 86400000, 12]] }, status: 'ready' }) }, './aplicacaoPj.js': aplicacao, './cdiFuturo.js': await import('../src/cdiFuturo.js'), './holidays.js': await import('../src/holidays.js'), './useHolidays.js': { useHolidays: () => ({ ctx: {} }) }, './useCurves.js': { useCurves: () => options.curves ? options.curves() : ({ status: 'ok', data: { br: { compare: [{ id: 'hoje', date: '2026-11-10' }], curves: { '2026-11-10': [[21, 14.9], [252, 14.2], [504, 13.6], [756, 13.5], [1260, 13.7]] } } } }) } }
  for (const file of ['ExpandIcon.jsx', 'MoneyInput.jsx', 'FinimpHelp.jsx', 'CalculatorHelp.jsx', 'LinhaMestra.jsx', 'Roteiro.jsx', 'CreditMatrix.jsx', 'CreditComparison.jsx']) {
    const { code } = await transform(await readFile(new URL('../src/' + file, import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
    const module = { exports: {} }
    runInNewContext(code, { module, exports: module.exports, require: withCalcBack(name => deps[name] ?? require(name)) })
    deps['./' + file] = module.exports
  }
  const render = hookRenderer(() => deps['./CreditComparison.jsx'].default({ onBack: () => {} }))
  t.after(() => render.close()); await render.settle()
  // Cada coluna da matriz tem um cabeçalho (ColumnHead) com a coluna, a conta dela e os botões de tirar e mudar a modalidade.
  const cards = () => nodes(render.value).filter(n => n.type?.name === 'ColumnHead')
  const card = i => cards()[i - 1]
  const button = label => nodes(render.value).find(n => n.type === 'button' && text(n).includes(label))
  const find = name => nodes(render.value).find(n => n.type?.name === name)
  const matrix = () => renderToStaticMarkup(find('ModalityMatrix'))
  return { render, cards, card, button, find, matrix,
    async change(i, values) { const c = card(i); c.props.set({ ...c.props.col, ...values }); await render.settle() },
    async count(n) {
      while (cards().length < n) { find('ModalityMatrix').props.onAdd(); await render.settle() }
      while (cards().length > n) { cards().at(-1).props.onRemove(); await render.settle() }
    } }
}
const clickCompare = async ui => { (ui.button('Comparar modalidades') ?? ui.button('Gerar cotação')).props.onClick(); await ui.render.settle() }

test('começa com Capital de Giro, BNDES e 4131 e vai de uma a cinco colunas com + Modalidade e ×', async t => {
  const ui = await setup(t)
  assert.deepEqual(ui.cards().map(c => c.props.col.modality), ['giro-pre', 'bndes', '4131'])
  assert.match(ui.matrix(), /\+ Modalidade/)
  await ui.count(5); assert.equal(ui.cards().length, 5)
  assert.equal(ui.find('ModalityMatrix').props.canAdd, false)
  assert.doesNotMatch(ui.matrix(), /\+ Modalidade/)
  await ui.count(1); assert.equal(ui.cards().length, 1)
  assert.equal(ui.card(1).props.canRemove, false)
})
test('tirar uma coluna guarda o que foi digitado e + Modalidade traz de volta', async t => {
  const ui = await setup(t)
  await ui.change(2, { bAgent: '3,10' })
  ui.card(2).props.onRemove(); await ui.render.settle()
  assert.deepEqual(ui.cards().map(c => c.props.col.modality), ['giro-pre', '4131'])
  ui.find('ModalityMatrix').props.onAdd(); await ui.render.settle()
  assert.deepEqual(ui.cards().map(c => c.props.col.modality), ['giro-pre', '4131', 'bndes'])
  assert.equal(ui.card(3).props.col.bAgent, '3,10')
})
test('cada coluna aceita qualquer modalidade e mostra os campos dela na matriz', async t => {
  const ui = await setup(t)
  for (const { id } of modalities.MODALITIES) {
    await ui.change(1, modalities.newColumn(id))
    const html = ui.matrix()
    assert.ok(renderToStaticMarkup(ui.card(1)).includes(`credit-card-${id}`), id)
    assert.ok(html.includes('Quanto custa em reais'), id)
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(x => x[1])
    assert.equal(new Set(ids).size, ids.length, id)
    for (const match of html.matchAll(/for="([^"]+)"/g)) assert.ok(ids.includes(match[1]), match[1])
  }
  await ui.change(1, modalities.newColumn('bndes'))
  const html = ui.matrix()
  for (const label of ['TFB', 'Custo financeiro', 'TAC', 'Porte da empresa', 'Spread do agente', 'Participação do BNDES', 'Garantia FGI']) assert.ok(html.includes(label), label)
  // Tela limpa (21/11/2026): "Valores iniciais são exemplos" e a descrição da modalidade ficam no "?" de cada coluna.
  assert.match(html, /aria-label="Ajuda: BNDES[^"]*"/)
  assert.doesNotMatch(html, /Valores iniciais são exemplos/)
  await ui.change(1, modalities.newColumn('finimp'))
  const f = ui.matrix()
  for (const label of ['Moeda', 'Flat', 'Câmbio', 'Igual ao topo']) assert.ok(f.includes(label), label)
  const x = ui.matrix()
  for (const label of ['Só do 4131', 'Câmbio de entrada', 'Cupom cambial', 'DI pré do prazo', 'Acréscimo do banco no NDF', 'IOF-câmbio', 'Valor em dólar']) assert.ok(x.includes(label), label)
})
test('linhas próprias aparecem só com a modalidade na comparação, na ordem das colunas', async t => {
  const ui = await setup(t)
  const titles = () => [...ui.matrix().matchAll(/<th scope="colgroup">(Só d[^<]+)<\/th>/g)].map(m => m[1])
  assert.deepEqual(titles(), ['Só do BNDES', 'Só do 4131'])
  await ui.change(2, modalities.newColumn('giro-cdi'))
  assert.deepEqual(titles(), ['Só do Capital de Giro pós-CDI', 'Só do 4131'])
  await ui.change(2, modalities.newColumn('giro-pre'))
  assert.deepEqual(titles(), ['Só do 4131'])
  // As oito linhas comuns, no padrão do Capital de Giro.
  const html = ui.matrix()
  const common = ['Indexador', 'Taxa de juros', 'Prazo', 'Carência', 'TAC e fee na liberação', 'Outros, em cada pagamento', 'IOF', 'Garantia']
  const at = common.map(label => html.indexOf(`<th scope="row">${label}`))
  assert.ok(at.every((p, k) => p > 0 && (k === 0 || p > at[k - 1])), `linhas comuns na ordem: ${at}`)
  assert.match(html, /não se aplica/)
})
test('a matriz mostra o custo final de cada coluna, ou o erro da coluna', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  assert.ok(ui.card(1).props.result.ok)
  const html = ui.matrix()
  for (const label of ['Quanto entra no caixa', 'Parcela', 'Quanto paga no total', 'Quanto custa em reais', 'CET']) assert.ok(html.includes(label), label)
  assert.match(html, /CET só da parte fixa \(regra do BC\)/); assert.match(html, /Custo com o CDI projetado/)
  assert.ok(ui.card(2).props.result.cet < ui.card(2).props.result.projectedCost)
  await ui.change(1, { rate: '' })
  assert.equal(ui.card(1).props.result.ok, false)
  assert.match(renderToStaticMarkup(ui.card(1)), /credit-card-error/)
  assert.equal(ui.card(2).props.result.ok, true)
})
test('o resultado só aparece ao comparar e some quando uma condição muda', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  assert.equal(ui.find('Results'), undefined)
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  for (const label of ['Valor líquido recebido', 'CET estimado · parte fixa (regra do BC)', 'Custo com CDI projetado · a.a. (não é CET)', 'Juros totais', 'IOF', 'Total desembolsado', 'Cobertura nominal', '1. Giro prefixado', '2. Giro pós-CDI']) assert.ok(html.includes(label), label)
  await ui.change(2, { cdiPercent: '110' })
  assert.equal(ui.find('Results'), undefined)
  assert.match(text(ui.render.value), /As condições mudaram/)
})
test('coluna inválida bloqueia a tabela e nomeia a comparação com problema', async t => {
  const ui = await setup(t)
  await ui.change(2, { modality: 'bndes' }); await ui.change(2, modalities.newColumn('bndes'))
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, system: 'bullet' }); await ui.render.settle()
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.ok(!html.includes('<table')); assert.match(html, /Comparação 2 · BNDES/)
  assert.equal(ui.button('Apresentar comparação').props.disabled, true)
})
test('cinco colunas geram tabela com cinco séries no gráfico', async t => {
  const ui = await setup(t)
  await ui.count(5)
  await ui.change(5, { fDays: '180' })
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.equal([...html.matchAll(/<polyline /g)].length, 5)
  assert.equal([...html.match(/<table class="credit-table credit-matrix">([\s\S]*?)<\/table>/)[1].matchAll(/<th scope="col" class="[^"]*">\d\. /g)].length, 5)
  assert.match(html, /menor CET/)
})
test('cenário do CDI só aparece com coluna indexada e muda só essa coluna', async t => {
  const ui = await setup(t)
  const hasCdi = () => nodes(ui.render.value).some(n => n.type === 'h3' && text(n).startsWith('Cenários do CDI'))
  assert.ok(!hasCdi())
  await ui.change(2, modalities.newColumn('giro-cdi'))
  assert.ok(hasCdi())
  await ui.change(2, modalities.newColumn('giro-pre'))
  assert.ok(!hasCdi())
  await ui.change(2, modalities.newColumn('giro-cdi'))
  const before = ui.cards().map(c => c.props.result.cost)
  nodes(ui.render.value).find(n => n.type === 'button' && text(n) === 'Alta').props.onClick(); await ui.render.settle()
  const after = ui.cards().map(c => c.props.result.cost)
  assert.equal(after[0], before[0]); assert.equal(after[2], before[2]); assert.ok(after[1] > before[1])
})
test('mesmo valor líquido iguala o líquido de todas as colunas', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('bndes'))
  const box = nodes(ui.render.value).find(n => n.type === 'label' && text(n).includes('Comparar pelo mesmo valor líquido'))
  nodes(box).find(n => n.type === 'input').props.onChange({ target: { checked: true } }); await ui.render.settle()
  const nets = ui.cards().map(c => c.props.result.net.toFixed(2))
  assert.equal(new Set(nets).size, 1); assert.equal(nets[0], '500000.00')
})
test('apresentação exige conferência e guarda uma cópia do resultado', async t => {
  const ui = await setup(t)
  await clickCompare(ui)
  assert.equal(ui.button('Apresentar comparação').props.disabled, true)
  const confirm = nodes(ui.render.value).find(n => n.props?.className === 'credit-confirm')
  nodes(confirm).find(n => n.type === 'input').props.onChange({ target: { checked: true } }); await ui.render.settle()
  assert.equal(ui.button('Apresentar comparação').props.disabled, false)
  ui.button('Apresentar comparação').props.onClick(); await ui.render.settle()
  const captured = ui.find('Presentation').props.children.props.results[0].cost
  await ui.change(1, { rate: '3' })
  assert.equal(ui.find('Presentation').props.children.props.results[0].cost, captured)
  ui.find('Presentation').props.onClose(); await ui.render.settle()
  assert.equal(ui.find('Presentation'), undefined)
})
test('gráfico Bullet inclui ponto inicial zero e pagamento final', async t => {
  const ui = await setup(t)
  await ui.count(2); await ui.change(2, modalities.newColumn('giro-cdi'))
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, system: 'bullet' }); await ui.render.settle()
  await clickCompare(ui)
  const lines = [...renderToStaticMarkup(ui.find('Results')).matchAll(/<polyline points="([^"]+)"/g)]
  assert.equal(lines.length, 2)
  for (const line of lines) assert.equal(line[1].split(' ').length, 2)
})
test('aplicação financeira: regime na linha mestra, bloco da aplicação e crédito x caixa por coluna', async t => {
  const ui = await setup(t)
  const fields = ui.find('InvestmentFields'); fields.props.set({ ...fields.props.invest, on: true }); await ui.render.settle()
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, regime: 'simples' }); await ui.render.settle()
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.render.value)
  for (const label of ['Regime tributário da empresa', 'Comparar com aplicação financeira', 'Rendimento líquido', 'IR retido na fonte (imposto final)', 'Tomar o crédito e manter o caixa aplicado', 'Crédito ou caixa próprio?']) assert.ok(html.includes(label), label)
  assert.ok(/compensa|melhor usar o caixa/.test(html))
})


test('resultado usa matriz única, resumo e parcelas com data e valor', async t => {
  const ui = await setup(t)
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.match(html, /Dados básicos da operação/)
  assert.match(html, /Indicadores em linhas · modalidades em colunas/)
  assert.match(html, /Parcelas · data e valor/)
  assert.match(html, /Ampliar Comparação financeira das operações/)
  assert.match(html, /Fluxos completos e memória do cálculo/)
  assert.equal([...html.matchAll(/class="credit-table credit-matrix"/g)].length, 1)
  const parcels = html.match(/<table class="credit-table credit-matrix credit-payment-matrix">([\s\S]*?)<\/table>/)?.[1] ?? ''
  assert.match(parcels, /Valor da parcela/)
  assert.doesNotMatch(parcels, /Amortização|Saldo|Juros totais/)
})
test('cinco modalidades mantêm todos os valores e oferecem duas visíveis no compacto', async t => {
  const ui = await setup(t)
  await ui.count(5)
  await ui.change(5, { fDays: '180' })
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.match(html, /Modalidades visíveis em telas estreitas/)
  const matrix = html.match(/<table class="credit-table credit-matrix">([\s\S]*?)<\/table>/)[1]
  const headers = [...matrix.matchAll(/<th scope="col" class="([^"]*)">\d\. /g)]
  assert.equal(headers.length, 5)
  assert.equal(headers.filter(x => x[1] === '').length, 2)
  assert.equal(headers.filter(x => x[1] === 'credit-extra-column').length, 3)
})


test('parcelas em matriz unem datas diferentes sem deslocar nem recalcular pagamentos', async t => {
  const ui = await setup(t)
  await clickCompare(ui)
  const result = ui.find('Results')
  const results = result.props.results.map((r, i) => ({ ...r, rows: i === 0 ? [
    { number: 1, date: '2026-12-15', payment: 100, cumulative: 100 },
    { number: 2, date: '2027-01-15', payment: 0, cumulative: 100 },
    { number: 3, date: '2027-01-15', payment: 25, cumulative: 125 },
  ] : [
    { number: 1, date: '2026-12-20', payment: 200, cumulative: 200 },
    { number: 2, date: '2027-01-15', payment: 300, cumulative: 500 },
  ] }))
  const before = JSON.stringify(results)
  const html = renderToStaticMarkup(React.cloneElement(result, { results }))
  const matrix = html.match(/<table class="credit-table credit-matrix credit-payment-matrix">([\s\S]*?)<\/table>/)[1]
  assert.equal([...matrix.matchAll(/<th scope="col">Data<\/th>/g)].length, 1)
  const body = matrix.match(/<tbody>([\s\S]*?)<\/tbody>/)[1]
  const rows = [...body.matchAll(/<tr><th scope="row">([^<]+)<\/th>([\s\S]*?)<\/tr>/g)]
  assert.deepEqual(rows.map(r => r[1]), ['15/12/2026', '20/12/2026', '15/01/2027'])
  const cells = row => [...row[2].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => c[1])
  assert.match(cells(rows[0])[0], /100,00/)
  assert.match(cells(rows[0])[1], /Sem pagamento nesta data/)
  assert.match(cells(rows[1])[0], /Sem pagamento nesta data/)
  assert.match(cells(rows[1])[1], /200,00/)
  assert.equal([...cells(rows[2])[0].matchAll(/credit-payment-value/g)].length, 2)
  assert.match(cells(rows[2])[0], /0,00/)
  assert.match(cells(rows[2])[0], /25,00/)
  assert.match(cells(rows[2])[1], /300,00/)
  assert.equal(JSON.stringify(results), before)
  assert.doesNotMatch(matrix, /Amortização|Saldo|Juros totais/)
})


test('parcelas ampliadas não mantêm o limite de altura do quadro compacto', async () => {
  const css = await readFile(new URL('../src/CreditComparison.css', import.meta.url), 'utf8')
  assert.match(css, /\.credit-payment-scroll\{max-height:320px;overflow:auto\}/)
  assert.match(css, /\.credit-presentation>\.credit-payment-scroll\{max-height:none\}/)
  assert.ok(css.indexOf('.credit-presentation>.credit-payment-scroll{max-height:none}') > css.indexOf('.credit-payment-scroll{max-height:320px;overflow:auto}'))
})


test('explicações ficam em ajuda clicável e alertas essenciais continuam visíveis', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.render.value)
  assert.match(html, /Ajuda: Como usar o comparador/)
  assert.match(html, /Ajuda: Como ler CET e custo projetado/)
  assert.match(html, /Ajuda: Comparar pelo mesmo valor líquido/)
  assert.doesNotMatch(html, /A ordem de menor CET usa o CET da parte fixa/)
  assert.doesNotMatch(html, /o que foi digitado nela fica guardado/)
  // Tela limpa (21/11/2026): "Valores iniciais são exemplos" foi para o "?" de cada coluna.
  assert.doesNotMatch(html, /Valores iniciais são exemplos/)
  for (const warning of ['resultados são preliminares', 'não CET certificado do contrato', 'não é CET', 'Projeção, não taxa futura garantida', 'Não há vencedor absoluto']) assert.ok(html.includes(warning), warning)
  const source = await readFile(new URL('../src/CreditComparison.jsx', import.meta.url), 'utf8')
  assert.match(source, /A ordem de menor CET usa o CET da parte fixa/)
  assert.match(source, /o que foi digitado nela fica guardado/)
  const matrixSource = await readFile(new URL('../src/CreditMatrix.jsx', import.meta.url), 'utf8')
  assert.match(matrixSource, /Valores iniciais são exemplos/)
})

test('cotação individual exibe resultado sem inventar concorrente e preserva cálculo ao alternar quantidade', async t => {
  const ui = await setup(t)
  const choose = n => ui.count(n)
  await choose(1)
  assert.ok(ui.button('Gerar cotação'))
  assert.equal(ui.button('Comparar modalidades'), undefined)
  await clickCompare(ui)
  // Roteiro de 21/11/2026: o quadro do resultado tem o mesmo título com uma ou com várias operações.
  assert.match(renderToStaticMarkup(ui.render.value), /Resultado · custo final para o cliente/)
  const single = ui.find('Results')
  assert.equal(single.props.results.length, 1)
  const baseline = JSON.stringify(single.props.results[0])
  const html = renderToStaticMarkup(single)
  assert.match(html, /credit-single-matrix/)
  assert.ok(ui.button('Apresentar cotação'))
  assert.equal(ui.button('Apresentar comparação'), undefined)
  assert.match(renderToStaticMarkup(ui.card(1)), /<span>Operação<\/span>/)
  assert.match(html, /Cotação individual/)
  assert.match(html, /Cotação da operação/)
  assert.doesNotMatch(html, /segunda mais barata|a menos.*que|O CET não pôde ser comparado|Diferença de custo para a comparação 1|Não há vencedor absoluto/)
  assert.match(html, /Necessidade do Cliente|Custo sobre o líquido/)
  for (const n of [5, 2, 1]) {
    await choose(n)
    await clickCompare(ui)
    assert.equal(ui.find('Results').props.results.length, n)
    assert.equal(JSON.stringify(ui.find('Results').props.results[0]), baseline)
  }
})

test('nome aprovado identifica a tela, apresentação, navegação e busca, com um envelope no resultado', async t => {
  const ui = await setup(t)
  const heading = nodes(ui.render.value).find(n => n.props?.id === 'credit-title')
  assert.equal(text(heading), 'Necessidade do Cliente')
  const source = await readFile(new URL('../src/CreditComparison.jsx', import.meta.url), 'utf8')
  assert.match(source, /title = 'Necessidade do Cliente'/)
  assert.match(source, /aria-label="Área da necessidade do cliente"/)
  assert.doesNotMatch(source, /title = 'Demanda'|<span>Demanda<\/span>/)
  // Decisão de Fernando (23/11/2026): um envelope só, no resultado, que baixa um e-mail do Outlook (.eml) com todas as operações.
  assert.match(source, /Baixar e-mail do Outlook com as \$\{count\} operações da comparação/)
  assert.match(source, /Baixar e-mail do Outlook com a cotação/)
  assert.doesNotMatch(source, /Preparar e-mail da cotação/, 'sem envelope em cada coluna')
  const search = await readFile(new URL('../scripts/build-search-index.mjs', import.meta.url), 'utf8')
  assert.match(search, /Necessidade do Cliente: comparação de propostas/)
  assert.equal(CALCULATOR_CATALOG.find(calc => calc.id === 'comparador-credito')?.title, 'Necessidade do Cliente')
  const { buildSearchIndex } = await import('../scripts/build-search-index.mjs')
  const index = await buildSearchIndex()
  const entry = index.documents.find(d => d.route === 'calculadora/comparador-credito')
  assert.equal(entry.title, 'Necessidade do Cliente: comparação de propostas, CET e garantias')
})

test('aplicação financeira vira a última coluna do quadro, com o saldo final no total', async t => {
  const ui = await setup(t)
  const fields = ui.find('InvestmentFields'); fields.props.set({ ...fields.props.invest, on: true }); await ui.render.settle()
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  const table = html.match(/<table class="credit-table credit-matrix">([\s\S]*?)<\/table>/)[1]
  const head = table.match(/<thead>([\s\S]*?)<\/thead>/)[1]
  assert.ok(head.lastIndexOf('Aplicação financeira') > head.lastIndexOf('2. '), 'aplicação depois das operações')
  for (const group of ['Taxas e custo efetivo', 'Valor e parcelas', 'Custos da operação', 'Prazo e fluxo', 'Caixa próprio', 'Garantia']) assert.ok(table.includes(group), group)
  assert.match(table, /saldo final líquido/)
  assert.match(table, /credit-invest-col/)
})

test('CDI base manual vem preenchido com a média da curva DI no prazo da linha mestra', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, term: '36' }); await ui.render.settle()
  const manual = nodes(ui.render.value).find(n => n.type === 'label' && text(n).includes('Informar referência manual')).props.children[0]
  manual.props.onChange({ target: { checked: true } }); await ui.render.settle()
  const field = nodes(ui.render.value).find(n => n.type === 'input' && n.props.inputMode === 'decimal' && /^\d+,\d\d$/.test(n.props.value ?? ''))
  assert.ok(field, 'campo preenchido')
  const avg = Number(field.props.value.replace(',', '.'))
  assert.ok(avg > 13 && avg < 15, `média ${avg}`)
  assert.match(text(ui.render.value), /em 36 meses/)
})


test('CDI automático acompanha 12→36; edição manual é preservada; Usar a média retoma acompanhamento', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  const setTerm = async term => { const f = ui.find('SharedFields'); f.props.set({ ...f.props.shared, term }); await ui.render.settle() }
  const field = () => nodes(ui.render.value).find(n => n.type === 'label' && text(n).startsWith('CDI base (% a.a.)')).props.children.find(n => n?.type === 'input')
  const toggle = async checked => { nodes(ui.render.value).find(n => n.type === 'label' && text(n).includes('Informar referência manual')).props.children[0].props.onChange({ target: { checked } }); await ui.render.settle() }
  await setTerm('12'); await toggle(true)
  const rate12 = field().props.value
  assert.equal(rate12, '14,20')
  await setTerm('36')
  assert.equal(field().props.value, '13,50')
  await clickCompare(ui); assert.equal(ui.find('Results').props.cdi, 13.5)
  field().props.onChange({ target: { value: '11,77' } }); await ui.render.settle()
  await setTerm('12'); assert.equal(field().props.value, '11,77')
  await setTerm('36'); assert.equal(field().props.value, '11,77')
  await toggle(false); await toggle(true); assert.equal(field().props.value, '11,77')
  ui.button('Usar a média').props.onClick(); await ui.render.settle()
  assert.equal(field().props.value, '13,50')
  await setTerm('12'); assert.equal(field().props.value, rate12)
  await setTerm('36'); assert.equal(field().props.value, '13,50')
  field().props.onChange({ target: { value: '' } }); await ui.render.settle()
  await setTerm('12'); assert.equal(field().props.value, '', 'campo apagado é edição manual, não autorização para repor taxa')
})


test('curva assíncrona preenche automático, não sobrescreve manual nem taxa própria da operação', async t => {
  let curve = { status: 'loading', data: null }
  const ui = await setup(t, { curves: () => curve })
  await ui.change(2, modalities.newColumn('giro-cdi'))
  const field = () => nodes(ui.render.value).find(n => n.type === 'label' && text(n).startsWith('CDI base (% a.a.)')).props.children.find(n => n?.type === 'input')
  const manual = nodes(ui.render.value).find(n => n.type === 'label' && text(n).includes('Informar referência manual')).props.children[0]
  manual.props.onChange({ target: { checked: true } }); await ui.render.settle()
  assert.equal(field().props.value, '')
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, term: '12' }); await ui.render.settle()
  curve = { status: 'ok', data: { br: { compare: [{ id: 'hoje', date: '2026-11-10' }], curves: { '2026-11-10': [[21, 14.9], [252, 14.2], [756, 13.5]] } } } }
  ui.render.render(); await ui.render.settle(); assert.equal(field().props.value, '14,20')
  const loadedCurve = curve
  curve = { status: 'loading', data: null }; ui.render.render(); await ui.render.settle()
  assert.equal(field().props.value, '', 'automático não conserva taxa velha sem curva disponível')
  curve = loadedCurve; ui.render.render(); await ui.render.settle(); assert.equal(field().props.value, '14,20')
  field().props.onChange({ target: { value: '11,77' } }); await ui.render.settle()
  curve = { status: 'loading', data: null }; ui.render.render(); await ui.render.settle(); assert.equal(field().props.value, '11,77')
  curve = { status: 'ok', data: { br: { compare: [{ id: 'hoje', date: '2026-11-10' }], curves: { '2026-11-10': [[21, 15], [252, 14], [756, 13]] } } } }
  ui.render.render(); await ui.render.settle(); assert.equal(field().props.value, '11,77')
  await ui.change(1, { rate: '2,13', profile: 'pj' })
  await ui.change(1, { profile: 'pf' })
  assert.equal(ui.card(1).props.col.rate, '2,13')
  assert.equal(field().props.value, '11,77')
  ui.button('Usar a média').props.onClick(); await ui.render.settle(); assert.equal(field().props.value, '14,00')
  assert.equal(ui.card(1).props.col.rate, '2,13')
})

// Roteiro de 21/11/2026: o quadro de respostas no topo do resultado só repete números que a conta devolve e que a matriz mostra.
const reais = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const cells = (html, table, label) => {
  const body = html.match(new RegExp(`<table class="${table}">([\\s\\S]*?)</table>`))[1]
  const row = body.match(new RegExp(`<tr[^>]*><th scope="row">${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</th>([\\s\\S]*?)</tr>`))[1]
  return [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(c => c[1])
}
test('resultado: menor custo em destaque e, ao lado, custo, total pago e parcela das outras', async t => {
  const ui = await setup(t)
  await ui.count(5)
  await ui.change(5, { fDays: '180' })
  await clickCompare(ui)
  const results = ui.find('Results').props.results
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.doesNotMatch(html, /class="credit-answers"/)
  const best = modalities.highlights(results).lowestCost
  const win = html.match(/<article class="credit-final-win">([\s\S]*?)<\/article>/)[1]
  assert.ok(win.includes(`${best + 1}. ${results[best].label}`), 'vencedor')
  for (const v of [results[best].cost, results[best].total, results[best].net]) assert.ok(win.includes(reais(v)), reais(v))
  const others = [...html.matchAll(/<article class="credit-final-other">([\s\S]*?)<\/article>/g)].map(m => m[1])
  assert.equal(others.length, 4)
  results.forEach((r, i) => {
    if (i === best) return
    const card = others.find(o => o.includes(`<h4>${i + 1}. `))
    assert.ok(card.includes(`<b>${reais(r.cost)}</b>`), `custo ${i + 1}`)
    assert.ok(card.includes(reais(r.total)), `total ${i + 1}`)
    assert.ok(card.includes(`${reais(r.cost - results[best].cost)} a mais`), `diferença ${i + 1}`)
    assert.match(card, /Parcela|Pagamento único/)
  })
  // Os mesmos números da matriz, e o selo de menor custo na mesma operação.
  const costs = cells(html, 'credit-table credit-matrix', 'Custo sobre o líquido')
  results.forEach((r, i) => assert.ok(costs[i].startsWith(reais(r.cost)), `matriz ${i + 1}`))
  assert.ok(costs[best].includes('menor custo'))
  // O 4131 (coluna 3) não é CET regulatório: a célula diz que é o custo efetivo com NDF.
  const cets = cells(html, 'credit-table credit-matrix', 'CET estimado · parte fixa (regra do BC) · a.a.')
  assert.match(cets[2], /custo efetivo com NDF.*estimado/)
  assert.doesNotMatch(cets[0], /NDF/)
  assert.match(html, /É a única medida que vale para comparar prefixado, pós-CDI e 4131 juntos/)
})
test('tipos de taxa misturados: a leitura diz que o menor CET do 4131 é estimado, e a legenda do custo vale para todas', async t => {
  const ui = await setup(t)
  await ui.change(1, modalities.newColumn('giro-cdi'))
  await clickCompare(ui)
  const results = ui.find('Results').props.results
  const best = modalities.highlights(results)
  assert.ok(best.mixed)
  assert.equal(best.lowestCetByGroup.pre, 2)
  const html = renderToStaticMarkup(ui.find('Results'))
  const reading = html.match(/<section class="credit-analysis credit-reading">([\s\S]*?)<\/section>/)[1]
  assert.match(reading, /<strong>3\. 4131 com NDF<\/strong> \(custo efetivo com NDF, estimado\)/)
  // Custo em reais = pago nos vencimentos menos o que entra no caixa (vale também no Desconto, em que o total é o nominal).
  assert.match(ui.matrix(), /pago nos vencimentos menos o que entra no caixa/)
  assert.doesNotMatch(html + ui.matrix(), /menos o valor contratado/)
})
// Ajustes de 01/12/2026: o selo de menor CET tem a mesma escrita na matriz e na tabela, e o 4131 diz "estimado" uma vez só.
test('selo de menor CET: a mesma escrita na matriz e na tabela de resultado', async t => {
  const ui = await setup(t)
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  const tb = cells(html, 'credit-table credit-matrix', 'CET estimado · parte fixa (regra do BC) · a.a.')
  // A matriz tem uma célula a mais, a do botão + Modalidade: compara só as três operações.
  const mx = cells(ui.matrix(), 'credit-mx', 'CET').slice(0, tb.length).map(c => c.match(/<span class="credit-mx-pill">([^<]*)<\/span>/)?.[1] ?? '')
  assert.equal(tb.length, 3)
  assert.equal(mx[2], 'menor CET · estimado')
  mx.forEach((seal, i) => seal ? assert.ok(tb[i].endsWith(` · ${seal}`), `${i + 1}: ${tb[i]}`) : assert.doesNotMatch(tb[i], /menor CET/))
  assert.doesNotMatch(html + ui.matrix(), /menor CET entre prefixados/)
  assert.equal(tb[2].match(/estimado/g).length, 1)
})
test('cotação individual do 4131 diz que o custo efetivo com NDF é estimado', async t => {
  const ui = await setup(t)
  await ui.count(1)
  await ui.change(1, modalities.newColumn('4131'))
  await clickCompare(ui)
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.match(html, /Custo efetivo com NDF, estimado: <strong>/)
  assert.ok((html.match(/Custo efetivo com NDF, estimado/g) ?? []).length >= 2, 'quadro de respostas e resposta principal')
  assert.doesNotMatch(html, /menor CET|menor custo/)
})
test('4131 com NDF entra na comparação com a conta da calculadora 4131 e disputa o CET com os prefixados', () => {
  const shared = { ...modalities.initialShared('2026-12-15', '1.000.000,00'), term: '36', grace: '0', system: 'price' }
  const results = modalities.evaluateAll(modalities.initialColumns().slice(0, 4), shared, { cdi: 14.90 })
  const x = results[2]
  assert.equal(x.label, '4131 com NDF')
  assert.equal(reais(x.total), reais(1211869.30))
  assert.equal(reais(x.cost), reais(211869.30))
  assert.equal((x.cet * 100).toFixed(2), '13.79')
  assert.equal(x.cetLabel, 'Custo efetivo com NDF')
  const best = modalities.highlights(results)
  assert.equal(best.lowestCost, 2)
  assert.equal(best.lowestCetByGroup.pre, 2)
  assert.ok(x.notes.some(n => n.includes('ao câmbio de R$ 5,4000')))
  // Carência do topo que não fecha com a frequência: plural certo na mensagem.
  const [semestral] = modalities.evaluateAll([{ ...modalities.newColumn('4131'), xFreq: '6' }], { ...shared, grace: '3' }, { cdi: 14.90 })
  assert.equal(semestral.ok, false)
  assert.match(semestral.error, /pagamentos semestrais do 4131/)
})
test('cotação individual responde às quatro perguntas com os números da operação', async t => {
  const ui = await setup(t)
  await ui.count(1)
  await clickCompare(ui)
  const [r] = ui.find('Results').props.results
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.doesNotMatch(html, /class="credit-answers"/)
  for (const [question, value] of [['Quanto entra no caixa', reais(r.net)], ['Quanto paga por mês', reais(r.firstPayment)], ['Quanto paga no total', reais(r.total)]]) assert.ok(html.includes(`<dt>${question}</dt><dd>${value}</dd>`), question)
  assert.match(html, /<div class="rt-answer-main"><dt>Quanto custa<\/dt><dd>[\d,]+% a\.a\.<\/dd>/)
  assert.doesNotMatch(html, /menor CET|menor custo/)
})
test('sem linha do tempo (21/11/2026); as gavetas guardam o que quase nunca muda', async t => {
  const ui = await setup(t)
  await clickCompare(ui)
  assert.equal(nodes(ui.render.value).find(n => n.type?.name === 'LinhaDoTempo'), undefined)
  assert.doesNotMatch(renderToStaticMarkup(ui.render.value), /Linha do tempo/)
  const html = renderToStaticMarkup(ui.render.value)
  const drawer = html.match(/<details class="lm-details"[^>]*>([\s\S]*?)<\/details>/)[1]
  for (const id of ['credit-shared-start', 'credit-shared-praca', 'credit-shared-regime']) assert.ok(drawer.includes(`id="${id}"`), id)
  assert.match(drawer, /Paga o adicional de 10% do IRPJ/)
  assert.match(drawer, /liberação em 10\/11\/2026 · Nacional \(BR\) · Lucro Presumido · com adicional de IRPJ/)
  for (const id of ['credit-shared-value', 'credit-shared-term', 'credit-shared-grace', 'credit-shared-system']) assert.ok(!drawer.includes(`id="${id}"`) && html.includes(`id="${id}"`), id)
  const matrix = ui.matrix()
  assert.match(matrix, /Mais condições \(opcional\)/)
  for (const label of ['Valor próprio', 'Amortização própria', 'Valor da garantia']) assert.match(matrix, new RegExp(`<tr hidden=""><th scope="row">${label}`), label)
  for (const label of ['Garantia', 'IOF', 'Outros, em cada pagamento']) assert.ok(matrix.includes(`<th scope="row">${label}`), label)
})
test('cenários e comparações: um bloco só, antes do botão, com o CDI quando há pós-CDI', async t => {
  const ui = await setup(t)
  const block = () => nodes(ui.render.value).find(n => n.type === 'details' && n.props.className === 'credit-scenarios')
  assert.equal(block().props.open, false, 'sem pós-CDI e sem opção marcada, a gaveta começa fechada')
  assert.match(text(block().props.children[0]), /nenhuma opção marcada/)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  for (const label of ['Cenários do CDI', 'Comparar com aplicação financeira', 'Comparar pelo mesmo valor líquido']) assert.ok(renderToStaticMarkup(block()).includes(label), label)
  assert.match(text(block().props.children[0]), /Cenários e comparações · cenário do CDI: Base/)
  const html = renderToStaticMarkup(ui.render.value)
  assert.ok(html.indexOf('credit-scenarios') > html.indexOf('credit-mx') && html.indexOf('credit-scenarios') < html.indexOf('credit-compare'))
})
test('a tela segue a ordem do roteiro, com os nomes padrão, e termina na referência de mercado', async () => {
  const source = await readFile(new URL('../src/CreditComparison.jsx', import.meta.url), 'utf8')
  const screen = source.slice(source.indexOf('export default function CreditComparison'))
  const order = ['<SharedFields ', "step(2, 'Encargos')", 'className="credit-scenarios"', 'className="credit-compare"', "step(3, 'Resultado · custo final para o cliente')", 'Premissas, limites e fonte do IOF', '<ReferenciaMercado '].map(piece => screen.indexOf(piece))
  assert.ok(order.every((at, k) => at > 0 && (k === 0 || at > order[k - 1])), `blocos na ordem do roteiro: ${order}`)
  assert.match(source, /title=\{step\(1, 'Demanda do cliente'\)\}/)
  // Regra de 23/11/2026: o gráfico termina no prazo da operação mais longa da comparação.
  assert.match(screen, /<ReferenciaMercado tipos=\{\[[^\n]*'pre', usesCdi && 'pos'\]\.filter\(Boolean\)\}\s*prazoMeses=\{Math\.max\(0, \.\.\.visible\.map\(col => Number\.parseInt\(col\.term \|\| shared\.term, 10\)\)[^\n]*\} \/>\s*<\/section><\/div>\s*\}\s*$/, 'referência de mercado é o último bloco e termina no prazo')
  const matrixSource = await readFile(new URL('../src/CreditMatrix.jsx', import.meta.url), 'utf8')
  for (const label of ['TAC e fee na liberação', 'Outros, em cada pagamento']) assert.ok(matrixSource.includes(`'${label}'`), label)
  for (const label of ['Quanto entra no caixa', 'Quanto paga por mês', 'Quanto paga no total', 'Quanto custa']) assert.ok(source.includes(`'${label}'`), label)
  assert.doesNotMatch(source, /Tarifas na liberação \(sem IOF\)|Tarifas em cada pagamento|Dados comuns da necessidade do cliente|Resultado da comparação|Resultado da cotação/)
})

test('matriz mostra IOF sem seletor e taxa mensal nos dois tipos de Capital de Giro', async t => {
  const ui = await setup(t)
  let html = ui.matrix()
  assert.match(html, /Taxa de juros ao mês/)
  assert.match(html, /Cobra IOF/)
  assert.match(html, /Não cobra IOF/)
  assert.doesNotMatch(html, /aria-label="IOF ·|Unidade da taxa|Confirmo a opção pelo Simples/)
  await ui.change(1, modalities.newColumn('giro-cdi'))
  html = ui.matrix()
  assert.match(html, /Spread ao mês/)
  assert.doesNotMatch(html, /Unidade da taxa/)
  await ui.change(1, modalities.newColumn('outra'))
  assert.match(ui.matrix(), /Unidade da taxa/)
})
