import test from 'node:test'
import { withCalcBack } from './helpers/calcBack.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as fat from '../src/faturamento.js'
import { CALCULATOR_CATALOG } from '../src/calculatorGroups.js'

const require = createRequire(import.meta.url)
// Números fictícios, no mesmo formato do texto copiado do DAC.
const TEXTO = `Mês     Faturamento     Endividamento
out/24  7.000   9.000
nov/24  5.000   9.000
jan/25  5.500   9.300
fev/25  5.400   8.700
out/25  6.300   10.000
nov/25  6.000   10.200
jan/26  5.500   10.300
fev/26  5.100   0
`

test('lê o texto colado do DAC, com cabeçalho, espaços ou tabulação', () => {
  const { meses, avisos } = fat.parseFaturamento(TEXTO)
  assert.deepEqual(avisos, [])
  assert.equal(meses.length, 8)
  assert.deepEqual(meses[0], { chave: fat.chaveMes(2024, 10), rotulo: 'out/24', ano: 2024, mes: 10, faturamento: 7000, endividamento: 9000 })
  assert.equal(meses.at(-1).endividamento, 0)
  const tab = fat.parseFaturamento('Mês\tFaturamento\tEndividamento\nset/26\t4.647\t0\n01/2026;5.584,50;10.349')
  assert.deepEqual(tab.meses.map((m) => [m.rotulo, m.faturamento, m.endividamento]), [['jan/26', 5584.5, 10349], ['set/26', 4647, 0]])
})

test('mantém dívida e receita em suas colunas com células vazias ou valores em R$', () => {
  const texto = [
    'Competência\tFaturamento (R$ mil)\tEndividamento (R$ mil)',
    'jan/26\t\t2.235',
    'fev/26\tR$ 350\tR$ 2.235',
    'mar/26;;2.400',
    'abr/26;R$ 440;',
    '| mai/26 | | 2.350 |',
    'jun/26 R$ 550 R$ 2.500',
    'jul/26\t0\t',
  ].join('\n')
  const { meses, avisos, unidade } = fat.parseFaturamento(texto)
  assert.deepEqual(avisos, [])
  assert.equal(unidade, 'R$ mil')
  assert.deepEqual(meses.map(({ faturamento, endividamento }) => [faturamento, endividamento]), [
    [null, 2235], [350, 2235], [null, 2400], [440, null], [null, 2350], [550, 2500], [0, null],
  ])
})

test('avisa quando uma linha colada tem mais colunas de valores que o esperado', () => {
  const { meses, avisos } = fat.parseFaturamento('jan/26\t350\t2.235\t100\nfev/26\t440\t2.300')
  assert.deepEqual(meses.map(m => m.rotulo), ['fev/26'])
  assert.equal(avisos.length, 1)
  assert.equal(avisos[0].linha, 1)
  assert.match(avisos[0].motivo, /colunas/i)
})

test('não junta dois números separados por espaço na mesma célula', () => {
  const { meses, avisos } = fat.parseFaturamento('jan/26\t350 2.235\nfev/26;700 200\nmar/26\tR$ 440\t2.300')
  assert.deepEqual(meses.map(({ faturamento, endividamento }) => [faturamento, endividamento]), [[440, 2300]])
  assert.deepEqual(avisos.map(a => a.linha), [1, 2])
})

test('preserva espaços de milhar e avisa sobre tabulação extra ou R$ no meio do número', () => {
  const texto = [
    'jan/26 1\u00a0234,56',
    'fev/26\tR$\u00a02\u202f345,67\t(R$ 3\u00a0456,78)',
    'mar/26\t350R$2.235,00\t2.500',
    '\tabr/26\t350\t2.235',
  ].join('\n')
  const { meses, avisos } = fat.parseFaturamento(texto)
  assert.deepEqual(meses.map(({ faturamento, endividamento }) => [faturamento, endividamento]), [
    [1234.56, null], [2345.67, -3456.78],
  ])
  assert.deepEqual(avisos.map(a => a.linha), [3, 4])
})

// Modelo do DAC enviado por Fernando (números inventados): título, cabeçalho com (R$ mil) e meia-risca (–) sem dado.
const MODELO = `Faturamento e endividamento
Competência     Faturamento (R$ mil)    Endividamento (R$ mil)
Jan/24  87      –
Fev/24  1.246   –
Mar/24  2.596   –
Jan/25  350     2.235
Fev/25  549     2.777
Mar/25  1.683   –
Jan/26  5.440   3.825
Fev/26  5.483   3.752
Mar/26  11.416  0
`

