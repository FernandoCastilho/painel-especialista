import assert from 'node:assert/strict'
import test from 'node:test'
import { ITENS, LOUSA_INDICE_META, buscarItens, estadoTooltip, lerCalculo, lerComando } from '../src/lousaComando.js'

test('índice da barra / tem 655 itens com os estados declarados', () => {
  assert.equal(ITENS.length, 655)
  assert.deepEqual(LOUSA_INDICE_META.porEstado, { 'bloco vivo': 510, 'falta bloco': 141, 'não inserível': 4 })
})

test('exemplos de Fernando acham o item certo, inclusive com erro de digitação', () => {
  assert.equal(lerComando('/usdbrl 12 meses mensal').item.id, 'mercado-moeda-USD')
  assert.deepEqual(lerComando('/usdbrl 12 meses mensal').periodo, { meses: 12, rotulo: '12 meses' })
  assert.equal(lerComando('/usdbrl 12 meses mensal').frequencia, 'mensal')
  assert.equal(buscarItens('usbbrl')[0].id, 'mercado-moeda-USD')
  assert.equal(lerComando('/dado caminhão').item.id, 'dado-caminhao')
  assert.equal(lerComando('/anfavia pesados').item.id, 'dado-veiculos')
  assert.equal(lerComando('/calculadora').tipo, 'calculadoras')
  assert.equal(lerComando('/iof').tipo, 'iof')
})

test('cálculo parametrizado lê ponto e vírgula, compare e todas as modalidades', () => {
  const c = lerCalculo('/cálculo capitaldegiro;5MM;36meses;0 carência;1,5%;compare com BNDES finame materiais')
  assert.deepEqual([c.principal, c.comparar, c.valor, c.prazo, c.carencia, c.taxa, c.faltam],
    ['giro-pre', ['bndes-finame'], 5000000, 36, 0, 1.5, []])
  const todas = lerCalculo('/cálculo giro;1 milhão;24 meses;2 carência;2%;compare com todas')
  assert.equal(todas.comparar.length, 13)
  assert.ok(todas.comparar.includes('cdc') && todas.comparar.includes('cpr'))
})

test('campo que falta é pedido, nunca inventado; tooltip marca feito e atual', () => {
  const c = lerCalculo('/cálculo capitaldegiro;5MM')
  assert.ok(c.faltam.includes('prazo em meses') && c.faltam.includes('taxa'))
  const t = estadoTooltip('/cálculo capitaldegiro;5MM')
  assert.equal(t.campos[0].estado, 'feito')
  assert.equal(t.campos[2].estado, 'atual')
  assert.equal(t.fantasma, ';36meses')
})
