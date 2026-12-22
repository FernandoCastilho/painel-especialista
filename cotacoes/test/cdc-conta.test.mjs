import test from 'node:test'
import assert from 'node:assert/strict'
import { cdcConta, cdcCronograma, cdcVencimentos } from '../src/cdcConta.js'
import { AVISOS_CDC, cdcEmlConteudo } from '../src/cdcEmail.js'
import { PRAZOS_DIGITADOS, anoDoMes, fundingDigitado, fundingDoPrazo, lerFunding, spreadDaTaxa, taxaDoSpread } from '../src/cdcFunding.js'

// Caso de referência: planilha de CDC enviada por Fernando em 25/11/2026 (sem dados de identificação do cliente).
// Liberação 25/11/2026, carência 30 dias, 48 parcelas, valor liberado R$ 500.000,00, tarifa de cadastro R$ 2.523,00.
const SALDOS = [511341.95, 504061.07, 496663.54, 488371.91, 480723.02, 472701.23, 464801.28, 456532.70, 448373.71,
  440084.00, 431432.29, 422871.16, 413952.64, 405111.48, 396128.66, 386589.42, 377309.85, 367685.11]
const AMORT = [7431.99, 7280.88, 7397.53, 8291.63, 7648.89, 8021.79, 7899.95, 8268.58, 8158.99, 8289.71, 8651.71, 8561.13]

test('cronograma igual ao da planilha: datas, juros por dias corridos e parcela fixa', () => {
  const dues = cdcVencimentos('2026-12-25', 48)
  assert.equal(dues[3], '2027-03-25')
  assert.equal(dues.at(-1), '2030-11-25')
  // A planilha mostra 1,55%; os juros dela fecham com 1,550042% (casas escondidas na célula da taxa).
  const { pmt, rows } = cdcCronograma(518773.94, 0.01550042, '2026-11-25', dues)
  assert.equal(pmt, 15473.20)
  assert.equal(rows[0].interest, 8041.21)
  assert.equal(rows[3].interest, 7181.57)
  SALDOS.forEach((saldo, k) => assert.ok(Math.abs(rows[k].balance - saldo) <= 0.011, `saldo ${k + 1}: ${rows[k].balance} x ${saldo}`))
  AMORT.forEach((a, k) => assert.ok(Math.abs(rows[k].amortization - a) <= 0.011, `amortização ${k + 1}`))
  assert.equal(rows.at(-1).balance, 0)
})

test('saída da planilha: IOF adicional, coeficiente, datas e entrada', () => {
  const r = cdcConta({ valorBem: 500000, valorLiberado: 500000, tarifas: 2523, taxa: 1.55, prazo: 48, carenciaDias: 30, inicio: '2026-11-25' })
  assert.ok(r.ok)
  // 0,38% sobre o valor financiado com o próprio IOF (decisão de Fernando, 25/11/2026); a planilha dá 1.909,59, sem o IOF.
  assert.equal(r.iofAdicional, Math.round(r.principal * 0.38) / 100)
  // Vencimento no dia do contrato, como a planilha (decisão de Fernando, 26/11/2026): 25/12/2026 (Natal) fica em 25/12.
  // Com o antigo ajuste para dia útil (28/12): adicional 1.971,24, IOF diário 14.254,37, parcela 15.476,47.
  assert.equal(r.iofAdicional, 1971.21)
  assert.equal(r.primeira, '2026-12-25')
  assert.equal(r.ultima, '2030-11-25')
  assert.equal(r.pctEntrada, 0)
  assert.equal(r.coeficiente.toFixed(5), (r.parcela / 502523).toFixed(5))
  // Fechamento do IOF financiado: saldo = base + IOF, em centavos.
  assert.equal(r.principal, Math.round((502523 + r.iof) * 100) / 100)
  // Regra legal do painel (0,0082% ao dia, limite 365): R$ 14.245,34 (com o adicional sobre o valor já com IOF); a planilha mostra R$ 14.341,35 (diferença em aberto).
  assert.equal(r.iofDiario, 14245.34)
  assert.equal(r.parcela, 15472.03)
  assert.equal(r.rows.length, 48)
})

