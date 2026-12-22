import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FORMATOS, fluxoEmprestimo, iofCredito, irPessoaFisica, parseDecimal, simularDividendosEmprestimo } from '../src/dividendosEmprestimo.js'
import { CALCULATOR_CATALOG } from '../src/calculatorGroups.js'

const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b} (tolerância ${tol})`)
const base = { valor: 10_000_000, taxaMes: 0.0131, cdi: 0.1387, pctCdi: 1, aliquotaPj: 0.34, comIof: true, dataInicio: '2027-01-01', transicaoConfirmada: true }
const simular = (p, prazos) => simularDividendosEmprestimo({ ...base, ...p, prazos })

test('fluxos dos quatro formatos quitam o principal e somam os juros certos', () => {
  for (const { id } of FORMATOS) {
    const f = fluxoEmprestimo(10_000_000, 0.0131, 24, id)
    near(f.reduce((a, x) => a + x.amortizacao, 0), 10_000_000, 1e-4)
    near(f.reduce((a, x) => a + x.pagamento, 0) - 10_000_000, f.reduce((a, x) => a + x.juros, 0), 1e-4)
  }
  const fim = fluxoEmprestimo(10_000_000, 0.0131, 24, 'fim')
  near(fim.at(-1).pagamento, 10_000_000 * 1.0131 ** 24, 1e-4)
  assert.ok(fim.slice(0, -1).every((x) => x.pagamento === 0))
  const juros = fluxoEmprestimo(10_000_000, 0.0131, 24, 'juros')
  near(juros[0].pagamento, 131_000, 1e-6)
})

test('IOF: Price confere com a regra do painel; principal no fim paga o teto de 365 dias', () => {
  near(iofCredito(10_000_000, fluxoEmprestimo(10_000_000, 0.0131, 12, 'price')), 201_714, 2)
  near(iofCredito(10_000_000, fluxoEmprestimo(10_000_000, 0.0131, 24, 'juros')), 10_000_000 * (0.0038 + 0.000082 * 365), 1e-4)
  assert.equal(simular({ comIof: false }, [12]).prazos[0].formatos[0].iof, 0)
})

test('faixas de IR do sócio por dias corridos reais', () => {
  assert.equal(irPessoaFisica(365), 0.175)
  assert.deepEqual(simularDividendosEmprestimo(base).prazos.map((x) => x.formatos[0].ir), [0.175, 0.15, 0.15, 0.15, 0.15])
})

// Conferência independente: livro-caixa mês a mês da empresa e conta direta do sócio, sem as fórmulas da calculadora.
function livroCaixa(p, n, formato, imposto, jurosPj) {
  const i = p.taxaMes
  const cdiMes = (1 + ((1 + p.cdi) ** (1 / 252) - 1) * p.pctCdi) ** 21 - 1
  const rPj = cdiMes * (1 - p.aliquotaPj)
  const V = p.valor
  const pmt = V * i / (1 - (1 + i) ** -n)
  let saldo = V, iof = p.comIof ? V * 0.0038 : 0
  const meses = []
  for (let k = 1; k <= n; k++) {
    const j = saldo * i
    let pag, am
    if (formato === 'price') { am = pmt - j; pag = pmt; saldo -= am }
    if (formato === 'sac') { am = V / n; pag = am + j; saldo -= am }
    if (formato === 'juros') { am = k === n ? V : 0; pag = j + am }
    if (formato === 'fim') { saldo += j; am = k === n ? V : 0; pag = k === n ? saldo : 0 }
    if (p.comIof) iof += am * 0.000082 * Math.min(30 * k, 365)
    meses.push([pag, j])
  }
  // Caixa da empresa: começa em zero (recebe o empréstimo e paga o dividendo), paga IOF e cada pagamento, recebe a economia de IR.
  let caixa = -iof * (1 - p.aliquotaPj)
  for (const [index, [pag, j]] of meses.entries()) {
    caixa = caixa * (1 + (jurosPj?.[index] ?? rPj)) - pag + p.aliquotaPj * j
  }
  const dias = Math.round(n * 365 / 12)
  const socio = (V - imposto) * ((1 + cdiMes) ** n - 1) * (1 - irPessoaFisica(dias))
  // Custo da empresa = −caixa final (o principal pago já sai do caixa; o valor recebido foi repassado ao sócio).
  return socio - imposto + caixa + V
}

test('conferência independente pelo livro-caixa: todos os formatos, prazos e opções', () => {
  const cenarios = [
    [{}, 0],
    [{ comIof: false }, 0],
    [{ transicaoConfirmada: false }, 1_000_000],
    [{ transicaoConfirmada: false, cdi: 0.1415, pctCdi: 0.95, taxaMes: 0.011, dividendoAnterior: 40_000 }, 1_004_000],
    [{ aliquotaPj: 0.24, valor: 3_500_000 }, 0],
  ]
  for (const [p, imposto] of cenarios) {
    for (const x of simular(p).prazos) {
      for (const r of x.formatos) near(r.eficiencia, livroCaixa({ ...base, ...p }, x.n, r.formato, imposto), 0.05)
    }
  }
})

test('composição fecha e o mais eficiente é o de maior resultado', () => {
  for (const x of simular({ transicaoConfirmada: false }).prazos) {
    for (const r of x.formatos) near(r.ganhoSocio - (r.juros + r.iof) + r.economiaIr - r.efeitoTempo - r.impostoDividendo, r.eficiencia, 1e-4)
    assert.equal(x.melhor, x.formatos.reduce((a, b) => (b.eficiencia > a.eficiencia ? b : a)).formato)
  }
})

test('exemplo de referência após 2026 (R$ 10 mi, 1,31% a.m., CDI 13,87%, com IOF e transição confirmada)', () => {
  const [p12, , p36] = simular().prazos
  assert.equal(p12.melhor, 'sac')
  assert.ok(p36.formatos.find((r) => r.formato === 'fim').eficiencia < p36.formatos.find((r) => r.formato === 'price').eficiencia)
  // Sem IOF, todos os formatos melhoram.
  const semIof = simular({ comIof: false }).prazos[0]
  for (const r of semIof.formatos) assert.ok(r.eficiencia > p12.formatos.find((y) => y.formato === r.formato).eficiencia)
})

test('IRRF acumula os dividendos tributáveis da mesma fonte no mês e abate o que já foi retido', () => {
  for (const [anterior, valor, retido, esperado] of [
    [0, 30_000, 0, 0],
    [40_000, 10_000, 0, 0],
    [40_000, 10_000.01, 0, 5_000],
    [40_000, 20_000, 0, 6_000],
    [60_000, 20_000, 6_000, 2_000],
    [60_000, 20_000, 8_100, 0],
    [0, 50_000.05, 0, 5_000.01],
  ]) {
    const resultado = simular({ valor, transicaoConfirmada: false, dividendoAnterior: anterior, irrfAnterior: retido }, [12])
    assert.equal(resultado.ok, true)
    assert.equal(resultado.retencao.impostoDividendo, esperado)
    assert.equal(resultado.retencao.valorAplicado, Math.round((valor - esperado) * 100) / 100)
  }
})

test('IRRF do pagamento atual é zero quando o enquadramento de transição foi confirmado', () => {
  const resultado = simular({ valor: 90_000, dividendoAnterior: 90_000, irrfAnterior: 9_000 }, [12])
  assert.equal(resultado.retencao.impostoDividendo, 0)
  assert.equal(resultado.retencao.valorAplicado, 90_000)
})

test('pausa quando o IRRF acumulado consome todo o pagamento ou deixa valor a ajustar', () => {
  for (const [valor, dividendoAnterior, diferenca] of [[1000, 49_000.05, 4000.01], [5_000, 45_000.01, 0]]) {
    const resultado = simular({ valor, transicaoConfirmada: false, dividendoAnterior }, [12])
    assert.equal(resultado.ok, false)
    assert.equal(resultado.retencao.valorAplicado, 0)
    assert.equal(resultado.retencao.insuficiencia, diferenca)
    assert.equal(resultado.prazos, undefined)
    assert.match(resultado.error, diferenca > 0 ? /supera o pagamento/ : /consome todo o pagamento/)
  }
})

test('PIS/Cofins incide no rendimento por competência, com cada pagamento corrigido a partir da sua data', () => {
  const cdi = 0.14
  const mensalBruto = 1.14 ** (1 / 12) - 1
  const ateDezembro = 1.14 ** (11 / 252) - 1
  const antes = mensalBruto * 0.9535 * 0.66
  const depois = mensalBruto * 0.66
  const virada = (mensalBruto - ateDezembro * 0.0465) * 0.66
  for (const [dataInicio, taxas] of [
    ['2026-10-31', [antes, antes]],
    ['2026-11-30', [antes, (mensalBruto - (1.14 ** (1 / 252) - 1) * 0.0465) * 0.66]],
    ['2026-12-15', [virada, depois]], // 11 úteis nacionais até 31/12, 10 depois
    ['2026-12-18', [(mensalBruto - (1.14 ** (21 * 8 / 19 / 252) - 1) * 0.0465) * 0.66, depois]],
    ['2026-12-31', [depois, depois]],
    ['2027-01-01', [depois, depois]],
  ]) {
    const p = { ...base, cdi, dataInicio }
    const resultado = simular(p, [2])
    assert.equal(resultado.ok, true)
    for (const r of resultado.prazos[0].formatos) near(r.eficiencia, livroCaixa(p, 2, r.formato, 0, taxas), 0.0001)
  }
})

test('erros de preenchimento', () => {
  assert.equal(simularDividendosEmprestimo({ ...base, valor: NaN }).ok, false)
  assert.equal(simularDividendosEmprestimo({ ...base, taxaMes: 0 }).ok, false)
  assert.equal(simularDividendosEmprestimo({ ...base, cdi: 14.15 }).ok, false)
  assert.equal(simular({ dataInicio: '2025-12-31' }).ok, false)
  assert.equal(simular({ dataInicio: '2027-02-30' }).ok, false)
  assert.equal(simular({ transicaoConfirmada: false, dividendoAnterior: -1 }).ok, false)
  assert.equal(simular({ transicaoConfirmada: false, dividendoAnterior: 0, irrfAnterior: 1 }).ok, false)
  assert.equal(simular({ dividendoAnterior: NaN, irrfAnterior: NaN }).ok, true)
  assert.equal(parseDecimal('1,31'), 1.31)
  assert.equal(parseDecimal('10.000.000,00'), 10000000)
})

test('tela: menu, atalho, busca, avisos e nenhuma menção à planilha', () => {
  const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
  assert.equal(CALCULATOR_CATALOG.find(calc => calc.id === 'dividendos-emprestimo')?.title, 'Dividendos via empréstimo')
  assert.match(src('src/terminal.js'), /DIVIDENDOS: \['calculadora', 'dividendos-emprestimo'\]/)
  assert.match(src('scripts/build-search-index.mjs'), /'DividendosEmprestimo.jsx':\['calculadora\/dividendos-emprestimo'/)
  const tela = src('src/DividendosEmprestimo.jsx')
  assert.doesNotMatch(tela, /planilha/i)
  for (const aviso of [/enquadramento na transição/i, /Dedutibilidade/, /acima de R\$ 50 mil/i, /Operação com IOF/, /Como ler o resultado/, /IRRF calculado no evento/, /Diferença a regularizar/]) assert.match(tela, aviso)
  assert.doesNotMatch(tela, /Mais eficiente|mais eficiente|de-best/) // sem selo nem destaque de formato
})
