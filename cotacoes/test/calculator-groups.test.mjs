import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import React from 'react'
import { CALCULATOR_CATALOG, CALCULATOR_GROUPS } from '../src/calculatorGroups.js'
const icons = Object.fromEntries(CALCULATOR_CATALOG.map(calc => [calc.icon, () => null]))

test('catálogo agrupa os 16 destinos uma vez, com BNDES primeiro e sem expor árvore', () => {
  const original = CALCULATOR_CATALOG.map(calc => calc.id)
  const grouped = CALCULATOR_GROUPS.flatMap(g=>g.calculators)
  assert.equal(grouped.length,16)
  assert.equal(new Set(grouped).size,16)
  assert.deepEqual([...grouped].sort(),original.sort())
  assert.equal(grouped[0],'finame-materiais')
  assert.ok(!grouped.includes('arvore-credito'))
  assert.ok(grouped.includes('cpr'), 'preserva CPR no catálogo')
  assert.deepEqual(CALCULATOR_GROUPS.map(g=>g.title),['Crédito e capital de giro','Crédito internacional','Planejamento e análise','Investimentos'])
})
test('grupos têm títulos acessíveis e todos os botões preservam destino ao clicar', async () => {
  const source = await readFile(new URL('../src/Calculadora.jsx', import.meta.url), 'utf8')
  const code = (await transform(source,{loader:'jsx',format:'cjs',jsx:'automatic'})).code
  const require = createRequire(import.meta.url)
  const stub = () => null
  const module = {exports:{}}
  runInNewContext(code,{module,exports:module.exports,require:n=>{
    if(n==='./calculatorGroups.js') return {CALCULATOR_CATALOG,CALCULATOR_GROUPS}
    if(n==='./CalculatorIcons.jsx') return icons
    if(n==='./modoCliente.js') return {AVISO_SIMULACAO:'Simulação',useModoCliente:()=>[false,()=>{}]}
    if(n.startsWith('.')) return new Proxy({__esModule:true,default:stub},{get:(o,k)=>o[k]??stub})
    return require(n)
  }})
  const clicks=[]
  // Busca e destaque (revisão de 25/11/2026): a lista sem estado é testada direto; "Mais usadas" + 4 grupos.
  const { CatalogoLista, MAIS_USADAS } = module.exports
  const expand = n => Array.isArray(n) ? n.flatMap(expand) : n && typeof n === 'object' ? (typeof n.type === 'function' && n.type.name === 'Tile' ? expand(n.type(n.props)) : [n, ...expand(n.props?.children)]) : []
  const tree=CatalogoLista({onView:id=>clicks.push(id)})
  const all=expand(tree)
  const groups=all.filter(n=>String(n.props?.className).split(' ').includes('calc-catalog-group'))
  assert.equal(groups.length,5)
  for(const group of groups){
    const heading=expand(group).find(n=>n.type==='h3')
    assert.equal(group.props['aria-labelledby'],heading.props.id)
  }
  const buttons=all.filter(n=>n.type==='button')
  for(const button of buttons){assert.match(button.props['aria-label'],/: abrir calculadora$/);button.props.onClick()}
  assert.equal(clicks.length,16)
  const marcados = ['cbs-caixa', 'emprestimo-4131', 'finimp']
  for (const [index, button] of buttons.entries()) {
    const id = clicks[index]
    const badge = expand(button).find(n => n.props?.className === 'cx-tile-status')
    if (marcados.includes(id)) {
      assert.equal(badge?.props.children, 'Em construção')
      assert.equal(button.props['aria-describedby'], badge.props.id)
    } else {
      assert.equal(badge, undefined)
    }
  }
  assert.deepEqual([...clicks].sort(),CALCULATOR_GROUPS.flatMap(g=>g.calculators).sort())
  assert.deepEqual(clicks.slice(0,4),[...MAIS_USADAS])
  assert.deepEqual(clicks, ['finame-materiais', 'comparador-credito', 'giro', 'ciclo-financeiro', 'cdc', 'cpr', 'conta-garantida', 'analise-desconto', 'finimp', 'emprestimo-4131', 'cambio-futuro', 'faturamento', 'caixa-minimo', 'dividendos-emprestimo', 'cbs-caixa', 'investimentos'])
  const busca = query => expand(CatalogoLista({query,onView(){}})).filter(n=>n.type==='button').map(n=>n.props['aria-label'])
  assert.deepEqual([...busca('4131')],['Empréstimo externo (4131): abrir calculadora'])
  assert.ok(busca('cambio').includes('Câmbio futuro: abrir calculadora'),'busca sem acento')
  for (const term of ['caixa minimo', 'teste de estresse']) {
    assert.deepEqual([...busca(term)], ['Caixa mínimo: abrir calculadora'])
  }
  assert.equal(busca('xyz').length,0)
  assert.deepEqual([...busca('CDI x Dólar')], [])
  assert.equal(all.find(n=>n.type==='a').props.href,'#bndes')
  assert.ok(React.isValidElement(tree))
})