test('lê o modelo com título, unidade no cabeçalho e meia-risca como mês sem informação', () => {
  const { meses, avisos, unidade } = fat.parseFaturamento(MODELO)
  assert.deepEqual(avisos, [])
  assert.equal(unidade, 'R$ mil')
  assert.equal(meses.length, 9)
  assert.deepEqual(meses.slice(0, 1).map((m) => [m.rotulo, m.faturamento, m.endividamento]), [['jan/24', 87, null]])
  assert.equal(fat.parseNumero('–'), null)
  assert.equal(fat.parseNumero('—'), null)
  // Período de vários meses: todos os meses do ano anterior entram, inclusive sem endividamento.
  const c = fat.compararPeriodo(meses, fat.chaveMes(2025, 1), fat.chaveMes(2025, 3))
  assert.equal(c.mesesComparados, 3)
  assert.equal(c.faturamento.anterior, 87 + 1246 + 2596)
  assert.equal(c.endividamento.mesesComparados, 0)
  assert.equal(fat.parseFaturamento(fat.EXEMPLO).avisos.length, 0)
  assert.equal(fat.parseFaturamento(fat.EXEMPLO).unidade, 'R$ mil')
})

test('lê a tabela com barras (| Competência | ... |) e ignora a linha de traços', () => {
  const texto = `| Competência | Faturamento (R$ mil) | Endividamento (R$ mil) |
|---|---:|---:|
| Jan/25 | 350 | 2.235 |
| Mar/25 | 1.683 | – |
| Out/26 | 12.839 | 0 |`
  const { meses, avisos, unidade } = fat.parseFaturamento(texto)
  assert.deepEqual(avisos, [])
  assert.equal(unidade, 'R$ mil')
  assert.deepEqual(meses.map((m) => [m.rotulo, m.faturamento, m.endividamento]), [['jan/25', 350, 2235], ['mar/25', 1683, null], ['out/26', 12839, 0]])
})

test('gráfico usa série contínua: mês faltando vira posição vazia, sem saltos na marcação', () => {
  const { meses } = fat.parseFaturamento(MODELO)
  const serie = fat.serieContinua(meses)
  assert.equal(serie.length, 27)
  assert.deepEqual(serie.slice(2, 5).map((m) => [m.rotulo, m.faturamento, !!m.vazio]), [['mar/24', 2596, false], ['abr/24', null, true], ['mai/24', null, true]])
  for (let i = 1; i < serie.length; i++) assert.equal(serie[i].chave, serie[i - 1].chave + 1)
})

test('formatos de mês e número aceitos e linhas ruins viram aviso', () => {
  assert.deepEqual(fat.parseMes('Out. 2024'), { ano: 2024, mes: 10 })
  assert.deepEqual(fat.parseMes('março/25'), { ano: 2025, mes: 3 })
  assert.equal(fat.parseMes('13/2025'), null)
  assert.equal(fat.parseNumero('R$ 7.123,45'), 7123.45)
  assert.equal(fat.parseNumero('-'), null)
  assert.equal(fat.parseNumero('abc'), undefined)
  const { meses, avisos } = fat.parseFaturamento('xyz/24 10 20\nout/24 abc 5\nout/24 1 2\nout/24 3 4')
  assert.equal(meses.length, 1)
  assert.equal(meses[0].faturamento, 1)
  assert.deepEqual(avisos.map((a) => a.linha), [1, 2, 4])
})

test('um mês clicado é comparado com o mesmo mês do ano anterior', () => {
  const { meses } = fat.parseFaturamento(TEXTO)
  const k = fat.chaveMes(2025, 10)
  const c = fat.compararPeriodo(meses, k, k)
  assert.equal(c.rotulo, 'out/25')
  assert.equal(c.rotuloAnterior, 'out/24')
  assert.equal(c.faturamento.atual, 6300)
  assert.equal(c.faturamento.anterior, 7000)
  assert.ok(Math.abs(c.faturamento.variacao - (6300 / 7000 - 1)) < 1e-12)
  assert.ok(Math.abs(c.endividamento.variacaoUltimo - (10000 / 9000 - 1)) < 1e-12)
})

