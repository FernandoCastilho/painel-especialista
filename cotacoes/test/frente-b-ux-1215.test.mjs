// Frente B UX/Impeccable/celular (15/12/2026): travas dos itens abertos da nota de pedidos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { calcularCenarios } from '../src/giroCenarios.js'
import { giroEmailLink, giroGradeTexto, LIMITE_LINK } from '../src/giroEmail.js'
import { finameGradeTexto } from '../src/bndesEml.js'

const read = name => readFile(new URL(`../src/${name}`, import.meta.url), 'utf8')
const readRoot = name => readFile(new URL(`../../${name}`, import.meta.url), 'utf8')

test('e-mail do giro: nenhum link acima de 2.000 caracteres, mesmo com muitos cenários e nomes longos', () => {
  const base = { value: 5000000, start: '2026-12-11', firstDue: '', period: 1, bulletPeriod: 0, graceInterest: false,
    profile: 'pj', eligible: false, fees: 0, financedFees: 0, financeIof: false, iofOn: true, calendars: ['BR'] }
  const cenarios = [12, 24, 36, 48, 60, 72, 84, 96].map(term => ({ term: String(term), grace: '6', rate: '2,10', unit: 'am', system: 'price' }))
  const itens = calcularCenarios({ base, cenarios })
  const dados = { itens, escolhido: 2, base: { value: 5000000, start: '2026-12-11', pracaLabel: 'São Paulo', periodLabel: 'Mensal',
      guarantee: 'Recebíveis', iofOn: true, charges: [{ label: 'Fee', value: 50000, timing: 'à vista, na liberação', note: '1% do valor solicitado' }] },
    cliente: { nome: 'Nome Muito Longo '.repeat(8), empresa: 'Empresa '.repeat(12), email: 'cliente@empresa.com.br' }, simuladoEm: '2026-12-11' }
  const { href, copiar } = giroEmailLink(dados)
  assert.ok(href === null || href.length <= LIMITE_LINK, `href com ${href?.length} caracteres`)
  assert.ok(copiar.includes('Nº | Vencimento'), 'cronograma completo continua no copiar')
  if (href) assert.doesNotMatch(decodeURIComponent(href), /recomendad|escolhid/i)
})

test('líquido liberado na grade em texto dos dois e-mails', () => {
  const base = { value: 500000, start: '2026-12-11', firstDue: '', period: 1, bulletPeriod: 0, graceInterest: false,
    profile: 'pj', eligible: false, fees: 0, financedFees: 0, financeIof: false, iofOn: true, calendars: ['BR'] }
  const itens = calcularCenarios({ base, cenarios: [{ term: '36', grace: '3', rate: '2,00', unit: 'am', system: 'price' }] })
  assert.ok(giroGradeTexto(itens, 0).some(l => l.startsWith('Líquido liberado: R$')))
  const finame = finameGradeTexto([{ prazo: 48, carencia: 3, custo: 'tfb', custoFinanceiro: 10, taxa: 15, primeiraParcela: 30000, total: 1400000, cet: 16, liquido: 997400 }], 0)
  assert.ok(finame.some(l => l.startsWith('Líquido liberado: R$')))
})

