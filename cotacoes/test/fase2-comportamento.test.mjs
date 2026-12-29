// Fase 2: conferências de comportamento das telas reorganizadas, sem ler o código-fonte.
import test from 'node:test'
import assert from 'node:assert/strict'
import { renderJsx } from './helpers/renderJsx.mjs'
import { brl, pct, dmy, TEXTO_LINHA } from '../src/finameMateriaisTela.js'
import { knowledgePublicationLabel } from '../src/knowledgeMapBase.js'
import { loadJsxGraph } from './helpers/loadJsxGraph.mjs'

test('Finame: textos e formatação da tela continuam iguais', () => {
  assert.equal(brl(1000000), (1000000).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
  assert.equal(pct(11.86, 2), '11,86%')
  assert.equal(dmy('2026-11-06'), '06/11/2026')
  assert.equal(TEXTO_LINHA['bndes-giro'].valor, 'Valor do crédito')
})

test('Mapa: data da notícia e posição do menu continuam iguais', async () => {
  assert.equal(knowledgePublicationLabel({ datePrecision: 'day', publishedAt: '2026-11-06' }), '06/11/2026')
  const menu = await loadJsxGraph('KnowledgeMapMenu.jsx', {
    stubs: {
      './sectorNews.js': await import('../src/sectorNews.js'),
      './knowledgeMapBase.js': await import('../src/knowledgeMapBase.js'),
    },
    globals: { document: { documentElement: { clientWidth: 1280, clientHeight: 900 } }, window: { innerWidth: 1280, innerHeight: 900 } },
  })
  const pos = menu.contextPosition({ clientX: 10, clientY: 10 })
  assert.equal(pos.x, 10)
  assert.equal(pos.y, 10)
})

test('Comparar moedas mostra a seta da variação da taxa cruzada', async () => {
  const formato = await loadJsxGraph('resumoFormat.jsx')
  const grafico = await loadJsxGraph('ResumoGrafico.jsx', {
    stubs: {
      './ChartComparison.jsx': { __esModule: true, default: ({ children }) => children },
      './chartNavigation.js': { nextChartIndex: () => null },
      './chartToque.js': { focoPorTeclado: () => false, saidaDeToque: () => false, useTocarFora: () => ({ current: null }) },
      './comparisonSeries.js': { comparisonSeries: () => ({ available: [], comparable: [], incomplete: [] }) },
      './Expandable.jsx': { __esModule: true, default: ({ children }) => children },
      './Estado.jsx': { __esModule: true, default: ({ children }) => children },
      './erro.js': { mensagemErro: (e) => String(e) },
      './useQuotes.js': { CURRENCIES: [{ code: 'USD' }, { code: 'EUR' }] },
      './useHistory.js': {
        centralFull: () => [], fromInput: (d) => d, useHistory: () => ({ status: 'empty' }),
        useIntraday: () => ({ status: 'empty' }), useCentralDaily: () => ({}),
      },
      './parity.js': {
        liveCross: () => ({ main: 1.08, pct: 0.4, comparable: true }),
        mergeDaily: () => [], mergeTicks: () => [],
      },
      './stats.js': { periodChange: () => null },
      './flags.js': { flagSvg: () => '' },
      './Sparkline.jsx': { __esModule: true, default: () => null },
      './chartMarcas.js': { formatoComo: () => (v) => String(v), picoEVale: () => [] },
      './HistoryChart.jsx': { Plot: () => null, useWidth: () => [() => {}, 480], fmtTime: () => '' },
      './dataTimestamp.js': { dataTimestamp: () => '' },
      './marketReturns.js': { marketDate: () => '2026-11-09' },
      './resumoFormat.jsx': formato,
    },
  })
  const React = (await import('react')).default
  const { renderToStaticMarkup } = await import('react-dom/server')
  const html = renderToStaticMarkup(React.createElement(grafico.ParityTile, {
    quotes: { EUR: { pct: 0.3, fallback: false }, USD: { pct: 0.1, fallback: false } },
    spark: { id: 'day', label: 'Dia', days: 1, intraday: true },
    onOpen() {},
    color: '#123456',
  }))
  assert.match(html, /▲/)
  assert.match(html, /\+0,40%/)
})

test('Resumo e gráfico: períodos e datas continuam iguais', async () => {
  const formato = await loadJsxGraph('resumoFormat.jsx')
  assert.equal([...formato.SPARK].map(item => item.id).join(','), 'day,week,month,year')
  assert.equal(formato.pct(1.5), '+1,50%')
  const grafico = await loadJsxGraph('HistoryPlot.jsx', { stubs: {
    './ChartAccess.css': {},
    './ChartFullscreen.jsx': { __esModule: true, default: ({ children }) => children },
    './chartLinePath.js': {},
    './ChartFilters.jsx': { useFilterSlot: () => null },
    './chartNavigation.js': {},
    './chartEixo.js': {},
    './chartMarcas.js': {},
    './chartToque.js': {},
    './rangeCompare.js': {},
    './resample.js': { scaleOptions: () => [], resample: (p) => p },
    './numeroBr.js': { formatarAoSair: () => undefined },
    './simulacaoCambio.js': {},
    './pregao.js': {},
    './eventosMercado.js': {},
  } })
  assert.equal(grafico.fmtDate(Date.parse('2026-11-06T15:00:00Z')), '06/11')
  assert.match(grafico.fmtTime(Date.parse('2026-11-06T15:00:00Z')), /\d{2}:\d{2}/)
})

test('Resultado do Finame mostra o aviso quando ainda não há conta', async t => {
  const quadro = await loadJsxGraph('BndesQuadro.jsx')
  const tela = await renderJsx(t, {
    entry: 'FinameMateriaisResultado.jsx',
    files: ['FinameMateriaisResultado.jsx'],
    deps: {
      './BndesQuadro.jsx': quadro,
      './finameMateriaisTela.js': await import('../src/finameMateriaisTela.js'),
    },
    props: {
      res: null, cet: null, nomeParcela: '1ª parcela', primeiraAmortizacao: null,
      venceEm: () => '', aVista: 0, cetAjuda: null, ajuda: () => null, custoTotal: 0, partesDoCusto: [], sobra: null,
    },
  })
  assert.match(tela.html(), /Resultado da simulação/)
  assert.match(tela.html(), /Confira os campos marcados em Dados da operação e Encargos e custos/)
})

test('Comparação do Finame mostra prazo, carência e o cenário aberto', async t => {
  const quadro = await loadJsxGraph('BndesQuadro.jsx')
  const tela = await renderJsx(t, {
    entry: 'FinameMateriaisGrade.jsx',
    files: ['FinameMateriaisGrade.jsx'],
    deps: {
      './BndesQuadro.jsx': quadro,
      './finameCenarios.js': await import('../src/finameCenarios.js'),
      './finameMateriaisTela.js': await import('../src/finameMateriaisTela.js'),
    },
    props: {
      slide: false,
      calculados: [{ ok: false, numero: 1, error: 'Informe a taxa de referência do cenário.' }],
      REVISAR: 'Revise os dados',
      variosCenarios: false,
      grade: { escolhido: 0, cenarios: [{ prazo: '48', carencia: '3', custo: 'tfc', taxaManual: null }] },
      destacarColuna() {}, limparColuna() {}, classeColuna: () => undefined,
      escolher() {}, escolhidoIndice: 0, setCenarioRemovido() {}, guardaGrade() {},
      erroCampoGrade: () => ({}), mudaCenario() {},
      celulaCusto: () => 'TFC', dataUnica: null, celulaTaxa: () => '14,15',
      fgiOn: false, temCorrecao: false, visto: () => null,
      totalMostrado: () => NaN, menorTotal: null, diferencaTotal: () => '—',
      ajuda: () => null, cetAjuda: null, cetMostrado: () => NaN, menorCet: null,
    },
  })
  assert.match(tela.html(), /Comparação de cenários/)
  assert.match(tela.html(), /Prazo \(meses\)/)
  assert.match(tela.html(), /Carência \(meses\)/)
  assert.match(tela.html(), /Cenário 1/)
  assert.match(tela.html(), /aria-label="Prazo do cenário 1 em meses"/)
  assert.match(tela.html(), /Cenário 1: Informe a taxa de referência do cenário/)
})

test('Mapa: rota interna só abre nas abas já permitidas', async () => {
  const base = await import('../src/knowledgeMapBase.js')
  assert.equal(base.canOpenRoute({ tab: 'aprender', view: 'conceitos' }), true)
  assert.equal(base.canOpenRoute({ tab: 'calculadora', view: 'giro' }), false)
  assert.equal(base.short('Nome bem comprido para o mapa', 10), 'Nome bem…')
})

test('Regras do Finame mostram o produto e o IOF da linha', async t => {
  const tela = await renderJsx(t, {
    entry: 'FinameMateriaisRegras.jsx',
    files: ['FinameMateriaisRegras.jsx'],
    deps: {
      './finameMateriais.js': await import('../src/finameMateriais.js'),
      './glossary.js': await import('../src/glossary.js'),
      './finameMateriaisTela.js': await import('../src/finameMateriaisTela.js'),
    },
    props: {
      REGRAS: (await import('../src/finameMateriais.js')).regrasFiname('materiais'),
      texto: null,
      veiculos: false,
      giro: false,
    },
  })
  assert.match(tela.text(), /Premissa de recursos FINAME elegíveis/)
  assert.match(tela.text(), /Regras do produto conferidas/)
})
