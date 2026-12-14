// Encargos separados do Capital de Giro (13/12/2026): Registro / Avaliação e Seguro prestamista
// ganharam campo próprio (antes moravam em "Outros"). A composição é só entrada: para os mesmos
// valores, o total à vista e o financiado que o motor recebe são os mesmos de antes, e o CET e o
// líquido batem ao centavo com a composição antiga (registro + seguro somados em "Outros").
import test from 'node:test'
import assert from 'node:assert/strict'
import { giroEncargos, giroEncargosTotais } from '../src/giroEncargos.js'
import { giroConta } from '../src/giroConta.js'

const centavos = valor => Math.round(valor * 100)

test('seguro prestamista em % da operação vira R$ arredondado a centavos, como o Fee em %', () => {
  const itens = giroEncargos({
    costs: { fee: '0,00', tac: '1.500,00', registro: '450,00', seguro: '0,35', other: '0,00' },
    feeUnit: 'brl', principal: 250000,
  })
  assert.deepEqual(itens.map(item => item.id), ['fee', 'tac', 'registro', 'seguro', 'other'])
  assert.equal(itens.find(item => item.id === 'seguro').parsed.value, 875)
  assert.equal(itens.find(item => item.id === 'registro').parsed.value, 450)
  // Percentual com centavo quebrado arredonda: 0,333% de 100.001 = 333,00333 -> 333,00.
  const quebrado = giroEncargos({
    costs: { fee: '0,00', tac: '0,00', registro: '0,00', seguro: '0,333', other: '0,00' },
    feeUnit: 'brl', principal: 100001,
  })
  assert.equal(quebrado.find(item => item.id === 'seguro').parsed.value, 333)
  // Fora de 0% a 100%, erro no campo; vazio vale zero.
  const invalido = giroEncargos({
    costs: { fee: '0,00', tac: '0,00', registro: '0,00', seguro: '150', other: '0,00' },
    feeUnit: 'brl', principal: 250000,
  })
  assert.equal(invalido.find(item => item.id === 'seguro').parsed.ok, false)
  const vazio = giroEncargos({
    costs: { fee: '', tac: '', registro: '', seguro: '', other: '' },
    feeUnit: 'pct', principal: 250000,
  })
  assert.ok(vazio.every(item => item.parsed.ok && item.parsed.value === 0))
})

test('totais à vista e financiados somam cada rubrica na sua forma de pagamento', () => {
  const itens = giroEncargos({
    costs: { fee: '1,00', tac: '1.500,00', registro: '450,00', seguro: '0,35', other: '200,00' },
    feeUnit: 'pct', principal: 250000,
  })
  // Fee 1% = 2.500; TAC 1.500; registro 450; seguro 0,35% = 875; outros 200.
  const { fees, financedFees } = giroEncargosTotais(itens, { fee: true, seguro: true })
  assert.equal(financedFees, 2500 + 875)
  assert.equal(fees, 1500 + 450 + 200)
})

test('equivalência ao centavo: registro + seguro separados = soma antiga em "Outros"', () => {
  const base = { value: 250000, n: 36, rate: 1.79, unit: 'am', system: 'price', start: '2026-12-14',
    firstDue: '2027-01-14', profile: 'pj', eligible: false, calendars: ['BR'], periodicidade: 1 }
  for (const financeIof of [false, true]) {
    const itens = giroEncargos({
      costs: { fee: '1,00', tac: '1.500,00', registro: '450,00', seguro: '0,35', other: '200,00' },
      feeUnit: 'pct', principal: base.value,
    })
    const novo = giroEncargosTotais(itens, { fee: true, seguro: true })
    // Composição antiga: registro (450 à vista) + outros (200 à vista) em "Outros" à vista;
    // seguro (875 financiado) somado ao Fee financiado. Mesmos totais, mesma conta.
    const antigo = { fees: 450 + 200 + 1500, financedFees: 2500 + 875 }
    assert.deepEqual(novo, antigo)
    const contaNova = giroConta({ ...base, ...novo, financeIof })
    const contaAntiga = giroConta({ ...base, ...antigo, financeIof })
    assert.equal(contaNova.ok, true, contaNova.error)
    assert.equal(centavos(contaNova.net), centavos(contaAntiga.net), 'líquido igual ao centavo')
    assert.equal(centavos(contaNova.total), centavos(contaAntiga.total), 'total igual ao centavo')
    assert.equal(centavos(contaNova.iof), centavos(contaAntiga.iof), 'IOF igual ao centavo')
    assert.ok(Math.abs(contaNova.cet - contaAntiga.cet) < 1e-12, 'CET idêntico')
  }
})
