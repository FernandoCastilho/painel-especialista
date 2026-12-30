// BNDES Giro (26/12/2026): taxa da página do produto e IOF na comparação da Necessidade do Cliente.
// Os valores esperados vêm de uma conta feita fora do painel (Decreto 6.306/2007, arts. 7º e 8º, IX).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { REGRAS, REGRAS_BK, regrasFiname, simular } from '../src/finameMateriais.js'
import { blankColumn, evaluateColumn, initialShared, newColumn, taxaBndesDaColuna, usoBndes } from '../src/creditModalities.js'
import { exemploDaLinha } from '../src/cetExemplos.js'
import { sanear } from '../src/necessidadeStore.js'
import { fonteModulo } from './helpers/fonteModulo.mjs'

const perto = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`)
const linha = extra => ({ ...blankColumn('bndes'), bCost: '11,50', bAgent: '3,00', bPeriod: '3', ...extra })
const topo = { ...initialShared('2026-12-28', '1.000.000,00'), term: '60', grace: '12', system: 'sac' }

test('a taxa do BNDES Giro é 1,35%, ou 0,95% no Norte e Nordeste; as outras linhas não mudam', () => {
  assert.deepEqual(regrasFiname('bndes-giro').taxaBndes, { 'mpme-nne': 0.95, mpme: 1.35, grande: 1.35 })
  assert.deepEqual(REGRAS.taxaBndes, { 'mpme-nne': 0.95, mpme: 1.25, grande: 1.25 })
  assert.equal(REGRAS_BK.taxaBndes.mpme, 0.95)
})

test('juros do BNDES Giro com a taxa nova batem com a conta feita por fora', () => {
  const conta = porte => simular({ produto: 'bndes-giro', custo: 'tfb', sistema: 'sac', iof: { fixed: 0.38, daily: 0.0082, maxDays: 365 }, valor: 1e6, custoFinanceiro: 11.5,
    taxaBndes: regrasFiname('bndes-giro').taxaBndes[porte], taxaAgente: 3, prazo: 60, carencia: 12, periodicidade: 3, tac: 2600,
    dataLiberacao: new Date(2026, 11, 28, 12), dataFormalizacao: new Date(2026, 11, 10, 12) })
  perto(conta('mpme').juros, 461299.98); perto(conta('mpme').cet.anual, 18.22, 0.005)
  perto(conta('mpme-nne').juros, 449164.11); perto(conta('mpme-nne').cet.anual, 17.74, 0.005)
})

test('na comparação, Finame Materiais segue sem IOF e com o mesmo resultado de antes', () => {
  assert.equal(usoBndes(blankColumn('bndes')).id, 'finame')
  const r = evaluateColumn(linha(), topo)
  assert.equal(r.iof, 0); assert.equal(r.label, 'BNDES')
  perto(r.interest, 471339.46); perto(r.cet * 100, 16.27, 0.005)
  assert.equal(exemploDaLinha(r), 'finame')
})

test('na comparação, BNDES Giro cobra IOF e usa a taxa da linha', () => {
  const col = linha({ bUso: 'giro' }), r = evaluateColumn(col, topo)
  assert.equal(taxaBndesDaColuna(col), 1.35)
  assert.equal(taxaBndesDaColuna({ ...col, bPorte: 'mpme-nne' }), 0.95)
  // 0,38% + 365 dias × 0,0082% sobre R$ 1 milhão: toda amortização vence depois de um ano.
  perto(r.iof, 33730); perto(r.net, 966270); perto(r.cet * 100, 18.04, 0.005)
  assert.equal(r.label, 'BNDES Giro')
  assert.equal(exemploDaLinha(r), 'parcelado')
})

test('grande empresa no BNDES Giro recebe aviso de enquadramento', () => {
  const aviso = r => r.notes.some(n => /receita de até R\$ 300 milhões/.test(n))
  assert.equal(aviso(evaluateColumn(linha({ bUso: 'giro', bPorte: 'grande' }), topo)), true)
  assert.equal(aviso(evaluateColumn(linha({ bUso: 'giro' }), topo)), false)
  assert.equal(aviso(evaluateColumn(linha({ bPorte: 'grande' }), topo)), false)
})

test('BNDES Giro segue o prazo e os custos da linha', () => {
  assert.match(evaluateColumn(linha({ bUso: 'giro' }), { ...topo, term: '72' }).error, /60 meses/)
  assert.equal(evaluateColumn(linha(), { ...topo, term: '72' }).ok, true)
  assert.match(evaluateColumn(linha({ bUso: 'giro', bLine: 'tfc' }), topo).error, /não aceita TFC/)
  assert.equal(evaluateColumn({ ...newColumn('bndes'), bUso: 'giro', bLine: 'tlp' }, topo).ok, true)
})

test('simulação guardada antes da mudança abre como Finame Materiais', () => {
  const antiga = { ...blankColumn('bndes'), bIof: 'zero' }
  delete antiga.bUso
  const [col] = sanear({ columns: [antiga] }, '2026-12-28').columns
  assert.equal(col.bUso, 'finame')
  assert.equal(usoBndes({ ...col, bUso: 'invalido' }).id, 'finame')
})

test('a escolha da linha fica à vista no cartão e a tela não guarda mais o 1,25% antigo', () => {
  const cartao = readFileSync(new URL('../src/CreditMatrix.jsx', import.meta.url), 'utf8')
  assert.match(cartao, /\['Linha do BNDES', .*'bUso'\]/)
  const tela = fonteModulo('FinameMateriais.jsx')
  assert.match(tela, /formSalvo\.regra !== REGRAS\.conferidoEm && formSalvo\.bndesText === '1,25'/)
})
