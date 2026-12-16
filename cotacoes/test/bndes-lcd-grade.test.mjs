// Frente C (15/12/2026) — grade do Selic + LCD, com auditoria independente de cálculo.
// Períodos de 252 DU: saldo corrigido = saldo × (1+Selic); juros exigíveis = saldo corrigido ×
// (LD1 + BNDES + intermediação + agente); amortização SAC do saldo corrigido. Recalculado aqui,
// junto com IOF PJ (sem Selic capitalizada na base), total, líquido e custo por valor presente.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { simulateLcdCap, parseLcdSchedule } from '../src/bndesLcdCap.js'
import { adicionarCenario, calcularCenarios, estadoInicialCenarios, totalDoCenario } from '../src/bndesProjecaoCenarios.js'

const schedule = parseLcdSchedule('2027-10-15;252;C\n2028-10-16;252;A\n2029-10-15;252;A')
const base = {
  mode: 'projection', principalCents: 10_000_000, releaseFeeCents: 20_000,
  contractDate: '2026-10-14', releaseDate: '2026-10-15',
  ld1: { annualPct: '-0.11', fixingDate: '2026-10-01', source: 'Sintético', confirmed: true },
  spreads: { bndes: '1.25', intermediation: '0.5', agent: '3' },
  selicScenario: { annualPct: '15', acknowledged: true },
  schedule: { events: schedule.events, source: 'Sintético', confirmed: true },
  iof: { profile: 'pj', eligible: false },
}
const simular = cenario => simulateLcdCap({
  ...base,
  spreads: { ...base.spreads, agent: cenario.agente || base.spreads.agent },
  selicScenario: { ...base.selicScenario, annualPct: cenario.indice || base.selicScenario.annualPct },
})
const perto = (a, b, tol = 1) => Math.abs(a - b) <= tol

test('grade Selic+LCD: colunas variam Selic/agente sobre o mesmo cronograma', () => {
  let estado = adicionarCenario(adicionarCenario(estadoInicialCenarios()))
  estado.cenarios = [{ indice: '', agente: '' }, { indice: '10', agente: '' }, { indice: '15', agente: '2' }]
  const calculados = calcularCenarios({ cenarios: estado.cenarios, simularCenario: simular })
  assert.ok(calculados.every(item => item.ok), JSON.stringify(calculados.map(i => i.error)))
  for (const item of calculados) assert.deepEqual(item.result.rows.map(r => r.date), ['2027-10-15', '2028-10-16', '2029-10-15'])
  assert.ok(calculados[1].totalCents < calculados[0].totalCents, 'Selic menor, total menor')
  assert.ok(calculados[2].totalCents < calculados[0].totalCents, 'spread menor, total menor')
  // CET parte fixa (sem Selic) não muda com a hipótese de Selic; muda com o spread.
  assert.equal(calculados[0].result.cet.fixedAnnualRate, calculados[1].result.cet.fixedAnnualRate)
  assert.ok(calculados[2].result.cet.fixedAnnualRate < calculados[0].result.cet.fixedAnnualRate)
})

test('auditoria Selic+LCD: saldo, juros, IOF, total, líquido e custo recalculados', () => {
  const r = simular({ indice: '', agente: '' })
  assert.equal(r.ok, true, JSON.stringify(r.error))
  const fixo = (-0.11 + 1.25 + 0.5 + 3) / 100 // LD1 + remunerações, somados em base 252
  let saldo = 10_000_000, restantes = 2
  for (const row of r.rows) {
    const corrigido = Math.round(saldo * 1.15)
    assert.ok(perto(row.correctedCents, corrigido), `saldo corrigido ${row.correctedCents} × ${corrigido}`)
    assert.ok(perto(row.capitalizedSelicCents, corrigido - saldo))
    const juros = Math.round(corrigido * fixo)
    assert.ok(perto(row.interestCents, juros), `juros ${row.interestCents} × ${juros}`)
    const amort = row.phase === 'amortization' ? (restantes === 1 ? corrigido : Math.round(corrigido / restantes)) : 0
    if (row.phase === 'amortization') restantes--
    assert.ok(perto(row.amortizationCents, amort))
    assert.equal(row.paymentCents, row.interestCents + row.amortizationCents)
    saldo = corrigido - row.amortizationCents
    assert.equal(row.closingCents, saldo)
  }
  assert.equal(saldo, 0)
  // IOF PJ sobre o principal de cada amortização, sem a Selic capitalizada, teto 365 dias.
  const dias = r.rows.filter(row => row.phase === 'amortization')
    .map(row => Math.round((Date.parse(row.date) - Date.parse('2026-10-15')) / 86400000))
  const iof = Math.round(10_000_000 * 0.0038) + dias.reduce((s, d) => s + Math.round(5_000_000 * Math.min(d, 365) * 0.000082), 0)
  assert.ok(perto(r.iof.totalCents, iof, 2), `IOF ${r.iof.totalCents} × ${iof}`)
  assert.equal(totalDoCenario(r), r.totals.paymentCents + r.iof.totalCents + 20_000)
  assert.equal(r.cet.netReleaseCents, 10_000_000 - r.iof.totalCents - 20_000)
  const vp = taxa => r.rows.reduce((s, row) => s + row.paymentCents / (1 + taxa) ** ((Date.parse(row.date) - Date.parse('2026-10-15')) / 86400000 / 365), 0)
  assert.ok(perto(vp(r.cet.projectedAnnualRate), r.cet.netReleaseCents, 2), 'custo com Selic por VP')
  assert.ok(r.cet.fixedAnnualRate < r.cet.projectedAnnualRate)
})

test('grade Selic+LCD: tela usa a grade compartilhada, sem selo nem vencedor', () => {
  const tela = readFileSync(new URL('../src/BndesLcdCap.jsx', import.meta.url), 'utf8')
  assert.match(tela, /BndesProjecaoGrade/)
  assert.match(tela, /rotuloIndice="Selic"/)
  assert.doesNotMatch(tela, /Menor CET|recomendad/i)
})
