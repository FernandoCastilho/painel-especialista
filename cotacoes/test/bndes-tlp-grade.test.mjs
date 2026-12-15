// Frente C (15/12/2026) — grade do TLP exigível, com auditoria independente de cálculo.
// Cronograma sintético de períodos de 252 DU: juros de cada período = saldo × [(1+IPCA)(1+J)
// (1+BNDES)(1+agente) − 1], recalculado aqui; IOF PJ geral, total e CET por valor presente idem.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { simulateTlpExigivel, parseTlpSchedule } from '../src/bndesTlpExigivel.js'
import { adicionarCenario, calcularCenarios, estadoInicialCenarios, removerCenario, totalDoCenario } from '../src/bndesProjecaoCenarios.js'

const schedule = parseTlpSchedule('2027-10-15;252;C\n2028-10-16;252;A\n2029-10-15;252;A')
const base = {
  mode: 'projection', principalCents: 10_000_000, releaseFeeCents: 20_000, releaseDate: '2026-10-15',
  j: { annualPct: '5', source: 'Sintético', confirmed: true },
  spreads: { bndes: '2', agent: '3' },
  ipcaScenario: { annualPct: '4', acknowledged: true },
  schedule: { events: schedule.events, source: 'Sintético', confirmed: true },
  iof: { profile: 'pj', eligible: false },
}
const simular = cenario => simulateTlpExigivel({
  ...base,
  spreads: { ...base.spreads, agent: cenario.agente || base.spreads.agent },
  ipcaScenario: { ...base.ipcaScenario, annualPct: cenario.indice || base.ipcaScenario.annualPct },
})
const perto = (a, b, tol = 1) => Math.abs(a - b) <= tol // centavos

test('grade TLP: colunas variam IPCA/agente sobre o mesmo cronograma, sem inventar datas', () => {
  let estado = estadoInicialCenarios()
  estado = adicionarCenario(adicionarCenario(estado))
  estado.cenarios = [{ indice: '', agente: '' }, { indice: '6', agente: '' }, { indice: '4', agente: '2' }]
  const calculados = calcularCenarios({ cenarios: estado.cenarios, simularCenario: simular })
  assert.ok(calculados.every(item => item.ok), JSON.stringify(calculados.map(i => i.error)))
  for (const item of calculados) {
    assert.deepEqual(item.result.rows.map(r => r.date), ['2027-10-15', '2028-10-16', '2029-10-15'])
    assert.deepEqual(item.result.rows.map(r => r.businessDays), [252, 252, 252])
  }
  // IPCA maior custa mais no total; spread menor custa menos. Ordem é a digitada, sem recomendação.
  assert.ok(calculados[1].totalCents > calculados[0].totalCents)
  assert.ok(calculados[2].totalCents < calculados[0].totalCents)
  // CET parte fixa (sem IPCA) não muda com a hipótese de IPCA; muda com o spread.
  assert.equal(calculados[0].result.cet.fixedAnnualRate, calculados[1].result.cet.fixedAnnualRate)
  assert.ok(calculados[2].result.cet.fixedAnnualRate < calculados[0].result.cet.fixedAnnualRate)
  assert.equal(removerCenario(estado, 0).cenarios.length, 2)
  assert.equal(removerCenario(estadoInicialCenarios(), 0).cenarios.length, 1)
})

test('auditoria TLP: juros, IOF, total, líquido e CET recalculados', () => {
  const r = simular({ indice: '', agente: '' })
  assert.equal(r.ok, true, JSON.stringify(r.error))
  // Juros independentes: fator anual composto das quatro taxas sobre o saldo inicial de cada período.
  const fator = 1.04 * 1.05 * 1.02 * 1.03 - 1
  let saldo = 10_000_000, restantes = 2
  for (const row of r.rows) {
    const juros = Math.round(saldo * fator)
    assert.ok(perto(row.interestCents, juros), `juros ${row.interestCents} × ${juros}`)
    const amort = row.phase === 'amortization' ? Math.round(saldo / restantes--) : 0
    assert.equal(row.amortizationCents, amort)
    assert.equal(row.paymentCents, juros + amort)
    saldo -= amort
    assert.equal(row.closingCents, saldo)
  }
  assert.equal(saldo, 0)
  // IOF PJ: 0,38% + 0,0082%/dia sobre o principal de cada amortização, teto 365 dias.
  const dias = r.rows.filter(row => row.phase === 'amortization')
    .map(row => Math.round((Date.parse(row.date) - Date.parse('2026-10-15')) / 86400000))
  const iof = Math.round(10_000_000 * 0.0038) + dias.reduce((s, d) => s + Math.round(5_000_000 * Math.min(d, 365) * 0.000082), 0)
  assert.ok(perto(r.iof.totalCents, iof, 2), `IOF ${r.iof.totalCents} × ${iof}`)
  // Total da grade = parcelas + IOF + tarifa; líquido = principal − IOF − tarifa.
  assert.equal(totalDoCenario(r), r.totals.paymentCents + r.iof.totalCents + 20_000)
  assert.equal(r.cet.netReleaseCents, 10_000_000 - r.iof.totalCents - 20_000)
  // Custo projetado e CET fixo conferem por valor presente (dias corridos/365).
  const vp = taxa => r.rows.reduce((s, row) => s + row.paymentCents / (1 + taxa) ** ((Date.parse(row.date) - Date.parse('2026-10-15')) / 86400000 / 365), 0)
  assert.ok(perto(vp(r.cet.projectedAnnualRate), r.cet.netReleaseCents, 2), 'custo com IPCA por VP')
  assert.ok(r.cet.fixedAnnualRate < r.cet.projectedAnnualRate)
})

test('grade TLP: sem selo/recomendação/escolher e Total maior que CET', () => {
  const grade = readFileSync(new URL('../src/BndesProjecaoGrade.jsx', import.meta.url), 'utf8')
  const css = readFileSync(new URL('../src/BndesProjecaoGrade.css', import.meta.url), 'utf8')
  assert.doesNotMatch(grade, /Menor CET|recomendad|Escolher|melhor/i)
  assert.match(grade, />Detalhes</)
  assert.ok(grade.indexOf('bp-cen-total') < grade.indexOf('bp-cen-cet'), 'Total antes do CET')
  const total = css.match(/tr\.bp-cen-total td \{ font-size: ([\d.]+)rem/)[1]
  const cet = css.match(/tr\.bp-cen-cet td \{ font-size: ([\d.]+)rem/)[1]
  assert.ok(Number(total) > Number(cet))
  const tela = readFileSync(new URL('../src/BndesTlpExigivel.jsx', import.meta.url), 'utf8')
  assert.match(tela, /BndesProjecaoGrade/)
  assert.match(tela, /calcularCenarios/)
})
