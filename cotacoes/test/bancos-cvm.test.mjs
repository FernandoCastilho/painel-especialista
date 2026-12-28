import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { readCvmRows, cvmValue, buildBankCvm, mergeBankCvm, cvmZipUrl } from '../scripts/cvm-lib.mjs'
import { cvmSeries, cvmYearOverYear, cvmQuarterlyMismatch, applyCvmCorrections, cvmMoney, CVM_BANKS, CVM_METRICS, CVM_CORRECTIONS } from '../src/bancosCvm.js'

const header = 'CNPJ_CIA;DT_REFER;VERSAO;DENOM_CIA;CD_CVM;GRUPO_DFP;MOEDA;ESCALA_MOEDA;ORDEM_EXERC;DT_INI_EXERC;DT_FIM_EXERC;CD_CONTA;DS_CONTA;VL_CONTA;ST_CONTA_FIXA'
const line = (cvm, version, order, ini, end, code, name, value, scale = 'MIL') => `1;${end};${version};X;${String(cvm).padStart(6, '0')};g;REAL;${scale};${order};${ini};${end};${code};${name};${value};S`
const csv = lines => [header, ...lines].join('\n')
const bank = { id: 'itau', name: 'Itaú', cvmCode: 19348 }

test('leitura: só os bancos pedidos, escala MIL vira reais, escala desconhecida é recusada', () => {
  const rows = readCvmRows(csv([line(19348, 1, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '3000'), line(999, 1, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '5')]), [19348])
  assert.equal(rows.length, 1)
  assert.equal(cvmValue(rows[0]), 3_000_000)
  assert.equal(cvmValue({ value: '7', scale: 'UNIDADE' }), 7)
  assert.throws(() => cvmValue({ value: '7', scale: 'MILHAO' }), /Escala/)
  assert.throws(() => readCvmRows('A;B\n1;2', [1]), /Layout/)
})

test('indicadores são reconhecidos pelo nome da conta, mesmo com código diferente entre bancos', () => {
  const rowsOf = (plPatrimonio, plFunding) => csv([
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '100'),
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', plFunding, 'Passivos Financeiros ao Custo Amortizado', '60'),
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', plPatrimonio, 'Patrimônio Líquido Consolidado', '30'),
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', '2.03', 'Provisões', '999'),
  ])
  for (const [pl, funding] of [['2.08', '2.03'], ['2.07', '2.02']]) {
    const dfpRows = readCvmRows(rowsOf(pl, funding), [19348])
    const point = buildBankCvm(bank, { dfp: { 2025: dfpRows }, itr: {} }).quarterly.find(p => p.period === 202512)
    assert.equal(point.metrics.assets, 100_000)
    assert.equal(point.metrics.equity, 30_000)
    assert.equal(point.metrics.funding, 60_000)
  }
  assert.ok(CVM_METRICS.profit.match('3.09', 'Lucro/Prejuízo Consolidado do Período'))
  assert.ok(CVM_METRICS.profit.match('3.11', 'Lucro ou Prejuízo Líquido Consolidado do Período'))
  assert.ok(!CVM_METRICS.profit.match('3.09', 'Lucro ou Prejuízo antes das Participações e Contribuições'))
})

test('4º trimestre = ano menos nove meses, marcado como calculado; saldos vêm do fim do período', () => {
  const dfp = readCvmRows(csv([
    line(19348, 1, 'ÚLTIMO', '2025-01-01', '2025-12-31', '3.09', 'Lucro/Prejuízo Consolidado do Período', '45849'),
    line(19348, 1, 'ÚLTIMO', '2025-01-01', '2025-12-31', '3.01', 'Receitas da Intermediação Financeira', '387118'),
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '3066169'),
  ]), [19348])
  const itr = readCvmRows(csv([
    line(19348, 1, 'ÚLTIMO', '2025-01-01', '2025-09-30', '3.09', 'Lucro/Prejuízo Consolidado do Período', '33705'),
    line(19348, 1, 'ÚLTIMO', '2025-07-01', '2025-09-30', '3.09', 'Lucro/Prejuízo Consolidado do Período', '11600'),
    line(19348, 1, 'ÚLTIMO', '2025-01-01', '2025-09-30', '3.01', 'Receitas da Intermediação Financeira', '289654'),
    line(19348, 1, 'PENÚLTIMO', '2024-07-01', '2024-09-30', '3.09', 'Lucro/Prejuízo Consolidado do Período', '10595'),
    line(19348, 1, 'ÚLTIMO', '', '2025-09-30', '1', 'Ativo Total', '2969351'),
  ]), [19348])
  const out = buildBankCvm(bank, { dfp: { 2025: dfp }, itr: { 2025: itr } })
  const q3 = out.quarterly.find(p => p.period === 202509), q4 = out.quarterly.find(p => p.period === 202512)
  assert.equal(q3.metrics.profit, 11_600_000, 'usa o trimestre isolado, não o acumulado nem o ano anterior')
  assert.equal(q4.metrics.profit, (45849 - 33705) * 1000)
  assert.deepEqual(q4.derived.sort(), ['profit', 'revenue'])
  assert.equal(q4.metrics.assets, 3_066_169_000)
  assert.equal(out.annual[0].metrics.profit, 45_849_000)
})