test('erros de entrada', () => {
  const base = { valorBem: 100000, valorLiberado: 80000, taxa: 2, prazo: 24, carenciaDias: 30, inicio: '2026-11-25' }
  assert.ok(cdcConta(base).ok)
  assert.equal(cdcConta(base).pctEntrada, 0.2)
  assert.equal(cdcConta({ ...base, valorBem: 50000 }).ok, false)
  assert.equal(cdcConta({ ...base, prazo: 0 }).ok, false)
  assert.equal(cdcConta({ ...base, carenciaDias: NaN }).ok, false)
  assert.equal(cdcConta({ ...base, inicio: '' }).ok, false)
})

test('e-mail em arquivo: resumo, parcelas e avisos de cotação indicativa, sem spread', () => {
  const result = cdcConta({ valorBem: 500000, valorLiberado: 500000, tarifas: 2523, taxa: 1.55, prazo: 48, carenciaDias: 30, inicio: '2026-11-25' })
  const c = cdcEmlConteudo({ result, info: { carenciaDias: 30, dataSimulacao: '2026-11-25' } })
  assert.match(c.assunto, /^CDC · cotação indicativa/)
  assert.ok(c.nome.endsWith('.eml'))
  for (const parte of ['Valor da parcela', 'IOF total', '48 | 25/11/2030', 'AVISOS IMPORTANTES', 'Não constitui proposta']) assert.ok(c.texto.includes(parte), parte)
  for (const aviso of AVISOS_CDC) assert.ok(c.texto.includes(aviso))
  assert.ok(!/spread/i.test(c.texto + c.html), 'spread é interno')
})

// Tabela fictícia no formato da planilha FUNDING (cabeçalho com vigências ao ano e ao mês, linha SELIC no fim).
const COLADA = [
  'FUNDING', '\tTaxas a.a.\t\tTaxa a.m.',
  '\t01/12 até 07/12\t24/11 até 30/11\t01/12 até 07/12\t24/11 até 30/11',
  '6\t10,00%\t9,50%\t0,80%\t0,76%',
  '12\t11,00%\t10,50%\t0,87%\t0,83%',
  '48\t12,00%\t11,50%\t0,95%\t0,91%',
  'SELIC\t10,00%\t10,00%\t0,80%\t0,80%',
].join('\n')

test('tabela de funding colada do Excel: usa só as colunas ao ano, a vigência mais recente primeiro', () => {
  const lido = lerFunding(COLADA, '2026-11-25')
  assert.ok(lido.ok)
  assert.equal(lido.tabela.length, 2)
  assert.equal(lido.tabela[0].label, '01/12 até 07/12')
  assert.equal(lido.tabela[0].fim, '2026-12-07')
  assert.deepEqual(lido.tabela[0].taxas, { 6: 10, 12: 11, 48: 12 })
  assert.deepEqual(lido.tabela[1].taxas, { 6: 9.5, 12: 10.5, 48: 11.5 })
  assert.equal(lido.tabela[0].taxas.SELIC, undefined)
  // Sem cabeçalho: uma coluna só.
  const solta = lerFunding('6\t10,00%\n12\t11,00%', '2026-11-25')
  assert.deepEqual(solta.tabela[0].taxas, { 6: 10, 12: 11 })
  assert.equal(lerFunding('qualquer coisa', '2026-11-25').ok, false)
  assert.equal(lerFunding('6\t10,00%\n12\tabc', '2026-11-25').ok, false)
  // Vigência que vira o ano.
  assert.equal(lerFunding('\t29/12 até 04/01\n6\t10%\n12\t11%', '2026-12-29').tabela[0].fim, '2027-01-04')
})

test('spread composto sobre o funding do prazo, e a conta reversa devolve a mesma taxa', () => {
  const vig = lerFunding(COLADA, '2026-11-25').tabela[0]
  assert.equal(fundingDoPrazo(vig, 12).taxa, 11)
  assert.equal(fundingDoPrazo(vig, 30).taxa, 11.5)
  assert.match(fundingDoPrazo(vig, 30).nota, /interpolado/)
  assert.equal(fundingDoPrazo(vig, 3).taxa, 10)
  assert.equal(fundingDoPrazo(vig, 72).taxa, 12)
  // 1,55% a.m. = 20,27% a.a.; sobre 12% a.a.: 1,202692 / 1,12 − 1 = 7,38% a.a.
  const s = spreadDaTaxa(1.55, 12)
  assert.equal(s.toFixed(2), '7.38')
  assert.ok(Math.abs(taxaDoSpread(s, 12) - 1.55) < 1e-12)
  assert.ok(Math.abs(spreadDaTaxa(taxaDoSpread(4, 15.58), 15.58) - 4) < 1e-12)
})

