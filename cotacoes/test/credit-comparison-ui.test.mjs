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
import * as loja from '../src/necessidadeStore.js'
import * as praca from '../src/pracaContrato.js'
const require = createRequire(import.meta.url)
const nodes = el => Array.isArray(el) ? el.flatMap(nodes) : el && typeof el === 'object' ? [el, ...nodes(el.props?.children)] : []
const text = el => Array.isArray(el) ? el.map(text).join('') : el && typeof el === 'object' ? text(el.props?.children) : typeof el === 'string' || typeof el === 'number' ? String(el) : ''
async function setup(t, options = {}) {
  try { globalThis.sessionStorage?.removeItem('painel-linha-mestra') } catch { /* ambiente sem armazenamento */ }
  // A tela nasce com as taxas em branco; aqui, salvo pedido em contrário, as linhas já vêm com os exemplos de conta.
  const estado = options.estado ?? { ...loja.estadoInicial(), columns: modalities.DEFAULT_MODALITIES.map(modalities.newColumn) }
  const gravados = []
  const deps = {'./cetExemplos.js': await import('../src/cetExemplos.js'), './CetExemplo.jsx': { cetExplica: () => null }, './necessidadeStore.js': { ...loja, lerNecessidade: () => estado, gravarNecessidade: e => { gravados.push(e); return options.grava ?? true } }, './PropostaFolha.css': {}, './arvoreCredito.js': await import('../src/arvoreCredito.js'), './modoCliente.js': await import('../src/modoCliente.js'), './creditReferencias.js': await import('../src/creditReferencias.js'), './ChartFullscreen.jsx': ({ children }) => children, react: React, './format.js': await import('../src/format.js'), './pracaContrato.js': praca, './pracaBusca.js': await import('../src/pracaBusca.js'), './PracaContratoBusca.css': {}, './CreditComparison.css': {}, './NecessidadeCiclo.css': {}, './necessidadeCliente.js': await import('../src/necessidadeCliente.js'), './CalcPattern-comparador.css': {}, './LinhaMestra.css': {}, './Roteiro.css': {}, './centavosDaTela.js': await import('../src/centavosDaTela.js'), './ReferenciaMercado.jsx': function ReferenciaMercado() { return null }, './FluxoPagamentos.jsx': function FluxoPagamentos() { return null }, './creditEml.js': await import('../src/creditEml.js'), './emlOutlook.js': await import('../src/emlOutlook.js'), './comparadorRoteiro.js': await import('../src/comparadorRoteiro.js'), './linhaMestra.js': await import('../src/linhaMestra.js'), './creditComparison.js': model, './creditModalities.js': modalities, './finimpComparison.js': finimp, './moneyInput.js': money, './emprestimo.js': loan, './numeroBr.js': await import('../src/numeroBr.js'), './iofRules.js': iof, './contaGarantida.js': { ...dates, cgToday: () => '2026-11-10' }, './useDataFile.js': { useDataFile: () => ({ data: { cdi: [[Date.now() - 86400000, 12]] }, status: 'ready' }) }, './aplicacaoPj.js': aplicacao, './cdiFuturo.js': await import('../src/cdiFuturo.js'), './holidays.js': await import('../src/holidays.js'), './useHolidays.js': { useHolidays: () => ({ ctx: {} }) }, './useCurves.js': { useCurves: () => options.curves ? options.curves() : ({ status: 'ok', data: { br: { compare: [{ id: 'hoje', date: '2026-11-10' }], curves: { '2026-11-10': [[21, 14.9], [252, 14.2], [504, 13.6], [756, 13.5], [1260, 13.7]] } } } }) } }
  for (const file of ['ExpandIcon.jsx', 'MoneyInput.jsx', 'FinimpHelp.jsx', 'CalculatorHelp.jsx', 'LinhaMestra.jsx', 'PracaContratoBusca.jsx', 'Roteiro.jsx', 'CreditMatrix.jsx', 'PropostaFolha.jsx', 'NecessidadeCiclo.jsx', 'CreditComparison.jsx']) {
    const { code } = await transform(await readFile(new URL('../src/' + file, import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
    const module = { exports: {} }
    runInNewContext(code, { module, exports: module.exports, require: withCalcBack(name => deps[name] ?? require(name)) })
    deps['./' + file] = module.exports
  }
  const render = hookRenderer(() => deps['./CreditComparison.jsx'].default({ onBack: () => {}, ...options.props }))
  t.after(() => render.close()); await render.settle()
  // Cada cartão tem um cabeçalho (ColumnHead) com a linha e os botões de tirar e mudar a modalidade.
  const cards = () => nodes(render.value).filter(n => n.type?.name === 'ColumnHead')
  const card = i => cards()[i - 1]
  const button = label => nodes(render.value).find(n => n.type === 'button' && text(n).includes(label))
  const find = name => nodes(render.value).find(n => n.type?.name === name)
  const matrix = () => renderToStaticMarkup(find('ModalityCards'))
  const result = i => find('ModalityCards').props.results[i - 1]
  const confirm = async () => { nodes(nodes(render.value).find(n => n.props?.className === 'credit-confirm')).find(n => n.type === 'input').props.onChange({ target: { checked: true } }); await render.settle() }
  return { gravados, render, cards, card, button, find, matrix, result, confirm,
    async change(i, values) { const c = card(i); c.props.set({ ...c.props.col, ...values }); await render.settle() },
    async count(n) {
      while (cards().length < n) { find('ModalityCards').props.onAdd(); await render.settle() }
      while (cards().length > n) { cards().at(-1).props.onRemove(); await render.settle() }
    } }
}

test('começa com Capital de Giro, BNDES e 4131 e vai de uma a cinco colunas com + Modalidade e ×', async t => {
  const ui = await setup(t)
  assert.deepEqual(ui.cards().map(c => c.props.col.modality), ['giro-pre', 'bndes', '4131'])
  assert.match(ui.matrix(), /\+ Modalidade/)
  await ui.count(5); assert.equal(ui.cards().length, 5)
  assert.equal(ui.find('ModalityCards').props.canAdd, false)
  assert.doesNotMatch(ui.matrix(), /\+ Modalidade/)
  await ui.count(1); assert.equal(ui.cards().length, 1)
  assert.equal(ui.card(1).props.canRemove, false)
})
test('tirar uma coluna guarda o que foi digitado e + Modalidade traz de volta', async t => {
  const ui = await setup(t)
  await ui.change(2, { bAgent: '3,10' })
  ui.card(2).props.onRemove(); await ui.render.settle()
  assert.deepEqual(ui.cards().map(c => c.props.col.modality), ['giro-pre', '4131'])
  ui.find('ModalityCards').props.onAdd(); await ui.render.settle()
  assert.deepEqual(ui.cards().map(c => c.props.col.modality), ['giro-pre', '4131', 'bndes'])
  assert.equal(ui.card(3).props.col.bAgent, '3,10')
})
test('cada coluna aceita qualquer modalidade e mostra os campos dela na matriz', async t => {
  const ui = await setup(t)
  for (const { id } of modalities.MODALITIES) {
    await ui.change(1, modalities.newColumn(id))
    const html = ui.matrix()
    assert.ok(renderToStaticMarkup(ui.card(1)).includes(`credit-card-${id}`), id)
    assert.ok(html.includes('Custo em reais'), id)
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(x => x[1])
    assert.equal(new Set(ids).size, ids.length, id)
    for (const match of html.matchAll(/for="([^"]+)"/g)) assert.ok(ids.includes(match[1]), match[1])
  }
  await ui.change(1, modalities.newColumn('bndes'))
  const html = ui.matrix()
  for (const label of ['TFB', 'Custo financeiro', 'TAC', 'Porte da empresa', 'Spread do agente', 'Participação do BNDES', 'Garantia FGI']) assert.ok(html.includes(label), label)
  // Tela limpa (21/11/2026): a descrição da modalidade ficam no "?" de cada coluna.
  assert.match(html, /aria-label="Ajuda: BNDES[^"]*"/)
  assert.doesNotMatch(html, /Valores iniciais são exemplos/)
  await ui.change(1, modalities.newColumn('finimp'))
  const f = ui.matrix()
  for (const label of ['Moeda', 'Flat', 'Câmbio', 'Igual ao topo']) assert.ok(f.includes(label), label)
  const x = ui.matrix()
  for (const label of ['Câmbio de entrada', 'Cupom cambial', 'DI pré do prazo', 'Acréscimo do banco no NDF', 'IOF-câmbio', 'Valor em dólar']) assert.ok(x.includes(label), label)
})
test('à vista só o que vem da cotação; o resto fica em Ajustes finos, sem campo que não se aplica', async t => {
  const ui = await setup(t)
  const cartoes = () => ui.matrix().split('<article ').slice(1).map(c => { const [antes, depois] = c.split('<details class="credit-ajustes">'); return { antes, depois } })
  const rotulos = html => [...html.matchAll(/<div class="credit-campo">(?:<label[^>]*>|<span>)([^<]+)/g)].map(m => m[1])
  const [giro, bndes, externa] = cartoes()
  assert.deepEqual(rotulos(giro.antes), ['Taxa de juros'])
  assert.deepEqual(rotulos(bndes.antes), ['Linha do BNDES', 'Custo financeiro', 'Spread do agente', 'Taxa de juros'])
  assert.deepEqual(rotulos(externa.antes), ['Moeda', 'Câmbio de entrada', 'DI pré do prazo', 'Cupom cambial', 'Taxa de juros'])
  assert.deepEqual(rotulos(giro.depois), ['Indexador', 'Prazo', 'Carência', 'TAC e fee na liberação', 'Outros, em cada pagamento', 'IOF', 'Garantia', 'Valor próprio', 'Amortização própria', 'Valor da garantia'])
  assert.doesNotMatch(ui.matrix(), /não se aplica/)
  // Prazo próprio, que não segue o topo, fica à vista.
  await ui.change(1, modalities.newColumn('desconto'))
  assert.deepEqual(rotulos(cartoes()[0].antes), ['Taxa de juros', 'Prazo'])
})
test('taxas nascem em branco: sem resultado, sem e-mail e sem proposta até preencher e conferir', async t => {
  const ui = await setup(t, { estado: loja.estadoInicial() })
  assert.equal(ui.find('Results'), undefined)
  assert.match(ui.matrix(), /Falta preencher: custo financeiro, spread do agente\./)
  assert.doesNotMatch(ui.matrix(), /credit-card-error/, 'campo ainda vazio não é erro')
  assert.equal(ui.find('EmailEnvelope').props.dados, null)
  await ui.change(1, { rate: '1,45' })
  assert.equal(ui.card(1).props.col.em.rate, '2026-11-10', 'guarda o dia em que a taxa foi digitada')
  assert.equal(ui.find('Results').props.results.length, 1)
  assert.match(text(ui.render.value), /Ainda sem resultado: 2\. BNDES, 3\. 4131/)
  await ui.confirm()
  assert.equal(ui.find('EmailEnvelope').props.dados, null, 'linha incompleta trava o e-mail')
  await ui.count(1); await ui.confirm()
  assert.ok(ui.find('EmailEnvelope').props.dados)
  assert.equal(ui.button('Apresentar proposta').props.disabled, false)
  await ui.change(1, { rate: '1,46' })
  assert.equal(ui.find('EmailEnvelope').props.dados, null, 'mudou a taxa, confere de novo')
})
test('número da linha é o do cartão quando uma linha do meio está incompleta', async t => {
  const ui = await setup(t)
  await ui.change(2, { bAgent: '' })
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.match(html, /3\. 4131 com NDF/); assert.doesNotMatch(html, /2\. /)
})
test('trocar a modalidade guarda os campos das outras linhas e limpa só a taxa', async t => {
  const ui = await setup(t, { estado: loja.estadoInicial() })
  await ui.change(2, { bAgent: '3,10', fees: '100,00' })
  const trocar = async id => { nodes(ui.card(2).type(ui.card(2).props)).find(n => n.type === 'select').props.onChange({ target: { value: id } }); await ui.render.settle() }
  await trocar('finimp'); assert.equal(ui.card(2).props.col.fRate, '', 'sem taxa de exemplo')
  await trocar('bndes'); assert.equal(ui.card(2).props.col.bAgent, '3,10')
  assert.equal(ui.card(2).props.col.rate, '')
})
test('Limpar zera tudo e Desfazer traz de volta; nada digitado some em silêncio', async t => {
  const ui = await setup(t)
  await ui.change(1, { rate: '2,13' })
  assert.equal(ui.gravados.at(-1).columns[0].rate, '2,13')
  ui.find('SharedFields').props.onClear(); await ui.render.settle()
  assert.equal(ui.card(1).props.col.rate, '')
  ui.button('Desfazer').props.onClick(); await ui.render.settle()
  assert.equal(ui.card(1).props.col.rate, '2,13')
  assert.equal(ui.button('Desfazer'), undefined)
})
test('avisa quando o navegador não guarda e quando a taxa é de outro dia', async t => {
  const estado = { ...loja.estadoInicial(), columns: modalities.DEFAULT_MODALITIES.map(m => ({ ...modalities.newColumn(m), em: Object.fromEntries(modalities.CAMPOS_DA_COTACAO.map(k => [k, '2026-11-03'])) })) }
  const ui = await setup(t, { estado, grava: false })
  assert.match(text(ui.render.value), /não está guardando/)
  assert.match(ui.matrix(), /Taxas digitadas em 03\/11\/2026: confira antes de usar/)
  await ui.change(3, { xRate: '6,00' })
  assert.equal(modalities.taxasDe(ui.card(3).props.col), '2026-11-03', 'mexer numa taxa não renova as outras')
})
test('referência do painel só entra quando a pessoa toca, com a fonte', async t => {
  const ui = await setup(t, { estado: loja.estadoInicial(), props: { quotes: { USD: { bid: 5.1234, timestamp: Date.UTC(2026, 10, 10, 15) } } } })
  assert.equal(ui.card(3).props.col.xFx, '')
  assert.match(ui.matrix(), /Usar 5,1234 \(Painel, 10\/11\/2026/)
})
test('cada cartão mostra o resultado na hora, com o custo em partes que somam, ou o erro', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  const html = ui.matrix()
  for (const label of ['Entra no caixa', 'Parcela', 'Paga no total', 'Custo em reais', 'CET', 'ajuste do câmbio no NDF']) assert.ok(html.includes(label), label)
  assert.match(html, /CET só da parte fixa \(regra do BC\)/); assert.match(html, /Custo com o CDI projetado/)
  assert.ok(ui.result(2).cet < ui.result(2).projectedCost)
  await ui.change(1, { rate: 'x' })
  assert.equal(ui.result(1).ok, false)
  assert.match(ui.matrix(), /credit-card-error/)
  assert.equal(ui.result(2).ok, true)
})
test('o resultado acompanha cada mudança, sem botão de comparar', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  const html = renderToStaticMarkup(ui.find('Results'))
  for (const label of ['Valor líquido recebido', 'CET estimado · parte fixa (regra do BC)', 'Custo com CDI projetado · a.a. (não é CET)', 'Juros totais', 'IOF', 'Ajuste do câmbio travado no NDF', 'Total desembolsado', 'Cobertura nominal', '1. Giro prefixado', '2. Giro pós-CDI']) assert.ok(html.includes(label), label)
  const antes = ui.find('Results').props.results[1].cost
  await ui.change(2, { cdiPercent: '110' })
  assert.ok(ui.find('Results').props.results[1].cost > antes)
  assert.equal(ui.button('Comparar modalidades'), undefined)
})
test('linha inválida sai do resultado, é nomeada e trava a proposta', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('bndes'))
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, system: 'bullet' }); await ui.render.settle()
  assert.match(text(ui.render.value), /Ainda sem resultado: 2\. BNDES/)
  assert.ok(ui.find('Results').props.results.every(r => r.modality !== 'bndes'))
  await ui.confirm()
  assert.equal(ui.button('Apresentar proposta').props.disabled, true)
})
test('cinco colunas geram tabela com cinco séries no gráfico', async t => {
  const ui = await setup(t)
  await ui.count(5)
  await ui.change(5, { fDays: '180' })
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.equal([...html.matchAll(/<polyline /g)].length, 5)
  assert.equal([...html.match(/<table class="credit-table credit-matrix">([\s\S]*?)<\/table>/)[1].matchAll(/<th scope="col" class="[^"]*">\d\. /g)].length, 5)
  assert.doesNotMatch(html, /menor CET|menor custo|vencedor/i)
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
  const before = ui.find('ModalityCards').props.results.map(r => r.cost)
  nodes(ui.render.value).find(n => n.type === 'button' && text(n) === 'Alta').props.onClick(); await ui.render.settle()
  const after = ui.find('ModalityCards').props.results.map(r => r.cost)
  assert.equal(after[0], before[0]); assert.equal(after[2], before[2]); assert.ok(after[1] > before[1])
})
test('mesmo valor líquido iguala o líquido de todas as colunas', async t => {
  const ui = await setup(t)
  await ui.change(2, modalities.newColumn('bndes'))
  const box = nodes(ui.render.value).find(n => n.type === 'label' && text(n).includes('Comparar pelo mesmo valor líquido'))
  nodes(box).find(n => n.type === 'input').props.onChange({ target: { checked: true } }); await ui.render.settle()
  const nets = ui.find('ModalityCards').props.results.map(r => r.net.toFixed(2))
  assert.equal(new Set(nets).size, 1); assert.equal(nets[0], '500000.00')
})
test('proposta exige conferência, abre com o valor antes dos números e guarda uma cópia', async t => {
  const ui = await setup(t)
  assert.equal(ui.button('Apresentar proposta').props.disabled, true)
  await ui.confirm()
  ui.find('CamposDaProposta').props.onChange('objetivo', 'Ampliar a produção'); await ui.render.settle()
  ui.find('CamposDaProposta').props.onChange('documentos', 'Balanço de 2025'); await ui.render.settle()
  ui.button('Apresentar proposta').props.onClick(); await ui.render.settle()
  const folha = () => renderToStaticMarkup(ui.find('Previa').props.children)
  const html = folha()
  const ordem = ['O objetivo', 'Ampliar a produção', 'O que muda no caixa', 'Para que serve cada linha', 'Próximos passos', 'Balanço de 2025', 'Comparação das linhas', 'Premissas, fontes e data'].map(x => html.indexOf(x))
  assert.ok(ordem.every((at, k) => at > 0 && (k === 0 || at > ordem[k - 1])), String(ordem))
  assert.match(html, /R\$[\s\S]*3\.000\.000,00 · 24 meses/)
  assert.doesNotMatch(html, /pagamento\(s\)|mes\(es\)|melhor|recomend|menor custo|menor CET/i)
  assert.ok(ui.find('EmailEnvelope').props.dados.contexto.passos.length === 1)
  await ui.change(1, { rate: '3' })
  assert.equal(folha(), html, 'a proposta aberta não muda')
  ui.find('Previa').props.onClose(); await ui.render.settle()
  assert.equal(ui.find('Previa'), undefined)
})
test('proposta pelo mesmo líquido mostra o líquido pedido, e o aviso segue o prazo da própria linha', async t => {
  const ui = await setup(t, { estado: { ...loja.estadoInicial(), count: 1, equivalent: true, columns: ['finimp', 'bndes', '4131', 'giro-pre', 'giro-pre'].map(modalities.newColumn) } })
  await ui.confirm(); ui.button('Apresentar proposta').props.onClick(); await ui.render.settle()
  const html = renderToStaticMarkup(ui.find('Previa').props.children)
  assert.match(html, /500\.000,00 líquidos · 24 meses/)
  assert.doesNotMatch(html, /3\.000\.000,00|Prazo acima de 180 dias/)
})
test('proposta sai para toda modalidade, com para que serve e cuidado', async t => {
  const ui = await setup(t)
  for (const { id } of modalities.MODALITIES) {
    await ui.count(1); await ui.change(1, modalities.newColumn(id)); await ui.confirm()
    ui.button('Apresentar proposta').props.onClick(); await ui.render.settle()
    const html = renderToStaticMarkup(ui.find('Previa').props.children)
    assert.match(html, /<b>Cuidado:<\/b> \S/, id); assert.doesNotMatch(html, /undefined|\bNaN\b|na calculadora|do topo|Compare com/, id)
    ui.find('Previa').props.onClose(); await ui.render.settle()
  }
})
test('proposta do BNDES Giro fala do IOF e da receita, não de item financiado', async t => {
  const ui = await setup(t)
  const folha = async col => {
    await ui.count(1); await ui.change(1, col); await ui.confirm()
    ui.button('Apresentar proposta').props.onClick(); await ui.render.settle()
    const html = renderToStaticMarkup(ui.find('Previa').props.children)
    ui.find('Previa').props.onClose(); await ui.render.settle()
    return html
  }
  const giro = await folha({ ...modalities.newColumn('bndes'), bUso: 'giro' })
  assert.match(giro, /BNDES Giro/); assert.match(giro, /Há IOF, descontado do valor que entra no caixa\. A linha atende empresa com receita/)
  assert.doesNotMatch(giro, /item financiado/)
  assert.match(await folha(modalities.newColumn('bndes')), /O item financiado e a empresa precisam se enquadrar/)
})
test('gráfico Bullet inclui ponto inicial zero e pagamento final', async t => {
  const ui = await setup(t)
  await ui.count(2); await ui.change(2, modalities.newColumn('giro-cdi'))
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, system: 'bullet' }); await ui.render.settle()
  const lines = [...renderToStaticMarkup(ui.find('Results')).matchAll(/<polyline points="([^"]+)"/g)]
  assert.equal(lines.length, 2)
  for (const line of lines) assert.equal(line[1].split(' ').length, 2)
})
test('aplicação financeira: regime na linha mestra, bloco da aplicação e crédito x caixa por coluna', async t => {
  const ui = await setup(t)
  const fields = ui.find('InvestmentFields'); fields.props.set({ ...fields.props.invest, on: true }); await ui.render.settle()
  const shared = ui.find('SharedFields'); shared.props.set({ ...shared.props.shared, regime: 'simples' }); await ui.render.settle()
  const html = renderToStaticMarkup(ui.render.value)
  for (const label of ['Regime tributário da empresa', 'Comparar com aplicação financeira', 'Rendimento líquido', 'IR retido na fonte (imposto final)', 'Tomar o crédito e manter o caixa aplicado', 'Crédito ou caixa próprio?']) assert.ok(html.includes(label), label)
  assert.ok(/sobra mantendo o caixa aplicado|sobra usando o caixa próprio/.test(html))
  assert.doesNotMatch(html, /compensa|melhor usar o caixa/)
})


