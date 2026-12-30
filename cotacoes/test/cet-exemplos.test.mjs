import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CET_EXEMPLOS, exemploDaLinha } from '../src/cetExemplos.js'
import { creditOperation, giroOperation } from '../src/creditComparison.js'
import { discountOperation } from '../src/analiseDesconto.js'
import { contaGarantidaCet } from '../src/contaGarantida.js'
import { cdcConta } from '../src/cdcConta.js'
import { calcularCotacaoMesa } from '../src/cambioFuturoJornada.js'
import { loan4131, hedge4131 } from '../src/emprestimo4131.js'
import { simular } from '../src/finameMateriais.js'
import { simulateTlpExigivel } from '../src/bndesTlpExigivel.js'
import { simulateLcdCap } from '../src/bndesLcdCap.js'
import { createTfbReference } from '../src/bndesTfbReference.js'
import { reconcileCreditoPequenasEmpresas } from '../src/bndesCreditoPequenasEmpresas.js'
import { calculatePastedCet } from '../src/rpnPastedCet.mjs'
import { simularCpr } from '../src/cprSimulation.js'
import { evaluateColumn, initialShared, newColumn } from '../src/creditModalities.js'
import { fonteModulo } from './helpers/fonteModulo.mjs'

const numero = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const projecao = { mode: 'projection', principalCents: 10_000_000, releaseFeeCents: 50_000, releaseDate: '2026-10-15', iof: { profile: 'pj' },
  schedule: { source: 'exemplo', confirmed: true, events: [{ date: '2027-10-15', businessDays: 252, amortize: true }] } }