test('período arrastado soma só os meses que existem nos dois anos e ignora saldo zero', () => {
  const { meses } = fat.parseFaturamento(TEXTO)
  // Arrastar da direita para a esquerda dá o mesmo período.
  const c = fat.compararPeriodo(meses, fat.chaveMes(2026, 2), fat.chaveMes(2025, 10))
  assert.equal(c.rotulo, 'out/25 a fev/26')
  assert.equal(c.rotuloAnterior, 'out/24 a fev/25')
  assert.equal(c.mesesNoPeriodo, 4)
  assert.equal(c.mesesComparados, 4)
  assert.equal(c.faturamento.atual, 6300 + 6000 + 5500 + 5100)
  assert.equal(c.faturamento.anterior, 7000 + 5000 + 5500 + 5400)
  assert.equal(c.faturamento.mediaAtual, 22900 / 4)
  // fev/26 tem saldo 0: fica fora do endividamento.
  assert.equal(c.endividamento.mesesComparados, 3)
  assert.equal(c.endividamento.mediaAtual, (10000 + 10200 + 10300) / 3)
  assert.equal(c.endividamento.mediaAnterior, (9000 + 9000 + 9300) / 3)
  assert.equal(c.endividamento.ultimoRotulo, 'jan/26')
  assert.equal(c.endividamento.ultimoAnteriorRotulo, 'jan/25')
  // Sem ano anterior colado: nada a comparar.
  const s = fat.compararPeriodo(meses, fat.chaveMes(2024, 10), fat.chaveMes(2024, 11))
  assert.equal(s.mesesComparados, 0)
  assert.equal(s.faturamento.variacao, null)
})

test('resumo por ano usa só os meses colados', () => {
  const anos = fat.resumoPorAno(fat.parseFaturamento(TEXTO).meses)
  assert.deepEqual(anos.map((a) => [a.ano, a.meses, a.total, a.media]), [[2024, 2, 12000, 6000], [2025, 4, 23200, 5800], [2026, 2, 10600, 5300]])
})