test('resultado usa matriz única, resumo e parcelas com data e valor', async t => {
  const ui = await setup(t)
  const html = renderToStaticMarkup(ui.find('Results'))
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
  const html = renderToStaticMarkup(ui.render.value)
  assert.match(html, /Ajuda: Como usar o comparador/)
  assert.match(html, /Ajuda: Como ler CET e custo projetado/)
  assert.match(html, /Ajuda: Comparar pelo mesmo valor líquido/)
  assert.doesNotMatch(html, /menor CET|menor custo|vencedor/i)
  assert.doesNotMatch(html, /o que foi digitado nela fica guardado/)
  assert.doesNotMatch(html, /Valores iniciais são exemplos/)
  for (const warning of ['resultados são preliminares', 'não CET certificado do contrato', 'não é CET', 'Projeção, não taxa futura garantida', 'sem classificação']) assert.ok(html.includes(warning), warning)
  const source = await readFile(new URL('../src/CreditComparison.jsx', import.meta.url), 'utf8')
  assert.match(source, /CET da parte fixa \(mesmo contrato com CDI zero/)
  assert.match(source, /o que foi digitado nela fica guardado/)
  const matrixSource = await readFile(new URL('../src/CreditMatrix.jsx', import.meta.url), 'utf8')
  assert.match(matrixSource, /As taxas começam em branco/)
})

test('cotação individual exibe resultado sem inventar concorrente e preserva cálculo ao alternar quantidade', async t => {
  const ui = await setup(t)
  const choose = n => ui.count(n)
  await choose(1)
  // Roteiro de 21/11/2026: o quadro do resultado tem o mesmo título com uma ou com várias operações.
  assert.match(renderToStaticMarkup(ui.render.value), /Resultado e proposta ao cliente/)
  const single = ui.find('Results')
  assert.equal(single.props.results.length, 1)
  const baseline = JSON.stringify(single.props.results[0])
  const html = renderToStaticMarkup(single)
  assert.match(html, /credit-single-matrix/)
  assert.match(renderToStaticMarkup(ui.card(1)), /<span>Operação<\/span>/)
  assert.match(html, /Cotação individual/)
  assert.match(html, /Cotação da operação/)
  assert.doesNotMatch(html, /segunda mais barata|a menos.*que|Diferença de custo para a linha 1|vencedor|menor custo|menor CET/i)
  assert.match(html, /Necessidade do Cliente|Custo sobre o líquido/)
  for (const n of [5, 2, 1]) {
    await choose(n)
    assert.equal(ui.find('Results').props.results.length, n)
    assert.equal(JSON.stringify(ui.find('Results').props.results[0]), baseline)
  }
})

test('nome aprovado identifica a tela, apresentação, navegação e busca, com um envelope no resultado', async t => {
  const ui = await setup(t)
  const heading = nodes(ui.render.value).find(n => n.props?.id === 'credit-title')
  assert.equal(text(heading), 'Necessidade do Cliente')
  const source = await readFile(new URL('../src/CreditComparison.jsx', import.meta.url), 'utf8')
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
  assert.equal(ui.find('Results').props.cdi, 13.5)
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
test('slide do modo Apresentar: um cartão por operação, todos iguais e na ordem, sem selo', async t => {
  const ui = await setup(t, { props: { apresentacao: true } })
  await ui.count(5)
  await ui.change(5, { fDays: '180' })
  const results = ui.find('Results').props.results
  const html = renderToStaticMarkup(ui.find('Results'))
  assert.doesNotMatch(html, /menor custo|menor CET|vencedor|a mais que/i)
  const cards = [...html.matchAll(/<article class="credit-final-card">([\s\S]*?)<\/article>/g)].map(m => m[1])
  assert.equal(cards.length, 5)
  results.forEach((r, i) => {
    assert.ok(cards[i].includes(`<h4>${i + 1}. ${r.label}</h4>`), `ordem ${i + 1}`)
    for (const v of [r.cost, r.total, r.net]) assert.ok(cards[i].includes(reais(v)), reais(v))
  })
  const costs = cells(html, 'credit-table credit-matrix', 'Custo sobre o líquido')
  results.forEach((r, i) => assert.equal(costs[i], reais(r.cost), `quadro ${i + 1}`))
  const cets = cells(html, 'credit-table credit-matrix', 'CET estimado · parte fixa (regra do BC) · a.a.')
  assert.match(cets[2], /custo efetivo com NDF.*estimado/)
  assert.doesNotMatch(cets[0], /NDF/)
  assert.equal(ui.gravados.length, 0, 'slide não grava por cima da calculadora')
})
test('tipos de taxa misturados: a leitura avisa que o CET não se compara direto, sem apontar operação', async t => {
  const ui = await setup(t)
  await ui.change(1, modalities.newColumn('giro-cdi'))
  const html = renderToStaticMarkup(ui.find('Results'))
  const reading = html.match(/<section class="credit-analysis credit-reading">([\s\S]*?)<\/section>/)[1]
  assert.match(reading, /tipos diferentes de taxa/)
  assert.match(reading, /sem classificação/)
  assert.doesNotMatch(reading, /menor CET|menor custo|vencedor/i)
  assert.doesNotMatch(ui.matrix(), /menor/)
  assert.doesNotMatch(html + ui.matrix(), /menos o valor contratado/)
})
// Sem selo (19/12/2026): matriz e tabela mostram o CET de cada operação, e o 4131 diz "estimado" uma vez só na célula.
test('sem selo de CET: matriz e tabela só com os números, 4131 estimado uma vez', async t => {
  const ui = await setup(t)
  const html = renderToStaticMarkup(ui.find('Results'))
  const tb = cells(html, 'credit-table credit-matrix', 'CET estimado · parte fixa (regra do BC) · a.a.')
  assert.equal(tb.length, 3)
  assert.doesNotMatch(html + ui.matrix(), /menor CET|menor custo|credit-mx-pill/i)
  assert.equal(tb[2].match(/estimado/g).length, 1)
})
test('cotação individual do 4131 diz que o custo efetivo com NDF é estimado', async t => {
  const ui = await setup(t)
  await ui.count(1)
  await ui.change(1, modalities.newColumn('4131'))
  assert.match(ui.matrix(), /Custo efetivo com NDF, na mesma base das outras linhas\. Estimado/)
  assert.doesNotMatch(ui.matrix(), /menor CET|menor custo/)
})
test('4131 com NDF entra na comparação com a conta da calculadora 4131 e disputa o CET com os prefixados', () => {
  const shared = { ...modalities.initialShared('2026-12-15', '1.000.000,00'), term: '36', grace: '0', system: 'price' }
  const results = modalities.evaluateAll(modalities.DEFAULT_MODALITIES.map(modalities.newColumn).slice(0, 4), shared, { cdi: 14.90 })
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
test('cartão responde quanto entra, quanto paga e quanto custa com os números da operação', async t => {
  const ui = await setup(t)
  await ui.count(1)
  const [r] = ui.find('Results').props.results, html = ui.matrix()
  for (const [rotulo, valor] of [['Entra no caixa', r.net], ['Parcela', r.firstPayment], ['Paga no total', r.total], ['Custo em reais', r.cost]]) assert.ok(html.includes(`<dt>${rotulo}</dt><dd>${reais(valor)}`), rotulo)
})
test('sem linha do tempo (21/11/2026); as gavetas guardam o que quase nunca muda', async t => {
  const ui = await setup(t)
  assert.equal(nodes(ui.render.value).find(n => n.type?.name === 'LinhaDoTempo'), undefined)
  assert.doesNotMatch(renderToStaticMarkup(ui.render.value), /Linha do tempo/)
  const html = renderToStaticMarkup(ui.render.value)
  const drawer = html.match(/<details class="lm-details"[^>]*>([\s\S]*?)<\/details>/)[1]
  for (const id of ['credit-shared-start', 'credit-shared-praca', 'credit-shared-regime']) assert.ok(drawer.includes(`id="${id}"`), id)
  assert.match(drawer, /Paga o adicional de 10% do IRPJ/)
  assert.match(drawer, /liberação em 10\/11\/2026 · Nacional \(BR\) · Lucro Presumido · com adicional de IRPJ/)
  for (const id of ['credit-shared-value', 'credit-shared-term', 'credit-shared-grace', 'credit-shared-system']) assert.ok(!drawer.includes(`id="${id}"`) && html.includes(`id="${id}"`), id)
})
test('cenários e comparações: um bloco só, antes do resultado, com o CDI quando há pós-CDI', async t => {
  const ui = await setup(t)
  const block = () => nodes(ui.render.value).find(n => n.type === 'details' && n.props.className === 'credit-scenarios')
  assert.equal(block().props.open, false, 'sem pós-CDI e sem opção marcada, a gaveta começa fechada')
  assert.match(text(block().props.children[0]), /nenhuma opção marcada/)
  await ui.change(2, modalities.newColumn('giro-cdi'))
  for (const label of ['Cenários do CDI', 'Comparar com aplicação financeira', 'Comparar pelo mesmo valor líquido']) assert.ok(renderToStaticMarkup(block()).includes(label), label)
  assert.match(text(block().props.children[0]), /Cenários e comparações · cenário do CDI: Base/)
  const html = renderToStaticMarkup(ui.render.value)
  assert.ok(html.indexOf('credit-scenarios') > html.indexOf('credit-cards') && html.indexOf('credit-scenarios') < html.indexOf('credit-outcome'))
})
test('a tela segue a ordem do roteiro, com os nomes padrão, e termina na referência de mercado', async () => {
  const source = await readFile(new URL('../src/CreditComparison.jsx', import.meta.url), 'utf8')
  const screen = source.slice(source.indexOf('export default function CreditComparison'))
  const order = ['<SharedFields ', "step(2, 'Encargos')", 'className="credit-scenarios"', "step(3, 'Resultado e proposta ao cliente')", 'Premissas, limites e fonte do IOF', '<ReferenciaMercado '].map(piece => screen.indexOf(piece))
  assert.ok(order.every((at, k) => at > 0 && (k === 0 || at > order[k - 1])), `blocos na ordem do roteiro: ${order}`)
  assert.match(source, /title=\{step\(1, 'Demanda do cliente'\)\}/)
  // Regra de 23/11/2026: o gráfico termina no prazo da operação mais longa da comparação.
  assert.match(screen, /<ReferenciaMercado tipos=\{\[[^\n]*'pre', usesCdi && 'pos'\]\.filter\(Boolean\)\}\s*prazoMeses=\{Math\.max\(0, \.\.\.visible\.map\(col => Number\.parseInt\(col\.term \|\| shared\.term, 10\)\)[^\n]*\} \/>\s*<\/section><\/div>\s*\}\s*$/, 'referência de mercado é o último bloco e termina no prazo')
  const matrixSource = await readFile(new URL('../src/CreditMatrix.jsx', import.meta.url), 'utf8')
  for (const label of ['TAC e fee na liberação', 'Outros, em cada pagamento']) assert.ok(matrixSource.includes(`'${label}'`), label)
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