test('bordas: fim de mês, limite de 365 dias do IOF e carência que não cabe na 1ª parcela', () => {
  assert.deepEqual(cdcVencimentos('2027-01-31', 3), ['2027-01-31', '2027-02-28', '2027-03-31'])
  // 31/01 e 28/02/2027 caem no domingo e ficam no domingo, como no contrato.
  const r = cdcConta({ valorBem: 100000, valorLiberado: 100000, taxa: 1, prazo: 3, carenciaDias: 30, inicio: '2027-01-01' })
  assert.deepEqual(r.rows.map(x => x.date), ['2027-01-31', '2027-02-28', '2027-03-31'])
  const longo = cdcConta({ valorBem: 100000, valorLiberado: 100000, taxa: 1, prazo: 1, carenciaDias: 180, inicio: '2026-11-25' })
  assert.equal(longo.iofDiario, Math.round(longo.principal * 0.000082 * 180 * 100) / 100)
  const ano = cdcConta({ valorBem: 100000, valorLiberado: 100000, taxa: 0, prazo: 24, carenciaDias: 30, inicio: '2026-11-25' })
  const esperado = ano.rows.reduce((s, x) => s + x.amortization * Math.min(x.days, 365) * 0.000082, 0)
  assert.ok(Math.abs(ano.iofDiario - esperado) < 0.01)
  assert.equal(cdcConta({ valorBem: 1e5, valorLiberado: 1e5, taxa: 3, prazo: 120, carenciaDias: 180, inicio: '2026-11-25' }).ok, false)
  assert.equal(cdcConta({ valorBem: 100000.1, valorLiberado: 80000.05, taxa: 2, prazo: 12, carenciaDias: 30, inicio: '2026-11-25' }).entrada, 20000.05)
})

test('tabela colada: célula vazia não desloca colunas, sem a linha "Taxa a.m." e virada de ano', async () => {
  const { vigenciaDeHoje } = await import('../src/cdcFunding.js')
  // Coluna separadora vazia (oculta no Excel) e prazo de 72 sem taxa na 1ª vigência.
  const vazio = ['\t01/12 até 07/12\t24/11 até 30/11\t\t01/12 até 07/12\t24/11 até 30/11',
    '6\t10,00%\t9,50%\t\t0,80%\t0,76%', '48\t12,00%\t11,50%\t\t0,95%\t0,91%', '72\t\t13,10%\t\t1,05%\t1,04%'].join('\n')
  const a = lerFunding(vazio, '2026-11-25')
  assert.ok(a.ok)
  assert.equal(a.tabela.length, 2, 'rótulos repetidos: só as colunas ao ano')
  assert.deepEqual(a.tabela.find(v => v.label === '01/12 até 07/12').taxas, { 6: 10, 48: 12 })
  assert.deepEqual(a.tabela.find(v => v.label === '24/11 até 30/11').taxas, { 6: 9.5, 48: 11.5, 72: 13.1 })
  // Padrão: a vigência que vale hoje, não a mais recente (futura).
  assert.equal(vigenciaDeHoje(a.tabela, '2026-11-25').label, '24/11 até 30/11')
  // Virada de ano: em 05/01/2027, "29/12 até 04/01" é a semana passada.
  const b = lerFunding('\t29/12 até 04/01\t05/01 até 11/01\n6\t10%\t11%\n12\t10,5%\t11,5%', '2027-01-05').tabela
  assert.deepEqual(b.map(v => [v.inicio, v.fim]), [['2027-01-05', '2027-01-11'], ['2026-12-29', '2027-01-04']])
  assert.equal(vigenciaDeHoje(b, '2027-01-05').inicio, '2027-01-05')
  // Data inválida e linha SELIC com número não viram prazo.
  assert.equal(lerFunding('\t11/24 - 11/30\n6\t10%\n12\t11%', '2026-11-25').ok, false)
  assert.deepEqual(lerFunding('6\t10%\n12\t11%\nSELIC\t15\t15%', '2026-11-25').tabela[0].taxas, { 6: 10, 12: 11 })
})

