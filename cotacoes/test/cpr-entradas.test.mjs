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
  const manual = cprVencimentos({ ...op, primeira: '2026-07-08' })
  assert.equal(manual.vencimentos[0].nominal, '2026-07-08')
  assert.equal(cprVencimentos({ ...op, primeira: '2026-07-14' }).ok, false)
  assert.equal(cprVencimentos({ ...op, primeira: '2026-04-14' }).ok, false)
  assert.equal(cprVencimentos({ ...op, carencia: 4 }).ok, false)
})
test('taxa contratual efetiva ao mês é composta, em precisão aceita pelo motor', () => {
  assert.equal(cprTaxaAnualDeMensal('1,00'), '12.68250301')
  assert.equal(cprTaxaAnualDeMensal('0'), '0.00000000')
  assert.throws(() => cprTaxaAnualDeMensal(''), /taxa contratual/)
  assert.throws(() => cprTaxaAnualDeMensal('6'), /intervalo/)
  assert.doesNotThrow(() => cprTaxaAnualDeMensal('5,94'))
})
test('mesmas condições financeiras com entrada mensal reproduzem os três cenários no motor inalterado', () => {
  const comum = { emissao: '2026-01-02', principal: '500000', despesas: '0', baseAmort: 'igual', parcelas: [{ data: '2026-01-06', diasUteis: '2', diAnual: '15' }] }
  for (const [modalidade, campo, mensal] of [['pre', 'taxaPre', '1'], ['di', 'spreadDi', '0,25'], ['di-periodo', 'spreadDi', '0,25']]) {
    const original = { ...comum, modalidade, baseDias: 360, diAnual: '15', percentualDi: '110', [campo]: (100 * ((1 + Number(mensal.replace(',', '.')) / 100) ** 12 - 1)).toFixed(8) }
    assert.deepEqual(simularCpr({ ...original, [campo]: cprTaxaAnualDeMensal(mensal) }), simularCpr(original))
  }
})

test('pós de cenário único e CDI por período mantêm CDI em dias úteis e spread em dias corridos na nova tela', () => {
  const capital = 500000
  const spreadMensal = 0.0025
  const cdiAnual = 0.15
  const diasCorridos = 31
  const diasUteis = 20
  const ref = capital * ((1 + cdiAnual) ** (diasUteis / 252) * (1 + spreadMensal) ** (diasCorridos / 30) - 1)
  const op = { emissao: '2026-01-02', principal: String(capital), baseAmort: 'igual', baseDias: 360,
    spreadExp360: true, spreadDi: cprTaxaAnualDeMensal('0,25'), diAnual: '15', percentualDi: '100',
    parcelas: [{ data: '2026-02-02', diasUteis: String(diasUteis), diAnual: '15' }],
  }
  const cdiDiaArredondado = Number(((1 + cdiAnual) ** (1 / 252) - 1).toFixed(8))
  const fix = Number(((1 + spreadMensal) ** (diasCorridos / 30)).toFixed(9))
  const fatorDiManual = Number(((1 + cdiDiaArredondado) ** diasUteis).toFixed(8))
  const compostoManual = Number((fatorDiManual * fix).toFixed(9))
  const refManual = Math.floor((compostoManual - 1) * capital * 100 + 1e-8) / 100
  assert.equal(simularCpr({ ...op, modalidade: 'di' }).parcelas[0].juros, refManual)
  assert.ok(Math.abs(simularCpr({ ...op, modalidade: 'di-periodo' }).parcelas[0].juros - ref) < 0.02)
  assert.notEqual(simularCpr({ ...op, modalidade: 'di' }).total, simularCpr({ ...op, modalidade: 'di', spreadExp360: false }).total)
})

test('repetir a primeira data útil exibida mantém a âncora nominal das demais parcelas', () => {
  const op = { emissao: '2027-01-29', prazo: 3, carencia: 0, praca: 'BR' }
  assert.deepEqual(cprVencimentos({ ...op, primeira: '2027-03-01' }), cprVencimentos(op))
})

test('primeira manual em domingo equivalente ao sábado padrão cota sem mudar as demais parcelas', () => {
  const op = { emissao: '2026-12-03', prazo: 3, carencia: 0, praca: 'BR' }
  const padrao = cprVencimentos(op)
  assert.deepEqual(padrao.vencimentos.map(x => x.data), ['2027-01-04', '2027-02-02', '2027-03-02'])
  for (const primeira of ['2027-01-02', '2027-01-03', '2027-01-04']) {
    assert.deepEqual(cprVencimentos({ ...op, primeira }), padrao)
  }
  assert.equal(cprVencimentos({ ...op, primeira: '2027-01-01' }).vencimentos[1].nominal, '2027-02-01')
  assert.equal(cprVencimentos({ ...op, primeira: '2027-01-05' }).ok, false)
  assert.equal(cprVencimentos({ ...op, primeira: '2027-01-03', carencia: 1 }).ok, false)
})
