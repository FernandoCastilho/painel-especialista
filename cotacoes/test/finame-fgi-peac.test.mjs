import test from 'node:test'
import assert from 'node:assert/strict'
import { simular, comissaoPeac, fatorKFgi } from '../src/finameMateriais.js'
import { simularPos } from '../src/finamePosFixado.js'
import { bndesEmlConteudo } from '../src/bndesEml.js'

const peac = { tipo: 'peac', percentual: 80 }
const dia = texto => { const [y, m, d] = texto.split('-').map(Number); return new Date(y, m - 1, d, 12) }
const conta = (liberacao, extra = {}) => simular({ valor: 1_000_000, prazo: 60, carencia: 12, custo: 'tfb', custoFinanceiro: 10, taxaBndes: 1, taxaAgente: 3, dataLiberacao: dia(liberacao), fgi: peac, ...extra })
const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} ≠ ${b}`)

test('PEAC: comissão pelo ano da liberação, conforme a Circular 153/2026 e a Lei 14.042/2020', () => {
  assert.deepEqual([2025, 2026, 2027, 2028, 2035].map(comissaoPeac), [null, 60, 80, 100, 100])
  assert.equal(fatorKFgi(60), 0.10)
  for (const [liberacao, parte] of [['2026-12-31', 0.6], ['2027-01-01', 0.8], ['2027-12-31', 0.8], ['2028-01-01', 1]]) {
    const r = conta(liberacao)
    assert.ok(r.ok, r.erros?.join())
    perto(r.fgi.ecg, 0.8 * 0.001 * 1_000_000 * r.fgi.periodos * parte)
    assert.equal(r.fgi.periodos, Math.floor(r.parcelas.at(-1).dias / 30))
  }
})

test('PEAC: a comissão entra uma vez no total e no CET, sem mexer nas parcelas', () => {
  const sem = conta('2027-01-04', { fgi: null }), com = conta('2027-01-04')
  perto(com.total - sem.total, com.fgi.ecg)
  perto(sem.cet.liquido - com.cet.liquido, com.fgi.ecg)
  assert.ok(com.cet.anual > sem.cet.anual)
  assert.deepEqual(com.parcelas, sem.parcelas)
})

test('Tradicional: mesma conta em qualquer ano, sem desconto e sem campo novo', () => {
  const r = conta('2026-12-31', { fgi: { percentual: 80 } })
  perto(r.fgi.ecg, 0.8 * 0.001 * 1_000_000 * r.fgi.periodos)
  assert.deepEqual(Object.keys(r.fgi).sort(), ['ecg', 'incorporado', 'k', 'percentual', 'periodos'])
  const cheio = conta('2028-01-03')
  perto(cheio.fgi.ecg, conta('2028-01-03', { fgi: { percentual: 80 } }).fgi.ecg)
})

test('PEAC: prazo, carência, valor, cobertura, custo e data fora da regra são recusados', () => {
  const erro = (extra, liberacao = '2027-01-04') => { const r = conta(liberacao, extra); assert.equal(r.ok, false); return r.erros.join(' ') }
  assert.match(erro({ prazo: 11, carencia: 0 }), /12 a 84 meses/)
  assert.ok(conta('2027-01-04', { prazo: 12, carencia: 0 }).ok)
  assert.ok(conta('2027-01-04', { prazo: 84 }).ok)
  assert.match(erro({ prazo: 85, produto: 'veiculos-onibus' }), /12 a 84 meses/)
  assert.match(erro({ valor: 10_000_000.01 }), /10\.000\.000,00/)
  assert.ok(conta('2027-01-04', { valor: 10_000_000 }).ok)
  assert.match(erro({ valor: 99 }), /pelo menos/)
  assert.match(erro({ fgi: { tipo: 'peac', percentual: 70 } }), /80% do crédito/)
  assert.match(erro({ fgi: { ...peac, incorporar: true } }), /à vista/)
  assert.match(erro({}, '2025-12-31'), /a partir de 01\/01\/2026/)
  assert.match(erro({ custo: 'tlp', perfilTlp: 'tlpcap', ipca: 4 }), /FGI PEAC não garante/)
})

test('PEAC na TLP exigível: mesma comissão; Selic e dólar são recusados', () => {
  const pos = (custo, extra = {}) => simularPos({ custo, valor: 1_000_000, prazo: 60, carencia: 12, taxaFixa: 7, taxaBndes: 1, taxaAgente: 3, trajetoria: [2027, 2028, 2029, 2030, 2031, 2032].map(ano => ({ ano, valor: 4 })), cambioInicial: 5, dataLiberacao: dia('2027-01-04'), fgi: peac, ...extra })
  const r = pos('tlp')
  assert.ok(r.ok, r.erros?.join())
  perto(r.fgi.ecg, conta('2027-01-04').fgi.ecg)
  assert.match(pos('lcd').erros.join(), /FGI PEAC não aceita/)
  assert.match(pos('tfbd').erros.join(), /FGI PEAC não aceita/)
  assert.match(pos('tlp', { prazo: 6, carencia: 0 }).erros.join(), /12 a 84 meses/)
  assert.match(pos('tlp', { valor: 10_500_000 }).erros.join(), /10\.000\.000,00/)
})

test('E-mail diz quando a comissão é do PEAC', () => {
  const r = conta('2027-01-04')
  const item = { ...r, valor: r.liberado, prazo: 60, carencia: 12, custo: 'tfb', custoFinanceiro: 10 }
  assert.match(JSON.stringify(bndesEmlConteudo({ itens: [item] })), /ECG à vista \(FGI PEAC\)/)
  assert.match(JSON.stringify(bndesEmlConteudo({ itens: [item] })), /Se o dinheiro sair em outro ano/)
  assert.doesNotMatch(JSON.stringify(bndesEmlConteudo({ itens: [{ ...item, fgi: { ...r.fgi, tipo: undefined } }] })), /PEAC/)
})
