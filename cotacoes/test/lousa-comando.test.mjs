import assert from 'node:assert/strict'
import test from 'node:test'
import { ITENS, LOUSA_INDICE_META, buscarItens, comandoValido, estadoTooltip, lerCalculo, lerComando } from '../src/lousaComando.js'

test('índice da barra / tem 660 itens com os estados declarados', () => {
  assert.equal(ITENS.length, 660)
  assert.deepEqual(LOUSA_INDICE_META.porEstado, { 'bloco vivo': 510, 'falta bloco': 146, 'não inserível': 4 })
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
  assert.equal(lerComando('/usdbrl 1 mês').item.id, 'mercado-moeda-USD')
  assert.equal(lerComando('/selic 24 meses').item.id, 'selic')
  assert.deepEqual(lerComando('/selic 24 meses').periodo, { meses: 24, rotulo: '24 meses' })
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
  assert.ok(c.faltam.includes('prazo em meses') && c.faltam.includes('taxa ao mês'))
  const t = estadoTooltip('/cálculo capitaldegiro;5MM')
  assert.equal(t.campos[0].estado, 'feito')
  assert.equal(t.campos[2].estado, 'atual')
  assert.equal(t.fantasma, ';36meses')
})

test('tabela da auditoria: valor, taxa e prazo nunca lidos errado em silêncio', () => {
  const casos = [
    ['capitaldegiro;5 milhões;36meses;0 carência;1,5%', { principal: 'giro-pre', valor: 5000000, prazo: 36, carencia: 0, taxa: 1.5, faltam: [] }],
    ['4131;5MM;36 meses;0 carência;6%', { principal: '4131', valor: 5000000, prazo: 36, carencia: 0, taxa: 6, faltam: [] }],
    ['capitaldegiro;36 meses;0 carência;1,5%', { valor: null, prazo: 36 }],
    ['giro;5bi;36 meses;0 carência;1,5%', { valor: 5000000000, prazo: 36, faltam: [] }],
    ['capitaldegiro;5MM;36 meses;0 carência;18% ao ano', { taxa: null }],
    ['capitaldegiro;5MM;36 meses;0 carência;CDI + 3%', { taxa: null }],
    ['capitaldegiro;5MM;36,5 meses;0 carência;1,5%', { prazo: null }],
    ['capitaldegiro;5MM;6 meses de carência;36 meses;1,5%', { prazo: 36, carencia: 6, faltam: [] }],
    ['giro;-5MM;36 meses;0 carência;1,5%', { valor: null }],
    ['giro;5xyz;36 meses;0 carência;1,5%', { valor: null }],
  ]
  for (const [texto, esperado] of casos) {
    const c = lerCalculo(`/cálculo ${texto}`)
    for (const [k, v] of Object.entries(esperado)) assert.deepEqual(c[k], v, `${texto} -> ${k}`)
    if (!esperado.faltam) assert.ok(c.faltam.length > 0, `${texto} devia perguntar`)
  }
  const umMilhao = lerCalculo('/cálculo giro;1 milhão;24 meses;2 carência;2%')
  assert.equal(umMilhao.valor, 1000000)
})

test('comando defeituoso de arquivo não vira cartão', () => {
  assert.equal(comandoValido('/usdbrl'), true)
  assert.equal(comandoValido('/\ud800'), false)
  assert.equal(comandoValido({ toString: 1 }), false)
  assert.equal(comandoValido('/' + 'x'.repeat(600)), false)
  assert.equal(comandoValido('usdbrl'), false)
})
