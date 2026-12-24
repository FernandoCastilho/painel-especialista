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
import * as model from '../src/contaGarantida.js'
import * as lm from '../src/linhaMestra.js'
import { parseMoneyInput } from '../src/moneyInput.js'
import { CALCULATOR_CATALOG } from '../src/calculatorGroups.js'

const require = createRequire(import.meta.url)
// Isolate product state tests from the expansion shell; dialog behavior has separate tests.
const panelStub = ({ title, children }) => React.createElement('section', null, React.createElement('h3', null, title), children)

const CalculatorHelp = ({ title, label }) => React.createElement('button', { type: 'button', 'aria-label': `Ajuda: ${title || label}`, 'aria-expanded': false }, '?')
// As peças do roteiro (21/11/2026) são funções simples, sem estado: o teste abre cada uma para ler o que ela mostra.
const ROTEIRO = ['Resultado', 'Respostas', 'ComposicaoDoCusto']
const open = el => el && typeof el.type === 'function' && ROTEIRO.includes(el.type.name) ? el.type(el.props) : el
const nodes = el => Array.isArray(el) ? el.flatMap(nodes) : el && typeof el === 'object' ? [open(el), ...nodes(open(el).props?.children)] : []
const textOf = el => Array.isArray(el) ? el.map(textOf).join('') : el && typeof el === 'object' && open(el) !== el ? textOf(open(el)) : el && typeof el === 'object' ? el.type === CalculatorHelp || String(el.props?.className ?? '').split(/\s+/).includes('sr-only') ? '' : (el.type === panelStub ? el.props.title : '') + textOf(el.props?.children) : typeof el === 'string' || typeof el === 'number' ? String(el) : ''
async function setup(t) {
  const deps = { './CetExemplo.jsx': { cetExplica: () => null }, react: React, './format.js': await import('../src/format.js'), './ComparativoAlongamento.jsx': () => null, './contaGarantida.js': { ...model, cgInitialForm: () => model.cgInitialForm('2026-11-05') }, './ContaGarantida.css': {}, './CalcPattern-conta-garantida.css': {}, './LinhaMestra.css': {}, './Roteiro.css': {}, './centavosDaTela.js': await import('../src/centavosDaTela.js'), './ReferenciaMercado.jsx': () => null, './faixaCurva.js': await import('../src/faixaCurva.js'), './linhaMestra.js': { ...lm, lmLoad: () => lm.lmDefaults('2026-11-05') }, './pracaContrato.js': await import('../src/pracaContrato.js'), './CalculatorHelp.jsx': CalculatorHelp, './EmailEnvelope.jsx': { EnvelopeEml: () => null }, './contaGarantidaEml.js': await import('../src/contaGarantidaEml.js'), './numeroBr.js': await import('../src/numeroBr.js'), './emprestimo.js': await import('../src/emprestimo.js'), './iofRules.js': await import('../src/iofRules.js') }
  for (const file of ['MoneyInput.jsx', 'LinhaMestra.jsx', 'Roteiro.jsx', 'ContaGarantida.jsx']) {
    const source = await readFile(new URL('../src/' + file, import.meta.url), 'utf8')
    const { code } = await transform(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
    const module = { exports: {} }
    runInNewContext(code, { module, exports: module.exports, require: withCalcBack(name => (name === './ExpandablePanel.jsx' ? panelStub : name === './CalculatorStandard.css' ? {} : deps[name]) ?? (name === './moneyInput.js' ? { formatMoneyText: value => value, parseMoneyInput } : require(name))) })
    deps['./' + file] = module.exports
  }
  let back = 0
  const render = hookRenderer(() => deps['./ContaGarantida.jsx'].default({ onBack: () => back++ }))
  t.after(() => render.close())
  await render.settle()
  return {
    render,
    text: () => textOf(render.value),
    get back() { return back },
    fields: () => nodes(render.value).filter(node => node.props?.id),
    // Valor e data da utilização única ficam na linha mestra comum (19/11/2026): o teste fala com o quadro pelo nome do campo.
    field: id => nodes(render.value).find(node => node.props?.id === 'cg-' + id) ?? (() => {
      const key = { amount: 'value', start: 'start' }[id], line = nodes(render.value).find(node => node.props?.prefix === 'cg' && node.props?.values)
      return key && line ? { type: 'linha-mestra', props: { id: 'cg-' + id, value: line.props.values[key], 'aria-invalid': !!line.props.errors?.[key], onChange: v => line.props.onChange(key, typeof v === 'object' ? v.target.value : v), onBlur: () => {} } } : undefined
    })(),
    button: text => nodes(render.value).find(node => node.type === 'button' && (node.props['aria-label'] || textOf(node)) === text),
    async change(id, value) { const node = this.field(id); assert.ok(node, id); node.props.onChange(typeof node.type === 'function' ? value : { target: { value, checked: value } }); await render.settle() },
    // Sair do campo: é quando o erro dele passa a aparecer.
    async blur(id) { const node = this.field(id); assert.ok(node, id); node.props.onBlur({ target: {} }); await render.settle() },
    alerts: () => nodes(render.value).filter(node => node.props?.role === 'alert'),
    async click(text) { const node = this.button(text); assert.ok(node, text); assert.notEqual(node.props.disabled, true); node.props.onClick(); await render.settle() },
  }
}

test('abre na tabela do mês e aplica o mesmo custo a tomadas e amortizações', async t => {
  const h = await setup(t)
  assert.equal(h.button('Tabela do mês')?.props['aria-pressed'], true)
  assert.equal(h.field('month').props.value, '2026-11')
  assert.equal(h.fields().filter(node => /^cg-row-2026-11-..-draw$/.test(node.props.id)).length, 30)
  await h.change('rate', '3')
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('row-2026-11-05-draw', '100.000')
  await h.change('row-2026-11-10-payment', '40.000')
  await h.change('row-2026-11-15-payment', '60.000')
  assert.match(h.text(), /Resultado estimado do período/)
  assert.match(h.text(), /1\.245,60/)
  await h.change('row-2026-11-15-payment', '60.001')
  assert.match(h.text(), /supera o saldo utilizado/)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('row-2026-11-15-payment', '60.000')
  await h.change('month', '2028-02')
  assert.equal(h.fields().filter(node => /^cg-row-2028-02-..-draw$/.test(node.props.id)).length, 29)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('month', '2026-11')
  assert.equal(h.field('row-2026-11-05-draw').props.value, '100.000')
  assert.match(h.text(), /1\.245,60/)
})

test('inicia com o valor da linha mestra e sem taxa presumida, taxa vazia impede resultado e não oferece capitalização', async t => {
  const h = await setup(t)
  await h.click('Utilização única')
  assert.equal(h.field('rate').props.value, '')
  // Valor utilizado vem da linha mestra comum: padrão de R$ 3.000.000,00 (pedido de 21/11/2026; antes, R$ 1.000.000,00).
  assert.equal(h.field('amount').props.value, '3.000.000,00')
  assert.equal(h.field('capitalization'), undefined)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  assert.equal(h.field('limit').props.value, '')
  const help = nodes(h.render.value).find(node => node.type === CalculatorHelp && node.props.title === 'Conta Garantida')
  // Tela limpa (21/11/2026): o aviso de estimativa foi para o "?" do título.
  for (const aviso of [/Estimativa para operação adimplente e rotativa/, /Não é extrato nem cotação bancária/, /O CET aparece quando você informa o limite contratado/]) {
    assert.match(renderToStaticMarkup(help.props.children), aviso)
    assert.doesNotMatch(h.text(), aviso)
  }
  assert.match(renderToStaticMarkup(help.props.children), /Juros e IOF são pagos à parte, nunca incorporados ao saldo/)
  assert.doesNotMatch(h.text(), /Juros e IOF são pagos à parte, nunca incorporados ao saldo/)
  assert.equal(h.button('Utilização única').props['aria-pressed'], true)
  // Ao abrir, nenhum campo em erro: só a orientação neutra do que preencher.
  assert.equal(h.alerts().length, 0)
  assert.deepEqual(h.fields().filter(node => node.props['aria-invalid'] === true).map(node => node.props.id), [])
  assert.match(h.text(), /Preencha valor, taxa e prazo para ver o resultado\./)
  assert.doesNotMatch(h.text(), /Preencha ou corrija os campos sinalizados/)
  assert.doesNotMatch(h.text(), /Campo vazio não é zero|Use o formato brasileiro|para determinar o IOF/)
  // Passou pelo campo e saiu sem preencher: o erro dele aparece, com o mesmo texto de antes.
  await h.blur('rate')
  assert.equal(h.field('rate').props['aria-invalid'], true)
  assert.equal(h.field('amount').props['aria-invalid'], false)
  assert.match(h.text(), /Informe um percentual de 0 a 100\. Campo vazio não é zero\./)
  assert.match(h.text(), /Preencha ou corrija os campos sinalizados/)
  assert.doesNotMatch(h.text(), /Preencha valor, taxa e prazo/)
  // Apagou o valor da linha mestra: o erro dele aparece.
  await h.change('amount', '')
  assert.equal(h.field('amount').props['aria-invalid'], true)
  assert.equal(h.field('taxProfile').props['aria-invalid'], true)
  assert.match(h.text(), /Informe o valor total da operação para determinar o IOF\./)
  await h.change('amount', '100.000')
  await h.change('rate', '3')
  assert.match(h.text(), /Resultado estimado do período/)
  assert.match(h.text(), /1\.462,00/)
  await h.change('rate', '')
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
})

test('trocar modos, editar, adicionar/remover repetidamente e voltar sem efeitos externos', async t => {
  const h = await setup(t)
  await h.click('Utilização única')
  await h.change('amount', '100.000')
  await h.change('rate', '3')
  await h.click('Lançamentos por dia')
  assert.equal(h.field('amount'), undefined)
  await h.change('row-first-draw', '10.000')
  await h.click('+ Adicionar lançamento')
  await h.change('row-entry-1-draw', '5.000')
  await h.click('+ Adicionar lançamento')
  await h.change('row-entry-2-payment', '15.000')
  assert.match(h.text(), /Resultado estimado do período/)
  await h.click('Remover lançamento 2')
  assert.match(h.text(), /supera o saldo utilizado/)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.click('Remover lançamento 2')
  assert.equal(h.button('Remover lançamento 1').props.disabled, true)
  await h.click('Utilização única')
  assert.equal(h.field('amount').props.value, '100.000')
  assert.match(h.text(), /1\.462,00/)
  // O "‹ Voltar" fica no topo do painel (App.jsx), não dentro da calculadora.
  assert.equal(h.back, 0)
})

test('prazo por data, erros inline, feriados e IOF automático operam sem resultados antigos', async t => {
  const h = await setup(t)
  await h.click('Utilização única')
  await h.change('amount', '1000')
  await h.change('rate', '3')
  await h.change('dateMode', 'end')
  await h.change('end', '2026-11-04')
  assert.equal(h.field('end').props['aria-invalid'], false)
  await h.blur('end')
  assert.equal(h.field('end').props['aria-invalid'], true)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('end', '2026-11-15')
  await h.change('dayCount', 'business')
  assert.ok(h.field('holidays'))
  await h.change('holidays', '2026-02-30')
  await h.blur('holidays')
  assert.equal(h.field('holidays').props['aria-invalid'], true)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('holidays', '2026-11-09')
  await h.change('taxProfile', 'manual')
  assert.equal(h.field('iofDaily'), undefined)
  assert.equal(h.field('iofAdditional'), undefined)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('taxProfile', 'pj')
  assert.match(h.text(), /Resultado estimado do período/)
})

test('Simples exige confirmação e a validação continua rejeitando operação não suportada', async t => {
  const h = await setup(t)
  await h.click('Utilização única')
  await h.change('amount', '1000')
  await h.change('rate', '0')
  await h.change('taxProfile', 'simples')
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('operationValue', '30000')
  await h.change('eligible', true)
  assert.match(h.text(), /Resultado estimado do período/)
  const unsupported = model.parseContaGarantidaForm({ ...model.cgInitialForm('2026-11-05'), amount: '1000', rate: '0', status: 'unsupported' })
  assert.equal(unsupported.result, null)
  assert.match(unsupported.errors.status, /regras próprias/)
})

test('taxa mensal simplificada preserva os encargos de 2% por 10 dias e o enquadramento de IOF', async t => {
  const h = await setup(t)
  await h.click('Utilização única')
  for (const id of ['status', 'rateBase', 'conversion']) assert.equal(h.field(id), undefined, id)
  const rateLabel = nodes(h.render.value).find(node => node.type === 'label' && node.props.htmlFor === 'cg-rate')
  assert.equal(textOf(rateLabel), 'Taxa de juros (% a.m.)') // nome padrão dos encargos no roteiro (21/11/2026)
  assert.equal(h.field('taxProfile').props.value, 'pj')
  // Sem valor informado, só a regra geral de PJ é oferecida; o Simples só aparece em operação de até R$ 30 mil.
  assert.equal(h.field('taxProfile').props.children.length, 1)
  await h.change('amount', '100.000')
  await h.change('rate', '2')
  await h.change('duration', '10')
  assert.equal(h.field('rate').props.value, '2')
  assert.equal(h.field('taxProfile').props.children.length, 1)
  const original = model.parseContaGarantidaForm({ ...model.cgInitialForm('2026-11-05'), amount: '100.000', rate: '2', duration: '10', rateBase: '30', conversion: 'proportional', status: 'performing' })
  assert.equal(original.result.ok, true)
  // Roteiro de 21/11/2026: "Quanto usou" e "Quanto paga para cobrir" nas respostas; juros, IOF diário, IOF adicional,
  // custo total e saldo devedor final em "Do que é feito o custo". Os valores são os mesmos do quadro antigo.
  const shown = className => nodes(nodes(h.render.value).find(node => node.props?.className === className)).filter(node => node.type === 'dd').map(textOf)
  const brl = value => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const actual = [shown('rt-answers')[0], shown('rt-parts')[4], ...shown('rt-parts').slice(0, 4)]
  assert.deepEqual(actual, [original.result.totals.draw, original.result.balance, original.result.totals.interest, original.result.totals.dailyIof, original.result.totals.additionalIof, original.result.totals.cost].map(brl))
  assert.equal(actual[2], brl(666.67))
  assert.equal(actual[3], brl(82))
  assert.equal(actual[4], brl(380))
  assert.equal(actual[5], brl(1128.67))
  // "Quanto paga para cobrir" = valor utilizado + custo total, sem conta nova.
  assert.equal(shown('rt-answers')[2], brl(101128.67))
  // A resposta principal repete o custo total, sem conta nova.
  const answer = nodes(h.render.value).find(node => node.props?.className === 'rt-answer-main')
  assert.match(textOf(answer), new RegExp(brl(1128.67).replace(/[.$]/g, '\\$&')))
  await h.change('amount', '1000')
  assert.equal(h.field('taxProfile').props.children.length, model.CG_TAX_PROFILES.length)
  await h.change('taxProfile', 'simples')
  assert.ok(h.field('operationValue'))
  assert.ok(h.field('eligible'))
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
})

test('paginação diária e estrutura acessível renderizada sem navegador', async t => {
  const h = await setup(t)
  await h.click('Utilização única')
  await h.change('amount', '1000')
  await h.change('rate', '1')
  await h.change('duration', '70')
  assert.match(h.text(), /Página 1 de 3/)
  assert.equal(h.button('Anterior').props.disabled, true)
  await h.click('Próxima')
  await h.click('Próxima')
  assert.match(h.text(), /Página 3 de 3/)
  assert.equal(h.button('Próxima').props.disabled, true)
  await h.change('duration', '10')
  assert.match(h.text(), /Página 1 de 1/)
  const html = renderToStaticMarkup(h.render.value)
  assert.match(html, /aria-label="Tabela diária, role horizontalmente/)
  assert.match(html, /scope="col"/)
  assert.match(html, /scope="row"/)
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
  assert.equal(ids.length, new Set(ids).size)
  for (const id of [...html.matchAll(/\bfor="([^"]+)"/g)].map(m => m[1])) assert.ok(ids.includes(id), `label ${id} deve apontar para controle`)
})

test('rota e documento de busca apontam à calculadora certa', async () => {
  assert.equal(CALCULATOR_CATALOG.find(calc => calc.id === 'conta-garantida')?.title, 'Conta Garantida')
  const { buildSearchIndex } = await import('../scripts/build-search-index.mjs')
  const index = await buildSearchIndex()
  const entry = index.documents.find(d => d.id === 'page:ContaGarantida.jsx')
  assert.equal(entry.route, 'calculadora/conta-garantida')
  assert.match(entry.body, /amortiza/i)
})

test('CET do art. 6º: sem limite pede o limite; com limite mostra 30 dias ao ano e ao mês, com aviso de conferir a norma', async t => {
  const h = await setup(t)
  await h.click('Utilização única')
  await h.change('amount', '100.000')
  await h.change('rate', '2,0049')
  assert.match(h.text(), /Qual é a taxa\s*2,00% a\.m\./)
  assert.equal(h.field('rate').props.value, '2,0049')
  await h.change('rate', '3')
  assert.match(h.text(), /Sem CET: informe o limite contratado/)
  assert.doesNotMatch(h.text(), /CET \(art\. 6º · 30 dias sobre o limite\)/)
  await h.change('limit', '100.000')
  // Recálculo independente: limite 100.000 menos IOF adicional de 0,38% na liberação; no 30º dia volta 100.000 + juros 3% × 30/30 + IOF 0,0082% × 30.
  const payment = 100000 + 3000 + 100000 * 0.000082 * 30
  const expected = Math.pow(payment / (100000 - 380), 365 / 30) - 1
  const pct = n => (n * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  assert.match(h.text(), /CET \(art\. 6º · 30 dias sobre o limite\)/)
  assert.ok(h.text().includes(`${pct(expected)}% a.a.`), pct(expected))
  assert.ok(h.text().includes(`${pct(Math.pow(1 + expected, 1 / 12) - 1)}% a.m.`))
  assert.equal(pct(expected), '54,49')
  const cetHelp = nodes(h.render.value).find(node => node.type === CalculatorHelp && node.props.title === 'Como calculamos o CET')
  assert.match(renderToStaticMarkup(cetHelp.props.children), /texto oficial conferido em 11\/11\/2026/)
  // O limite não muda o resultado do período.
  assert.match(h.text(), /1\.462,00/)
  await h.change('limit', '0')
  await h.blur('limit')
  assert.equal(h.field('limit').props['aria-invalid'], true)
  assert.doesNotMatch(h.text(), /Resultado estimado do período/)
  await h.change('limit', '')
  assert.match(h.text(), /Sem CET: informe o limite contratado/)
})