// Cada caso roda no motor da própria tela. entra/sai/dias refazem a conta à parte; valores são os que aparecem no exemplo.
const CASOS = {
  parcelado() {
    const dados = { value: 100000, n: 1, rate: 1.5, start: '2027-01-04', firstDue: '2028-01-04', fees: 500 }
    const r = creditOperation({ ...dados, system: 'bullet' }), giro = giroOperation({ ...dados, system: 'price' })
    assert.ok(Math.abs(giro.cet - r.cet) < 1e-7, 'o parcelado da Análise de desconto e o comparador dão o mesmo CET')
    assert.ok(CET_EXEMPLOS.parcelado.nota.includes(numero((r.rows[0].payment / 100000 - 1) * 100) + '%'))
    return { entra: r.net, sai: r.rows[0].payment, dias: 365, cet: r.cet, valores: [100000, r.iof, 500] }
  },
  cdi() {
    // Um ano com 252 dias úteis: o CDI do cenário não muda o CET, que é o do mesmo contrato com CDI zero.
    const com = (cdi) => creditOperation({ value: 100000, n: 1, rate: 4, unit: 'aa', system: 'bullet', start: '2027-01-04', firstDue: '2028-01-04', profile: 'pj', rateType: 'cdi', cdi, cdiPercent: 100, fees: 500 })
    const r = com(15), so = com(0)
    assert.ok(r.ok && so.ok, r.error ?? so.error)
    assert.ok(r.cet > r.cetRegulatory + 0.1, 'o custo com o CDI projetado é outro número')
    return { entra: so.net, sai: so.rows[0].payment, dias: so.rows[0].days, cet: r.cetRegulatory, valores: [100000, so.iof, 500] }
  },
  desconto() {
    const r = discountOperation({ date: '2027-01-04', titleRows: [{ value: 100000, count: 1, dueDate: '2027-02-03' }], rate: 2, feeMode: 'total', fee: 0, tac: 500 })
    return { entra: r.net, sai: 100000, dias: r.rows[0].days, cet: r.cet, valores: [r.interest, r.iof, 500] }
  },
  garantida() {
    const r = contaGarantidaCet({ limit: 100000, start: '2027-01-04', rate: 2 })
    return { entra: r.net, sai: r.payment, dias: 30, cet: r.annual, valores: [100000, r.additionalIof, r.interest, r.dailyIof] }
  },
  cdc() {
    const r = cdcConta({ valorBem: 120000, valorLiberado: 100000, tarifas: 500, taxa: 1.5, prazo: 1, carenciaDias: 90, inicio: '2027-01-04' })
    return { entra: 100000, sai: r.parcela, dias: 90, cet: r.cet.anual / 100, valores: [500, r.iof, r.principal] }
  },
  cambioFuturo() {
    const r = calcularCotacaoMesa('2027-01-04', [{ id: 1, vencimento: '2028-01-04', principal: 100000, juros: 6000, spotUsd: 5.5, futuroUsd: 5.8, spotAlvo: 6, futuroAlvo: 6.3 }], 540000)
    return { entra: 540000, sai: r.usd.totalComTravaBrl, dias: 365, cet: r.cet.usd.anual / 100, valores: [] }
  },
  emprestimo4131() {
    const loan = loan4131({ principal: 100000, rate: 6, spot: 5.5, start: '2027-01-04', months: 12, freq: 0, calendar: '30d', irrf: 0, grossUp: false, flat: 0.5 })
    const { ndf } = hedge4131(loan, { di: 13, forwards: [5.8] })
    assert.ok(CET_EXEMPLOS.emprestimo4131.nota.includes(numero(ndf.cost365) + '%'))
    return { entra: loan.netBrl, sai: ndf.totalBrl, dias: 360, ano: 360, cet: ndf.cetAno / 100, valores: [550000, 2750, 550000 * loan.iofRate / 100] }
  },
  finame() {
    const data = new Date(2027, 0, 15, 12)
    const r = simular({ valor: 100000, participacao: 100, prazo: 1, carencia: 0, custo: 'tfb', custoFinanceiro: 11, ipca: 0, taxaBndes: 1.25, taxaAgente: 3, periodicidade: 1, tac: 500, fgi: null, dataLiberacao: data, dataFormalizacao: data })
    const [pagamento, ...outros] = (r.fluxo ?? r.parcelas).filter((p) => p.parcela > 0)
    assert.equal(outros.length, 0)
    return { entra: 99500, sai: pagamento.parcela, dias: 59, cet: r.cet.anual / 100, valores: [500] }
  },
  tlp() {
    const r = simulateTlpExigivel({ ...projecao, spreads: { bndes: '1.25', agent: '3' }, j: { annualPct: '7', source: 'exemplo', confirmed: true }, ipcaScenario: { annualPct: '4', acknowledged: true } })
    return { entra: r.cet.netReleaseCents / 100, sai: Math.round(1e7 * 1.07 * 1.042875) / 100, dias: 365, cet: r.cet.fixedAnnualRate, valores: [r.iof.totalCents / 100, 500] }
  },
  lcd() {
    const r = simulateLcdCap({ ...projecao, contractDate: '2026-10-05', spreads: { bndes: '1.25', intermediation: '0.25', agent: '3' }, ld1: { annualPct: '0.5', fixingDate: '2026-10-01', source: 'exemplo', confirmed: true }, selicScenario: { annualPct: '10', acknowledged: true } })
    return { entra: r.cet.netReleaseCents / 100, sai: 105000, dias: 365, cet: r.cet.fixedAnnualRate, valores: [r.iof.totalCents / 100, 500] }
  },
  tfb() {
    const r = reconcileCreditoPequenasEmpresas(createTfbReference())
    const sai = r.cashFlows.slice(1).reduce((soma, linha) => soma + linha.cashOutCents, 0) / 100
    assert.equal(r.cashFlows.length - 1, 34)
    return { entra: r.netDisbursementCents / 100, sai, cet: r.cet.calculatedAnnualRateDecimal, valores: [] }
  },
  finimp() {
    const r = evaluateColumn({ ...newColumn('finimp'), fDays: '180', fRate: '6,00', fFlat: '0,50', fTac: '200,00' }, { ...initialShared('2027-01-04'), value: '100.000,00' })
    return { entra: r.net, sai: r.rows[0].payment, dias: 180, cet: r.cet, valores: [100000, 500, 200] }
  },
  hp() {
    const r = calculatePastedCet({ releaseDate: '2027-01-04', net: '100.000,00', costs: '1.000,00', payments: '04/01/2028\t115.000,00' })
    return { entra: r.netAfterCosts, sai: r.total, dias: 365, cet: r.annualRate, valores: [1000] }
  },
  cpr() {
    const r = simularCpr({ principal: '100000', despesas: '500', modalidade: 'pre', taxaPre: '18', baseDias: 365, emissao: '2027-01-04', baseAmort: 'saldo', parcelas: [{ data: '2028-01-04', amortizacao: '100' }] })
    return { entra: r.liquido, sai: r.total, dias: 365, cet: r.custoAnual / 100, valores: [500] }
  },
}

test('todo exemplo do CET tem o seu motor conferido', () => assert.deepEqual(Object.keys(CASOS).sort(), Object.keys(CET_EXEMPLOS).sort()))

