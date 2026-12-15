// Frente C (15/12/2026) — BNDES Giro em grade, com auditoria independente de cálculo.
// O auditor recalcula aqui, sem reusar iofCronograma nem as identidades do motor:
// IOF PJ geral = 0,38% do liberado + 0,0082% ao dia sobre o principal de cada amortização
// (dias corridos da liberação, teto 365); total = parcelas + IOF + TAC (+ ECG);
// líquido do CET = liberado − IOF − TAC; CET confere por valor presente das parcelas.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { regrasFiname, simular } from '../src/finameMateriais.js'
import { simularPos } from '../src/finamePosFixado.js'
import { finameFundingOptionsDo, finameSimulationParams } from '../src/finameFunding.js'
import { BNDES_GIRO_CENARIOS_KEY, chaveCenariosDoProduto, estadoInicialBndesGiro, validarCenario } from '../src/finameCenarios.js'
import { bndesEmlConteudo, finameGradeTexto } from '../src/bndesEml.js'

const liberacao = new Date(2026, 11, 15, 12)
const perto = (a, b, tol = 0.01) => Math.abs(a - b) <= tol

// Recálculo independente do IOF a partir do cronograma devolvido (principal e dias por linha).
function iofIndependente(liberado, parcelas) {
  const fixo = liberado * 0.38 / 100
  const diario = parcelas.reduce((soma, p) => soma + (p.principal ?? 0) * Math.min(p.dias, 365) * 0.0082 / 100, 0)
  return { fixo, diario, total: fixo + diario }
}
const vp = (taxaAnualPct, parcelas) => parcelas.filter(p => p.parcela > 0)
  .reduce((soma, p) => soma + p.parcela / (1 + taxaAnualPct / 100) ** (p.dias / 365), 0)

test('BNDES Giro: perfil próprio, prazo 60, carência 24/12 TFB, custos TFB/TLP/LCD', () => {
  const regras = regrasFiname('bndes-giro')
  assert.equal(regras.nome, 'BNDES Giro')
  assert.equal(regras.prazoMaxMeses, 60)
  assert.equal(regras.carenciaMaxMeses, 24)
  assert.equal(regras.carenciaMaxTfbMeses, 12)
  assert.deepEqual(finameFundingOptionsDo('bndes-giro').map(o => o.id), ['tfb', 'tlp', 'lcd'])
  const opcoes = ['tfb', 'tlp', 'lcd']
  const ctx = { produto: 'bndes-giro', porte: 'mpme', periodicidade: 3, opcoes }
  assert.equal(validarCenario({ prazo: '60', carencia: '24', custo: 'tlp' }, ctx), null)
  assert.match(validarCenario({ prazo: '61', carencia: '3', custo: 'tfb' }, ctx), /60/)
  assert.match(validarCenario({ prazo: '60', carencia: '13', custo: 'tfb' }, ctx), /12/)
  assert.match(validarCenario({ prazo: '36', carencia: '3', custo: 'cf', setor: 'demais' }, ctx), /TFB, TLP ou Selic/)
  assert.match(validarCenario({ prazo: '36', carencia: '3', custo: 'tfc' }, ctx), /custo financeiro aceito/)
})