test('IOF financiado fecha mesmo quando o centavo alterna (2% a.m., 36x, carência de 20 dias)', () => {
  const r = cdcConta({ valorBem: 500000, valorLiberado: 500000, tarifas: 2523, taxa: 2, prazo: 36, carenciaDias: 20, inicio: '2026-11-25' })
  assert.ok(r.ok, r.error)
  assert.equal(r.principal, Math.round((r.base + r.iof) * 100) / 100)
  const diario = r.rows.reduce((s, x) => s + x.amortization * Math.min(x.days, 365) * 0.000082, 0)
  assert.ok(Math.abs(r.iofDiario - diario) <= 0.015, `${r.iofDiario} x ${diario}`)
  assert.equal(r.iofAdicional, Math.round(r.principal * 0.38) / 100)
  let falhas = 0
  for (const valor of [50000, 287500, 500000]) for (const taxa of [1.2, 1.39, 1.55, 2]) for (const prazo of [12, 24, 36, 48, 60]) for (const carenciaDias of [15, 20, 30, 45]) {
    const x = cdcConta({ valorBem: valor, valorLiberado: valor, tarifas: 2523, taxa, prazo, carenciaDias, inicio: '2026-11-25' })
    if (!x.ok && /centavos/.test(x.error)) falhas++
  }
  assert.equal(falhas, 0)
})

test('vencimento no dia do contrato: fim de semana, feriado e 31/12 não mudam a data, os juros nem o IOF', () => {
  // 15/08/2028 (terça, feriado em Sorocaba), 31/12/2028 (domingo) e 25/12/2026 (Natal) ficam na data do contrato.
  const base = { valorBem: 200000, valorLiberado: 200000, tarifas: 2523, taxa: 1.55, prazo: 60, carenciaDias: 30, inicio: '2026-11-25' }
  const r = cdcConta(base)
  assert.deepEqual(r.rows.map(x => x.date), cdcVencimentos('2026-12-25', 60))
  assert.ok(r.rows.some(x => x.date === '2026-12-25') && r.rows.some(x => x.date === '2027-12-25'))
  // Dias corridos entre as datas do contrato: 31 de 25/11 a 25/12/2026, 31 de 25/12 a 25/01/2027.
  assert.equal(r.rows[0].days, 30)
  assert.equal(r.rows[1].days - r.rows[0].days, 31)
  // Praça não existe mais na conta: o parâmetro antigo é ignorado.
  assert.deepEqual(cdcConta({ ...base, calendars: ['BR', 'SPE', 'SOR'] }), r)
})

test('custo digitado por prazo: 12 a 72 meses, ao ano ou ao mês, mesma reta da tabela colada', () => {
  assert.deepEqual([...PRAZOS_DIGITADOS], [12, 18, 24, 36, 42, 48, 60, 72])
  const d = fundingDigitado({ aa: { 12: '14,37', 24: '15,04%', 48: '' }, am: {} }, '2026-11-26')
  assert.equal(d.ok, true)
  assert.deepEqual(d.tabela[0].taxas, { 12: 14.37, 24: 15.04 })
  assert.equal(d.tabela[0].fim, null)
  assert.ok(Math.abs(fundingDoPrazo(d.tabela[0], 18).taxa - 14.705) < 1e-9)
  assert.equal(fundingDoPrazo(d.tabela[0], 36).taxa, 15.04)
  // Ao mês vira ao ano composto: 1,21% a.m. = (1,0121)^12 − 1 = 15,5197...% a.a.
  const m = fundingDigitado({ aa: { 12: '14,37' }, am: { 48: '1,21' } }, '2026-11-26')
  assert.equal(m.tabela[0].taxas[12], 14.37)
  assert.ok(Math.abs(m.tabela[0].taxas[48] - (1.0121 ** 12 - 1) * 100) < 1e-12)
  assert.ok(Math.abs(anoDoMes(1.0832) - 13.80) < 0.01)
  const um = fundingDigitado({ aa: { 48: '15,58' } }, '2026-11-26')
  assert.equal(fundingDoPrazo(um.tabela[0], 48).taxa, 15.58)
  assert.equal(fundingDoPrazo(um.tabela[0], 48).nota, null)
  assert.equal(fundingDigitado({ aa: { 12: '14' }, am: { 12: '1,1' } }, '2026-11-26').ok, false)
  assert.equal(fundingDigitado({}, '2026-11-26').ok, false)
  assert.equal(fundingDigitado({ aa: { 12: 'abc' } }, '2026-11-26').ok, false)
  assert.equal(fundingDigitado({ aa: { 12: '0' } }, '2026-11-26').ok, false)
  assert.equal(fundingDigitado({ am: { 12: '14' } }, '2026-11-26').ok, false)
  assert.equal(fundingDigitado({ aa: { 99: '15' } }, '2026-11-26').ok, false)
})

