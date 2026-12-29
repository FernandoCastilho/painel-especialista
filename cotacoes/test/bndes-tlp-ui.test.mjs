import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import { hookRenderer } from './helpers/hooks.mjs'
import * as engine from '../src/bndesTlpExigivel.js'
import * as money from '../src/moneyInput.js'
import * as profileIof from '../src/bndesProfileIof.js'

const require = createRequire(import.meta.url)
const source = (await readFile(new URL('../src/BndesTlpExigivel.jsx', import.meta.url), 'utf8')).replace(/^import ['"].+\.css['"]\s*$/gm, '')
const { code } = await transform(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
const MoneyInput = () => null
const ScheduleEditor = () => null
const deps = { './CetExemplo.jsx': { cetExplica: () => null }, './BndesDetails.jsx': { __esModule:true, default: ({children}) => children }, './BndesScheduleEditor.jsx': { __esModule:true, default: ScheduleEditor }, './ExpandablePanel.jsx': { __esModule: true, default: ({ children }) => children }, './format.js': await import('../src/format.js'), './MoneyInput.jsx': { __esModule: true, default: MoneyInput }, './CalculatorHelp.jsx': { __esModule: true, default: () => null }, './moneyInput.js': money, './numeroBr.js': await import('../src/numeroBr.js'), './bndesTlpExigivel.js': engine, './bndesProfileIof.js': profileIof, './BndesProjecaoGrade.jsx': { __esModule: true, default: () => null }, './bndesProjecaoCenarios.js': await import('../src/bndesProjecaoCenarios.js') }
const module = { exports: {} }
runInNewContext(code, { module, exports: module.exports, require: name => name === './DateBR.jsx' ? { default: ({ id, value, onChange }) => ({ type: 'input', props: { id, type: 'date', value, onChange: e => onChange(e?.target?.value ?? e) } }) } : deps[name] ?? require(name) })
const nodes = el => Array.isArray(el) ? el.flatMap(nodes) : el && typeof el === 'object' ? [el, ...nodes(el.props?.children)] : []
const text = el => Array.isArray(el) ? el.map(text).join('') : el && typeof el === 'object' ? text(el.props?.children) : typeof el === 'string' || typeof el === 'number' ? String(el) : ''
async function setup(t) {
  const render = hookRenderer(() => module.exports.default({ onBack() {} }))
  t.after(() => render.close()); await render.settle()
  const field = id => nodes(render.value).find(node => node.props?.id === 'tlp-' + id)
  const set = async (id, value) => { const node = field(id); node.props.onChange(node.type === 'input' || node.type === 'select' || node.type === 'textarea' ? { target: { value, checked: value } } : value); await render.settle() }
  const submit = async () => { nodes(render.value).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }); await render.settle() }
  const rows = () => nodes(render.value).filter(node => node.props?.['aria-label'] === 'Cronograma TLP exigível').flatMap(node => nodes(node).filter(child => child.type === 'tbody')).flatMap(node => nodes(node).filter(child => child.type === 'tr'))
  const ready = async () => {
    for (const [id, value] of Object.entries({ amount: '10.000,00', release: '2026-10-15', j: '5', jSource: 'Sintético', bndes: '2', agent: '3', ipca: '4', schedule: '2027-10-15;252;C\n2028-10-16;252;A', scheduleSource: 'Sintético' })) await set(id, value)
    for (const id of ['jConfirmed', 'scenarioConfirmed', 'scheduleConfirmed']) await set(id, true)
    // Cenário com recursos FINAME (IOF zero, escolha explícita); o padrão da tela é PJ geral.
    await set('iof', 'zero')
    await submit()
  }
  return { field, set, submit, ready, rows, text: () => text(render.value) }
}
test('TLP UI: vazio não calcula, carência não capitaliza IPCA, edição limpa resultado', async t => {
  const h = await setup(t); await h.submit(); assert.equal(h.rows().length, 0)
  await h.ready(); assert.equal(h.rows().length, 2)
  assert.match(text(h.rows()[0]), /10\.000,00/); assert.match(h.text(), /12\.945,10/)
  await h.set('agent', ''); assert.equal(h.rows().length, 0)
  await h.submit(); assert.match(h.text(), /Spread do agente/)
})
test('TLP UI: editar taxa/fonte/calendário revoga confirmação pertinente', async t => {
  const h = await setup(t); await h.ready()
  for (const [field, value, confirmation] of [['j', '6', 'jConfirmed'], ['jSource', 'Outra fonte', 'jConfirmed'], ['ipca', '-10', 'scenarioConfirmed'], ['scheduleSource', 'Outra fonte', 'scheduleConfirmed'], ['release', '2026-10-14', 'scheduleConfirmed'], ['schedule', '2027-10-15;252;A', 'scheduleConfirmed']]) {
    await h.set(confirmation, true); await h.set(field, value)
    assert.equal(h.field(confirmation).props.checked, false)
    assert.equal(h.rows().length, 0)
  }
})
test('TLP UI: IPCA negativo conserva desconto e entrada inválida não conserva cronograma', async t => {
  const h = await setup(t); await h.ready()
  for (const id of ['j', 'bndes', 'agent']) await h.set(id, '0')
  await h.set('ipca', '-10')
  for (const id of ['jConfirmed', 'scenarioConfirmed', 'scheduleConfirmed']) await h.set(id, true)
  await h.submit(); assert.equal(h.rows().length, 2); assert.match(h.text(), /8\.100,00/)
  await h.set('schedule', '2026-02-31;21;A'); await h.set('scheduleConfirmed', true); await h.submit()
  assert.equal(h.rows().length, 0); assert.match(h.text(), /Data civil inválida/)
})
test('TLP UI: mostra CET da parte fixa e custo com IPCA; tarifa opcional só muda o líquido', async t => {
  const h = await setup(t); await h.ready()
  assert.match(h.text(), /CET · parte fixa \(regra do BC\)[\s\S]*?10,28% a\.a\.J \+ spreads, sem IPCA · líquido R\$\s*10\.000,00/)
  assert.match(h.text(), /Custo com IPCA projetado[\s\S]*?14,69% a\.a\.IPCA de 4% a\.a\. no cenário/)
  await h.set('fee', '200,00'); await h.submit()
  assert.equal(h.rows().length, 2); assert.match(h.text(), /12\.945,10/)
  assert.match(h.text(), /líquido R\$\s*9\.800,00/)
  assert.doesNotMatch(h.text(), /10,28% a\.a\./)
  await h.set('fee', '1,2,3'); await h.submit(); assert.equal(h.rows().length, 0); assert.match(h.text(), /Tarifa na liberação: Use o formato brasileiro/)
})
test('TLP UI: IOF começa em PJ geral (zero só com FINAME) e PJ/Simples entram no líquido das duas linhas de custo', async t => {
  const h = await setup(t)
  assert.equal(h.field('iof').props.value, 'pj')
  assert.deepEqual(nodes(h.field('iof')).filter(node => node.type === 'option').map(node => text(node)), ['Zero (FINAME ou outro enquadramento confirmado)', 'PJ geral', 'Simples/MEI'])
  assert.match(h.text(), /revogada pelo Decreto 8\.511\/2015/)
  await h.ready()
  assert.match(h.text(), /o painel não verifica/)
  assert.match(h.text(), /IOF na liberação[\s\S]*?R\$\s*0,00Alíquota zero · enquadramento não verificado/)
  // PJ: R$ 10.000 com uma amortização a 732 dias (teto 365): 0,38% + 0,0082% × 365 = R$ 38,00 + R$ 299,30.
  await h.set('iof', 'pj'); assert.equal(h.rows().length, 0); await h.submit()
  assert.match(h.text(), /R\$\s*337,30R\$\s*38,00 adicional \+ R\$\s*299,30 diário/)
  assert.match(h.text(), /12,28% a\.a\.J \+ spreads, sem IPCA · líquido R\$\s*9\.662,70/)
  assert.match(h.text(), /16,80% a\.a\./)
  assert.match(h.text(), /12\.945,10/, 'parcelas e juros não mudam')
  // Simples/MEI: sem confirmação não calcula; confirmado, 0,00274% ao dia (até R$ 30 mil).
  await h.set('iof', 'simples'); await h.submit(); assert.equal(h.rows().length, 0); assert.match(h.text(), /Confirme a opção pelo Simples/)
  await h.set('iofEligible', true); await h.submit()
  assert.match(h.text(), /R\$\s*138,01R\$\s*38,00 adicional \+ R\$\s*100,01 diário/)
  await h.set('iof', 'pj'); await h.set('iof', 'simples'); assert.equal(h.field('iofEligible').props.checked, false, 'trocar o IOF revoga a confirmação')
})