for (const [id, caso] of Object.entries(CASOS)) test(`exemplo do CET · ${id}: números iguais aos do motor da tela`, () => {
  const { entra, sai, dias, ano = 365, cet, valores } = caso(), exemplo = CET_EXEMPLOS[id]
  const mostrados = exemplo.linhas.map(([, valor]) => valor.replace(/^[−+] /, '').replace('R$ ', ''))
  for (const valor of [entra, sai, ...valores]) assert.ok(mostrados.includes(numero(valor)), `${numero(valor)} em ${mostrados.join(' | ')}`)
  assert.ok(exemplo.cet.startsWith(numero(cet * 100) + '%'), `${exemplo.cet} × ${cet}`)
  if (!dias) return
  // Quem refizer a conta com o número impresso chega no mesmo CET.
  const [, saiTexto, entraTexto, fator] = exemplo.conta.match(/^([\d.,]+) ÷ ([\d.,]+) = ([\d,]+), /)
  assert.deepEqual([saiTexto, entraTexto], [numero(sai), numero(entra)])
  const impresso = Number(fator.replace(',', '.'))
  assert.ok(Math.abs(sai / entra - impresso) < 0.5 * 10 ** -(fator.split(',')[1].length) + 1e-12, `fator ${fator}`)
  assert.equal(numero((impresso ** (ano / dias) - 1) * 100), numero(cet * 100))
  if (dias < 360) {
    const passo = exemplo.conta.match(/([\d,]+) elevado a (\d+)\/(\d+) = ([\d,]+), ou seja, ([\d,]+%) a mais/)
    assert.deepEqual(passo.slice(1, 4), [fator, String(ano), String(dias)])
    assert.equal(passo[4], (1 + cet).toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 }))
    assert.equal(passo[5], numero(cet * 100) + '%')
  } else assert.ok(exemplo.conta.includes(numero(cet * 100) + '%'))
})

test('taxas que incidem uma sobre a outra: o produto escrito na cena está certo', () => {
  for (const id of ['finame', 'tlp']) {
    const [, a, b, c, total] = CET_EXEMPLOS[id].cena.match(/([\d,]+) × ([\d,]+) × ([\d,]+) = ([\d,]+\d)/).map((n) => Number(n.replace(',', '.')))
    assert.equal((a * b * c).toFixed(4), total.toFixed(4), id)
  }
})

test('Necessidade do Cliente: cada linha mostra o exemplo da sua própria conta', () => {
  const linha = (modality, floating = false) => exemploDaLinha({ modality, floating })
  assert.deepEqual(['giro-pre', 'giro-cdi', 'outra', 'conta-garantida', 'desconto', '4131', 'finimp', 'bndes'].map((id) => linha(id)),
    ['parcelado', 'parcelado', 'parcelado', 'garantida', 'desconto', 'cambioFuturo', 'finimp', 'finame'])
  assert.equal(linha('bndes', true), 'tlp')
  // No pós-fixado em CDI, o exemplo é só do spread; conta garantida e desconto também têm floating, mas seguem o art. 6º.
  assert.deepEqual(['giro-cdi', 'outra', 'conta-garantida', 'desconto'].map((m) => linha(m, true)), ['cdi', 'cdi', 'garantida', 'desconto'])
  assert.equal(CET_EXEMPLOS.cdi.indice, 'O CDI')
})

// Onde a explicação mora. Teste de texto: garante a ligação, não a aparência.
test('cada tela que calcula o CET leva o seu exemplo no "?"', () => {
  const telas = { 'CreditComparison.jsx': ['parcelado'], 'AnaliseDesconto.jsx': ['desconto', 'parcelado'], 'ContaGarantida.jsx': ['garantida'], 'Cdc.jsx': ['cdc'], 'CambioFuturoJornada.jsx': ['cambioFuturo'],
    'Emprestimo4131.jsx': ['emprestimo4131'], 'FinameMateriais.jsx': ['finame'], 'BndesTlpExigivel.jsx': ['tlp'], 'BndesLcdCap.jsx': ['lcd'], 'BndesCreditoTfb.jsx': ['tfb'], 'RpnCetPanel.jsx': ['hp'], 'CprCotacao.jsx': ['cpr'] }
  for (const [tela, ids] of Object.entries(telas)) {
    const fonte = tela === 'FinameMateriais.jsx' ? fonteModulo(tela) : readFileSync(new URL('../src/' + tela, import.meta.url), 'utf8')
    assert.match(fonte, /cetExplica\(/, tela)
    for (const id of ids) assert.ok(fonte.includes(`'${id}'`), `${tela}: ${id}`)
  }
})