test('aria-live só anuncia total e líquido; tirar cenário e taxa manual têm Desfazer', async () => {
  const giro = await read('CapitalDeGiro.jsx')
  const finame = await read('FinameMateriais.jsx')
  assert.doesNotMatch(giro, /giro-outcome[^>]*aria-live/)
  assert.doesNotMatch(finame, /aria-live="polite" id="fm-result"/)
  assert.doesNotMatch(finame, /fm-financed" aria-live/)
  assert.match(giro, /role="status">\{result \? `Total /)
  assert.match(finame, /role="status">\{res \? `Total /)
  assert.match(giro, /Cenário removido da grade[\s\S]{0,300}Desfazer/)
  assert.match(finame, /Cenário removido da grade[\s\S]{0,300}Desfazer/)
  assert.match(finame, /Taxa manual removida/)
  // Aviso de Desfazer não usa a classe de erro da grade (senão o smoke bndes-workspace lê aviso como erro).
  assert.doesNotMatch(finame, /cx-hint fm-cen-erro/)
  assert.equal((finame.match(/cx-hint fm-cen-aviso/g) ?? []).length, 2)
})

test('exportação na ordem e sem cópia silenciosa; ECG só com FGI; um primário no giro', async () => {
  const giro = await read('CapitalDeGiro.jsx')
  const finame = await read('FinameMateriais.jsx')
  assert.doesNotMatch(giro, /onClick=\{copiarCronograma\}\s*\n?\s*title=|aria-disabled=\{email/)
  assert.match(giro, /Abrir rascunho no Outlook/)
  assert.equal((giro.match(/giro-acao-primaria/g) ?? []).length, 1, 'um único primário laranja')
  assert.ok(finame.indexOf('fm-cen-cliente') < finame.indexOf('fm-export-acoes'), 'cliente antes das ações de envio')
  assert.match(finame, /\{fgiOn && <li>ECG/)
  assert.doesNotMatch(finame, /fm-iof-premise/)
})

test('erro junto ao campo e taxa do Finame só inválida pelo próprio erro', async () => {
  const giro = await read('CapitalDeGiro.jsx')
  const finame = await read('FinameMateriais.jsx')
  for (const campo of ['term', 'grace', 'rate']) assert.match(giro, new RegExp(`erroCampoGrade\\(i, '${campo}'\\)`))
  for (const campo of ['prazo', 'carencia', 'taxa']) assert.match(finame, new RegExp(`erroCampoGrade\\(i, '${campo}'\\)`))
  assert.doesNotMatch(finame, /aria-invalid=\{calculados\[i\] && !calculados\[i\]\.ok\}/)
})

test('hover/focus de coluna sem teto, sem seletor morto e sem side-tab', async () => {
  const giroCss = await read('CapitalDeGiro.css')
  const finameCss = await read('FinameCenarios.css')
  for (const css of [giroCss, finameCss]) {
    assert.doesNotMatch(css, /nth-child\(30\):hover/)
    assert.doesNotMatch(css, /giro-grade-wrap|fm-cen-wrap|fm-grade-wrap/)
    assert.match(css, /is-coluna-ativa/)
  }
  assert.doesNotMatch(giroCss, /border-left: 4px solid/)
  const giro = await read('CapitalDeGiro.jsx')
  const finame = await read('FinameMateriais.jsx')
  assert.match(giro, /onFocus=\{destacarColuna\}/)
  assert.match(finame, /onFocus=\{destacarColuna\}/)
})

test('persistência do Finame, 4131 CET 365 visível e PRODUCT/DESIGN registrados', async () => {
  const finame = await read('FinameMateriais.jsx')
  assert.match(finame, /painel-finame-form-\$\{produto\}/)
  assert.match(finame, /localStorage\.setItem\(chaveForm/)
  const e4 = await read('Emprestimo4131.jsx')
  assert.match(e4, /cost365\)\} a\.a\. em 365 dias/)
  assert.match(await readRoot('PRODUCT.md'), /Nenhuma coluna é marcada/)
  assert.match(await readRoot('DESIGN.md'), /Paleta\.css/)
})

test('contains de evento sempre com guarda instanceof Node (relatedTarget/target pode ser window no Chrome novo)', async () => {
  const { readdir } = await import('node:fs/promises')
  const dir = new URL('../src/', import.meta.url)
  for (const name of await readdir(dir)) {
    if (!/\.(jsx|js)$/.test(name)) continue
    const src = await readFile(new URL(name, dir), 'utf8')
    for (const line of src.split('\n')) {
      if (/\.contains\((e|event)\.(target|relatedTarget)\)/.test(line)) {
        assert.match(line, /(e|event)\.(target|relatedTarget) instanceof Node/, `${name}: contains sem guarda: ${line.trim()}`)
      }
    }
  }
})

test('dica da grade cabe no limite de explicação visível do smoke de layout (180 caracteres)', async () => {
  const giro = await read('CapitalDeGiro.jsx')
  const dica = giro.match(/giro-grade-dica">([^<]+)</)[1]
  assert.ok(dica.length <= 180, `dica do giro com ${dica.length} caracteres`)
  const finame = await read('FinameMateriais.jsx')
  const intro = finame.match(/fm-cen-intro">([^<{]+)\{giro \? '([^']+)'/s)
  assert.ok(intro[1].length + intro[2].length <= 180, `intro da grade com ${intro[1].length + intro[2].length} caracteres no BNDES Giro`)
})

test('Capital de Giro em três cartões preto e âmbar no escuro, sem slider nem valor rápido (15/12/2026)', async () => {
  const giro = await read('CapitalDeGiro.jsx')
  const css = await read('CapitalDeGiro.css')
  for (const titulo of ["step(1, 'Dados da operação')", "step(2, 'Encargos e custos')", 'title="Resultado da simulação"', '<legend>Cenários por prazo</legend>'])
    assert.ok(giro.includes(titulo), titulo)
  // Prazo, carência, taxa e amortização do cartão Dados são os da coluna em Detalhes.
  for (const campo of ['term', 'grace', 'rate', 'system'])
    assert.match(giro, new RegExp(`mudaCenario\\(escolhidoIndice, \\{ ${campo}:`))
  assert.doesNotMatch(giro, /type="range"|50 mil|100 mil|150 mil/)
  assert.match(giro, /Total em encargos/)
  assert.match(giro, /encargoValor\(id\)/)
  assert.match(giro, /Exportar simulação/)
  // Preto e âmbar só no escuro desta calculadora; celular empilha os cartões.
  assert.match(css, /html:root\[data-theme="dark"\] body \.giro-screen\.giro-screen\.giro-screen \{[^}]*--p-card: #15110B/)
  assert.match(css, /@media \(min-width: 1200px\) \{\s*\.giro-cartoes \{ grid-template-columns: minmax\(0, 1\.08fr\)/)
  assert.match(css, /\.giro-cartoes \{ display: grid; grid-template-columns: minmax\(0, 1fr\)/)
})