test('reapresentação: vale a versão mais alta; sem nove meses não há 4º trimestre inventado', () => {
  const rows = readCvmRows(csv([
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '100'),
    line(19348, 2, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '110'),
    line(19348, 2, 'ÚLTIMO', '2025-01-01', '2025-12-31', '3.09', 'Lucro/Prejuízo Consolidado do Período', '50'),
  ]), [19348])
  const out = buildBankCvm(bank, { dfp: { 2025: rows }, itr: {} })
  assert.equal(out.annual[0].metrics.assets, 110_000)
  assert.equal(out.quarterly[0].metrics.profit, undefined)
})

test('conta duplicada com valores diferentes não é publicada', () => {
  const rows = readCvmRows(csv([
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '100'),
    line(19348, 1, 'ÚLTIMO', '', '2025-12-31', '1', 'Ativo Total', '101'),
  ]), [19348])
  assert.equal(buildBankCvm(bank, { dfp: { 2025: rows }, itr: {} }).annual.length, 0)
})

test('junção preserva períodos antigos e deixa o dado novo vencer', () => {
  const merged = mergeBankCvm(
    { annual: [{ year: 2023, metrics: { assets: 1 } }, { year: 2024, metrics: { assets: 2 } }], quarterly: [] },
    { id: 'itau', annual: [{ year: 2024, metrics: { assets: 3 } }], quarterly: [{ period: 202603, metrics: { assets: 9 } }] })
  assert.deepEqual(merged.annual.map(p => [p.year, p.metrics.assets]), [[2023, 1], [2024, 3]])
  assert.equal(merged.quarterly.length, 1)
})

test('séries e variação: só comparam períodos equivalentes, sem estimar lacunas', () => {
  const b = { annual: [{ year: 2023, metrics: { assets: 100 } }, { year: 2024, metrics: { assets: 110 } }, { year: 2026, metrics: { assets: 150 } }],
    quarterly: [{ period: 202503, metrics: { profit: 10 } }, { period: 202603, metrics: { profit: 12 } }, { period: 202606, metrics: { profit: 5 } }] }
  const annual = cvmSeries(b, 'assets', 'annual')
  assert.deepEqual(cvmYearOverYear(annual, 'annual').map(v => v === null ? null : Math.round(v)), [null, 10, null])
  const quarterly = cvmSeries(b, 'profit', 'quarterly')
  assert.deepEqual(cvmYearOverYear(quarterly, 'quarterly'), [null, null, null], 'trimestres não consecutivos não viram comparação anual')
  assert.equal(cvmSeries(b, 'equity', 'annual')[0].value, null)
})

