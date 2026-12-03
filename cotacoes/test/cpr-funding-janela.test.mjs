import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { carregarFundingCpr, guardarFundingCpr, referenciasFundingCpr } from '../src/cprFundingTabela.js'
import { simularFunding } from '../src/cprSimulation.js'

const ler = nome => readFileSync(new URL('../src/' + nome, import.meta.url), 'utf8')
const storage = () => {
  const dados = new Map()
  return { getItem: k => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: k => dados.delete(k) }
}

test('CPR e CDC usam a mesma janela, sem grade ou cálculo de funding na tela principal da CPR', () => {
  const cpr = ler('CprCotacao.jsx')
  assert.match(cpr, /<FundingColar\s+idPrefix="cpr-funding"/)
  assert.match(ler('Cdc.jsx'), /<FundingColar\s+tabela=/)
  assert.match(ler('FundingColar.jsx'), /PRAZOS_DIGITADOS\.map/)
  assert.doesNotMatch(cpr, /<details[^>]*id="cpr-funding-config"/)
})

test('tabela em meses da CPR salva separada do CDC, inclusive ao remover ou vencer', () => {
  const loja = storage()
  loja.setItem('outra-tabela', 'não tocar')
  const tabela = [{ id: '1', label: 'Exemplo', inicio: '2026-12-03', fim: null, taxas: { 12: 12 } }]
  guardarFundingCpr(tabela, '2026-12-05', loja)
  assert.deepEqual(carregarFundingCpr('2026-12-05', loja), { tabela, validoAte: '2026-12-05' })
  assert.deepEqual(carregarFundingCpr('2026-12-06', loja), { tabela: null, validoAte: null })
  assert.deepEqual(carregarFundingCpr('2026-12-04', loja), { tabela: null, validoAte: null })
  guardarFundingCpr(tabela, '2026-12-05', loja)
  guardarFundingCpr(null, null, loja)
  assert.deepEqual(carregarFundingCpr('2026-12-04', loja), { tabela: null, validoAte: null })
  assert.equal(loja.getItem('outra-tabela'), 'não tocar')
})

test('funding preserva taxa manual e não interpola dias corridos', () => {
  const base = { direcao: 'taxa', taxaComercial: '4', emissao: '2026-12-03', vigencia: '2026-12-05', prazo: 365 }
  assert.equal(simularFunding({ ...base, origem: 'manual', taxaFunding: '12' }).resultado, 16.48)
  assert.equal(simularFunding({ ...base, origem: 'tabela', tabela: '365;12' }).resultado, 16.48)
  assert.throws(() => simularFunding({ ...base, origem: 'tabela', tabela: '360;12\n366;13' }), /prazo exato/)
})


test('referência mensal só aparece dentro da vigência e nunca após a validade da tabela', () => {
  const tabela = [{ id: 'n', label: 'Vigência', inicio: '2026-12-04', fim: '2026-12-05', taxas: { 12: 12, 18: 120 } }]
  const salvo = { tabela, validoAte: '2026-12-05' }
  assert.deepEqual(referenciasFundingCpr(salvo, '2026-12-03'), [])
  assert.deepEqual(referenciasFundingCpr(salvo, '2026-12-05').map(r => r.taxa), [12])
  assert.deepEqual(referenciasFundingCpr(salvo, '2026-12-06'), [])
  assert.deepEqual(referenciasFundingCpr({ ...salvo, validoAte: '2026-12-08' }, '2026-12-06'), [])
})