test('grade inicial do giro: 12/24/36/48/60, chave própria, sem selo/recomendação/escolher', () => {
  const estado = estadoInicialBndesGiro()
  assert.deepEqual(estado.cenarios.map(c => c.prazo), ['12', '24', '36', '48', '60'])
  assert.equal(estado.cenarios[estado.escolhido].prazo, '36')
  assert.equal(chaveCenariosDoProduto('bndes-giro'), BNDES_GIRO_CENARIOS_KEY)
  assert.notEqual(chaveCenariosDoProduto('materiais'), BNDES_GIRO_CENARIOS_KEY)
  const workspace = readFileSync(new URL('../src/BndesWorkspace.jsx', import.meta.url), 'utf8')
  assert.match(workspace, /'bndes-giro': 'bndes-giro'/)
  assert.doesNotMatch(workspace, /só opção de apresentação/)
  const css = readFileSync(new URL('../src/FinameCenarios.css', import.meta.url), 'utf8')
  const total = css.match(/tr\.fm-cen-total td \{ font-size: ([\d.]+)rem/)[1]
  const cet = css.match(/tr\.fm-cen-cet td \{ font-size: ([\d.]+)rem/)[1]
  assert.ok(Number(total) > Number(cet), 'Total com hierarquia maior que o CET')
})

test('auditoria TFB: IOF PJ geral, total, líquido e CET recalculados', () => {
  const params = finameSimulationParams({
    valor: 1_000_000, participacao: 100, prazo: 36, carencia: 3, custo: 'tfb', custoFinanceiro: 10,
    taxaBndes: 1.25, taxaAgente: 3, periodicidade: 3, tac: 2600, fgi: null,
    dataLiberacao: liberacao, dataFormalizacao: liberacao, produto: 'bndes-giro',
  })
  assert.deepEqual(params.iof, { fixed: 0.38, daily: 0.0082, maxDays: 365 })
  const r = simular(params)
  assert.equal(r.ok, true, JSON.stringify(r.erros))
  const iof = iofIndependente(r.liberado, r.parcelas)
  assert.ok(perto(r.iofFixo, iof.fixo), `adicional ${r.iofFixo} × ${iof.fixo}`)
  assert.ok(perto(r.iofDiario, iof.diario), `diário ${r.iofDiario} × ${iof.diario}`)
  assert.ok(perto(r.iof, iof.total))
  assert.ok(r.iof > 3800, 'IOF do giro não é zero de FINAME')
  const somaParcelas = r.parcelas.reduce((s, p) => s + p.parcela, 0)
  assert.ok(perto(r.total, somaParcelas + iof.total + 2600), 'total = parcelas + IOF + TAC')
  assert.ok(perto(r.cet.liquido, r.liberado - iof.total - 2600), 'líquido = liberado − IOF − TAC')
  assert.ok(perto(vp(r.cet.anual, r.parcelas), r.cet.liquido, 0.05), 'CET iguala líquido e parcelas (dias/365)')
  // Taxa final composta, recalculada: (1,10)(1,0125)(1,03) − 1.
  assert.ok(perto(r.taxa, ((1.10 * 1.0125 * 1.03) - 1) * 100, 1e-9))
})

test('auditoria TLP exigível e Selic+LCD no giro: IOF sobre principal, sem correção no IOF', () => {
  for (const [custo, taxaFixa, trajetoria] of [
    ['tlp', 6, [{ ano: 2026, valor: 4.5 }, { ano: 2027, valor: 4 }]],
    ['lcd', -0.11, [{ ano: 2026, valor: 15 }, { ano: 2027, valor: 12 }]],
  ]) {
    const params = finameSimulationParams({ produto: 'bndes-giro' })
    const r = simularPos({
      custo, valor: 1_000_000, participacao: 100, prazo: 48, carencia: 6, taxaFixa,
      taxaBndes: 1.25, taxaAgente: 3, trajetoria, periodicidade: 3, tac: 2600, iof: params.iof,
      dataLiberacao: liberacao, dataFormalizacao: liberacao, produto: 'bndes-giro',
    })
    assert.equal(r.ok, true, `${custo}: ${JSON.stringify(r.erros)}`)
    const iof = iofIndependente(r.liberado, r.parcelas)
    assert.ok(perto(r.iof, iof.total), `${custo} IOF ${r.iof} × ${iof.total}`)
    assert.ok(perto(r.parcelas.reduce((s, p) => s + p.principal, 0), r.liberado), `${custo}: soma dos principais = liberado`)
    const somaParcelas = r.parcelas.reduce((s, p) => s + p.parcela, 0)
    assert.ok(perto(r.total, somaParcelas + iof.total + 2600), `${custo} total`)
    assert.ok(perto(r.cet.liquido, r.liberado - iof.total - 2600), `${custo} líquido`)
    assert.ok(perto(vp(r.cet.anual, r.parcelas), r.cet.liquido, 0.05), `${custo} custo projetado por VP`)
    assert.ok(r.cetFixo.anual < r.cet.anual, `${custo}: CET parte fixa sem índice abaixo do projetado`)
  }
})

test('Finame segue IOF zero; prazo maior custa mais no total mesmo com CET menor ou igual', () => {
  const base = { valor: 1_000_000, participacao: 100, carencia: 3, custo: 'tfb', custoFinanceiro: 10, taxaBndes: 1.25, taxaAgente: 3, periodicidade: 3, tac: 2600, dataLiberacao: liberacao, dataFormalizacao: liberacao }
  const finame = simular(finameSimulationParams({ ...base, prazo: 36, produto: 'materiais' }))
  assert.equal(finame.iof, 0)
  const curto = simular(finameSimulationParams({ ...base, prazo: 12, produto: 'bndes-giro' }))
  const longo = simular(finameSimulationParams({ ...base, prazo: 60, produto: 'bndes-giro' }))
  assert.ok(longo.total > curto.total, 'total cresce com o prazo: é ele que manda na comparação')
})

test('e-mail do giro: sem Finame/materiais, Total antes do CET, sem selo nem recomendação', () => {
  const r = simular(finameSimulationParams({
    valor: 1_000_000, participacao: 100, prazo: 36, carencia: 3, custo: 'tfb', custoFinanceiro: 10,
    taxaBndes: 1.25, taxaAgente: 3, periodicidade: 3, tac: 2600,
    dataLiberacao: liberacao, dataFormalizacao: liberacao, produto: 'bndes-giro',
  }))
  const item = { ...r, numero: 1, valor: r.financiado, custo: 'tfb', custoFinanceiro: 10, prazo: 36, carencia: 3, cet: r.cet.anual, liberacao: '15/12/2026' }
  const eml = bndesEmlConteudo({ itens: [item], linha: 'BNDES Giro', cliente: { nome: 'Cliente', empresa: 'Empresa' }, base: { valorMateriais: 1_000_000, participacao: 100 } })
  assert.match(eml.assunto, /Cotação BNDES Giro/)
  assert.doesNotMatch(eml.html + eml.texto, /Finame|materiais|Menor CET|recomendad|Escolher/i)
  assert.match(eml.texto, /IOF PJ geral/)
  const grade = finameGradeTexto([item], 0).join('\n')
  assert.ok(grade.indexOf('Total:') < grade.indexOf('CET estimado'), 'Total antes do CET')
  assert.doesNotMatch(grade, /menor|recomendad|escolh/i)
})