test('endereço da CVM é oficial e fixo', () => {
  assert.equal(cvmZipUrl('dfp', 2025), 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/DFP/DADOS/dfp_cia_aberta_2025.zip')
  assert.equal(cvmZipUrl('ITR', 2026), 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/ITR/DADOS/itr_cia_aberta_2026.zip')
})

test('base publicada: bancos do catálogo, contas fecham e valores são plausíveis', async () => {
  const data = JSON.parse(await readFile(new URL('../public/bancos-cvm.json', import.meta.url)))
  assert.deepEqual(data.banks.map(b => b.id).sort(), CVM_BANKS.map(b => b.id).sort())
  for (const b of data.banks) {
    assert.ok(b.annual.length >= 3, `${b.id}: três anos`)
    for (const p of [...b.annual, ...b.quarterly]) {
      const { assets, equity, funding } = p.metrics
      assert.ok(assets > 1e11, `${b.id}: ativo em reais, não em milhares`)
      if (equity != null) assert.ok(equity > 0 && equity < assets, `${b.id}: patrimônio dentro do ativo`)
      if (funding != null) assert.ok(funding < assets, `${b.id}: passivo dentro do ativo`)
    }
  }
  const itau = data.banks.find(b => b.id === 'itau')
  assert.equal(Math.round(itau.annual.find(p => p.year === 2025).metrics.assets / 1e9), 3066)
})

test('divergência trimestral: só conta ano com 4 trimestres e anual, só fluxo', () => {
  const b = { annual: [{ year: 2025, metrics: { profit: 100, assets: 50 } }],
    quarterly: [{ period: 202503, metrics: { profit: 25, assets: 10 } }, { period: 202506, metrics: { profit: 25, assets: 20 } }, { period: 202509, metrics: { profit: 25, assets: 30 } }, { period: 202512, metrics: { profit: 24, assets: 50 } }] }
  assert.deepEqual(cvmQuarterlyMismatch(b, 'profit'), [{ year: 2025, quarterlySum: 99, annual: 100, diff: -1 }])
  assert.deepEqual(cvmQuarterlyMismatch(b, 'assets'), [], 'saldos de fim de período não somam')
  const incomplete = { annual: [{ year: 2025, metrics: { profit: 100 } }], quarterly: [{ period: 202503, metrics: { profit: 25 } }] }
  assert.deepEqual(cvmQuarterlyMismatch(incomplete, 'profit'), [], 'ano sem os 4 trimestres não entra')
})

const btg = CVM_BANKS.find(b => b.id === 'btg'), santander = CVM_BANKS.find(b => b.id === 'santander')

test('receita do BTG vem da conta estável, não da 3.01, que muda de conteúdo entre balanços', () => {
  // Valores dos documentos da CVM: anual de 2024 (v3) e trimestral do 3T2024 (v2), em milhares.
  const dfp = readCvmRows(csv([
    line(22616, 3, 'ÚLTIMO', '2024-01-01', '2024-12-31', '3.01', 'Receitas da Intermediação Financeira', '34660017'),
    line(22616, 3, 'ÚLTIMO', '2024-01-01', '2024-12-31', '3.01.01', 'Resultado líquido com instrumentos financeiros', '24653305'),
  ]), [22616])
  const itr = readCvmRows(csv([
    line(22616, 2, 'ÚLTIMO', '2024-01-01', '2024-09-30', '3.01', 'Receitas da Intermediação Financeira', '18206692'),
    line(22616, 2, 'ÚLTIMO', '2024-01-01', '2024-09-30', '3.01.01', 'Resultado líquido com instrumentos financeiros', '18206692'),
  ]), [22616])
  const out = buildBankCvm(btg, { dfp: { 2024: dfp }, itr: { 2024: itr } })
  assert.equal(out.basis.revenue, 'Resultado líquido com instrumentos financeiros')
  assert.equal(out.annual[0].metrics.revenue, 24_653_305_000)
  assert.equal(out.quarterly.find(p => p.period === 202412).metrics.revenue, 6_446_613_000)
  assert.equal(buildBankCvm(bank, { dfp: {}, itr: {} }).basis, undefined, 'os outros bancos seguem na conta geral')
})

test('mudança de conta: o valor antigo sai em vez de se misturar com o novo', () => {
  const old = { annual: [{ year: 2023, metrics: { revenue: 1, profit: 2 } }], quarterly: [] }
  const merged = mergeBankCvm(old, { id: 'btg', basis: { revenue: 'x' }, annual: [{ year: 2024, metrics: { revenue: 3 } }], quarterly: [] })
  assert.deepEqual(merged.annual.map(p => p.metrics), [{ profit: 2 }, { revenue: 3 }])
  const again = mergeBankCvm(merged, { id: 'btg', basis: { revenue: 'x' }, annual: [], quarterly: [] })
  assert.equal(again.annual[1].metrics.revenue, 3)
})

test('correções: só agem sobre o valor errado conferido e fecham com os nove meses do banco', () => {
  const point = (period, profit) => ({ period, metrics: { profit } })
  const fix = list => applyCvmCorrections({ id: 'santander', quarterly: list }).quarterly
  // 1T, 2T (errado na fonte) e 3T; o total é o lucro de nove meses do próprio trimestral do 3T.
  for (const [year, q1, wrong, q3, nine] of [[2023, 3047471, 2585057, 2780672, 7433036], [2026, 3281550, 3393953, 2842395, 9086628]]) {
    const out = fix([point(year * 100 + 3, q1 * 1000), point(year * 100 + 6, wrong * 1000), point(year * 100 + 9, q3 * 1000)])
    assert.equal(out.reduce((sum, p) => sum + p.metrics.profit, 0), nine * 1000)
    assert.deepEqual(out.map(p => p.corrected), [undefined, ['profit'], undefined])
    assert.deepEqual(fix(out), out, 'repetir a coleta não muda nada')
  }
  assert.deepEqual(fix([point(202606, 5)]), [point(202606, 5)], 'banco reenviou outro valor: vale o da fonte')
  assert.deepEqual(applyCvmCorrections({ id: 'itau', quarterly: [point(202606, 3_393_953_000)] }).quarterly[0].corrected, undefined)
  // A CVM passa a trazer o valor certo: some a marca, porque a fonte já não está errada.
  const before = { ...santander, annual: [], quarterly: fix([point(202606, 3_393_953_000)]) }
  assert.deepEqual(before.quarterly[0].corrected, ['profit'])
  const after = mergeBankCvm(before, { ...santander, annual: [], quarterly: [point(202606, 2_962_683_000)] })
  assert.deepEqual(after.quarterly, [point(202606, 2_962_683_000)])
  assert.deepEqual(mergeBankCvm(before, { ...santander, annual: [], quarterly: [] }).quarterly, before.quarterly, 'período que não veio na coleta mantém a marca')
  assert.ok(CVM_CORRECTIONS.every(c => CVM_BANKS.some(b => b.id === c.bank) && c.value !== c.published && c.note.includes(cvmMoney(c.value)) && c.note.includes(cvmMoney(c.published))), 'o texto cita os dois valores certos')
})
