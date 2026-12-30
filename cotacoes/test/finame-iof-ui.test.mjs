// BNDES Finame Materiais com grade de cenários (11/12/2026): a comparação antiga de 2 custos
// ("Comparar com outro custo", fm-compare, fm-rate-tfc/tfb, compareFinamePair na tela) foi removida
// por decisão da proposta — a grade é a comparação agora, com prazo, carência e custo por coluna.
// Os testes abaixo foram reescritos para a grade; o que era travas do motor continua coberto
// (o teste de "mesma data/mesma faixa" virou unidade de compareFinamePair, já coberto também
// em finame-pos-fixado.test.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import React from 'react'
import { hookRenderer } from './helpers/hooks.mjs'
import { fonteUnica } from './helpers/fonteModulo.mjs'

const require = createRequire(import.meta.url)
const abrir = el => el && typeof el === 'object' && typeof el.type === 'function' && /^FinameMateriais/.test(el.type.name) ? abrir(el.type(el.props)) : el
const nodes = el => Array.isArray(el) ? el.flatMap(nodes) : el && typeof el === 'object' ? [abrir(el), ...nodes(abrir(el)?.props?.children)] : []
const text = el => Array.isArray(el) ? el.map(text).join(' ') : el && typeof el === 'object' ? text(abrir(el)?.props?.children) : el == null || typeof el === 'boolean' ? '' : String(el)
const norm = s => String(s).replace(/\s+/g, ' ').trim()
async function setup(t, overrides = {}, props = {}, trocar = item => item) {
  const series = { C01: { points: [['2026-11-06', 11]] }, C02: { points: [['2026-11-06', 11.5]] }, C03: { points: [['2026-11-06', 10]] }, C04: { points: [['2026-11-06', 10.5]] }, TFB_36_90: { points: [['2026-11-06', 11]] }, TFB_60_90: { points: [['2026-11-06', 12]] }, TFB_84_90: { points: [['2026-11-06', 13]] }, ...overrides }
  const deps = { './CetExemplo.jsx': { cetExplica: () => null }, './ExpandablePanel.jsx': { __esModule: true, default: () => null }, './BndesCompare.jsx': { __esModule: true, default: () => null }, './FinameComparisonLayout.css': {}, './CalculatorIcons.jsx': { FinameIcon: () => null }, react: React, './MoneyInput.jsx': { __esModule: true, default: () => null }, './Estado.jsx': { __esModule: true, default: () => null }, './useHolidays.js': { useHolidays: () => ({ ctx: {} }) }, './glossary.js': await import('../src/glossary.js'), './CalculatorHelp.jsx': { __esModule: true, default: () => null }, './useDataFile.js': { useDataFile: () => ({ status: 'ready', data: { series } }) }, './useMacro.js': { useMacro: () => ({ data: {} }) } }
  deps['./useCurves.js'] = { useCurves: () => ({ data: { br: { sourceDate: '2026-11-06', curves: { '2026-11-06': [[21, 11], [1008, 13], [2520, 15]] } } } }) }
  deps['./bndesHistorico.js'] = await import('../src/bndesHistorico.js')
  deps['./centavosDaTela.js'] = await import('../src/centavosDaTela.js')
  for (const component of ['FluxoPagamentos', 'ReferenciaMercado', 'EmailEnvelope', 'WhatsAppCotacao', 'BndesDetails', 'BndesQuadro', 'BndesEnvios', 'PracaContratoBusca']) deps[`./${component}.jsx`] = { __esModule: true, default: () => null }
  deps['./EmailEnvelope.jsx'].EmailEnvelopePdf = () => null
  deps['./BndesPecas.css'] = {}
  deps['./bndesFluxo.js'] = await import('../src/bndesFluxo.js')
  for (const name of ['moneyInput', 'emprestimo', 'bndes', 'finameMateriais', 'finamePosFixado', 'holidays', 'finameFunding', 'format', 'pracaContrato', 'multiSeries', 'numeroBr']) deps[`./${name}.js`] = await import(`../src/${name}.js`)
  const cenarios = await import('../src/finameCenarios.js')
  // `trocar` põe na grade totais e CETs de meio centavo, que o motor raramente devolve; o padrão não mexe em nada.
  deps['./finameCenarios.js'] = { ...cenarios, calcularCenarios: args => cenarios.calcularCenarios(args).map(trocar) }
  deps['./bndesMemoria.js'] = await import('../src/bndesMemoria.js')
  deps['./BndesVisita.jsx'] = { __esModule: true, default: () => null }
  deps['./bndesEml.js'] = await import('../src/bndesEml.js')
  deps['./FinameCenarios.css'] = {}
  deps['./FinameTelaGiro.css'] = {}
  deps['./BndesGiroTokens.css'] = {}
  deps['./contaGarantida.js'] = await import('../src/contaGarantida.js')
  const source = fonteUnica('FinameMateriais.jsx')
  const { code } = await transform(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
  const module = { exports: {} }
  const navigation = []
  let calculation
  const finame = deps['./finameMateriais.js'], funding = deps['./finameFunding.js'], pos = deps['./finamePosFixado.js']
  deps['./finameMateriais.js'] = { ...finame, simular(params) {
    const result = finame.simular(params)
    calculation.calls.push({ indice: calculation.conditions.length - 1, custo: params.custo, prazo: params.prazo, carencia: params.carencia, result })
    return result
  } }
  deps['./finamePosFixado.js'] = { ...pos, simularPos(params) {
    const result = pos.simularPos(params)
    calculation.calls.push({ indice: calculation.conditions.length - 1, custo: params.custo, prazo: params.prazo, carencia: params.carencia, result })
    return result
  } }
  deps['./finameFunding.js'] = { ...funding,
    finameSimulationParams(input) {
      const params = funding.finameSimulationParams(input)
      calculation.conditions.push({ indice: calculation.conditions.length, sistema: params.sistema, composicao: params.composicao, liberacao: params.liberacao, rate: { value: input.custoFinanceiro } })
      return params
    },
  }
  runInNewContext(code, { module, exports: module.exports, Date, require: name => name === './DateBR.jsx' ? { default: ({ id, value, onChange, min, max, ...aria }) => ({ type: 'input', props: { id, type: 'date', value, min, max, ...aria, onChange: e => onChange(e?.target?.value ?? e) } }) } : deps[name] ?? require(name) })
  const render = hookRenderer(() => {
    calculation = { calls: [], conditions: [] }
    return module.exports.default({ onBack() {}, onFundingView: view => navigation.push(view), ...props })
  })
  t.after(() => render.close())
  await render.settle()
  const field = id => nodes(render.value).find(node => node.props?.id === id)
  const byLabel = label => nodes(render.value).find(node => node.props?.['aria-label'] === label)
  const hasResult = () => nodes(render.value).some(node => node.props?.titulo === 'Fluxo de pagamentos')
  const change = async (id, value) => { const node = field(id); node.props.onChange(node.type === 'input' || node.type === 'select' || node.type === 'textarea' ? { target: { value, checked: value } } : value); await render.settle() }
  const changeLabel = async (label, value) => { byLabel(label).props.onChange({ target: { value } }); await render.settle() }
  const click = async pred => { nodes(render.value).find(pred).props.onClick(); await render.settle() }
  const simulation = () => calculation
  // Resultado do motor do cenário i (índice da grade); null quando o cenário não chegou ao motor.
  const result = i => calculation.calls.find(call => call.indice === i)?.result ?? null
  const cond = i => calculation.conditions.find(item => item.indice === i)
  const rateValue = i => byLabel(`Taxa de referência do cenário ${i + 1} em % a.a.`)?.props.value
  const addCenario = async () => click(node => node.props?.className === 'fm-cen-adicionar')
  const choose = async i => click(node => node.type === 'button' && node.props?.className === 'fm-cen-titulo' && norm(text(node)) === `Cenário ${i + 1}`)
  const resetRate = async sigla => click(node => node.type === 'button' && node.props?.className === 'fm-rate-reset' && norm(text(node)) === `Usar cotação ${sigla}`)
  const gradeRow = label => nodes(render.value).find(node => node.type === 'tr' && nodes(node).some(child => child.type === 'th' && text(child).trim().startsWith(label)))
  return { render, field, byLabel, hasResult, change, changeLabel, click, simulation, result, cond, rateValue, addCenario, choose, resetRate, gradeRow, navigation }
}

test('detalhes do contrato usam formalizacao para o cronograma e liberacao para o fluxo', async t => {
  const { change, changeLabel, hasResult, result } = await setup(t)
  await changeLabel('Carência do cenário 1 em meses', '0')
  await change('fm-data-lib', '2026-11-27')
  assert.equal(result(0).parcelas[0].vencimento, '2027-01-15')
  await change('fm-data-form', '2026-11-13')
  assert.equal(result(0).parcelas[0].vencimento, '2026-12-15')
  await change('fm-data-form', '2026-11-28')
  assert.equal(hasResult(), false)
})

test('FINAME abre com premissas fixas, IOF zero e ECG sempre à vista', async t => {
  const { render, field, hasResult, change, result, cond } = await setup(t)
  for (const id of ['fm-finame-eligible', 'fm-sis', 'fm-comp', 'fm-lib', 'fm-fgi-inc', 'fm-iof-fixo', 'fm-iof-diario']) assert.equal(field(id), undefined, id)
  assert.equal(hasResult(), true)
  assert.ok(nodes(render.value).some(node => node.props?.['aria-label'] === 'Grade de cenários'), 'grade de cenários à vista')
  const initial = result(0)
  assert.equal(cond(0).sistema, 'sac')
  assert.equal(cond(0).composicao, 'capitalizada')
  assert.equal(cond(0).liberacao, 90)
  assert.equal(initial.iof, 0)
  assert.match(text(render.value), /FINAME/)
  assert.equal(field('fm-rate-tfb'), undefined)
  await change('fm-fgi', true)
  const withFgi = result(0)
  assert.equal(withFgi.fgi.incorporado, false)
  assert.equal(withFgi.financiado, initial.financiado)
  assert.equal(withFgi.juros, initial.juros)
  assert.equal(withFgi.primeiraParcela, initial.primeiraParcela)
  assert.ok(Math.abs(withFgi.total - initial.total - withFgi.fgi.ecg) < 1e-6)
})

test('referências editáveis mudam as colunas da grade e reset recupera a cotação', async t => {
  const { changeLabel, addCenario, rateValue, result, resetRate, gradeRow } = await setup(t)
  await addCenario()
  await changeLabel('Custo financeiro do cenário 2', 'tfb')
  assert.ok(rateValue(0)); assert.ok(rateValue(1))
  const quoted = [result(0).total, result(1).total]
  await changeLabel('Taxa de referência do cenário 1 em % a.a.', '9,5')
  await changeLabel('Taxa de referência do cenário 2 em % a.a.', '10,5')
  const manual = [result(0).total, result(1).total]
  for (let i = 0; i < 2; i++) assert.notEqual(manual[i], quoted[i])
  const { nf } = await import('../src/format.js')
  assert.ok(text(gradeRow('Total pago')).includes(nf(manual[0], 2)))
  assert.ok(text(gradeRow('Custo total')).includes(nf(result(0).total - result(0).liberado, 2)))
  assert.ok(text(gradeRow('Diferença para o')).includes(nf(Math.abs(manual[1] - manual[0]), 2)), 'diferença é só a subtração dos totais')
  await resetRate('TFC'); await resetRate('TFB')
  assert.deepEqual([result(0).total, result(1).total], quoted)
  assert.equal(rateValue(0), '10,00')
  assert.equal(rateValue(1), '12,00')
})

test('taxas vazias, negativas e acima de 100 invalidam; zero explícito calcula', async t => {
  const { render, hasResult, changeLabel, cond, addCenario, result, rateValue } = await setup(t)
  for (const invalid of ['', '-1', '100,01', 'abc']) {
    await changeLabel('Taxa de referência do cenário 1 em % a.a.', invalid)
    assert.equal(hasResult(), false, `taxa inválida: ${invalid}`)
  }
  await changeLabel('Taxa de referência do cenário 1 em % a.a.', '0')
  assert.equal(hasResult(), true)
  assert.equal(cond(0).rate.value, 0)
  await addCenario()
  await changeLabel('Custo financeiro do cenário 2', 'tfb')
  await changeLabel('Taxa de referência do cenário 2 em % a.a.', '')
  assert.equal(hasResult(), true, 'o cenário escolhido continua calculando com erro só na outra coluna')
  const erro = nodes(render.value).find(node => node.props?.className === 'cx-error fm-cen-erro')
  assert.match(text(erro), /Cenário 2/)
  assert.match(text(erro), /taxa de 0 a 100%/)
  await changeLabel('Taxa de referência do cenário 2 em % a.a.', '0')
  assert.equal(result(1).ok, true)
  assert.equal(rateValue(1), '0')
})

test('trocar prazo ou porte descarta taxas manuais para não reaproveitar referência incompatível', async t => {
  const { change, changeLabel, addCenario, cond, rateValue } = await setup(t)
  await addCenario()
  await changeLabel('Custo financeiro do cenário 2', 'tfb')
  await changeLabel('Taxa de referência do cenário 1 em % a.a.', '5')
  await changeLabel('Taxa de referência do cenário 2 em % a.a.', '6')
  await changeLabel('Prazo do cenário 1 em meses', '72')
  assert.equal(cond(0).rate.value, 10.5)
  assert.equal(rateValue(0), '10,50')
  assert.equal(rateValue(1), '6', 'a taxa manual da outra coluna não muda')
  await changeLabel('Prazo do cenário 1 em meses', '60')
  assert.equal(rateValue(0), '10,00')
  assert.equal(rateValue(1), '6')
  await changeLabel('Taxa de referência do cenário 1 em % a.a.', '5')
  await changeLabel('Taxa de referência do cenário 2 em % a.a.', '6')
  await change('fm-porte', '2')
  assert.equal(cond(0).rate.value, 11)
  assert.equal(rateValue(0), '11,00')
  assert.equal(rateValue(1), '12,00')
})

// As travas de mesma data e mesma faixa do par TFC × TFB viviam na comparação de 2 custos, removida
// com a grade; o motor (compareFinamePair) continua com as travas e é testado direto aqui — a taxa
// manual não libera a comparação entre datas nem faixas incompatíveis.
test('taxas manuais não liberam comparação entre datas nem faixas incompatíveis', async () => {
  const { compareFinamePair, finameSimulationParams } = await import('../src/finameFunding.js')
  const liberacao = new Date(2026, 10, 21, 12)
  const params = prazo => finameSimulationParams({ valor: 1_000_000, participacao: 100, prazo, carencia: 3, custo: 'tfc', custoFinanceiro: 10, ipca: 0, taxaBndes: 1.25, taxaAgente: 3, periodicidade: 3, tac: 2600, fgi: null, dataLiberacao: liberacao, feriados: {}, calendarios: ['BR'] })
  const fake = () => null
  const semData = compareFinamePair(['tfc', 'tfb'], params(48),
    { tfc: { data: '2026-11-06', valor: 10, codigo: 'C03' }, tfb: { data: '2026-11-05', valor: 12, codigo: 'TFB_60_90' } },
    { tfc: '9', tfb: '9' }, fake)
  assert.equal(semData.ok, false)
  assert.match(semData.error, /mesma data/)
  const semFaixa = compareFinamePair(['tfc', 'tfb'], params(36),
    { tfc: { data: '2026-11-06', valor: 10, codigo: 'C03' }, tfb: { data: '2026-11-06', valor: 11, codigo: 'TFB_36_90' } },
    { tfc: '9', tfb: '9' }, fake)
  assert.equal(semFaixa.ok, false)
  assert.match(semFaixa.error, /mesma faixa/)
})

// Visual do Giro (28/12/2026): prazo, carência e custo também se editam em Dados e Encargos, sempre no cenário aberto.
test('Dados e Encargos editam só o cenário aberto e mostram os mesmos números da comparação', async t => {
  const { render, field, byLabel, change, changeLabel, addCenario, result, rateValue, click } = await setup(t)
  await addCenario()
  await changeLabel('Prazo do cenário 2 em meses', '60')
  const abrir = async n => click(node => node.type === 'button' && node.props?.['aria-pressed'] !== undefined && !node.props.className && norm(text(node)) === `Cenário ${n}`)
  await abrir(2)
  assert.equal(field('fm-prazo').props.value, '60')
  await change('fm-prazo', '36'); await change('fm-carencia', '6'); await change('fm-custo', 'tfb'); await change('fm-taxa', '9,5')
  assert.deepEqual([1, 2].map(n => byLabel(`Prazo do cenário ${n} em meses`).props.value), ['48', '36'])
  assert.deepEqual([1, 2].map(n => byLabel(`Carência do cenário ${n} em meses`).props.value), ['3', '6'])
  assert.deepEqual([1, 2].map(n => byLabel(`Custo financeiro do cenário ${n}`).props.value), ['tfc', 'tfb'])
  assert.deepEqual([rateValue(0), rateValue(1)], ['10,00', '9,5'])
  const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const quadro = () => text(nodes(render.value).find(node => node.props?.id === 'bq-resultado'))
  assert.ok(quadro().includes(brl(result(1).total)) && quadro().includes(brl(result(1).primeiraParcela)))
  // Partes do custo: cada uma com valor e porcentagem, e a soma fecha com o custo total.
  const r = result(1), partes = [r.juros, r.tac, r.iof], custo = r.total - r.liberado
  assert.ok(Math.abs(partes.reduce((soma, parte) => soma + parte, 0) - custo) < 0.005, 'as partes somam o custo total')
  for (const valor of [custo, ...partes, r.liberado - r.cet.liquido, r.cet.liquido, r.ultimaParcela]) assert.ok(quadro().includes(brl(valor)), brl(valor))
  assert.match(quadro(), /30 +parcelas +com amortização/)
  await abrir(1)
  assert.equal(field('fm-prazo').props.value, '48')
  assert.ok(quadro().includes(brl(result(0).total)))
  await change('fm-prazo', '500')
  assert.match(quadro(), /Confira os campos marcados/)
  assert.equal(nodes(render.value).find(node => node.props?.id === 'bq-dados').props.resumo, 'Revise os dados')
})

// 28/12/2026: com o custo Brasil Soberano a conta usa a taxa do programa (1,5%); o campo mostrava a da linha.
test('Taxa BNDES mostra a taxa que a conta usa em cada custo, e a digitada volta', async t => {
  for (const [produto, taxaDaLinha] of [['materiais', '1,25'], ['veiculos-onibus', '1,25'], ['bk-maquinas', '0,95']]) {
    const { field, change, changeLabel, addCenario, click, result, hasResult } = await setup(t, {}, { produto })
    const abrir = async n => click(node => node.props?.['aria-label'] === `Cenário ${n}: mostrar fluxo e e-mail`)
    const taxa = () => field('fm-bndes').props
    assert.equal(taxa().value, taxaDaLinha, produto)
    assert.ok(!taxa().readOnly)
    await changeLabel('Custo financeiro do cenário 1', 'tfb')
    const daLinha = result(0).total
    await changeLabel('Custo financeiro do cenário 1', 'cf')
    assert.equal(taxa().value, '1,50', produto)
    assert.equal(taxa().readOnly, true)
    const doPrograma = result(0).total
    await changeLabel('Custo financeiro do cenário 1', 'tfb')
    assert.equal(taxa().value, taxaDaLinha)
    assert.equal(result(0).total, daLinha)
    // Dois cenários com custos diferentes: o campo acompanha o cenário aberto, e a taxa digitada só vale fora do Soberano.
    await change('fm-bndes', '2')
    await addCenario()
    await changeLabel('Custo financeiro do cenário 2', 'cf')
    assert.equal(taxa().value, '2')
    await abrir(2)
    assert.equal(taxa().value, '1,50')
    assert.equal(result(1).total, doPrograma)
    await abrir(1)
    assert.equal(taxa().value, '2')
    assert.notEqual(result(0).total, daLinha)
    // Campo vazio não trava quem não usa a taxa digitada.
    await change('fm-bndes', '')
    assert.equal(hasResult(), false)
    await changeLabel('Custo financeiro do cenário 1', 'cf')
    assert.equal(hasResult(), true)
    assert.equal(result(0).total, doPrograma)
    await changeLabel('Custo financeiro do cenário 1', 'tfb')
    assert.equal(taxa().value, '')
  }
})

test('pós-fixados sem cotação nem Focus não calculam e a troca preserva as condições', async t => {
  const { field, byLabel, hasResult, changeLabel, navigation } = await setup(t)
  field('fm-valor').props.onChange('600.000,00')
  await changeLabel('Prazo do cenário 1 em meses', '36')
  await changeLabel('Carência do cenário 1 em meses', '5')
  assert.equal(hasResult(), true)
  assert.ok(field('fm-calendario-hipotetico'))
  for (const cost of ['tlp', 'lcd', 'tfbd']) {
    await changeLabel('Custo financeiro do cenário 1', cost)
    assert.equal(hasResult(), false)
    assert.equal(field('fm-ipca'), undefined)
    assert.equal(field('fm-valor').props.value, '600.000,00')
    assert.equal(byLabel('Prazo do cenário 1 em meses').props.value, '36')
    assert.equal(byLabel('Carência do cenário 1 em meses').props.value, '5')
    // Desde 19/11/2026 TLP, LCD e TFBD calculam nesta tela: sem cotação do painel nem Focus, não há resultado, mas o campo da taxa aparece.
    assert.ok(byLabel('Taxa de referência do cenário 1 em % a.a.'))
    assert.equal(navigation.length, 0)
    await changeLabel('Custo financeiro do cenário 1', 'tfc')
    assert.equal(hasResult(), true)
  }
})

test('Finame preserva campos, mantém a cotação sem logo e remove os botões de exportação', async t => {
  const h = await setup(t)
  for (const id of ['fm-valor', 'fm-part', 'fm-porte', 'fm-bndes', 'fm-agente', 'fm-tac', 'fm-per', 'fm-fgi']) assert.ok(h.field(id), id)
  assert.ok(h.byLabel('Prazo do cenário 1 em meses'), 'prazo na grade')
  assert.ok(h.byLabel('Custo financeiro do cenário 1'), 'custo na grade')
  const all = nodes(h.render.value)
  assert.equal(all.some(node => node.props?.className === 'fm-print-actions'), false)
  assert.doesNotMatch(text(h.render.value), /Apresentar simulação|Imprimir PDF/)
  await h.addCenario()
  await h.changeLabel('Custo financeiro do cenário 2', 'tfb')
  assert.ok(h.result(1)?.ok)
  await h.changeLabel('Taxa de referência do cenário 1 em % a.a.', '9,5')
  assert.match(text(h.render.value), /Taxa manual/i)
  await h.change('fm-fgi', true)
  assert.ok(h.field('fm-fgipct'))
  assert.equal(h.result(0).fgi.incorporado, false)
  await h.changeLabel('Prazo do cenário 1 em meses', '36')
  assert.equal(h.result(0)?.ok, true, 'prazo de 36 meses recalcula na grade')
  await h.changeLabel('Taxa de referência do cenário 1 em % a.a.', '')
  assert.equal(h.hasResult(), false, 'sem taxa no cenário escolhido não há resultado')
})

// 24/12/2026: a taxa do painel aparece com duas casas, mas a conta usa a taxa cheia. Passar pelo campo não a troca pela arredondada.
test('taxa do painel com duas casas na tela e taxa cheia na conta, mesmo ao clicar e sair do campo', async t => {
  const { render, byLabel, rateValue, cond, gradeRow, addCenario, changeLabel } = await setup(t, { C03: { points: [['2026-11-06', 14.1922]] } })
  const campo = () => byLabel('Taxa de referência do cenário 1 em % a.a.')
  assert.equal(rateValue(0), '14,19')
  assert.match(campo().props.title, /14,1922% a\.a\./)
  campo().props.onBlur?.({ target: { value: '14,19' } }); await render.settle()
  assert.equal(cond(0).rate.value, 14.1922)
  assert.doesNotMatch(text(render.value), /Taxa manual/)
  // Data igual em todas as colunas aparece uma vez, no rótulo; a taxa manual avisa na própria coluna.
  await addCenario()
  assert.match(norm(text(gradeRow('Taxa de referência'))), /^Taxa de referência a\.a\. Painel · 06\/11\/2026/)
  assert.equal(text(render.value).split('Painel ·').length - 1, 1)
  await changeLabel('Taxa de referência do cenário 2 em % a.a.', '9,5')
  assert.match(text(gradeRow('Taxa de referência')), /Taxa manual/)
})

test('datas diferentes entre as colunas mostram a data em cada uma', async t => {
  const { gradeRow, addCenario, changeLabel } = await setup(t, { TFB_60_90: { points: [['2026-11-05', 12]] } })
  await addCenario()
  await changeLabel('Custo financeiro do cenário 2', 'tfb')
  const linha = text(gradeRow('Taxa de referência'))
  assert.match(linha, /06\/11\/2026/); assert.match(linha, /05\/11\/2026/)
})

test('grade mostra taxa final e CET de cada cenário, reutilizando resultados', async t => {
  const { changeLabel, addCenario, result, gradeRow } = await setup(t)
  const { nf, nbr5891 } = await import('../src/format.js')
  const pct = (value, decimals) => `${nf(nbr5891(value, decimals), decimals)}%`
  const initial = result(0)
  await addCenario()
  await changeLabel('Custo financeiro do cenário 2', 'tfb')
  const second = result(1)
  assert.ok(text(gradeRow('Taxa final a.a.')).includes(pct(initial.taxa, 2)))
  assert.ok(text(gradeRow('Taxa final a.a.')).includes(pct(second.taxa, 2)))
  assert.ok(text(gradeRow('CET estimado a.a.')).includes(pct(initial.cet.anual, 2)))
  assert.ok(text(gradeRow('CET estimado a.a.')).includes(pct(second.cet.anual, 2)))
})

test('histórico junta o DI e os indexadores escolhidos num gráfico; regras e fontes fecham a página', async t => {
  const { render, changeLabel, addCenario } = await setup(t)
  const ids = () => nodes(render.value).find(node => node.props?.compactHelp)?.props.items.map(item => item.id).join(',')
  assert.equal(ids(), 'di,tfc')
  assert.equal(nodes(render.value).filter(node => node.props?.compactHelp).length, 1, 'um gráfico só')
  assert.equal(nodes(render.value).find(node => node.props?.compactHelp).props.referencia, undefined, 'sem linha tracejada')
  await addCenario()
  await changeLabel('Custo financeiro do cenário 2', 'tfb')
  assert.equal(ids(), 'di,tfc,tfb')
  assert.match(text(render.value).replace(/\s+/g, ' '), /DI no prazo de 48 meses.*TFC\s*:.*TFB\s*:/)
  assert.deepEqual(nodes(render.value).filter(node => node.props?.titulo).map(node => node.props.titulo),
    ['Dados da operação', 'Encargos e custos', 'Resultado da simulação', 'Comparação de cenários', 'Fluxo de pagamentos', 'Parcelas', 'Regras e fontes'])
})

// Observação 2 do parecer do Auditor (12/12/2026): a taxa digitada numa coluna não vaza para outra;
// mudaCenario limpa ao trocar custo/série/setor/prazo — só as Pré, sem cotação, guardam a taxa.
test('taxa manual por cenário: não vaza para outra coluna e só as Pré guardam ao trocar prazo ou porte', async t => {
  const { changeLabel, addCenario, rateValue, result } = await setup(t)
  await addCenario()
  await changeLabel('Custo financeiro do cenário 2', 'tfb')
  const quoted = [result(0).total, result(1).total]
  await changeLabel('Taxa de referência do cenário 1 em % a.a.', '5')
  await changeLabel('Taxa de referência do cenário 2 em % a.a.', '6')
  assert.equal(rateValue(0), '5')
  assert.equal(rateValue(1), '6')
  assert.notEqual(result(0).total, quoted[0])
  assert.notEqual(result(1).total, quoted[1])
  // Trocar o custo da coluna 1 limpa a taxa dela e não toca na coluna 2.
  await changeLabel('Custo financeiro do cenário 1', 'tfb')
  assert.equal(rateValue(0), '12,00')
  assert.equal(rateValue(1), '6')
  // Trocar o prazo limpa a taxa manual (custo com cotação); a outra coluna não muda.
  await changeLabel('Custo financeiro do cenário 1', 'tfc')
  await changeLabel('Taxa de referência do cenário 1 em % a.a.', '5')
  await changeLabel('Prazo do cenário 1 em meses', '72')
  assert.equal(rateValue(0), '10,50')
  assert.equal(rateValue(1), '6')
  // As Pré não têm cotação: a taxa digitada sobrevive à troca de prazo e de porte (linha BK).
  const bk = await setup(t, {}, { produto: 'bk-maquinas' })
  await bk.addCenario()
  await bk.changeLabel('Custo financeiro do cenário 2', 'tfb')
  await bk.changeLabel('Taxa de referência do cenário 2 em % a.a.', '6')
  await bk.changeLabel('Custo financeiro do cenário 1', 'pre5')
  await bk.changeLabel('Taxa de referência do cenário 1 em % a.a.', '12')
  await bk.changeLabel('Prazo do cenário 1 em meses', '60')
  assert.equal(bk.rateValue(0), '12', 'Pré guarda a taxa ao trocar o prazo')
  await bk.change('fm-porte', '2')
  assert.equal(bk.rateValue(0), '12', 'Pré guarda a taxa ao trocar o porte')
  assert.equal(bk.rateValue(1), '12,00', 'o porte limpa a taxa manual da coluna com cotação')
})

// 28/12/2026: visto verde como no Capital de Giro, no menor total pago e no menor CET, pelo valor mostrado.
// O esperado sai do texto da própria célula: o visto nunca pode apontar dois valores que a pessoa lê diferentes.
const celulasDe = linha => nodes(linha).filter(node => node.type === 'td')
const marcadosEm = linha => celulasDe(linha).map(td => nodes(td).some(node => node.props?.className === 'fm-cen-visto'))
const mostradosEm = linha => celulasDe(linha).map(td => norm(text(td)).replace(/^✓ /, ''))
const menoresEm = linha => {
  const valores = mostradosEm(linha).map(v => Number(v.replace('%', '').replaceAll('.', '').replace(',', '.')))
  assert.ok(valores.every(Number.isFinite), 'todas as células têm número')
  return valores.map(v => v === Math.min(...valores))
}
test('visto marca o menor total e o menor CET, todos os iguais no empate, e some com um cenário só', async t => {
  const { gradeRow, addCenario, changeLabel } = await setup(t)
  const marcados = linha => marcadosEm(gradeRow(linha))
  assert.deepEqual(marcados('Total pago'), [false])
  await addCenario()
  assert.deepEqual([marcados('Total pago'), marcados('CET estimado a.a.')], [[true, true], [true, true]], 'empate marca todos')
  await changeLabel('Prazo do cenário 2 em meses', '24')
  for (const linha of ['Total pago', 'CET estimado a.a.']) {
    assert.equal(marcados(linha).filter(Boolean).length, 1, linha)
    assert.deepEqual(marcados(linha), menoresEm(gradeRow(linha)), linha)
  }
  await changeLabel('Prazo do cenário 2 em meses', '500')
  assert.deepEqual(marcados('Total pago'), [false, false], 'sem outro resultado não há o que comparar')
})

test('visto segue o arredondamento da tela em valores de meio centavo', async t => {
  const casos = [
    // [linha, valores do motor, texto na tela, visto]
    ['Total pago', [10000.005, 10000.004], ['10.000,01', '10.000,00'], [false, true]],
    ['Total pago', [10000.004, 10000.001], ['10.000,00', '10.000,00'], [true, true]],
    ['Total pago', [1.005, 1.004], ['1,01', '1,00'], [false, true]],
    ['CET estimado a.a.', [21.865, 21.866], ['21,86%', '21,87%'], [true, false]], // NBR 5891: meio exato vai ao par
    ['CET estimado a.a.', [21.875, 21.884], ['21,88%', '21,88%'], [true, true]],
  ]
  for (const [linha, valores, tela, visto] of casos) {
    const total = linha === 'Total pago'
    const { gradeRow, addCenario } = await setup(t, {}, {}, (item, i) => !item.ok ? item
      : total ? { ...item, result: { ...item.result, total: valores[i] } } : { ...item, cet: { ...item.cet, anual: valores[i] } })
    await addCenario()
    assert.deepEqual(mostradosEm(gradeRow(linha)), tela, `${linha} ${valores}`)
    assert.deepEqual(marcadosEm(gradeRow(linha)), visto, `${linha} ${valores}`)
    assert.deepEqual(marcadosEm(gradeRow(linha)), menoresEm(gradeRow(linha)), `${linha} ${valores}`)
  }
})

test('BNDES Giro mostra o valor do IOF em Encargos e o que é pago à vista; as linhas Finame dizem que é zero', async t => {
  const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const linhaIof = h => norm(text(nodes(h.render.value).find(node => node.props?.className === 'bq-iof')))
  const materiais = await setup(t)
  assert.match(linhaIof(materiais), /Zero no Finame$/)
  assert.match(text(materiais.render.value), /IOF: zero — operações com recursos FINAME são isentas \(Decreto 6\.306\/2007, art\. 8º, IX\)/)
  const giro = await setup(t, {}, { produto: 'bndes-giro' })
  const r = giro.result(2)
  assert.ok(r.iof > 0)
  assert.ok(linhaIof(giro).endsWith(norm(brl(r.iof))))
  assert.ok(text(giro.render.value).includes(brl(r.liberado - r.cet.liquido)), 'à vista = liberado menos líquido')
})
