import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createTfbReference } from '../src/bndesTfbReference.js'
import { fullInput } from './fixtures/bndes-tfb/full-input.mjs'
import { fullRows } from './fixtures/bndes-tfb/full-evidence.mjs'
import { reconcileCreditoPequenasEmpresas } from '../src/bndesCreditoPequenasEmpresas.js'
import { finameFundingOption, finameFundingAnnualRate } from '../src/finameFunding.js'
import { parseCommand } from '../src/terminal.js'
import { buildSearchIndex } from '../scripts/build-search-index.mjs'
import { fonteModulo } from './helpers/fonteModulo.mjs'
const source = file => ['Resumo.jsx','HistoryChart.jsx','FinameMateriais.jsx','KnowledgeMap.jsx'].includes(file) ? fonteModulo(file) : readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')

test('referência integrada preserva o input conciliado e não transforma o CET original em alvo', () => {
  assert.deepEqual(createTfbReference(), fullInput())
  const a = createTfbReference(); a.principalCents = 1
  assert.equal(createTfbReference().principalCents, 300000000)
  const r = reconcileCreditoPequenasEmpresas(createTfbReference())
  assert.equal(r.ok, true); assert.equal(r.rows.length, 34)
  for (let i = 0; i < fullRows.length; i++) for (const key of Object.keys(fullRows[i])) assert.equal(r.rows[i][key], fullRows[i][key], `Linha ${i + 1}: ${key}`)
  assert.equal(r.rows.at(-1).closingCents, 0)
  assert.equal(r.cet.reportedAnnualRateDecimal, null)
  assert.equal(r.cet.calculatedAnnualRateDecimal.toFixed(10), '0.2015688993')
  assert.equal(r.cet.validated, false)
})
test('TFB integrada conta IOF retido e tarifa exatamente uma vez', () => {
  const r = reconcileCreditoPequenasEmpresas(createTfbReference())
  assert.equal(r.netDisbursementCents, 290581727)
  assert.equal(r.iof.totalCents, 9418273)
  assert.equal(r.cashFlows.slice(1).reduce((sum, row) => sum + row.iofPaidCents, 0), 0)
  assert.equal(r.cashFlows.reduce((sum, row) => sum + row.feeCents, 0), 220000)
  assert.equal(r.cashFlows.slice(1).reduce((sum, row) => sum + row.cashOutCents, 0), 384517058)
  assert.equal(r.rows.reduce((sum, row) => sum + row.interestCents, 0), 84297058)
  assert.equal(r.firstCashOutCents, 15472044)
})
test('UI executa motores corretos e separa seus limites em vez de expor números estáticos como cálculo', () => {
  assert.match(source('BndesCreditoTfb.jsx'), /reconcileCreditoPequenasEmpresas\(input\)/)
  assert.match(source('BndesCreditoTfb.jsx'), /result\.rows\.map/)
  assert.match(source('BndesCreditoTfb.jsx'), /result\.cashFlows\.map/)
  assert.match(source('BndesCreditoTfb.jsx'), /Não é cotação atual/)
  assert.match(source('BndesTlpExigivel.jsx'), /simulateTlpExigivel\(/)
  assert.match(source('BndesTlpExigivel.jsx'), /mode: 'projection'/)
  assert.match(source('BndesTlpExigivel.jsx'), /CET pela regra do BC, sem IPCA · Não é TLPCAP/)
  assert.match(source('BndesTlpExigivel.jsx'), /CET · parte fixa \(regra do BC\)/)
  assert.match(source('BndesTlpExigivel.jsx'), /Custo com IPCA projetado/)
})
test('Finame nunca executa TLP pelo motor mensal capitalizado', () => {
  // Desde 19/11/2026 a TLP calcula no Finame, mas pelo motor pós-fixado (exigível), nunca pelo mensal capitalizado.
  assert.equal(finameFundingOption('tlp').mode, 'pos')
  assert.equal(finameFundingAnnualRate('tlp', { tlp: 8.12 }), null)
  // Grade de cenários (11/12/2026): a simulação é por cenário (cenario.custo), não por id avulso;
  // a guarda continua a mesma — TLP (pós-fixado) só pelo simularPos, nunca pelo motor mensal.
  assert.match(source('FinameMateriais.jsx'), /isFinamePos\(cenario\.custo\)\s*\? simularPos\(/)
  assert.doesNotMatch(source('FinameMateriais.jsx'), /na TLP, iguais em termos reais|a diferença se compensa|correção pelo IPCA \(TLP\) \+ IOF/)
  assert.doesNotMatch(source('FinameMateriais.jsx'), /id="fm-finame-eligible"/)
})
test('rotas de calculadoras e atalhos não confundem produtos', async () => {
  const { documents } = await buildSearchIndex()
  for (const [command, view] of [['TLPEXIGIVEL', 'bndes-tlp-exigivel'], ['CREDITOTFB', 'bndes-credito-tfb']]) {
    assert.deepEqual(parseCommand(command), { kind: 'tab', id: 'calculadora', sub: view })
    assert.ok(documents.some(doc => doc.route === 'calculadora/' + view))
  }
  assert.ok(documents.some(doc => doc.route === 'calculadora/finame-materiais'))
})
