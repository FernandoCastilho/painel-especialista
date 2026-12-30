// Frente B UX/Impeccable/celular (15/12/2026): travas dos itens abertos da nota de pedidos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { finameGradeTexto } from '../src/bndesEml.js'
import { fonteModulo } from './helpers/fonteModulo.mjs'

const read = name => ['Resumo.jsx','HistoryChart.jsx','FinameMateriais.jsx','KnowledgeMap.jsx'].includes(name) ? Promise.resolve(fonteModulo(name)) : readFile(new URL(`../src/${name}`, import.meta.url), 'utf8')
const novoGiro = name => read('../giro/dist/' + name)
const readRoot = name => readFile(new URL(`../../${name}`, import.meta.url), 'utf8')

test('líquido liberado na grade em texto do e-mail da Finame', () => {
  const finame = finameGradeTexto([{ prazo: 48, carencia: 3, custo: 'tfb', custoFinanceiro: 10, taxa: 15, primeiraParcela: 30000, total: 1400000, cet: 16, liquido: 997400 }], 0)
  assert.ok(finame.some(l => l.startsWith('Líquido liberado: R$')))
})

test('aria-live só anuncia total e líquido; Giro confirma a exclusão e Finame oferece Desfazer', async () => {
  const giro = await novoGiro('totais27.js')
  const finame = await read('FinameMateriais.jsx')
  const pagina = await novoGiro('index.html')
  assert.match(pagina, /role="status" id="totalsLive"/)
  assert.doesNotMatch(pagina, /id="results27"[^>]*aria-live/)
  assert.doesNotMatch(finame, /aria-live="polite" id="fm-result"/)
  assert.doesNotMatch(finame, /fm-financed" aria-live/)
  assert.match(giro, /put\('totalsLive','Total pago '[^\n]*Valor líquido/)
  assert.match(finame, /role="status">\{res \? `Total /)
  assert.match(await novoGiro('scenarios.js'), /request\('Excluir cenário\?'[\s\S]{0,240}items\.splice/)
  assert.match(finame, /Cenário removido\.[\s\S]{0,300}Desfazer/)
  assert.match(finame, /Taxa manual removida/)
  // Aviso de Desfazer não usa a classe de erro da grade (senão o smoke bndes-workspace lê aviso como erro).
  assert.doesNotMatch(finame, /cx-hint fm-cen-erro/)
  assert.equal((finame.match(/cx-hint fm-cen-aviso/g) ?? []).length, 2)
})

test('exportação sem cópia silenciosa; ECG só com FGI; um primário no giro', async () => {
  const giro = await novoGiro('envio.js')
  const finame = await read('FinameMateriais.jsx')
  assert.doesNotMatch(giro, /fetch\(|XMLHttpRequest|sendBeacon/)
  assert.match(giro, /mailto:/)
  assert.equal(((await novoGiro('index.html')).match(/id="newScenario"/g) ?? []).length, 1)
  assert.match(finame, /\{fgiOn && <li>ECG/)
  assert.doesNotMatch(finame, /fm-iof-premise/)
})

test('erro junto ao campo e taxa do Finame só inválida pelo próprio erro', async () => {
  const giro = await novoGiro('app.js')
  const finame = await read('FinameMateriais.jsx')
  for (const campo of ['months', 'grace', 'rate']) assert.ok(giro.includes("issues.set('" + campo + "'"))
  assert.match(giro, /setAttribute\('aria-invalid','true'\)/)
  for (const campo of ['prazo', 'carencia', 'taxa']) assert.match(finame, new RegExp(`erroCampoGrade\\(i, '${campo}'\\)`))
  assert.doesNotMatch(finame, /aria-invalid=\{calculados\[i\] && !calculados\[i\]\.ok\}/)
})

test('hover/focus de coluna sem teto, sem seletor morto e sem side-tab', async () => {
  const giroCss = await novoGiro('selecao28.css')
  const finameCss = await read('FinameCenarios.css')
  for (const css of [giroCss, finameCss]) {
    assert.doesNotMatch(css, /nth-child\(30\):hover/)
    assert.doesNotMatch(css, /giro-grade-wrap|fm-cen-wrap|fm-grade-wrap/)
    assert.match(css, css === giroCss ? /columnPeek28/ : /is-coluna-ativa/)
  }
  assert.doesNotMatch(giroCss, /border-left: 4px solid/)
  const giro = await novoGiro('selecao28.js')
  const finame = await read('FinameMateriais.jsx')
  assert.match(giro, /addEventListener\('focusin'/)
  assert.match(giro, /addEventListener\('pointerover'/)
  assert.match(finame, /onFocus=\{destacarColuna\}/)
})

test('persistência do Finame, 4131 CET 365 visível e DESIGN registrado', async () => {
  const finame = await read('FinameMateriais.jsx')
  // Desde 27/12/2026 a cópia do formulário e da grade mora em bndesMemoria.js (bndes-memoria.test.mjs).
  assert.match(finame, /lerVisita\(\{ slide \}\)/)
  assert.match(finame, /guardarVisita\(/)
  const e4 = await read('Emprestimo4131.jsx')
  assert.match(e4, /cost365\)\} a\.a\. em 365 dias/)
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
  const giro = await novoGiro('index.html')
  const dica = giro.match(/id="compareGuide">([^<]+)</)[1]
  assert.ok(dica.length <= 180, `dica do giro com ${dica.length} caracteres`)
})

test('Giro com os cinco títulos em ícone, sem controle deslizante e com seleção do prazo', async () => {
  const giro = await novoGiro('index.html')
  const css = await novoGiro('cartoes27.css')
  for (const titulo of ['Dados da operação', 'Encargos e custos', 'Comparação de prazos', 'Parcelas', 'Cenários lado a lado'].map(n => '</svg>' + n + '</span>').concat('id="gradePrazos"'))
    assert.ok(giro.includes(titulo), titulo)
  for (const id of ['months', 'grace', 'rate', 'system']) assert.ok(giro.includes('id="' + id + '"'))
  assert.doesNotMatch(giro, /type="range"|50 mil|100 mil|150 mil/)
  assert.match(giro, /Total dos encargos/)
  assert.match(giro, /id="expenseTotal"/)
  assert.match(giro, /id="showOperation"/)
  assert.ok((await novoGiro('interacao28.css')).includes('--panel-head:#2C2C2E')) // escuro em grafite 24/12/2026
  assert.match(css, /grid-template-columns:minmax\(0,1.04fr\) minmax\(0,1fr\) minmax\(0,1fr\)/)
  assert.match(css, /main #terms\{grid-template-columns:100%/)
})
