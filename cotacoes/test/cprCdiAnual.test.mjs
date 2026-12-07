import test from 'node:test'
import assert from 'node:assert/strict'
import { simularCpr } from '../src/cprSimulation.js'
import { periodosCdiCpr, trechosCdiCpr } from '../src/cprCdiAnual.js'
import { busDaysIn, paymentCalendars } from '../src/holidays.js'

test('36 meses mantêm três quadros quando o último dia útil passa do aniversário', () => {
  const rows = periodosCdiCpr('2026-12-03', '36', '2029-12-04')
  assert.deepEqual(rows.map(p => p.ate), ['2027-12-03', '2028-12-03', '2029-12-04'])
  assert.equal(rows[2].parcial, false)
  assert.equal(periodosCdiCpr('2028-02-29', 18, '2029-08-29')[0].ate, '2029-02-28')
  assert.equal(periodosCdiCpr('2028-02-29', 18, '2029-08-29')[1].parcial, true)
})

test('Cruzamento rateia pelo calendário; DU manual divergente não é inferido', () => {
  const calendarios = paymentCalendars(['BR'])
  const periodo = { de: '2027-11-25', ate: '2027-12-10', periodos: periodosCdiCpr('2026-12-03', 36, '2029-12-04'),
    calendarios, taxaDoPeriodo: p => String(14 - p.ano), indice: 2 }
  const total = busDaysIn(periodo.de, periodo.ate, calendarios)
  const automatico = trechosCdiCpr(periodo)
  assert.equal(automatico.cdiTrechos.length, 2)
  assert.equal(automatico.cdiTrechos[0].diasUteis, busDaysIn(periodo.de, '2027-12-03', calendarios))
  assert.equal(Number(automatico.diasUteis), total)
  assert.deepEqual(trechosCdiCpr({ ...periodo, diasInformados: total }), automatico)
  assert.throws(() => trechosCdiCpr({ ...periodo, diasInformados: total + 1 }), /Parcela 2.*calendário da praça/)
  const manual = trechosCdiCpr({ ...periodo, ate: '2027-12-03', diasInformados: '3' })
  assert.deepEqual(manual.cdiTrechos, [{ diAnual: '13', diasUteis: 3 }])
})

test('CDI anual usa fatores antes de arredondar e um só spread por parcela', () => {
  const base = { emissao: '2026-10-01', principal: '500000.00', despesas: '0', baseAmort: 'igual', modalidade: 'di-periodo', spreadDi: '2.4' }
  const parcela = { data: '2026-12-30', diasUteis: '63' }
  const cdiTrechos = [{ diAnual: '12', diasUteis: 42 }, { diAnual: '10', diasUteis: 21 }]
  const novo = simularCpr({ ...base, parcelas: [{ ...parcela, cdiTrechos }] })
  assert.equal(novo.parcelas[0].juros, 16651.13)
  const antigo = simularCpr({ ...base, parcelas: [{ ...parcela, diAnual: '12' }] })
  const constante = simularCpr({ ...base, parcelas: [{ ...parcela, cdiTrechos: cdiTrechos.map(t => ({ ...t, diAnual: '12' })) }] })
  assert.equal(antigo.parcelas[0].juros, 17427.48)
  assert.deepEqual(constante, antigo)
  assert.throws(() => simularCpr({ ...base, parcelas: [{ ...parcela, diasUteis: '62', cdiTrechos }] }), /não conferem/)
})
