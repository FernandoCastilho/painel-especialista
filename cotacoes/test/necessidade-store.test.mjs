import test from 'node:test'
import assert from 'node:assert/strict'
import { CHAVE, estadoInicial, gravarNecessidade, lerNecessidade, sanear } from '../src/necessidadeStore.js'
import { COTACAO, DEFAULT_MODALITIES, MODALITIES, blankColumn, evaluateAll, faltaNaColuna, initialShared, newColumn } from '../src/creditModalities.js'
import { creditEmlConteudo } from '../src/creditEml.js'

const HOJE = '2026-12-23'
const caixa = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }
const shared = { ...initialShared(HOJE, '3.000.000,00') }

test('o que foi digitado volta na próxima visita, sem a conferência', () => {
  const loja = caixa(), estado = { ...estadoInicial(), count: 2, shared }
  estado.columns[0] = { ...estado.columns[0], rate: '1,52', em: { rate: HOJE }, holidays: '2027-01-25\n'.repeat(60) }
  assert.equal(gravarNecessidade(estado, loja), true)
  const volta = lerNecessidade(HOJE, loja)
  assert.equal(volta.columns[0].rate, '1,52'); assert.deepEqual(volta.columns[0].em, { rate: HOJE }); assert.equal(volta.columns[0].holidays.length, 660); assert.equal(volta.count, 2)
  assert.equal(volta.shared.value, '3.000.000,00')
  assert.doesNotMatch(loja.getItem(CHAVE), /confer|confirm/)
})
test('dado estragado ou de outro formato volta ao padrão, campo a campo', () => {
  assert.deepEqual(sanear(null, HOJE), estadoInicial()); assert.deepEqual(sanear('x', HOJE), estadoInicial())
  const s = sanear({ count: 99, scenario: 'Outro', columns: [{ modality: 'nada', rate: '9' }, { modality: 'bndes', bCost: 12, bAgent: '3,10', em: { bAgent: 'ontem' } }], invest: { product: 'x', on: true }, shared: { ...shared, start: '2026-01-01', regime: 'zzz' } }, HOJE)
  assert.equal(s.count, 3); assert.equal(s.scenario, 'Base'); assert.equal(s.columns[0].modality, 'giro-pre'); assert.equal(s.columns[0].rate, '')
  assert.equal(s.columns[1].bCost, ''); assert.equal(s.columns[1].bAgent, '3,10'); assert.deepEqual(s.columns[1].em, {})
  assert.equal(s.invest.product, 'cdb-pos'); assert.equal(s.shared.start, HOJE); assert.equal(s.shared.regime, undefined)
  const loja = caixa(); loja.setItem(CHAVE, '{quebrado'); assert.deepEqual(lerNecessidade(HOJE, loja), estadoInicial())
})
test('sem armazenamento devolve false, para a tela avisar', () => {
  assert.equal(gravarNecessidade(estadoInicial(), { setItem() { throw new Error('cheio') } }), false)
  assert.equal(gravarNecessidade(estadoInicial(), null), false)
})
test('nome de modalidade com CPF ou CNPJ não é guardado', () => {
  const loja = caixa(), estado = estadoInicial()
  estado.columns[0] = { ...estado.columns[0], name: 'Empresa 11.222.333/0001-81' }
  gravarNecessidade(estado, loja)
  assert.doesNotMatch(loja.getItem(CHAVE), /222\.333/)
})
test('toda modalidade nasce com as taxas da cotação em branco e só fica pronta com todas', () => {
  for (const { id } of MODALITIES) {
    const col = blankColumn(id)
    for (const [key] of Object.values(COTACAO).flat()) assert.equal(col[key], '', `${id}/${key}`)
    assert.equal(faltaNaColuna(col).length, COTACAO[id].length, id)
    assert.deepEqual(faltaNaColuna(newColumn(id)), [], id)
  }
  assert.deepEqual(faltaNaColuna({ ...blankColumn('finimp'), fCurrency: 'BRL' }), ['taxa de juros'])
})
test('juros, IOF, tarifas e ajuste do câmbio somam o custo em todas as modalidades', () => {
  const casos = [...MODALITIES.map(m => newColumn(m.id)), { ...newColumn('4131'), xFlat: '1,00', xGuar: '2,00', xGross: 'sim', xNdf: '0,50' }, { ...newColumn('4131'), xAmort: 'bullet' }, { ...newColumn('4131'), xCurrency: 'EUR' }]
  for (const col of casos) {
    const [r] = evaluateAll([col], shared, { cdi: 14.9 })
    assert.ok(r.ok, `${col.modality}: ${r.error}`)
    assert.ok(Math.abs(r.interest + r.iof + r.fees + (r.ndfAdjust ?? 0) - r.cost) < 0.01, `${col.modality}: ${r.interest} + ${r.iof} + ${r.fees} + ${r.ndfAdjust} ≠ ${r.cost}`)
    assert.equal(Number.isFinite(r.ndfAdjust), col.modality === '4131')
  }
})
test('e-mail leva o ajuste do NDF só com 4131, e o objetivo, os próximos passos e o contato quando há', () => {
  const results = evaluateAll(DEFAULT_MODALITIES.map(newColumn), shared, { cdi: 14.9 })
  const contexto = { complete: true, objetivo: 'Ampliar <a> fábrica', passos: [['Prazo', 'sexta-feira']], contato: 'Gerente · 15 0000-0000' }
  const { html, texto } = creditEmlConteudo({ results, contexto })
  assert.match(html, /Ajuste do câmbio travado no NDF/); assert.match(html, /Tarifas e encargos/)
  for (const t of ['O objetivo', 'Ampliar &lt;a&gt; fábrica', 'Prazo: sexta-feira', 'Gerente · 15 0000-0000']) assert.ok(html.includes(t), t)
  assert.match(texto, /Prazo: sexta-feira/)
  assert.doesNotMatch(creditEmlConteudo({ results: results.slice(0, 1), contexto: {} }).html, /NDF|O objetivo|Próximos passos/)
})
