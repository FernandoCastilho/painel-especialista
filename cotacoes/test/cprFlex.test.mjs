import test from 'node:test'
import assert from 'node:assert/strict'
import { simularCpr } from '../src/cprSimulation.js'
import { cprTaxaAnualDeMensal } from '../src/cprEntradas.js'

const base = {
  emissao: '2026-01-06', principal: '12000', despesas: '0', baseAmort: 'igual', modalidade: 'pre',
  baseDias: 360, taxaPre: cprTaxaAnualDeMensal('1,20'),
  parcelas: ['2026-02-05', '2026-03-07', '2026-04-06'].map(data => ({ data })),
}

test('zero intermediário preserva parcela anterior e carrega juros sem capitalizar', () => {
  const padrao = simularCpr(base)
  const flex = simularCpr({ ...base, ajusteFlex: { indice: 1, pagamento: '0' } })
  assert.deepEqual(padrao.parcelas.map(p => p.total), [4144, 4096, 4048])
  assert.deepEqual(flex.parcelas.map(p => p.total), [4144, 0, 8192])
  assert.deepEqual(flex.parcelas[0], padrao.parcelas[0])
  assert.equal(flex.parcelas[1].saldo, 8000)
  assert.equal(flex.parcelas[1].carregoNovo, 96)
  assert.equal(flex.parcelas[2].carregoAnteriorPago, 96)
  assert.equal(flex.parcelas[2].juros, 96)
  assert.equal(flex.parcelas[2].saldo, 0)
  assert.equal(flex.parcelas[2].carregoFinal, 0)
  assert.equal(flex.total, 12336)
  assert.ok(flex.total > padrao.total)
  assert.ok(flex.custoAnual < padrao.custoAnual, 'carrego sem capitalização reduz a taxa efetiva neste exemplo')
})

test('juros manuais explícitos não alteram os automáticos da parcela seguinte', () => {
  const calc = juros => simularCpr({ ...base, ajusteFlex: { indice: 1, pagamento: '0', juros } })
  const p = calc('95,01').parcelas
  assert.equal(p[1].jurosManuais, true)
  assert.equal(p[1].carregoNovo, 95.01)
  assert.equal(p[2].total, 8191.01)
  assert.equal(calc('0').parcelas[2].total, 8096, 'zero digitado não vira automático')
  assert.equal(calc('').parcelas[2].total, 8192)
})

test('não estende a faculdade a pagamento positivo insuficiente nem altera última fixada', () => {
  const calc = (indice, pagamento) => simularCpr({ ...base, ajusteFlex: { indice, pagamento } })
  assert.throws(() => calc(1, '1'), /cobrir os juros/)
  assert.throws(() => calc(2, '0'), /parcela intermediária/)
  assert.throws(() => calc(0, '0'), /parcela intermediária/)
  assert.throws(() => calc(2, '4047,99'), /precisa quitar/)
  assert.throws(() => calc(2, '4048,01'), /exceder/)
})

test('ajuste de pagamento redistribui saldo e não muda fluxo sem ajuste', () => {
  const p = simularCpr(base)
  const f = simularCpr({ ...base, ajusteFlex: { indice: 1, pagamento: '3500' } })
  assert.deepEqual(f.parcelas[0], p.parcelas[0])
  assert.equal(f.parcelas[1].amortizacao, 3404)
  assert.equal(f.parcelas[2].amortizacao, 4596)
  assert.deepEqual(simularCpr({ ...base, ajusteFlex: null }), p)
})

test('dois zeros intermediários preservados ao recalcular os juros da quitação', () => {
  const p = { ...base, parcelas: ['2026-02-05', '2026-03-07', '2026-04-06', '2026-05-06'].map(data => ({ data })) }
  const f = simularCpr({ ...p, ajustesFlex: [{ indice: 1, pagamento: '0' }, { indice: 2, pagamento: '0' }] })
  assert.deepEqual(f.parcelas.map(x => x.total), [3144, 0, 0, 9324])
  assert.equal(f.parcelas[2].carregoFinal, 216)
  assert.equal(f.parcelas[3].carregoAnteriorPago, 216)
  assert.equal(f.parcelas[3].juros, 108)
  assert.equal(f.parcelas[3].saldo, 0)
  assert.throws(() => simularCpr({ ...p, ajustesFlex: [{ indice: 1 }, { indice: 1 }] }), /distintas/)
})