// Validade do funding (pedido de Fernando, 26/11/2026): vale até o fim do dia "válido até"; no dia seguinte, apaga e avisa.
test('funding com validade: vencida apaga e avisa, no dia e futura continuam valendo', async () => {
  const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }
  globalThis.localStorage = mem(); globalThis.sessionStorage = mem()
  const { carregarFunding, guardarFunding, fundingVencido } = await import('../src/cdcFunding.js')
  const { tabela } = fundingDigitado({ aa: { 12: '14,52', 72: '15,99' } }, '2026-11-26')
  assert.equal(fundingVencido('2026-12-02', '2026-12-02'), false)
  assert.equal(fundingVencido('2026-12-02', '2026-12-03'), true)
  guardarFunding(tabela, '2026-12-02')
  assert.deepEqual(carregarFunding('2026-11-26'), { tabela, validoAte: '2026-12-02' }) // validade futura
  assert.deepEqual(carregarFunding('2026-12-02'), { tabela, validoAte: '2026-12-02' }) // no próprio dia ainda vale
  assert.deepEqual(carregarFunding('2026-12-03'), { tabela: null, vencidoEm: '2026-12-02' }) // vencida: apaga e avisa
  assert.equal(localStorage.getItem('cdc-funding'), null)
  assert.deepEqual(carregarFunding('2026-12-03'), { tabela: null, vencidoEm: '2026-12-02' }) // tela montada de novo: aviso continua
  guardarFunding(tabela, '2026-12-09') // salvou outra: some o aviso
  assert.deepEqual(carregarFunding('2026-12-03'), { tabela, validoAte: '2026-12-09' })
  guardarFunding(null)
  assert.deepEqual(carregarFunding('2026-12-03'), { tabela: null })
  localStorage.setItem('cdc-funding', JSON.stringify(tabela)) // formato antigo, sem validade: ignorado
  assert.deepEqual(carregarFunding('2026-11-26'), { tabela: null })
})

test('validade do funding: obrigatória, não pode estar no passado, e a tabela colada sugere o fim da última vigência', async () => {
  const { lerValidade, validadePadrao } = await import('../src/cdcFunding.js')
  assert.equal(lerValidade('', '2026-11-26').ok, false)
  assert.equal(lerValidade('2026-11-25', '2026-11-26').ok, false)
  assert.equal(lerValidade('2026-13-40', '2026-11-26').ok, false)
  assert.deepEqual(lerValidade('2026-11-26', '2026-11-26'), { ok: true, validoAte: '2026-11-26' })
  const colada = lerFunding('\t19/11 até 25/11\t26/11 até 02/12\n12\t14,37%\t14,52%\n72\t15,84%\t15,99%', '2026-11-26')
  assert.ok(colada.ok)
  assert.equal(validadePadrao(colada.tabela), '2026-12-02')
  assert.equal(validadePadrao(fundingDigitado({ aa: { 12: '14,52' } }, '2026-11-26').tabela), '')
})

test('CET iguala o valor liberado às parcelas em dias corridos/365 (recálculo independente)', () => {
  const r = cdcConta({ valorBem: 500000, valorLiberado: 500000, tarifas: 2523, taxa: 1.55, prazo: 48, carenciaDias: 30, inicio: '2026-11-25' })
  assert.ok(r.cet)
  // Recalculado fora do motor: CET de 23,0963% a.a. e 1,7467% a.m. no caso de referência.
  assert.ok(Math.abs(r.cet.anual - 23.0963) < 0.001, `CET anual ${r.cet.anual}`)
  assert.ok(Math.abs(r.cet.mensal - 1.7467) < 0.001, `CET mensal ${r.cet.mensal}`)
  const pv = r.rows.reduce((s, x) => s + x.payment / (1 + r.cet.anual / 100) ** (x.days / 365), 0)
  assert.ok(Math.abs(pv - 500000) < 0.01)
  assert.ok(r.cet.anual > ((1.0155 ** 12) - 1) * 100) // acima da taxa do contrato: tarifa e IOF financiados
  const c = cdcEmlConteudo({ result: r, info: { carenciaDias: 30, dataSimulacao: '2026-11-25' } })
  assert.match(c.texto, /CET: 1,75% a\.m\. \(23,10% a\.a\.\)/)
})