test('catálogo e endereços diretos carregam somente o formulário escolhido', async () => {
  const source = await readFile(new URL('../src/Calculadora.jsx', import.meta.url), 'utf8')
  const { code } = await transform(source, {
    loader: 'jsx', format: 'cjs', jsx: 'automatic', supported: { 'dynamic-import': false },
  })
  const require = createRequire(import.meta.url)
  const imported = []
  const module = { exports: {} }
  runInNewContext(code, { exports: module.exports, module, require(name) {
    if (name === 'react') return { ...React, lazy: load => Object.assign(() => null, { load }) }
    if (name === './calculatorGroups.js') return { CALCULATOR_CATALOG, CALCULATOR_GROUPS }
    if (name === './CalculatorIcons.jsx') return icons
    if (name === './modoCliente.js') return { AVISO_SIMULACAO: 'Simulação', useModoCliente: () => [false, () => {}] }
    if (name.endsWith('.css')) return {}
    if (name.startsWith('./')) { imported.push(name); return {} }
    return require(name)
  } })
  const navegacao = []
  const render = view => module.exports.default({ view, onView: id => navegacao.push(id) })
  assert.equal(render('').type.name, 'Catalogo')
  assert.equal(render('cdi-dolar').type.name, 'Catalogo')
  // Tela retirada em 24/12/2026: o endereço antigo abre a lista de calculadoras, sem erro.
  assert.equal(render('jornada-credito').type.name, 'Catalogo')
  assert.deepEqual(imported, [])
  for (const [view, component] of [
    ['investimentos', 'Investimentos'], ['investimentos?fundos=teste', 'Investimentos'], ['giro', 'CapitalDeGiro'], ['cpr', 'CprCotacao'], ['finame-materiais', 'BndesWorkspace'],
    ['cdc', 'Cdc'], ['comparador-credito', 'CreditComparison'], ['cbs-caixa', 'CbsCaixa'], ['conta-garantida', 'ContaGarantida'],
    ['faturamento', 'Faturamento'], ['caixa-minimo', 'CaixaMinimo'], ['dividendos-emprestimo', 'DividendosEmprestimo'], ['analise-desconto', 'AnaliseDesconto'],
    ['finimp', 'FinimpComparacao'], ['emprestimo-4131', 'Emprestimo4131'], ['bndes-tlp-exigivel', 'BndesWorkspace'],
    ['bndes-credito-tfb', 'BndesWorkspace'], ['bndes-selic-lcd', 'BndesWorkspace'], ['cambio-futuro', 'CambioFuturoFluxo'],
    ['cambio-futuro/euro-yuan', 'CambioFuturoJornada'], ['cambio-futuro/cenarios', 'CambioFuturoCenario'],
    ['cambio-futuro/tir-usd', 'CambioFuturo'], ['arvore-credito', 'ArvoreCredito'],
  ]) {
    const form = render(view)
    assert.equal(form.type, React.Suspense)
    await form.props.children.type.load()
    assert.deepEqual(imported.splice(0), [`./${component}.jsx`])
    const { onBack, comparisonLink, profile } = form.props.children.props
    if (view.startsWith('investimentos?')) assert.equal(comparisonLink, 'fundos=teste')
    if (component === 'BndesWorkspace') assert.equal(profile, view)
    onBack()
    assert.equal(navegacao.pop(), view.startsWith('cambio-futuro/') ? 'cambio-futuro' : '')
  }
})

test('Operação x DI não é oferecida nas rotas, no catálogo, no índice ou na apresentação', async () => {
  assert.equal(CALCULATOR_GROUPS.flatMap(g => g.calculators).includes('operacao-di'), false)
  for (const file of ['../src/Calculadora.jsx', '../src/apresentarBlocos.jsx', '../src/terminal.js', '../scripts/build-search-index.mjs', '../worker/fredix-core.mjs']) {
    assert.doesNotMatch(await readFile(new URL(file, import.meta.url), 'utf8'), /['"](?:calculadora\/)?operacao-di['"]/, file)
  }
})

test('CDC abre espaço em desktop para Entrada e Resultado sem mudar a ordem do formulário', async () => {
  const [css, jsx] = await Promise.all(['Cdc.css', 'Cdc.jsx'].map(file => readFile(new URL('../src/' + file, import.meta.url), 'utf8')))
  assert.match(jsx, /className="giro-flow cdc-flow"[\s\S]*?<form[\s\S]*?<\/form>[\s\S]*?id="cdc-result-title"/)
  assert.match(css, /@media \(min-width: 1000px\)\s*\{[\s\S]*?\.cdc-flow\s*\{[\s\S]*?grid-template-columns: minmax\(0, [\d.]+fr\) minmax\(0, [\d.]+fr\)/)
})

test('Investimentos abre só a comparação e não oferece o atalho de carteira nessa tela', async () => {
  const [page, comparison] = await Promise.all(['Investimentos.jsx','InvestmentWorkspace.jsx'].map(file => readFile(new URL('../src/' + file, import.meta.url), 'utf8')))
  assert.match(page, /<InvestmentWorkspace[^>]*mode="comparar"/)
  assert.doesNotMatch(page, /className="inv-modos|showPortfolio|Consultar fundos/)
  assert.match(comparison, /\{showPortfolio && <button[^>]*onClick=\{showPortfolio\}/)
})

test('terminal não abre mais CDI x Dólar, mas mantém CDI e Câmbio Futuro', async () => {
  const { parseCommand } = await import('../src/terminal.js')
  for (const command of ['CDIDOLAR', 'CDI x Dólar', 'CDI vs dólar']) assert.equal(parseCommand(command), null, command)
  assert.deepEqual(parseCommand('CDI'), { kind: 'tab', id: 'juros', sub: '' })
  assert.deepEqual(parseCommand('CÂMBIO FUTURO'), { kind: 'tab', id: 'calculadora', sub: 'cambio-futuro' })
})

test('comandos de caixa mínimo e estresse abrem a calculadora própria', async () => {
  const { parseCommand } = await import('../src/terminal.js')
  for (const command of ['Caixa mínimo', 'TESTE DE ESTRESSE']) {
    assert.deepEqual(parseCommand(command), { kind: 'tab', id: 'calculadora', sub: 'caixa-minimo' })
  }
  assert.deepEqual(parseCommand('GIRO'), { kind: 'tab', id: 'calculadora', sub: 'giro' })
})
