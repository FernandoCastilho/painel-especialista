import test from 'node:test'
import assert from 'node:assert/strict'
import { cprTaxaAnualDeMensal, cprVencimentos } from '../src/cprEntradas.js'
import { simularCpr } from '../src/cprSimulation.js'

test('sem carência, D+30 corridos antes de ajustar para próximo útil, sem deslocar parcelas seguintes', () => {
  const r = cprVencimentos({ emissao: '2027-01-29', prazo: 3, carencia: 0, praca: 'BR' })
  assert.equal(r.ok, true)
  assert.deepEqual(r.vencimentos, [
    { nominal: '2027-02-28', data: '2027-03-01' },
    { nominal: '2027-03-28', data: '2027-03-29' },
    { nominal: '2027-04-28', data: '2027-04-28' },
  ])
})
test('carência usa prazo total menos carência, e primeira manual prevalece sem dispensar feriados da praça', () => {
  const op = { emissao: '2026-05-09', prazo: 4, carencia: 1, praca: 'CPS' }
  const r = cprVencimentos(op)
  assert.equal(r.vencimentos.length, 3)
  assert.deepEqual(r.vencimentos[0], { nominal: '2026-07-09', data: '2026-07-10' })
  const manual = cprVencimentos({ ...op, primeira: '2026-07-14' })
  assert.equal(manual.vencimentos[0].nominal, '2026-07-14')
  assert.equal(cprVencimentos({ ...op, primeira: '2026-04-14' }).ok, false)
  assert.equal(cprVencimentos({ ...op, carencia: 4 }).ok, false)
})
test('taxa contratual efetiva ao mês é composta, em precisão aceita pelo motor', () => {
  assert.equal(cprTaxaAnualDeMensal('1,00'), '12.68250301')
  assert.equal(cprTaxaAnualDeMensal('0'), '0.00000000')
  assert.throws(() => cprTaxaAnualDeMensal(''), /taxa contratual/)
})
test('mesmas condições financeiras com entrada mensal reproduzem os três cenários no motor inalterado', () => {
  const comum = { emissao: '2026-01-02', principal: '500000', despesas: '0', baseAmort: 'igual', parcelas: [{ data: '2026-01-06', diasUteis: '2', diAnual: '15' }] }
  for (const [modalidade, campo, mensal] of [['pre', 'taxaPre', '1'], ['di', 'spreadDi', '0,25'], ['di-periodo', 'spreadDi', '0,25']]) {
    const original = { ...comum, modalidade, baseDias: 360, diAnual: '15', percentualDi: '110', [campo]: (100 * ((1 + Number(mensal.replace(',', '.')) / 100) ** 12 - 1)).toFixed(8) }
    assert.deepEqual(simularCpr({ ...original, [campo]: cprTaxaAnualDeMensal(mensal) }), simularCpr(original))
  }
})