test('tela abre vazia, sem dados de cliente, e está no catálogo de calculadoras', async () => {
  const raw = (await readFile(new URL('../src/Faturamento.jsx', import.meta.url), 'utf8')).replace(/^import ['"].+\.css['"]\s*$/gm, '')
  const { code } = await transform(raw, { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
  const module = { exports: {} }
  const stub = ({ children }) => createElement('div', null, children)
  runInNewContext(code, { module, exports: module.exports, require: withCalcBack((n) => n === './ChartFullscreen.jsx' || n === './ExpandablePanel.jsx' || n === './CalculatorHelp.jsx' ? stub : n === './faturamento.js' ? fat : require(n)) })
  const html = renderToStaticMarkup(createElement(module.exports.default, { onBack: () => {} }))
  assert.match(html, /Cole aqui: Competência \(mês\), Faturamento e Endividamento/)
  assert.match(html, /Nenhum mês lido ainda/)
  assert.doesNotMatch(html, /<svg[^>]*ft-chart/)
  assert.equal(CALCULATOR_CATALOG.find(calc => calc.id === 'faturamento')?.title, 'Faturamento')
})

test('total curto do quadro do período segue a unidade colada', () => {
  assert.equal(fat.totalCurto(23400, 'R$ mil'), 'R$ 23,4 MM')
  assert.equal(fat.totalCurto(950, 'R$ mil'), 'R$ 950 mil')
  assert.equal(fat.totalCurto(21.5, 'R$ milhões'), 'R$ 21,5 MM')
  assert.equal(fat.totalCurto(1234.5, null), '1.234,5')
  assert.equal(fat.totalCurto(null, 'R$ mil'), '—')
  // Variação do exemplo da apresentação: 21,5 contra 23,4 = -8%.
  assert.equal(Math.round(fat.variacao(21500, 23400) * 100), -8)
})

test('últimos 12 meses e alavancagem no critério do DAC (endividamento do último saldo ÷ média mensal de 12 meses)', () => {
  // 24 meses fictícios: faturamento 1.000 no primeiro ano e 1.200 no segundo; saldo 0 nos dois últimos meses.
  const linhas = ['Mês Faturamento Endividamento']
  for (let i = 0; i < 24; i++) {
    const k = fat.chaveMes(2024, 11) + i
    const divida = i >= 22 ? 0 : 2400
    linhas.push(`${fat.rotuloMes(k)} ${i < 12 ? '1.000' : '1.200'} ${i === 21 ? '3.000' : divida}`)
  }
  const ind = fat.indicadores12m(fat.parseFaturamento(linhas.join('\n')).meses)
  assert.equal(ind.de, 'nov/25')
  assert.equal(ind.ate, 'out/26')
  assert.equal(ind.meses, 12)
  assert.equal(ind.total, 14400)
  assert.equal(ind.media, 1200)
  assert.equal(ind.totalAnterior, 12000)
  assert.ok(Math.abs(ind.variacao - 0.2) < 1e-12)
  // Saldo zero em set/26 e out/26: vale o último saldo informado (ago/26 = 3.000).
  assert.equal(ind.endividamentoMes, 'ago/26')
  assert.equal(ind.endividamento, 3000)
  assert.equal(ind.alavancagem, 2.5)
  assert.equal(ind.endividamentoForaDaJanela, false)
  // Saldo antigo (fora dos 12 meses): a conta segue a regra e a tela recebe o aviso.
  const antigo = fat.indicadores12m(fat.parseFaturamento('jan/20 1.000 5.000\njan/26 1.000 0').meses)
  assert.equal(antigo.endividamentoForaDaJanela, true)
})

test('com menos de 24 meses não compara 12 contra 12 e a média usa os meses informados', () => {
  const ind = fat.indicadores12m(fat.parseFaturamento('jan/26 1.000 500\nfev/26 2.000 –\nmar/26 3.000 1.000').meses)
  assert.equal(ind.meses, 3)
  assert.equal(ind.media, 2000)
  assert.equal(ind.variacao, null)
  assert.equal(ind.mesesAnterior, 0)
  assert.equal(ind.alavancagem, 0.5)
  assert.equal(fat.indicadores12m([]), null)
  assert.equal(fat.emMilhoes(5931), '5,9')
  assert.equal(fat.emMilhoes(null), '—')
})

test('crescimento do faturamento x endividamento no período escolhido', () => {
  const texto = 'Mês Faturamento Endividamento\njan/25 1.000 2.000\nfev/25 1.000 2.000\njan/26 900 2.400\nfev/26 900 2.400'
  const { meses } = fat.parseFaturamento(texto)
  const c = fat.compararPeriodo(meses, fat.chaveMes(2026, 1), fat.chaveMes(2026, 2))
  const cr = fat.leituraCrescimento(c)
  assert.ok(Math.abs(cr.fat - -0.1) < 1e-12)
  assert.ok(Math.abs(cr.div - 0.2) < 1e-12)
  assert.ok(Math.abs(cr.diferencaPp - 30) < 1e-9)
  assert.equal(cr.relacao, 'piorou')
  const melhor = fat.leituraCrescimento({ faturamento: { variacao: 0.3 }, endividamento: { variacaoMedia: 0.1 } })
  assert.equal(melhor.relacao, 'melhorou')
  assert.equal(fat.leituraCrescimento({ faturamento: { variacao: 0.1 }, endividamento: { variacaoMedia: 0.1 } }).relacao, 'estavel')
  // Sem saldo nos dois períodos: mostra só o faturamento, sem conclusão.
  assert.equal(fat.leituraCrescimento({ faturamento: { variacao: 0.1 }, endividamento: { variacaoMedia: null } }).relacao, null)
})

test('análise automática: sazonalidade, tendência, meses fora do padrão e endividamento', () => {
  // 36 meses fictícios: base 1.000 crescendo 1% ao mês, dezembro +30% e fevereiro -20%; saldo de dívida estável.
  const linhas = ['Mês Faturamento Endividamento']
  for (let i = 0; i < 36; i++) {
    const k = fat.chaveMes(2023, 11) + i
    const m = ((k % 12) + 12) % 12
    const efeito = m === 11 ? 1.3 : m === 1 ? 0.8 : 1
    linhas.push(`${fat.rotuloMes(k)} ${Math.round(1000 * 1.01 ** i * efeito)} ${i >= 34 ? 0 : 2000}`)
  }
  const a = fat.analisarSerie(fat.parseFaturamento(linhas.join('\n')).meses)
  assert.equal(a.suficiente, true)
  assert.equal(a.meses, 36)
  assert.ok(a.sazonalidade, 'com 36 meses há sazonalidade')
  assert.equal(a.sazonalidade.fortes[0].rotulo, 'dez')
  assert.equal(a.sazonalidade.fracos[0].rotulo, 'fev')
  assert.ok(Math.abs(a.sazonalidade.indices[11].indice - 1.3 / 1.0083) < 0.05)
  assert.equal(a.sazonalidade.relevante, true)
  assert.ok(a.tendenciaAno > 0, 'tendência de alta')
  // Com a sazonalidade descontada, dezembro e fevereiro não viram "fora do padrão".
  assert.equal(a.atipicos.filter((x) => /^(dez|fev)/.test(x.rotulo)).length, 0)
  assert.equal(a.endividamento.ultimoRotulo, 'ago/26')
  assert.equal(a.endividamento.semSaldoNoFim, 2)
  assert.ok(a.atencao.some((t) => /sem saldo/.test(t)))
})

test('análise com poucos meses avisa e não inventa sazonalidade', () => {
  assert.equal(fat.analisarSerie(fat.parseFaturamento('jan/26 1 1\nfev/26 2 2').meses).suficiente, false)
  const curta = fat.analisarSerie(fat.parseFaturamento(['jan/26 1.000 500', 'fev/26 900 500', 'mar/26 800 500', 'abr/26 700 500', 'mai/26 600 500', 'jun/26 500 500', 'jul/26 400 500'].join('\n')).meses)
  assert.equal(curta.sazonalidade, null)
  assert.ok(curta.quedas >= 3)
  assert.ok(curta.atencao.some((t) => /quedas seguidas/.test(t)))
  assert.ok(curta.tendenciaAno < 0)
})

test('análise desconta a sazonalidade: agro e varejo sem crescimento não geram alarme falso', () => {
  const agro = [0.6, 0.8, 1.6, 1.9, 1.7, 1.3, 0.9, 0.7, 0.6, 0.6, 0.6, 0.7]
  const varejo = [0.85, 0.85, 0.9, 0.95, 1, 0.95, 1, 1, 0.95, 1, 1.15, 1.4]
  for (const [nome, perfil] of [['agro', agro], ['varejo', varejo]]) {
    for (let fimMes = 0; fimMes < 12; fimMes++) {
      const linhas = []
      for (let i = 0; i < 36; i++) {
        const k = fat.chaveMes(2023, 1) + fimMes + 1 + i
        linhas.push(`${fat.rotuloMes(k)} ${Math.round(1000 * perfil[((k % 12) + 12) % 12])} 2.000`)
      }
      const a = fat.analisarSerie(fat.parseFaturamento(linhas.join('\n')).meses)
      assert.ok(a.ajustada, `${nome}: sazonalidade detectada`)
      assert.ok(Math.abs(a.tendenciaAno) < 0.05, `${nome} terminando no mês ${fimMes}: tendência ${a.tendenciaAno}`)
      assert.ok(a.cv < 0.05, `${nome}: estável depois de descontar a sazonalidade`)
      assert.ok(a.quedas < 3, `${nome}: sem quedas seguidas falsas`)
      assert.equal(a.atipicosTotal, 0, `${nome}: nenhum mês fora do padrão`)
      assert.deepEqual(a.atencao, [], `${nome}: sem alertas`)
    }
  }
})

test('crescimento constante não vira mês fora do padrão e o alerta de dívida usa a mesma janela', () => {
  const linhas = []
  for (let i = 0; i < 30; i++) {
    const k = fat.chaveMes(2024, 1) + i
    // Faturamento crescendo 3% ao mês; dívida estável: não pode dizer que a dívida "cresceu".
    linhas.push(`${fat.rotuloMes(k)} ${Math.round(1000 * 1.03 ** i)} 5.000`)
  }
  const a = fat.analisarSerie(fat.parseFaturamento(linhas.join('\n')).meses)
  assert.equal(a.atipicosTotal, 0)
  assert.ok(!a.atencao.some((t) => /pior que o faturamento/.test(t)))
  // Agora a dívida sobe 50% e o faturamento cai: o alerta aparece com os dois números.
  const l2 = []
  for (let i = 0; i < 30; i++) {
    const k = fat.chaveMes(2024, 1) + i
    l2.push(`${fat.rotuloMes(k)} ${1000 - i * 5} ${i >= 18 ? '7.500' : '5.000'}`)
  }
  const b = fat.analisarSerie(fat.parseFaturamento(l2.join('\n')).meses)
  assert.ok(b.atencao.some((t) => /Endividamento evoluiu pior que o faturamento em 12 meses até jun\/26 \(dívida 50,00%, faturamento -\d+,\d{2}%\)/.test(t)), b.atencao.join(' | '))
  // A imagem exportada mostra a mesma variação da tela, com duas casas (26/12/2026).
  assert.ok(fat.blocosAnalise(b).flatMap((x) => x.itens).some((t) => /\(\+50,00% contra /.test(t)))
  // Um saldo só já aparece na análise.
  const c = fat.analisarSerie(fat.parseFaturamento('jan/26 1.000 0\nfev/26 1.000 0\nmar/26 1.000 0\nabr/26 1.000 0\nmai/26 1.000 0\njun/26 1.000 3.000').meses)
  assert.equal(c.endividamento.ultimo, 3000)
})

test('mês do ano sempre zerado não apaga a análise: usa a série sem ajuste', () => {
  const linhas = []
  for (let i = 0; i < 36; i++) {
    const k = fat.chaveMes(2023, 11) + i
    const m = ((k % 12) + 12) % 12
    linhas.push(`${fat.rotuloMes(k)} ${m <= 1 ? 0 : Math.round(1000 * 0.98 ** i)} 1.000`)
  }
  const a = fat.analisarSerie(fat.parseFaturamento(linhas.join('\n')).meses)
  assert.equal(a.ajustada, false)
  assert.ok(a.tendenciaAno != null && a.cv != null, "tendência e estabilidade não somem")
  assert.ok(a.atencao.some((t) => /12 meses .*menor/.test(t)))
})

test('blocos da análise para a imagem exportada', () => {
  const a = fat.analisarSerie(fat.parseFaturamento(fat.EXEMPLO).meses)
  const b = fat.blocosAnalise(a)
  assert.deepEqual(b.map((x) => x.titulo), ['Faturamento', 'Sazonalidade', 'Endividamento', 'Pontos de atenção'])
  assert.ok(b[0].itens.some((t) => /^Tendência nos últimos 12 meses, descontada a sazonalidade: alta/.test(t)))
  assert.ok(b[1].itens.some((t) => /^Há sazonalidade/.test(t)))
  assert.ok(b[2].itens.some((t) => /^Alavancagem em jun\/26: 0,99x/.test(t)))
  assert.equal(b[3].alerta, true)
  assert.deepEqual(fat.blocosAnalise({ suficiente: false }), [])
})

test('o resumo e a composição sazonal consideram o histórico inteiro, inclusive antes de doze meses', () => {
  const months = Array.from({ length: 36 }, (_, i) => {
    const chave = fat.chaveMes(2023, 1) + i
    return { chave, rotulo: fat.rotuloMes(chave), faturamento: i === 5 ? 450 : i === 17 ? 0 : 100 }
  })
  const a = fat.analisarSerie(months)
  assert.equal(a.historico.total, 3850)
  assert.equal(a.historico.melhor.rotulo, 'jun/23')
  assert.equal(a.historico.pior.rotulo, 'jun/24')
  assert.equal(a.sazonalidade.observacoes, 24)
  assert.equal(a.sazonalidade.indices[5].n, 2)
  assert.equal(a.mesesJanela, 12)
  const [hist, saz] = fat.blocosAnalise(a)
  assert.ok(hist.itens.some(t => /jun\/23.*jun\/24/.test(t)))
  assert.ok(saz.itens.some(t => /36 meses informados.*24 observações/.test(t)))
  const gap = fat.analisarSerie(months.filter((_, i) => i !== 5))
  assert.equal(gap.historico.lacunas, 1)
  assert.equal(gap.sazonalidadeObservacoes, 18)
})

test('a imagem ganha espaço para todas as linhas de análise, sem reduzir a letra até ficar ilegível', () => {
  const blocos = [{ titulo: 'Longo', itens: Array.from({ length: 70 }, () => 'Teste completo com diversas palavras na linha') }]
  const p = fat.prepararAnaliseParaImagem(blocos, text => text.length * 10, { inicio: 690, largura: 600, alturaMinima: 1080 })
  assert.equal(p.colunas[0].linhas.length, 70)
  assert.ok(p.altura > 1080)
  assert.ok(p.altura > 690 + p.alturaQuadro + 40)
})
