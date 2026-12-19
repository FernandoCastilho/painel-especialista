// Grade de cenários do Capital de Giro (11/12/2026): vários prazos, taxas e carências de uma vez, lado a lado.
// Cada cenário é uma giroConta com a mesma base; aqui fica provado que a grade compara, escolhe e remove sem mudar a conta.
import test from 'node:test'
import assert from 'node:assert/strict'
import { adicionarCenario, ajustarTaxaCenarios, calcularCenarios, carregarCenarios, cenarioDaDemanda, cenarioParaDemanda, duplicarCenario,
  escolherCenario, estadoInicialCenarios, primeiraParcela, removerCenario, salvarCenarios } from '../src/giroCenarios.js'

const base = { value: 500000, start: '2026-12-11', firstDue: '', period: 1, bulletPeriod: 0, graceInterest: false,
  fees: 0, financedFees: 0, financeIof: false, calendars: ['BR'] }
const lm = { term: '36', grace: '6', system: 'sac' }

test('começa com 5 cenários, 12 a 60 meses, e o "+" inclui o próximo prazo da escada', () => {
  const estado = estadoInicialCenarios(lm, '2,00', 'am')
  assert.deepEqual(estado.cenarios.map(cenario => cenario.term), ['12', '24', '36', '48', '60'])
  assert.ok(estado.cenarios.every(cenario => cenario.grace === '6' && cenario.rate === '2,00' && cenario.unit === 'am' && cenario.system === 'sac'))
  assert.equal(estado.escolhido, 2, 'o prazo da demanda (36) é o escolhido')
  const seis = adicionarCenario(estado)
  assert.equal(seis.cenarios.length, 6)
  assert.equal(seis.cenarios[5].term, '6', 'o "+" pega o menor prazo da escada que ainda não está na grade')
  assert.equal(seis.cenarios[5].grace, '6', 'o novo cenário copia carência, taxa e amortização da última coluna')
  const sete = adicionarCenario(seis)
  assert.equal(sete.cenarios[6].term, '18')
  const duplicado = duplicarCenario(estado, 0)
  assert.equal(duplicado.cenarios.length, 6)
  assert.deepEqual(duplicado.cenarios[1], estado.cenarios[0])
})

test('N cenários: cada coluna calcula o 1º vencimento e os números da conta', () => {
  const estado = { cenarios: [
    { term: '12', grace: '0', rate: '1,90', unit: 'am', system: 'price' },
    { term: '24', grace: '3', rate: '2,00', unit: 'am', system: 'price' },
    { term: '36', grace: '6', rate: '2,10', unit: 'am', system: 'sac' },
  ], escolhido: 1, cliente: { nome: '', empresa: '', email: '' } }
  const itens = calcularCenarios({ base, cenarios: estado.cenarios })
  assert.equal(itens.length, 3)
  assert.ok(itens.every(item => item.ok), itens.map(item => item.error).join('; '))
  // 1º vencimento da coluna: liberação + carência + periodicidade (mensal).
  assert.equal(itens[0].firstDue, '2027-01-11')
  assert.equal(itens[1].firstDue, '2027-04-11')
  assert.equal(itens[2].firstDue, '2027-07-11')
  // 1ª parcela: no Price, a 1ª parcela; no SAC, a maior (a 1ª).
  assert.equal(primeiraParcela(itens[0]), itens[0].result.installment)
  assert.ok(primeiraParcela(itens[2]) > itens[2].result.rows.at(-1).payment)
  // Cada cenário tem o seu prazo: 12, 21 e 30 parcelas (prazo − carência).
  assert.deepEqual(itens.map(item => item.result.rows.length), [12, 21, 30])
})

test('ordem da grade (19/12/2026): ordem de criação, sem ordenar por custo nem menor CET', async () => {
  const cenarios = [
    { term: '60', grace: '0', rate: '2,00', unit: 'am', system: 'price' },
    { term: '12', grace: '0', rate: '2,00', unit: 'am', system: 'price' },
    { term: '36', grace: '0', rate: '2,00', unit: 'am', system: 'price' },
  ]
  const itens = calcularCenarios({ base, cenarios })
  assert.deepEqual(itens.map(item => item.cenario.term), ['60', '12', '36'], 'a grade mantém a ordem de criação')
  const modulo = await import('../src/giroCenarios.js')
  assert.equal(modulo.ordenarPorCusto, undefined, 'sem ordenação por custo')
  assert.equal(modulo.melhorCet, undefined, 'sem índice de menor CET')
})

