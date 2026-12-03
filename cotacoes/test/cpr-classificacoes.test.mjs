import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buscarClassificacao, lerClassificacao } from '../src/cprClassificacoes.js'

const pasta = new URL('../public/dados-cpr/', import.meta.url)
const ler = (tipo) => lerClassificacao(JSON.parse(readFileSync(new URL(tipo + '.json', pasta))), tipo)
const codigos = (tipo, consulta) => buscarClassificacao(ler(tipo), consulta).map(item => item.codigo)

test('NCM oficial: busca por código, prefixo, acento e contexto de descrições genéricas', () => {
  assert.ok(ler('ncm').itens.length > 10_000)
  assert.deepEqual(codigos('ncm', '1201.90.00'), ['1201.90.00'])
  assert.deepEqual(codigos('ncm', '12019000'), ['1201.90.00'])
  assert.ok(codigos('ncm', '12.01').includes('1201.90.00'))
  assert.ok(codigos('ncm', 'soja outras').includes('1201.90.00'))
  assert.deepEqual(codigos('ncm', '...'), [])
})

test('CNAE oficial: busca com ou sem formatação, sem acento, e preserva zero inicial', () => {
  assert.equal(ler('cnae').itens.length, 1332)
  assert.deepEqual(codigos('cnae', '0115-6/00'), ['0115-6/00'])
  assert.deepEqual(codigos('cnae', '0115600'), ['0115-6/00'])
  assert.ok(codigos('cnae', '01.1').includes('0115-6/00'))
  assert.ok(codigos('cnae', 'cultivo soja').includes('0115-6/00'))
  assert.deepEqual(codigos('cnae', 'zzx inexistente'), [])
})

test('não confunde base inválida, classificação trocada e resultado vazio', () => {
  assert.throws(() => lerClassificacao(null, 'ncm'))
  assert.throws(() => lerClassificacao({ tipo: 'cnae', referencia: '2.3', linhas: [['0115600', 'Soja']] }, 'ncm'))
  assert.throws(() => lerClassificacao({ tipo: 'cnae', referencia: '2.3', linhas: [['0115600', 'Soja'], ['0115600', 'Duplicado']] }, 'cnae'))
  for (const tipo of ['ncm', 'cnae']) assert.deepEqual(codigos(tipo, ' '), [])
})

test('NCM remove marcação do Classif antes de exibir e indexar a descrição e o contexto', () => {
  const tabela = lerClassificacao({
    tipo: 'ncm',
    referencia: 'Teste',
    linhas: [['0123.45.67', '<i>Se</i>mente de café B<sub>12</sub>', 'Caf<i>é</i> · cm<sup>3</sup>']],
  }, 'ncm')
  const [item] = tabela.itens
  assert.equal(item.descricao, 'Semente de café B12')
  assert.equal(item.contexto, 'Café · cm3')
  for (const consulta of ['se', 'sem', 'seme', 'semente cafe', 'b12', 'cm3', '0123.45.67', '01234567']) {
    assert.deepEqual(buscarClassificacao(tabela, consulta).map(x => x.codigo), ['0123.45.67'])
  }
  assert.deepEqual(buscarClassificacao(tabela, '<i>'), [])
  const base = ler('ncm')
  assert.ok(base.itens.every(x => !/<\/?(?:i|sub|sup)>/i.test(x.descricao + (x.contexto ?? ''))))
})
