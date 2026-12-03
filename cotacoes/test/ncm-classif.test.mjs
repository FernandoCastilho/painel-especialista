import test from 'node:test'
import assert from 'node:assert/strict'
import { buscarNcm, lerNcm } from '../src/ncmClassif.js'

const fixture = {
  Data_Ultima_Atualizacao_NCM: '01/12/2026',
  Nomenclaturas: [
    { Codigo: '12.01', Descricao: 'Soja, mesmo triturada' },
    { Codigo: '1201.10.00', Descricao: 'Para semeadura' },
    { Codigo: '1201.90.00', Descricao: 'Outras' },
    { Codigo: '10.05', Descricao: 'Milho' },
    { Codigo: '1005.90.10', Descricao: 'Em grão' },
  ],
}

test('consulta por número aceita pontuação, preserva zeros e aceita prefixo', () => {
  const tabela = lerNcm(fixture)
  assert.equal(tabela.atualizacao, '01/12/2026')
  assert.deepEqual(buscarNcm(tabela, '12019000').map(i => i.codigo), ['1201.90.00'])
  assert.deepEqual(buscarNcm(tabela, '1201.90.00').map(i => i.codigo), ['1201.90.00'])
  assert.deepEqual(buscarNcm(tabela, '12.01').map(i => i.codigo), ['1201.10.00', '1201.90.00'])
  assert.deepEqual(buscarNcm(tabela, '...'), [])
})

test('consulta por descrição não exige acento e inclui descrição de grupo quando a linha é genérica', () => {
  const tabela = lerNcm(fixture)
  assert.deepEqual(buscarNcm(tabela, 'milho grao').map(i => i.numero), ['10059010'])
  assert.deepEqual(buscarNcm(tabela, 'soja outras').map(i => i.numero), ['12019000'])
  assert.deepEqual(buscarNcm(tabela, 'produto inexistente'), [])
})

test('erro de formato não é interpretado como falta de resultados na tabela oficial', () => {
  for (const valor of [null, {}, { Nomenclaturas: [] }]) assert.throws(() => lerNcm(valor))
})