test('carregar cenário na visão única: prazo, carência e amortização da coluna vão para a demanda', () => {
  const estado = { cenarios: [
    { term: '12', grace: '0', rate: '1,90', unit: 'am', system: 'price' },
    { term: '24', grace: '3', rate: '2,00', unit: 'am', system: 'sac' },
  ], escolhido: 0, cliente: { nome: '', empresa: '', email: '' } }
  const escolhido = escolherCenario(estado, 1)
  assert.equal(escolhido.escolhido, 1)
  assert.deepEqual(cenarioParaDemanda(escolhido.cenarios[1]), { term: '24', grace: '3', system: 'sac', rate: '2,00', unit: 'am' })
  assert.deepEqual(cenarioDaDemanda(lm, '2,00', 'am'), { term: '36', grace: '6', rate: '2,00', unit: 'am', system: 'sac' })
})

test('tirar cenário: mínimo 1, e o escolhido acompanha a remoção', () => {
  const um = { cenarios: [cenarioDaDemanda(lm)], escolhido: 0, cliente: { nome: '', empresa: '', email: '' } }
  assert.equal(removerCenario(um, 0), um, 'com um só cenário, nada muda')
  const tres = { cenarios: [
    { term: '12', grace: '0', rate: '1,90', unit: 'am', system: 'price' },
    { term: '24', grace: '3', rate: '2,00', unit: 'am', system: 'price' },
    { term: '36', grace: '6', rate: '2,10', unit: 'am', system: 'sac' },
  ], escolhido: 2, cliente: { nome: '', empresa: '', email: '' } }
  const semMeio = removerCenario(tres, 1)
  assert.equal(semMeio.cenarios.length, 2)
  assert.equal(semMeio.escolhido, 1, 'o escolhido era o 3º e virou o 2º')
  const semEscolhido = removerCenario(tres, 2)
  assert.equal(semEscolhido.escolhido, 1, 'tirou o escolhido: fica o último que sobrou')
  assert.equal(removerCenario(tres, 9), tres, 'índice fora da grade não muda nada')
})

test('IOF PJ geral fixo (19/12/2026): iofOn/profile antigos não zeram nem reduzem o IOF', () => {
  const cenarios = [{ term: '24', grace: '3', rate: '2,00', unit: 'am', system: 'price' }]
  const normal = calcularCenarios({ base, cenarios })[0]
  const legado = calcularCenarios({ base: { ...base, iofOn: false, profile: 'simples', eligible: true }, cenarios })[0]
  assert.ok(normal.ok && legado.ok)
  assert.ok(normal.result.iof > 0)
  assert.equal(legado.result.iof, normal.result.iof)
  assert.equal(legado.result.total, normal.result.total)
})


test('Bullet na grade: pagamento único no fim do prazo', () => {
  const cenarios = [{ term: '12', grace: '0', rate: '2,00', unit: 'am', system: 'bullet' }]
  const [item] = calcularCenarios({ base, cenarios })
  assert.equal(item.ok, true)
  assert.equal(item.firstDue, '2027-12-11')
  assert.equal(primeiraParcela(item), item.result.rows.at(-1).payment)
  assert.equal(item.result.rows.length, 1)
})

test('sem armazenamento na sessão, carregar devolve null e salvar não quebra', () => {
  assert.equal(typeof globalThis.sessionStorage, 'undefined')
  assert.equal(carregarCenarios(), null)
  salvarCenarios(estadoInicialCenarios(lm))
  assert.equal(carregarCenarios(), null)
})

test('ajuste rápido de negociação (13/12/2026): ±0,10% a.m. em todos, com piso zero e conversão do % a.a.', () => {
  const estado = { cenarios: [
    { term: '12', grace: '0', rate: '2,00', unit: 'am', system: 'price' },
    { term: '24', grace: '0', rate: '0,05', unit: 'am', system: 'price' },
    { term: '36', grace: '0', rate: '26,82', unit: 'aa', system: 'price' },
    { term: '48', grace: '0', rate: '', unit: 'am', system: 'price' },
  ], escolhido: 0, cliente: { nome: '', empresa: '', email: '' } }
  const menos = ajustarTaxaCenarios(estado, -0.10)
  assert.deepEqual(menos.cenarios.map(c => c.rate), ['1,90', '0,00', '25,34', ''], 'baixa 0,10 a.m. em todos; piso zero; % a.a. anda o equivalente mensal; taxa ilegível fica')
  const mais = ajustarTaxaCenarios(menos, 0.10)
  assert.equal(mais.cenarios[0].rate, '2,00', 'subir desfaz a baixa no % a.m.')
  assert.equal(mais.cenarios[1].rate, '0,10')
  // O % a.a. convertido e arredondado a duas casas volta perto do original (26,82 -> 25,34 -> 26,82).
  assert.equal(mais.cenarios[2].rate, '26,82')
  assert.equal(estado.cenarios[0].rate, '2,00', 'o estado original não muda')
})
