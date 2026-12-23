import { FinameIcon } from './CalculatorIcons.jsx'
import { useEffect, useRef, useState } from 'react'
import { useHolidays } from './useHolidays.js'
import MoneyInput from './MoneyInput.jsx'
import PracaContratoBusca from './PracaContratoBusca.jsx'
import { parseMoneyInput } from './moneyInput.js'
import { parseDecimal } from './emprestimo.js'
import { formatarAoSair } from './numeroBr.js'
import { useDataFile } from './useDataFile.js'
import { useMacro } from './useMacro.js'
import { keyOf, pointsOf } from './bndes.js'
import { CUSTOS_FIXOS, FGI, FONTES, PERIODICIDADES, portesDoProduto, ecgFgi, erroDatasFiname, erroPercentualFgi, fatorKFgi, TFC_SERIES_ONIBUS, codigoTfcSerie, nomeTfc, faixaTfb, faixaTfc, periodos30Datas, regrasFiname, REGRAS_SOBERANO, simular, spreadSobreCdi, vencimentoDia15 } from './finameMateriais.js'
import { finameFundingOptionsDo, siglaCusto, finameFundingOption, FINAME_PREMISES, resolveFinameRate, resolvePosRate, isFinamePos, parseSignedDecimal, finameSimulationParams, validFinameQuote, validPosQuote, finameCet } from './finameFunding.js'
import { adicionarCenario, atualizarCenario, atualizarCliente, calcularCenarios, carregarCenarios, cenarioDaDemanda, chaveCenariosDoProduto, custoFixoDoCenario, escolherCenario, estadoInicialBndesGiro, estadoInicialCenarios, isCenarioSoberano, primeiraParcela, produtoDoCenario, removerCenario, salvarCenarios, taxaBndesDoCenario } from './finameCenarios.js'
import { finameGradeTexto } from './bndesEml.js'
import { CUSTOS_POS, INDICE_POS, codigoTfbd, simularPos, trajetoriaFocus, trajetoriaSelicMedia } from './finamePosFixado.js'
import { nf, nbr5891 } from './format.js'
import Estado from './Estado.jsx'
import { GLOSSARY } from './glossary.js'
import Help from './CalculatorHelp.jsx'
import ExpandablePanel from './ExpandablePanel.jsx'
import BndesDetails from './BndesDetails.jsx'
import BndesExecutiveResult from './BndesExecutiveResult.jsx'
import ComparaSeries from './BndesCompare.jsx'
import { step } from './Roteiro.jsx'
import { cgToday } from './contaGarantida.js'
import { PRACAS_CONTRATO, PRACA_AJUDA, PRACA_PADRAO, PRACA_RESSALVA, pracaCalendars } from './pracaContrato.js'
import { linhasDoFluxoBndes } from './bndesFluxo.js'
import FluxoPagamentos from './FluxoPagamentos.jsx'
import EmailEnvelope, { EmailEnvelopePdf } from './EmailEnvelope.jsx'
import WhatsAppCotacao, { WhatsAppPdf } from './WhatsAppCotacao.jsx'
import ReferenciaMercado from './ReferenciaMercado.jsx'
import { useCurves } from './useCurves.js'
import { bndesDiNoPrazo, bndesSerie, historicoIndexadores, historicoParaPdf, serieDiPre } from './bndesHistorico.js'
import { viewRange } from './multiSeries.js'
import './BndesPecas.css'
import './FinameCenarios.css'
import './FinameTelaGiro.css'

const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct = (v, d = 2) => `${nf(nbr5891(v, d), d)}%` // NBR 5891 (Res. CMN 4.881, art. 4º, par. único)
const parcelaDoCusto = (valor, resultado) => {
  const custo = resultado.total - resultado.liberado
  return <><span>{brl(valor)}</span>{custo > 0 && <><br /><small>{pct(100 * valor / custo)} do custo</small></>}</>
}
const notaDoCusto = (valor, resultado) => { const custo = resultado.total - resultado.liberado; return custo > 0 ? `${pct(100 * valor / custo)} do custo` : null }
const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')
const data = (d) => d.toLocaleDateString('pt-BR')
// Exemplos da ajuda do ECG: [valor liberado em R$, % garantido, prazo total em meses], calculados pela fórmula do Anexo V.
const ECG_EXEMPLOS = [[500000, 80, 60], [1000000, 80, 84], [300000, 50, 36]]

// Calculadoras › BNDES Finame Materiais: condições do produto (prazo, carência, custo financeiro, taxas), resultado e fluxo
// parcela a parcela. O custo financeiro vem do painel: TFC ou TFB da faixa de prazo (aba BNDES). TLP exigível tem projeção própria.
// As explicações ficam no "?" ao lado de cada rótulo; na tela só os valores.
// Valores que já vêm preenchidos (pedido do Fernando, 18/11/2026): operação de R$ 1.000.000,00, 48 meses de prazo e 3 de carência.
// Roteiro das calculadoras (21/11/2026): 1 Demanda do cliente, 2 Encargos, 3 Cenários, 4 Resultado (a linha do tempo saiu em 21/11/2026).
// Só ordem, nomes e apresentação: os números são os mesmos que a conta já devolvia. Tela limpa (21/11/2026): explicações no "?".
// Textos das linhas Finame BK e Brasil Soberano (26/11/2026); Materiais e Veículos mantêm os textos de antes.
const TEXTO_LINHA = {
  'bk-maquinas': {
    valor: 'Valor das máquinas e equipamentos',
    dicaValor: 'Máquinas, equipamentos, sistemas industriais, componentes e bens de informática e automação nacionais, credenciados no CFI do BNDES.',
    limites: 'até 100% dos itens. A página do produto (lida em 26/11/2026) não traz teto por operação nem por cliente; confirme com o agente.',
    prazo: 'até 120 meses, com até 24 de carência (12 com TFB). Juros exigíveis na carência; depois, SAC mensal com juros junto do principal.',
    taxa: 'custo financeiro + taxa do BNDES (0,75% a.a. para investimento no Norte ou Nordeste; 0,95% a.a. nas demais regiões, para qualquer porte) + spread da instituição financeira, negociado. Para máquinas e equipamentos o BNDES aceita TFB, TFBD, TLP, Taxa LCD, Taxa Pré FAT ou Taxa Pré FAT MPME; esta linha oferece TFB, Pré 5, Pré 3 (só MPME), TLP e Taxa LCD, sem a TFBD, que não é operado nesta instituição. A TFC, pedida na sugestão de 23/11/2026, não é aceita pelo BNDES para máquinas. TFB com a taxa do painel; Pré 5 e Pré 3 com a taxa da proposta do agente (o painel ainda não coleta a Pré FAT); TLP e Taxa LCD com a taxa do painel mais o índice projetado pelo Focus (editável). Página do produto BNDES Finame BK Aquisição e Comercialização, lida em 26/11/2026.',
    porte: '0,75% a.a. para investimento no Norte ou Nordeste e 0,95% a.a. nas demais regiões, para qualquer porte (página do produto em 26/11/2026). O porte também define se a Pré 3 vale. Editável.',
  },
  'brasil-soberano-bk': {
    valor: 'Valor dos bens de capital',
    dicaValor: 'Bens de capital novos, nacionais e credenciados no CFI do BNDES, comprados a partir de 24/03/2026.',
    quemPede: 'empresas de todos os portes enquadradas no Plano Brasil Soberano; operação indireta, por agente financeiro credenciado, que confere o enquadramento.',
    limites: 'até 100% dos itens e até R$ 50 milhões por cliente final, todos os portes. Acima do teto, a calculadora só avisa.',
    prazo: 'até 60 meses, com até 12 de carência, sem capitalização de juros: na carência os juros são pagos a cada trimestre ou semestre; depois, SAC mensal com juros junto do principal. Prazo e carência vêm da página da modalidade lida pelo buscador em 26/11/2026 (a página não abriu nesta rede); confirme com o agente.',
    taxa: 'custo fixo de 8% a.a. (3% a.a. para empresas de minerais críticos, AIT) + taxa do BNDES de 1,5% a.a. + taxa do agente prefixada, com teto de 5% a.a. (Resolução CMN nº 5.336/2026). Taxa final de 9,6% a 15,1% a.a. nos demais setores. Perguntas e Respostas do Plano Brasil Soberano Competitividade, lidas em 26/11/2026.',
    porte: 'Taxa do BNDES de 1,5% a.a. para todos os portes (Perguntas e Respostas do programa, lidas em 26/11/2026). Editável.',
    agente: '; neste programa ela é prefixada e tem teto de 5% a.a. (Resolução CMN nº 5.336/2026)',
  },
  'bndes-giro': {
    valor: 'Valor do capital de giro',
    dicaValor: 'Capital de giro isolado com recursos do BNDES, sem vinculação a projeto de investimento nem a nota fiscal de bem.',
    quemPede: 'empresas atendidas pelo agente financeiro credenciado, que confere porte, limite e enquadramento vigentes na proposta; operação indireta.',
    limites: 'até 100% do valor solicitado nesta simulação. Limite por operação/cliente e porte elegível não são presumidos aqui: confirme na proposta do agente antes de cotar.',
    prazo: 'até 60 meses, com até 24 de carência (12 com TFB). Juros exigíveis na carência; depois, SAC mensal com juros junto do principal.',
    taxa: 'custo financeiro (TFB, TLP exigível ou Selic + LCD) + taxa do BNDES + spread da instituição financeira, negociado. TFB com a taxa do painel; TLP e Taxa LCD com a taxa do painel mais o índice projetado pelo Focus (editável). Sem TFC, Pré FAT, TFBD nem custo fixo do Brasil Soberano nesta linha.',
    porte: 'Taxa do BNDES de referência editável, pré-preenchida em 1,25% a.a. para todos os portes: ajuste para a da proposta do agente. O porte não muda a referência nesta linha.',
  },
}
// Pré 5 e Pré 3 não têm cotação no painel: a taxa digitada não se perde ao mudar prazo ou porte.
const SEM_COTACAO = new Set(['pre5', 'pre3'])
const CUSTOS_INLINE = ['tfc', 'tfb', 'pre5', 'pre3', 'cf']

// `produto`: 'materiais' (padrão) ou 'veiculos-onibus' (Finame Veículos · Ônibus e caminhões, pedido de 26/11/2026): mesma conta,
// com o prazo, os limites, o texto de regras e os custos de cada produto.
export default function FinameMateriais({ onBack, onFundingView, profileControl, apresentacao, produto = 'materiais' }) {
  const REGRAS = regrasFiname(produto)
  const veiculos = produto === 'veiculos-onibus'
  const soberano = produto === 'brasil-soberano-bk'
  const giro = produto === 'bndes-giro'
  const texto = TEXTO_LINHA[produto] ?? null
  const FINAME_FUNDING_OPTIONS = finameFundingOptionsDo(produto)
  const bndes = useDataFile('bndes.json')
  const moedas = useDataFile('moedas.json')
  const macro = useMacro()
  const curvas = useCurves()
  const { ctx: holidayCtx } = useHolidays()
  // Persistência (15/12/2026, lembrar tudo como no Capital de Giro): definição e encargos
  // ficam neste navegador, por linha; a grade já ficava na sessão. Sem isso, atualizar a
  // página mantinha os cenários sobre uma base resetada.
  const chaveForm = `painel-finame-form-${produto}`
  const formSalvo = (() => { try { return JSON.parse(localStorage.getItem(chaveForm)) ?? {} } catch { return {} } })()
  const salvoTexto = (chave, padrao) => typeof formSalvo[chave] === 'string' ? formSalvo[chave] : padrao
  const [valorText, setValorText] = useState(() => salvoTexto('valorText', '1.000.000,00'))
  const [partText, setPartText] = useState(() => salvoTexto('partText', '100'))
  // Grade de cenários (11/12/2026): prazo, carência e custo variam por coluna; a primeira coluna é o comportamento atual.
  const chaveGrade = chaveCenariosDoProduto(produto)
  const gradeInicial = () => giro ? estadoInicialBndesGiro() : estadoInicialCenarios(cenarioDaDemanda({ prazo: '48', carencia: '3', custo: FINAME_FUNDING_OPTIONS[0].id }))
  const [grade, setGrade] = useState(() => carregarCenarios(chaveGrade) ?? gradeInicial())
  const [copiaTabela, setCopiaTabela] = useState(null)
  const guardaGrade = proxima => { setGrade(proxima); salvarCenarios(proxima, chaveGrade) }
  const [taxaManualRemovida, setTaxaManualRemovida] = useState(null) // { indice, taxaManual } para Desfazer
  const [cenarioRemovido, setCenarioRemovido] = useState(null) // grade anterior, para Desfazer ao tirar cenário
  const mudaCenario = (indice, patch) => {
    const atual = grade.cenarios[indice]
    const proximo = { ...atual, ...patch }
    // A taxa digitada vale para a cotação atual: ao trocar o custo, a série da TFC ou o setor, volta à referência do
    // painel (ou à regra do programa); ao trocar o prazo, também — só as Pré, sem cotação, guardam a taxa digitada.
    if (('custo' in patch && patch.custo !== atual.custo)
      || ('serieTfc' in patch && patch.serieTfc !== atual.serieTfc)
      || ('setor' in patch && patch.setor !== atual.setor)) proximo.taxaManual = null
    if ('prazo' in patch && patch.prazo !== atual.prazo && !SEM_COTACAO.has(proximo.custo)) proximo.taxaManual = null
    // Trabalho não some em silêncio (Impeccable 15/12): se a troca apagou a taxa manual, avisa e oferece Desfazer.
    if (atual.taxaManual != null && proximo.taxaManual == null && !('taxaManual' in patch)) {
      setTaxaManualRemovida({ indice, taxaManual: atual.taxaManual })
    }
    guardaGrade(atualizarCenario(grade, indice, proximo))
  }
  const escolher = indice => guardaGrade(escolherCenario(grade, indice))
  const mudaCliente = patch => guardaGrade(atualizarCliente(grade, patch))
  const [trajetoriaManual, setTrajetoriaManual] = useState({}) // { tlp: { 2027: '5,00' }, ... }: projeção editada por ano
  const [cambioManual, setCambioManual] = useState(null) // dólar do dia da liberação editado (TFBD)
  const parcelasRef = useRef(null)
  const [cotacaoAmpliada, setCotacaoAmpliada] = useState(false)
  const { sistema, composicao, liberacao } = FINAME_PREMISES
  const PORTES = portesDoProduto(produto)
  const [porteEscolhido, setPorte] = useState(() => {
    // Formulário salvo antes de 23/12/2026: grande empresa com 0,75% digitado à mão já era a do Norte ou Nordeste.
    if (produto === 'bk-maquinas' && formSalvo.porte === 'grande' && formSalvo.bndesText === '0,75') return 'grande-nne'
    return PORTES.some(p => p.id === formSalvo.porte) ? formSalvo.porte : 'mpme'
  })
  // "Grande no Norte ou Nordeste" só existe no Finame BK; nas outras linhas vale "Grande empresa", sem perder a escolha.
  const porte = PORTES.some(p => p.id === porteEscolhido) ? porteEscolhido : 'grande'
  const [bndesText, setBndesText] = useState(() => salvoTexto('bndesText', String(REGRAS.taxaBndes[PORTES.some(p => p.id === formSalvo.porte) ? formSalvo.porte : 'mpme']).replace('.', ',')))
  const [agenteText, setAgenteText] = useState(() => salvoTexto('agenteText', '3,00'))
  const [periodicidade, setPeriodicidade] = useState(() => [1, 3, 6].includes(formSalvo.periodicidade) ? formSalvo.periodicidade : 3)
  // Ao trocar de linha: taxas digitadas à mão não passam de uma linha para outra (só as Pré, sem cotação, ficam), a taxa do
  // BNDES volta à da linha e a periodicidade da carência fica entre as aceitas (Brasil Soberano: trimestral ou semestral).
  const [produtoVisto, setProdutoVisto] = useState(produto)
  if (produtoVisto !== produto) {
    const chaveAnterior = chaveCenariosDoProduto(produtoVisto)
    setProdutoVisto(produto)
    if (chaveAnterior !== chaveGrade) {
      // Grade própria do BNDES Giro: guarda a anterior na chave dela e abre a desta linha.
      salvarCenarios(grade, chaveAnterior)
      setGrade(carregarCenarios(chaveGrade) ?? gradeInicial())
    } else {
      guardaGrade({ ...grade, cenarios: grade.cenarios.map(c => SEM_COTACAO.has(c.custo) ? c : { ...c, taxaManual: null }) })
    }
    setBndesText(String(REGRAS.taxaBndes[porte]).replace('.', ','))
    if (REGRAS.periodicidadesCarencia && !REGRAS.periodicidadesCarencia.includes(periodicidade)) setPeriodicidade(REGRAS.periodicidadesCarencia[0])
  }
  const [tacText, setTacText] = useState(() => salvoTexto('tacText', '2.600,00')) // TAC: tarifa de contratação, paga à vista; pré-preenchida e editável
  const [fgiOn, setFgiOn] = useState(() => formSalvo.fgiOn === true)
  const [praca, setPraca] = useState(() => salvoTexto('praca', PRACA_PADRAO)) // praça do contrato: feriados locais que adiam vencimentos
  const calendarios = pracaCalendars(praca)
  const [fgiText, setFgiText] = useState(() => salvoTexto('fgiText', String(FGI.padraoPercentual)))
  // Data de hoje em Brasília, como no Capital de Giro (antes vinha do relógio do aparelho: fora do Brasil, à noite, mostrava o dia anterior).
  const [liberacaoText, setLiberacaoText] = useState(() => salvoTexto('liberacaoText', cgToday()))
  // Data da liberação: base do calendário real (vencimentos dia 15 ou próximo dia útil), dos juros por dias corridos e do CET.
  const parseDataContrato = textoData => /^\d{4}-\d{2}-\d{2}$/.test(textoData) ? (([y, m, d]) => { const date = new Date(y, m - 1, d, 12); return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d && y >= 2000 && y <= 2100 ? date : null })(textoData.split('-').map(Number)) : null
  const hoje = parseDataContrato(liberacaoText)
  const [formalizacaoText, setFormalizacaoText] = useState(() => salvoTexto('formalizacaoText', ''))
  useEffect(() => {
    try {
      localStorage.setItem(chaveForm, JSON.stringify({ valorText, partText, porte, bndesText, agenteText,
        periodicidade, tacText, fgiOn, fgiText, praca, liberacaoText, formalizacaoText }))
    } catch { /* sem espaço: segue sem salvar */ }
  }, [chaveForm, valorText, partText, porte, bndesText, agenteText, periodicidade, tacText, fgiOn, fgiText, praca, liberacaoText, formalizacaoText])
  const formalizacao = parseDataContrato(formalizacaoText || liberacaoText)

  const money = parseMoneyInput(valorText)
  const participacao = parseDecimal(partText)
  const taxaBndes = parseDecimal(bndesText)
  const taxaAgente = parseDecimal(agenteText)
  const tac = tacText.trim() === '' ? { ok: true, value: 0 } : parseMoneyInput(tacText)
  const fgiPct = parseDecimal(fgiText)
  // Cenário escolhido: carrega na visão única (fluxo, detalhes e e-mail passam a usar este cenário).
  const escolhidoIndice = grade.escolhido
  const escolhido = grade.cenarios[escolhidoIndice]
  const prazo = /^\d+$/.test(escolhido.prazo.trim()) ? Number(escolhido.prazo) : null
  const carencia = /^\d+$/.test(escolhido.carencia.trim()) ? Number(escolhido.carencia) : null
  const custo = escolhido.custo
  // P do ECG: períodos de 30 dias completos entre a liberação ilustrativa e o último vencimento (dia 15, próximo dia útil).
  const periodosFgi = prazoMeses => prazoMeses && hoje && formalizacao ? periodos30Datas(hoje, vencimentoDia15(hoje, prazoMeses, holidayCtx, calendarios, formalizacao)) : undefined

  // Custo financeiro do painel, por cenário: a faixa da TFB, a série da TFC e o código da TFBD dependem do prazo da coluna.
  // Pós-fixados: J da TLP (moeda 777, mensal) e LD1 (sobretaxa LCD, trimestral) não dependem do prazo; a TFBD (TD1/TD2/TD3) sim.
  const ultimo = (pts, codigo, extra = {}) => (Array.isArray(pts) && pts.length ? { data: pts.at(-1)[0].slice(0, 10), valor: pts.at(-1)[1], codigo, ...extra } : null)
  const tlpPts = Array.isArray(bndes.data?.tlp?.points) ? bndes.data.tlp.points : []
  const rawTlp = ultimo(tlpPts, '777', { nome: 'TLP · parte prefixada (J)' })
  const ld1Pts = Array.isArray(moedas.data?.series?.LD1?.points) ? moedas.data.series.LD1.points : []
  const rawLcd = ultimo(ld1Pts, 'LD1', { nome: 'Sobretaxa LCD' })
  const dolarPts = Array.isArray(moedas.data?.series?.['604']?.points) ? moedas.data.series['604'].points : []
  const dolarPainel = ultimo(dolarPts, '604')
  const OPCOES_GRADE = soberano || giro ? FINAME_FUNDING_OPTIONS : [...FINAME_FUNDING_OPTIONS, { id: 'cf', label: 'Brasil Soberano · custo fixo', mode: 'inline', sigla: 'Brasil Soberano' }]
  const quotesDoCenario = cenario => {
    const prazoC = /^\d+$/.test(cenario.prazo.trim()) ? Number(cenario.prazo) : null
    const faixaC = prazoC ? faixaTfb(prazoC) : 60
    const tfbPtsC = pointsOf(bndes.data, keyOf(faixaC, liberacao))
    const rawTfbC = tfbPtsC.length ? { data: tfbPtsC.at(-1)[0], valor: tfbPtsC.at(-1)[1], codigo: keyOf(faixaC, liberacao) } : null
    const tfcCodigoC = codigoTfcSerie(porte, prazoC ?? 60, veiculos ? cenario.serieTfc : 'geral')
    const tfcPtsC = Array.isArray(moedas.data?.series?.[tfcCodigoC]?.points) ? moedas.data.series[tfcCodigoC].points : []
    const rawTfcC = tfcPtsC.length ? { data: tfcPtsC.at(-1)[0], valor: tfcPtsC.at(-1)[1], codigo: tfcCodigoC, nome: nomeTfc(tfcCodigoC), faixa: faixaTfc(prazoC ?? 60) } : null
    const tdCodigoC = codigoTfbd(prazoC ?? 60)
    const tdPtsC = Array.isArray(moedas.data?.series?.[tdCodigoC]?.points) ? moedas.data.series[tdCodigoC].points : []
    const rawTfbdC = ultimo(tdPtsC, tdCodigoC, { nome: `TFBD ${tdCodigoC}` })
    // Custo fixo do Brasil Soberano: regra do programa, não cotação de mercado.
    const cfC = REGRAS_SOBERANO.custoFixo ? { data: REGRAS_SOBERANO.conferidoEm, valor: custoFixoDoCenario(cenario), codigo: 'CF', nome: cenario.setor === 'ait' ? 'Custo fixo · minerais críticos' : 'Custo fixo · demais setores', origem: 'programa' } : null
    return {
      tfc: validFinameQuote(rawTfcC) ? rawTfcC : null, tfb: validFinameQuote(rawTfbC) ? rawTfbC : null,
      pre5: null, pre3: null, cf: cfC,
      tlp: validPosQuote(rawTlp) ? rawTlp : null, lcd: validPosQuote(rawLcd) ? rawLcd : null,
      tfbd: validPosQuote(rawTfbdC) ? rawTfbdC : null,
      faixa: faixaC, tfcCodigo: tfcCodigoC, tfcPts: tfcPtsC, tfbPts: tfbPtsC, tdCodigo: tdCodigoC, tdPts: tdPtsC,
    }
  }
  const taxasDoCenario = (cenario, quotesC) => Object.fromEntries([...CUSTOS_INLINE, ...CUSTOS_POS].map(id => [id, isFinamePos(id) ? resolvePosRate(id, quotesC[id], id === cenario.custo ? cenario.taxaManual : null) : resolveFinameRate(id, quotesC[id], id === cenario.custo ? cenario.taxaManual : null)]))
  const quotesPorCenario = grade.cenarios.map(quotesDoCenario)
  const ratesPorCenario = grade.cenarios.map((cenario, i) => taxasDoCenario(cenario, quotesPorCenario[i]))
  const { faixa, tfcCodigo, tfcPts, tfbPts, tdCodigo, tdPts } = quotesPorCenario[escolhidoIndice]
  const quotes = quotesPorCenario[escolhidoIndice]
  const rates = ratesPorCenario[escolhidoIndice]
  const emUso = [...new Set(grade.cenarios.map(c => c.custo))]
  const cdi = Array.isArray(macro.data?.cdi) && macro.data.cdi.length ? macro.data.cdi.at(-1)[1] : null
  // Na TFB, o custo financeiro é a própria TFB (nominal). A TLP exigível usa motor próprio, sem correção capitalizada do saldo.
  // Ao trocar de linha, um custo que a linha não oferece volta para o primeiro da linha.
  useEffect(() => {
    const opcoesBase = finameFundingOptionsDo(produto)
    const opcoes = produto === 'brasil-soberano-bk' || produto === 'bndes-giro' ? opcoesBase : [...opcoesBase, { id: 'cf' }]
    const oferece = id => opcoes.some(option => option.id === id)
    if (grade.cenarios.some(c => !oferece(c.custo))) {
      guardaGrade({ ...grade, cenarios: grade.cenarios.map(c => oferece(c.custo) ? c : { ...c, custo: opcoes[0].id, taxaManual: null }) })
    }
  }, [produto, grade])
  const ipca = useDataFile('ipca.json')
  // Projeção do índice (Focus ano a ano, editável): do ano da liberação até o último ano do Focus.
  const anoLib = hoje ? hoje.getFullYear() : new Date().getFullYear()
  const projecoes = Object.fromEntries(CUSTOS_POS.map(id => {
    const selicAtual = Array.isArray(macro.data?.selic) && macro.data.selic.length ? macro.data.selic.at(-1)[1] : null
    const focus = id === 'lcd' ? trajetoriaSelicMedia(macro.data?.focus, anoLib, selicAtual) : trajetoriaFocus(macro.data?.focus, INDICE_POS[id].focus, anoLib)
    const editada = trajetoriaManual[id] ?? {}
    const lista = focus.map(item => {
      const texto = editada[item.ano]
      const valor = texto == null ? item.valor : parseSignedDecimal(texto)
      return { ano: item.ano, valor, focus: item.valor, texto: texto ?? String(item.valor).replace('.', ','), manual: texto != null }
    })
    return [id, lista]
  }))
  const cambioInicial = cambioManual == null ? dolarPainel?.valor ?? null : parseDecimal(cambioManual)
  const trajetoriaDe = id => projecoes[id].map(({ ano, valor }) => ({ ano, valor }))
  const custoFinanceiro = rates[custo]?.value ?? null

  const erros = {
    valor: money.ok && money.value > 0 ? null : money.error || 'Informe um valor maior que zero.',
    part: participacao !== null && participacao >= REGRAS.participacaoMinPct && participacao <= 100 ? null : 'Participação de 1 a 100%.',
    bndes: taxaBndes !== null && taxaBndes <= 100 ? null : 'Informe a taxa do BNDES em % a.a.',
    agente: taxaAgente !== null && taxaAgente <= 100 ? null : 'Informe o spread da instituição em % a.a.',
    tac: tac.ok ? null : tac.error || 'Informe a TAC em R$ (zero se não houver).',
    'data-lib': hoje ? null : 'Informe a data da liberação (entre 2000 e 2100).',
    'data-form': hoje ? (formalizacao ? erroDatasFiname(hoje, formalizacao) : 'Informe uma data de formalização válida.') : null,
    fgi: !fgiOn ? null : emUso.some(id => ['lcd', 'tfbd'].includes(id)) ? 'O FGI Tradicional não aceita Selic/LCD capitalizada nem TFBD (Anexo I do Regulamento, item 1). Desmarque a garantia.' : PORTES.find((p) => p.id === porte)?.mpme === false ? 'O FGI atende micro, pequenas e médias empresas (receita bruta de até R$ 300 milhões no ano anterior). Para grande empresa, desmarque a garantia.' : erroPercentualFgi(fgiPct ?? Number.NaN),
    projecao: emUso.filter(isFinamePos).map(id => !projecoes[id].length ? `${INDICE_POS[id].rotulo}: projeção do Focus indisponível.` : projecoes[id].some(item => !Number.isFinite(item.valor) || (id === 'tfbd' ? item.valor <= 0 || item.valor > 100 : item.valor <= -50 || item.valor > 100)) ? `${INDICE_POS[id].rotulo}: revise a projeção de cada ano.` : null).find(Boolean) ?? (emUso.includes('tfbd') && !(cambioInicial > 0 && cambioInicial <= 100) ? 'Informe o dólar do dia da liberação (R$ por US$).' : null),
  }
  // Erro na definição trava todas as colunas; o erro de cada cenário aparece na grade, por coluna.
  const definicaoOk = !Object.values(erros).some(Boolean)
  const garantiaFgi = cenario => fgiOn && !erros.fgi ? { percentual: fgiPct, incorporar: false } : null // o motor conta o P pelas datas do cronograma
  const custosExtras = cenario => ({ tac: tac.ok ? tac.value : 0, fgi: garantiaFgi(cenario) })
  // Pós-fixados: mesmo cronograma (dia 15, praça do contrato, SAC, periodicidade da carência) com o motor de finamePosFixado.js.
  const simularPara = (cenario, taxa) => {
    const prazoC = /^\d+$/.test(cenario.prazo.trim()) ? Number(cenario.prazo) : null
    const carenciaC = /^\d+$/.test(cenario.carencia.trim()) ? Number(cenario.carencia) : null
    const taxaBndesC = taxaBndesDoCenario(cenario, produto, porte, taxaBndes)
    const produtoC = produtoDoCenario(cenario, produto)
    const paramsC = finameSimulationParams({ valor: money.value, participacao, prazo: prazoC, carencia: carenciaC, custo: cenario.custo, custoFinanceiro: taxa, ipca: 0, taxaBndes: taxaBndesC, taxaAgente, periodicidade, dataLiberacao: hoje, feriados: holidayCtx, calendarios, dataFormalizacao: formalizacao, produto: produtoC, ...custosExtras(cenario) })
    return isFinamePos(cenario.custo)
      ? simularPos({ custo: cenario.custo, valor: paramsC.valor, participacao, prazo: prazoC, carencia: carenciaC, taxaFixa: taxa, taxaBndes: taxaBndesC, taxaAgente, trajetoria: trajetoriaDe(cenario.custo), cambioInicial, periodicidade, composicao, tac: paramsC.tac, fgi: paramsC.fgi, iof: paramsC.iof, dataLiberacao: hoje, feriados: holidayCtx, calendarios, dataFormalizacao: formalizacao, produto: produtoC })
      : simular({ ...paramsC, custo: cenario.custo, custoFinanceiro: taxa })
  }
  // A grade chama o motor uma vez por coluna, com a mesma base da operação e o prazo, a carência e o custo da coluna.
  const calculados = calcularCenarios({
    cenarios: grade.cenarios,
    contexto: { produto, porte, periodicidade, opcoes: OPCOES_GRADE.map(option => option.id) },
    simularCenario: (cenario, indice) => {
      if (!definicaoOk) return { ok: false, error: 'Confira os campos indicados na definição.' }
      const rate = ratesPorCenario[indice][cenario.custo]
      if (rate.value === null) return { ok: false, error: rate.error || 'Informe a taxa de referência do cenário.' }
      const result = simularPara(cenario, rate.value)
      return result.ok ? { ok: true, result, cet: finameCet(result, hoje, holidayCtx, calendarios) } : { ok: false, error: result.erros?.[0] || 'Não foi possível simular este cenário.' }
    },
  })
    const escolhidoCalc = calculados[escolhidoIndice]
  const res = escolhidoCalc?.ok ? escolhidoCalc.result : null
  // TFBD acompanha o dólar: a equivalência em CDI não se aplica.
  const spread = res && res.perfil !== 'tfbd' ? spreadSobreCdi(res.taxaNominal, cdi) : null
  const financiadoTela = res ? res.liberado : !erros.valor && !erros.part ? money.value * participacao / 100 : null
  // CET estimado do fluxo projetado (Res. CMN 4.881: dias corridos/365 desde a data da liberação informada).
  const cet = escolhidoCalc?.cet ?? null
  const taxaBndesEscolhida = taxaBndesDoCenario(escolhido, produto, porte, taxaBndes)
  const cetTexto = (c, unidade = 'anual') => c ? `${pct(unidade === 'anual' ? c.anual : c.mensal, 2)} ${unidade === 'anual' ? 'a.a.' : 'a.m.'}` : 'Não mensurável'
  // Somente apresentação: reutiliza as equivalências já calculadas, sem conta nova.
  const parTaxas = (anual, mensal) => <span className="fm-rate-pair"><span>{anual}</span><span aria-hidden="true">·</span><span>{mensal}</span></span>
  const taxaResumo = resultado => parTaxas(`${pct(resultado.taxa, 2)} a.a.`, `${pct(resultado.taxaMensal)} a.m.`)
  const cetResumo = valor => valor ? parTaxas(cetTexto(valor), cetTexto(valor, 'mensal')) : 'Não mensurável'
  const cetAjuda = 'CET estimado (Resolução CMN 4.881/2020): taxa anual que iguala o valor líquido recebido na liberação (valor liberado menos TAC, ECG do FGI à vista e IOF) às parcelas do cronograma, em dias corridos/365. Usa as datas hipotéticas do fluxo (dia 15 ou próximo dia útil) e não inclui seguros nem outras tarifas: o CET do contrato, informado pelo agente, prevalece.'
  const referenceRetained = !!((emUso.some(id => ['lcd', 'tfbd'].includes(id)) && (moedas.stale || moedas.status === 'error')) || (emUso.includes('tlp') && (bndes.stale || bndes.status === 'error')) || ((emUso.includes('tfc')) && (moedas.stale || moedas.status === 'error' || moedas.data?.stale?.[tfcCodigo])) || ((emUso.includes('tfb')) && (bndes.stale || bndes.status === 'error' || bndes.data?.stale?.[keyOf(faixa, liberacao)])))


  const ajuda = (label, texto) => (texto ? <Help label={`Ajuda: ${label}`}>{texto}</Help> : null)
  const field = (key, label, control, hint, valor) => (
    <div className={`cx-field fm-field-${key}`}>
      <span className="fm-rotulo"><label htmlFor={`fm-${key}`}>{label}</label>{ajuda(label, hint)}</span>
      {control}
      {valor && <p className="cx-hint fm-custo-valor">{valor}</p>}
      <p className="cx-error" id={`fm-${key}-err`} role={erros[key] ? 'alert' : undefined}>{erros[key] ?? ''}</p>
    </div>
  )
  const seg = (id, label, hint, botoes, extra = null) => (
    <div className={`cx-field fm-field-${id}`}>
      <span className="fm-rotulo"><span className="cx-label" id={`fm-${id}-l`}>{label}</span>{ajuda(label, hint)}</span>
      {id === 'lib' ? <div className="seg" role="group" aria-labelledby={`fm-${id}-l`}>{botoes}</div> : <select id={`fm-${id}`} aria-labelledby={`fm-${id}-l`} value={botoes.findIndex(button => button.props['aria-pressed'])} onChange={event => botoes[Number(event.target.value)].props.onClick()}>{botoes.map((button, index) => <option key={button.key} value={index}>{button.props.children}</option>)}</select>}
      {extra}
    </div>
  )
  // fixar: grava o texto no padrão brasileiro ao sair do campo (só nos campos de taxa e percentual).
  const input = (key, value, onChange, { fixar, ...extra } = {}) => <input id={`fm-${key}`} inputMode="decimal" autoComplete="off" aria-invalid={!!erros[key]} aria-describedby={`fm-${key}-err`} value={value} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()}
    onBlur={fixar ? formatarAoSair(parseDecimal, fixar) : undefined} {...extra} />

  // Quadros do resultado. Os destaques do topo e a "Composição do resultado" usam esta mesma lista: mesmo rótulo, mesmo valor, mesma nota.
  const quadros = res ? [
    { id: 'taxa', rotulo: 'Taxa final', ajuda: <><p>{`Taxa final composta: (1 + custo financeiro) × (1 + taxa do BNDES) × (1 + spread da instituição) − 1. A taxa mensal é a equivalente em meses de 1/12 do ano.`}</p><p>{pct(res.taxaMensal)} a.m. · {pct(custoFinanceiro, 2)} {siglaCusto(custo)} + {pct(taxaBndesEscolhida, 2)} BNDES + {pct(taxaAgente, 2)} spread da instituição, capitalizadas</p></>, valor: <>{pct(res.taxa, 2)} a.a.</>, nota: <>{pct(res.taxaMensal)} a.m.</> },
    { id: 'cet', rotulo: 'CET estimado', ajuda: cetAjuda, valor: cetTexto(cet), nota: cet ? <>{cetTexto(cet, 'mensal')} · líquido {brl(cet.liquido)}</> : 'fluxo sem solução' },
    res.indice && { id: 'indice', rotulo: `${res.indice.rotulo} projetado`, ajuda: `Hipótese usada na projeção: ${res.indice.trajetoria.map(item => `${item.ano} ${res.perfil === 'tfbd' ? `R$ ${nf(item.valor, 2)}` : pct(item.valor, 2)}`).join(' · ')}${res.perfil === 'tfbd' ? `; parte do dólar de R$ ${nf(res.indice.cambioInicial, 4)} na liberação` : ''}. Juros em ${res.baseJuros}.`, valor: res.perfil === 'tfbd' ? `${res.indice.primeiroAno >= 0 ? '+' : '−'}${pct(Math.abs(res.indice.primeiroAno), 2)} em 12 meses` : `${pct(res.indice.primeiroAno, 2)} a.a.`, nota: res.perfil === 'tfbd' ? 'variação do dólar projetada' : `Focus ${res.indice.trajetoria[0]?.ano ?? ''}` },
    res.cetFixo !== undefined && { id: 'cetfixo', rotulo: 'CET · parte fixa', ajuda: `Res. CMN 4.881/2020, art. 5º: o CET do contrato não inclui o índice (${res.indice?.rotulo ?? 'índice'}), só a parte fixa. Mesmo cronograma, com o índice zerado.`, valor: cetTexto(res.cetFixo), nota: `sem ${res.indice?.rotulo ?? 'índice'}` },
    res.correcao !== 0 && Number.isFinite(res.correcao) && { id: 'correcao', rotulo: 'Correção do saldo', ajuda: res.perfil === 'lcd' ? 'Selic capitalizada no saldo devedor ao longo da operação, devolvida nas amortizações.' : 'Variação do dólar aplicada ao saldo em reais, devolvida nas amortizações. Negativa quando o dólar projetado cai.', valor: brl(res.correcao), nota: res.perfil === 'lcd' ? 'Selic no saldo' : 'variação cambial' },
    { id: 'financiado', rotulo: 'Valor financiado', ajuda: 'Valor dos materiais × participação do BNDES; o restante é recursos próprios do cliente.', valor: brl(res.liberado), nota: <>{res.recursosProprios > 0 ? `${brl(res.recursosProprios)} de recursos próprios` : '100% dos itens financiáveis'}</> },
    { id: 'carencia', rotulo: 'Juros na carência', ajuda: 'Juros do período de carência, pagos na periodicidade escolhida (dentro do período, capitalizados mês a mês); sem amortização nesse período.', valor: brl(res.jurosCarencia), nota: <>{carencia} {carencia === 1 ? 'mês' : 'meses'} · {PERIODICIDADES.find((p) => p.id === periodicidade).label.toLowerCase()}</> },
    { id: 'parcelas', rotulo: 'Parcelas', ajuda: 'Primeira parcela após a carência (juros + amortização). No SAC as parcelas caem; cada parcela tem os juros dos dias corridos desde o vencimento anterior.', valor: brl(res.primeiraParcela), nota: <>{res.parcelasAmortizacao}x mensais{` · última ${brl(res.ultimaParcela)}`}</> },
    { id: 'spread', rotulo: 'Spread da instituição', ajuda: <><p>{'Remuneração do banco (a "taxa do agente financeiro" do BNDES). Em R$: juros com a taxa completa menos juros com custo financeiro + taxa do BNDES, no mesmo cronograma; a parte do BNDES é juros com custo + BNDES menos juros só com o custo, e o custo financeiro é o restante. Em pontos: quanto o spread acrescenta à taxa final, que na composição capitalizada é o spread multiplicado por (1 + custo) × (1 + BNDES).'}</p><p>{brl(res.atribuicao.agente)} dos juros ({pct(res.juros > 0 ? (res.atribuicao.agente / res.juros) * 100 : 0, 1)}) · +{nf(res.spreadAgentePp, 2)} p.p. sobre custo + BNDES · BNDES {brl(res.atribuicao.bndes)} · custo financeiro {brl(res.atribuicao.custoFinanceiro)}</p></>, valor: <>{pct(taxaAgente, 2)} a.a.</>, nota: <>+{nf(res.spreadAgentePp, 2)} p.p. na taxa final</> },
    { id: 'juros', rotulo: 'Juros totais', ajuda: 'Soma dos juros da carência e das parcelas desta projeção.', valor: brl(res.juros), nota: <>{pct((res.juros / res.financiado) * 100, 1)} do saldo financiado</> },
    { id: 'iof', rotulo: 'IOF', ajuda: giro ? 'IOF de crédito PJ geral: 0,38% uma vez mais 0,0082% ao dia sobre o principal de cada amortização, teto de 365 dias, cobrado na liberação (sai do líquido do CET e entra no total). Não vale a alíquota zero de recursos FINAME nesta linha.' : 'Alíquota zero condicionada à confirmação de recursos FINAME elegíveis (Decreto 6.306/2007, art. 8º, IX).', valor: brl(res.iof), nota: res.iof > 0 ? `${brl(res.iofFixo)} adicional + ${brl(res.iofDiario)} diário` : 'Alíquota zero' },
    { id: 'tac', rotulo: 'TAC', ajuda: 'Tarifa de contratação paga à vista na liberação, pelo valor informado. Não entra no cronograma de juros.', valor: brl(res.tac), nota: res.tac > 0 ? 'paga à vista' : 'sem TAC' },
    res.fgi && { id: 'fgi', rotulo: 'FGI · ECG', ajuda: <><p>{`Encargo por Concessão de Garantia do FGI Tradicional: %G × K × VL × P, com %G = ${nf(res.fgi.percentual, 0)}%, K = ${nf(res.fgi.k, 2)}% por período de 30 dias, VL = ${brl(res.liberado)} e P = ${res.fgi.periodos} períodos de 30 dias até o último vencimento.`}</p><p>Pago à vista na liberação (item 2.1.3 do Anexo V), sem financiar o encargo. O cliente só paga se o agente repassar o custo. Garantia não é seguro de crédito.</p><p>{`Por que parece alto: o ECG é cobrado de uma vez, na liberação, pelo prazo inteiro da operação. Nesta simulação ele equivale a ${pct((res.fgi.ecg / res.liberado) * 100, 2)} do valor liberado. Com 80% de garantia, fica perto de 5% do valor liberado em quase qualquer prazo acima de 24 meses, porque o fator K cai quando o prazo aumenta.`}</p><p>Exemplos pela mesma fórmula (à vista):</p><ul>{ECG_EXEMPLOS.map(([v, g, n]) => { const a = ecgFgi({ valor: v, percentual: g, prazo: n, incorporar: false }); return <li key={`${v}-${g}-${n}`}>{`${brl(v)}, ${n} meses, ${g}% garantido: ${brl(a.ecg)} (${pct((a.ecg / v) * 100, 2)})`}</li> })}</ul><p>Os exemplos contam o prazo em períodos de 30 dias a partir do número de meses; na simulação, o P usa as datas, e o valor muda com o dia da liberação. Só FGI Tradicional: o FGI PEAC e a tabela comercial de cada banco têm regras próprias. A tabela de custo mensal do site do BNDES é ilustrativa e pode não coincidir com esta conta.</p></>, valor: brl(res.fgi.ecg), nota: <>{nf(res.fgi.percentual, 0)}% garantido · à vista</> },
    { id: 'total', rotulo: 'Pagamento final', ajuda: 'Valor financiado + juros totais + IOF + TAC + ECG do FGI (quando marcado): tudo o que o cliente paga nesta projeção, sem outras tarifas ou seguros. Em LCD e TFBD inclui também a correção do saldo pela Selic ou pelo dólar.', valor: brl(res.total), nota: null },
  ].filter(Boolean) : []
  const referenciaTipos = [...new Set(grade.cenarios.map(c => CUSTOS_FIXOS.has(c.custo) ? 'pre' : 'pos'))]
  const emailAlternatives = calculados.filter(item => item.ok).map(item => {
    const cenario = grade.cenarios[item.numero - 1]
    return { ...item.result, numero: item.numero, valor: item.result.financiado, valorMateriais: money.value, participacao,
      custo: cenario.custo, custoFinanceiro: ratesPorCenario[item.numero - 1][cenario.custo]?.value,
      taxaBndes: taxaBndesDoCenario(cenario, produto, porte, taxaBndes), taxaAgente,
      prazo: Number(cenario.prazo), carencia: Number(cenario.carencia),
      periodicidade: PERIODICIDADES.find(p => p.id === periodicidade)?.label, amortizacao: sistema,
      formalizacao: dmy(formalizacaoText || liberacaoText), liberacao: dmy(liberacaoText), cet: item.cet?.anual, liquido: item.cet?.liquido }
  })
  // Tabelas de opções ocupam só o necessário (largura em FinameComparisonLayout.css); a grade usa uma coluna por cenário.
  const fitStyle = { '--fm-opcoes': 1 }
  const parcelDates = res ? [...new Set(res.parcelas.map(row => row.vencimento))].filter(Boolean).sort() : []
  // Erros da grade aparecem por coluna, junto ao campo (erroCampoGrade).
  const copiarTabela = async () => {
    try {
      await navigator.clipboard.writeText(finameGradeTexto(emailAlternatives, escolhidoIndice))
      setCopiaTabela('ok')
    } catch {
      setCopiaTabela('falhou')
    }
  }
  // Sem selo "Menor CET" nem coluna verde (14/12/2026, como no Capital de Giro): o CET menor costuma ser
  // o prazo maior, que custa mais no total. Total e CET ficam visíveis, sem destaque que induza a escolha.
  const classeColuna = i => i === escolhidoIndice ? 'is-detalhes' : undefined // marcador neutro: identifica a coluna em Detalhes, sem cor de vencedor
  // Hover/foco de coluna sem teto (Impeccable 15/12): marca a coluna sob o mouse ou com
  // foco de teclado (:focus-within equivalente), para qualquer número de cenários — sem
  // enumerar nth-child até 30 no CSS.
  const destacarColuna = event => {
    const celula = event.target.closest?.('th, td')
    const tabela = event.currentTarget.querySelector('table')
    if (!celula || !tabela || celula.cellIndex === 0) return
    tabela.querySelectorAll('.is-coluna-ativa').forEach(el => el.classList.remove('is-coluna-ativa'))
    tabela.querySelectorAll('tr').forEach(linha => linha.cells[celula.cellIndex]?.classList.add('is-coluna-ativa'))
  }
  const limparColuna = event => {
    // relatedTarget pode ser window ao sair para a interface do navegador (Chrome novo):
    // Node.contains(window) lança TypeError e derruba o smoke; não-Node conta como fora.
    if ((typeof Node === 'undefined' || event.relatedTarget instanceof Node) && event.currentTarget.contains(event.relatedTarget)) return
    event.currentTarget.querySelectorAll('.is-coluna-ativa').forEach(el => el.classList.remove('is-coluna-ativa'))
  }
  // Erro junto ao campo (Impeccable 15/12): prazo, carência e taxa apontam para o erro da
  // própria coluna; a taxa só fica inválida quando o erro é dela, não por qualquer erro da coluna.
  const erroCampoGrade = (i, campo) => {
    const item = calculados[i]
    if (!item || item.ok) return {}
    const msg = item.error || ''
    const doCampo = campo === 'prazo' ? /^Prazo|^A carência precisa ser menor/.test(msg)
      : campo === 'carencia' ? /^Carência|^A carência precisa ser menor/.test(msg)
      : campo === 'taxa' ? /taxa/i.test(msg) && definicaoOk : false
    return doCampo ? { 'aria-invalid': true, 'aria-describedby': `fm-cen-erro-${i}` } : {}
  }
  // Célula do custo financeiro: o custo e a taxa de referência da coluna (cotação do painel ou digitada).
  const celulaCusto = (cenario, i) => {
    const quotesC = quotesPorCenario[i]
    const rateC = ratesPorCenario[i][cenario.custo]
    const quote = quotesC[cenario.custo]
    const fixarTaxa = isFinamePos(cenario.custo) ? parseSignedDecimal : parseDecimal
    return <>
      <select aria-label={`Custo financeiro do cenário ${i + 1}`} value={cenario.custo}
        onChange={event => mudaCenario(i, { custo: event.target.value })}>
        {OPCOES_GRADE.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
      <div className="fm-cen-taxa">
        <input inputMode="decimal" autoComplete="off" aria-label={`Taxa de referência do cenário ${i + 1} em % a.a.`}
          {...erroCampoGrade(i, 'taxa')}
          value={cenario.taxaManual ?? (quote ? String(quote.valor).replace('.', ',') : '')}
          onChange={event => mudaCenario(i, { taxaManual: event.target.value })}
          onFocus={event => event.target.select()}
          onBlur={formatarAoSair(fixarTaxa, texto => mudaCenario(i, { taxaManual: texto }))} />
        <span className={`fm-chip ${rateC.manual ? 'fm-chip-manual' : quote ? 'fm-chip-painel' : 'fm-chip-falta'}`}>{rateC.manual ? <>Taxa manual{quote && <button type="button" className="fm-rate-reset" onClick={() => mudaCenario(i, { taxaManual: null })}>Usar cotação<span className="sr-only"> {siglaCusto(cenario.custo)}</span></button>}</> : quote ? (quote.origem === 'programa' ? 'Regra do programa' : `Painel · ${dmy(quote.data)}`) : 'Sem cotação'}</span>
      </div>
      {SEM_COTACAO.has(cenario.custo) && !rateC.manual && <p className="cx-hint">Informe a taxa da proposta do agente: o painel ainda não coleta a Pré FAT.</p>}
      {cenario.custo === 'tfc' && veiculos && <div className="fm-serie-tfc"><label htmlFor={`fm-serie-tfc-${i}`}>Série da TFC</label><select id={`fm-serie-tfc-${i}`} value={cenario.serieTfc} onChange={event => mudaCenario(i, { serieTfc: event.target.value })}>
        <option value="geral">Geral · C01 a C04, pelo porte e prazo (padrão)</option>
        {Object.entries(TFC_SERIES_ONIBUS).map(([codigo, nome]) => <option key={codigo} value={codigo} disabled={!(Number(cenario.prazo) > 60)}>Ônibus · {codigo} ({nome})</option>)}
      </select>{ajuda('Série da TFC', 'A série geral (C01 a C04) é o padrão desta linha. As séries de ônibus C25 e C26 são publicadas pelo BNDES nas Moedas Contratuais só para 120 meses, por isso valem com prazo acima de 60 meses. Não há fonte oficial que ligue a série ao produto Finame BK, e a sigla delas não traz o prazo de liberação (as gerais são de até 90 dias): confirme com o agente qual vale na operação.')}</div>}
      {cenario.custo === 'cf' && <div className="fm-serie-tfc"><label htmlFor={`fm-setor-cf-${i}`}>Setor</label><select id={`fm-setor-cf-${i}`} value={cenario.setor} onChange={event => mudaCenario(i, { setor: event.target.value })}>
        <option value="demais">Demais setores · {pct(REGRAS_SOBERANO.custoFixo.demais)} a.a.</option>
        <option value="ait">Minerais críticos (AIT) · {pct(REGRAS_SOBERANO.custoFixo.ait)} a.a.</option>
      </select>{ajuda('Setor', 'O custo fixo do Brasil Soberano é de 8% a.a. para a maioria dos setores e de 3% a.a. para empresas de minerais críticos (AIT), segundo as Perguntas e Respostas do programa, lidas em 26/11/2026. O agente confere o enquadramento.')}</div>}
    </>
  }
  // Imagem para o WhatsApp: os mesmos textos do quadro executivo (só cotação única; o comparativo segue no e-mail).
  const imagemDados = res ? {
    titulo: `Cotação ${giro ? 'BNDES Giro' : `BNDES ${produto === 'materiais' ? 'Finame' : REGRAS.nome}`} · ${isCenarioSoberano(escolhido) ? 'Brasil Soberano' : siglaCusto(custo)}`,
    subtitulo: `Simulação de ${new Date().toLocaleDateString('pt-BR')} · CET estimado · valores em R$`,
    cet: { rotulo: res.indice ? 'Custo com índice projetado' : 'CET estimado', anual: cetTexto(cet), mensal: cet ? cetTexto(cet, 'mensal') : null },
    total: brl(res.total),
    fatos: [['Taxa final', `${pct(res.taxa, 2)} a.a. · ${pct(res.taxaMensal)} a.m.`],
      res.indice && [`${res.indice.rotulo} projetado`, quadros.find(item => item.id === 'indice')?.valor],
      res.cetFixo !== undefined && ['CET · parte fixa', cetTexto(res.cetFixo)]].filter(Boolean),
    equivalencia: spread != null ? { valor: `CDI + ${pct(spread, 2)} a.a.`, nota: cdi != null ? `CDI de ${pct(cdi, 2)} a.a. em ${new Date(macro.data.cdi.at(-1)[0]).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}` : null } : null,
    parcelas: [['Primeira parcela após carência', brl(res.primeiraParcela)], ['Última parcela', brl(res.ultimaParcela)]],
    despesas: [['Juros totais', res.juros], res.correcao !== 0 && Number.isFinite(res.correcao) && ['Correção do saldo', res.correcao],
      ['TAC à vista', res.tac], ['IOF', res.iof], res.fgi && ['ECG à vista', res.fgi.ecg]].filter(Boolean).map(([rotulo, valor]) => [rotulo, brl(valor), notaDoCusto(valor, res)]),
    referencia: { nome: siglaCusto(custo), serie: quotes[custo]?.codigo ? `Série ${quotes[custo].codigo}` : null, taxa: `${pct(custoFinanceiro)} a.a.`,
      nota: `${rates[custo].manual ? 'Taxa manual' : 'Painel BNDES'}${quotes[custo]?.data ? ` · referência do painel em ${dmy(quotes[custo].data)}` : ''}` },
    condicoes: [['Valor financiado', brl(res.liberado)], ['Prazo total', `${prazo} meses`], ['Carência', `${carencia} meses`],
      ['Amortização', sistema.toUpperCase()], ['Parcelas com amortização', String(res.parcelasAmortizacao)],
      ['Porte e região', PORTES.find(item => item.id === porte).label], ['Formalização', dmy(formalizacaoText || liberacaoText)], ['Liberação', dmy(liberacaoText)]],
    rodape: 'Simulação indicativa, sujeita à análise e aprovação. CET estimado; o CET e a proposta da instituição financeira prevalecem.',
  } : null
  const taxasHistoricas = {
    tfc: [`TFC · ${tfcCodigo}`, tfcPts], tfb: [`TFB · ${keyOf(faixa, liberacao)}`, tfbPts],
    tlp: ['TLP · parte fixa J (777)', tlpPts], lcd: ['LCD · sobretaxa (LD1)', ld1Pts], tfbd: [`TFBD · taxa fixa (${tdCodigo})`, tdPts],
  }
  const historyItems = emUso.filter(id => taxasHistoricas[id]).map(id => {
    const [name, points] = taxasHistoricas[id]
    return bndesSerie(id, name, points)
  })
  const seriesIndices = historicoIndexadores(emUso, { ipca: ipca.data, selic: macro.data?.selic, dolar: dolarPts })
  const historyRates = [...historyItems, ...seriesIndices.filter(serie => serie.unit === '% a.a.')]
  const historyCurrency = seriesIndices.filter(serie => serie.unit === 'R$')
  const diNoPrazo = bndesDiNoPrazo(curvas.data?.br, prazo)
  // Um gráfico só, com o DI x pré no prazo (última curva da B3) e o indexador da operação, em % a.a. (pedido de 25/11/2026).
  const historyChart = [serieDiPre(res ? diNoPrazo : null, prazo), ...historyRates]
  const historicoPdf = historyItems.length ? historicoParaPdf(historyChart, viewRange(historyChart.map(item => item.list), 12, null)) : null
  // Vencimento de cada linha do fluxo: o que a conta devolve ou, sem ele, o dia 15 do mês (ou o próximo dia útil).
  const venceEm = p => p.vencimento ? dmy(p.vencimento) : data(vencimentoDia15(hoje, p.mes, holidayCtx, calendarios, formalizacao))
  const quadro = (q) => <div className="fm-kpi" key={q.id}><span className="fm-rotulo">{q.rotulo}{ajuda(q.rotulo, q.ajuda)}</span><b>{q.valor}</b>{q.nota && <small>{q.nota}</small>}</div>
  const detalhamento = <details className="fm-details"><summary>Detalhamento · {siglaCusto(custo)}</summary><div className="fm-grade">{quadros.map(quadro)}</div></details>

  const regrasAjuda = (
    <>
        <p>Regras do produto conferidas em {dmy(REGRAS.conferidoEm)}. Base de regras: {dmy(REGRAS.conferidoEm)} · Custos: painel BNDES · Fontes em Configurações &gt; Base de dados.</p>
        <ul>
          <li><b>O que financia:</b> {REGRAS.itens}.{REGRAS.foraDoProduto ? ` Fora: ${REGRAS.foraDoProduto}.` : ''} Nacionalização: {REGRAS.nacionalizacao}.</li>
          <li><b>Quem pede:</b> {texto?.quemPede ?? <>empresas de qualquer porte sediadas no país, empresário individual, MEI, produtor rural pessoa física, administração pública, cooperativas, fundações e associações; operação indireta, por agente financeiro credenciado.</>}</li>
          {texto ? <li><b>Limites:</b> {texto.limites}</li> : veiculos
            ? <li><b>Limites:</b> até {REGRAS.participacaoMaxPct}% dos itens. A página do produto (lida em 26/11/2026) não traz teto por operação nem por cliente; confirme com o agente.</li>
            : <li><b>Limites:</b> até {REGRAS.participacaoMaxPct}% dos itens; {brl(REGRAS.tetoCliente12m)} por cliente a cada 12 meses (da homologação); reembolso de notas emitidas até {REGRAS.reembolsoMeses} meses antes do protocolo. Teto de {brl(REGRAS.tetoOperacao)} por operação, pela Circular BNDES 14/2022 (item 6.2.2, com a redação da Circular 64/2023); a página do produto não repete esse teto. Acima dele, a calculadora só avisa; confirme com o agente.</li>}
          {REGRAS.notaReembolso && <li><b>Nota fiscal no reembolso:</b> {REGRAS.notaReembolso}.</li>}
          <li><b>Prazo:</b> {texto?.prazo ?? <>até {REGRAS.prazoMaxMeses} meses, com até {REGRAS.carenciaMaxMeses} de carência ({REGRAS.carenciaMaxTfbMeses} com TFB, TFC ou TFC MPME). Juros exigíveis na carência; depois, SAC mensal com juros junto do principal.</>}</li>
          {REGRAS.protocolo && <li><b>Protocolo:</b> {REGRAS.protocolo}</li>}
          {texto ? <li><b>Taxa:</b> {texto.taxa}</li> : veiculos
            ? <li><b>Taxa:</b> custo financeiro + taxa do BNDES ({pct(REGRAS.taxaBndes['mpme-nne'])} MPME N/NE; {pct(REGRAS.taxaBndes.mpme)} MPME nas demais regiões e grandes) + spread da instituição financeira, negociado. Para ônibus e caminhões o BNDES aceita TFB, TFBD, TLP, Taxa LCD, Taxa Fixa Composta ou Taxa Fixa Composta MPME (Selic suspensa pela {REGRAS.selicSuspensa}); esta linha oferece os custos vinculados na sugestão de 23/11/2026 (TFB, TFC, TFC MPME pelo porte, TLP e Taxa LCD), sem a TFBD, que não é operado nesta instituição. TFC e TFB com a taxa do painel (séries gerais C01 a C04 da TFC); TLP e Taxa LCD com a taxa do painel mais o índice projetado pelo Focus (editável). Página do produto BNDES Finame BK Aquisição e Comercialização, lida em 26/11/2026.</li>
            : <li><b>Taxa:</b> custo financeiro (TFB, TFBD, TLP, Taxa LCD, Taxa Fixa Composta ou Taxa Fixa Composta MPME; Selic suspensa pela {REGRAS.selicSuspensa}) + taxa do BNDES ({pct(REGRAS.taxaBndes['mpme-nne'])} MPME N/NE; {pct(REGRAS.taxaBndes.mpme)} MPME nas demais regiões e grandes) + spread da instituição financeira (a "taxa do agente financeiro" do BNDES), negociado. Todos usam este cronograma: TFC e TFB com a taxa do painel; TLP, Taxa LCD e TFBD com a taxa do painel mais o índice projetado pelo Focus (editável). As telas próprias de TLP exigível e Selic + LCD continuam disponíveis para cronogramas informados à mão.</li>}
          <li><b>IOF:</b> {giro ? 'PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias), cobrado na liberação; sem a alíquota zero de recursos FINAME nesta linha. Alíquota zero só com enquadramento próprio confirmado pela instituição, fora desta simulação.' : 'Premissa de recursos FINAME elegíveis e alíquota zero (art. 8º, IX); confirmar o enquadramento na contratação.'}</li>
          <li><b>Garantias:</b> livre negociação entre o agente e o cliente, observadas as normas do Banco Central; admitida a garantia do FGI (Tradicional ou PEAC) ou do FG BNDES-SEBRAE. Seguro conforme a política do agente.</li>
          <li><b>Conta:</b> taxa composta das três parcelas (capitalizada, padrão do BNDES: o exemplo oficial da página "Taxa de juros" é 1,07 × 1,015 × 1,03 − 1 = 11,86%); juros de cada período por dias corridos entre vencimentos reais (dia 15 ou próximo dia útil, feriados nacionais), em juros compostos sobre os dias do ano civil (365 ou 366); a taxa mensal exibida é só a equivalente de 1/12 do ano. O contrato do agente prevalece: diferenças de dias podem alterar os juros totais mesmo que a soma anual de dias úteis coincida, pois o saldo muda; juros da carência capitalizados dentro do período e pagos no fim dele; a parte dos juros que remunera cada um é apurada em camadas, no mesmo cronograma: custo financeiro = juros só com o custo; BNDES = juros com custo + BNDES menos juros só com o custo; spread da instituição = juros com a taxa completa menos juros com custo + BNDES; SAC mensal apenas em TFC/TFB nesta tela. TLP exigível tem perfil próprio, sem capitalizar IPCA positivo no principal. {giro ? 'Nesta linha o IOF PJ geral é cobrado na liberação e sai do líquido do CET.' : 'Esta tela presume recursos FINAME elegíveis e IOF zero; confirme o enquadramento na contratação.'}</li>
          <li>O que ainda depende de conferência com o agente: {giro ? 'limite, porte elegível, taxa do BNDES vigente e periodicidade padrão dos juros na carência' : 'valor mínimo, periodicidade padrão dos juros na carência e a origem elegível dos recursos FINAME para o IOF zero'}. A conta aqui é estimativa; a proposta do agente prevalece.</li>
        </ul>
        <p className="fm-fontes-titulo">{GLOSSARY.fgi.t}</p>
        <ul>
          <li><b>O que é:</b> {GLOSSARY.fgi.a}</li>
          <li><b>Exemplo:</b> {GLOSSARY.fgi.b}</li>
          <li><b>Na prática:</b> {GLOSSARY.fgi.c}</li>
          <li><b>Para dominar:</b> {GLOSSARY.fgi.d}</li>
        </ul>
        <p className="fm-fontes-titulo">Base legal e onde cada regra foi conferida</p>
        <ul>{FONTES.map((f) => <li key={f.regra}><b>{f.regra}.</b> <a href={f.url} target="_blank" rel="noopener noreferrer">{f.fonte}</a>.</li>)}</ul>
    </>
  )

  return (
    <section className="cx cx-finame" aria-labelledby="calc-h">
      <h2 id="calc-h" className="cx-title"><span className="cx-icon" aria-hidden="true"><FinameIcon /></span>BNDES {REGRAS.nome}</h2>

      <div className="fm-workspace fm-quote-layout">
      <article className="desk-panel cx-panel fm-input-panel">
        <header className="fm-rules"><h3 className="cx-heading sr-only">Dados da operação</h3>{ajuda('Regras do produto e fontes', regrasAjuda)}</header>
        <div className="cx-form">
          <section className="fm-group fm-operation" aria-labelledby="fm-operation-h"><h3 id="fm-operation-h">{step(1, 'Demanda do cliente')}</h3><div className="fm-group-fields">
          {profileControl && <div className="fm-field-linha">{profileControl}</div>}
          {field('valor', texto?.valor ?? (veiculos ? 'Valor dos veículos' : 'Valor dos materiais'), <MoneyInput id="fm-valor" aria-invalid={!!erros.valor} aria-describedby="fm-valor-err" value={valorText} onChange={setValorText} />, texto?.dicaValor ?? (veiculos ? 'Ônibus, caminhões, chassis, carrocerias, reboques e semirreboques nacionais, credenciados no CFI do BNDES.' : 'Bens industrializados nacionais, enquadrados na lista NCM e nos critérios CST/CSOSN do Finame Materiais; não se trata do credenciamento CFI do Finame tradicional. Notas de até 12 meses antes do protocolo.'))}
          {field('part', 'BNDES financia (%)', input('part', partText, setPartText, { fixar: setPartText }), 'Até 100% dos itens financiáveis.')}
          <p className="fm-financed"><span>Valor financiado</span><b>{financiadoTela === null ? '—' : brl(financiadoTela)}</b></p>
          {field('data-lib', 'Data da liberação', input('data-lib', liberacaoText, setLiberacaoText, { type: 'date', inputMode: undefined, min: '2000-01-01', max: '2100-12-31' }), 'Data em que o dinheiro é liberado. Essa data inicia a contagem dos juros e do CET. O calendário das parcelas é definido pela data de formalização.')}
          {field('data-form', 'Data da formalização', input('data-form', formalizacaoText, setFormalizacaoText, { type: 'date', inputMode: undefined, min: '2000-01-01', max: '2100-12-31' }), 'Use a data da assinatura do contrato. Se deixar em branco, a simulação assume a mesma data da liberação. A data-base é o dia 15 seguinte à formalização; não há pagamento na data-base.')}
          {field('praca', 'Praça do contrato (feriados)', <PracaContratoBusca id="fm-praca" value={praca} onChange={setPraca} />, `${PRACA_AJUDA} ${PRACA_RESSALVA}`)}
          {seg('porte' , 'Porte e região', texto?.porte ?? '0,95% a.a. para MPMEs no Norte e Nordeste; 1,25% a.a. para MPMEs nas demais regiões e para grandes empresas (página do produto em 04/11/2026; a mudança de 1,15% para 1,25% em 22/01/2026 é informada pela Abimaq). O porte também escolhe a série da TFC. Editável.',
            PORTES.map((p) => <button key={p.id} type="button" aria-pressed={porte === p.id} onClick={() => { setPorte(p.id); const removidas = grade.cenarios.map((c, i) => !SEM_COTACAO.has(c.custo) && c.taxaManual != null ? { indice: i, taxaManual: c.taxaManual } : null).filter(Boolean); if (removidas.length) setTaxaManualRemovida({ lista: removidas }); guardaGrade({ ...grade, cenarios: grade.cenarios.map(c => SEM_COTACAO.has(c.custo) ? c : { ...c, taxaManual: null }) }); setBndesText(String(REGRAS.taxaBndes[p.id]).replace('.', ',')) }}>{p.label}</button>))}
          {seg('per', 'Juros na carência', 'Juros exigíveis durante a carência, pagos em vencimentos contados retroativamente desde o fim da carência (Anexo I, item 5.3). Exemplo: 5 meses com periodicidade trimestral paga nos meses 2 e 5. Dentro de cada período, capitalizados mês a mês.',
            PERIODICIDADES.filter(p => !REGRAS.periodicidadesCarencia || REGRAS.periodicidadesCarencia.includes(p.id)).map((p) => <button key={p.id} type="button" aria-pressed={periodicidade === p.id} onClick={() => setPeriodicidade(p.id)}>{p.label}</button>))}
          </div></section>
          <section className="fm-group fm-costs fm-costs-grade" aria-labelledby="fm-costs-h"><h3 id="fm-costs-h">{step(2, 'Encargos')}</h3><div className="fm-group-fields">
          {emUso.filter((id, k, all) => isFinamePos(id) && all.indexOf(id) === k).map(id => <div className="cx-field fm-projecao" key={`proj-${id}`}>
            <span className="fm-rotulo"><span className="cx-label" id={`fm-proj-${id}-l`}>{id === 'tfbd' ? 'Dólar projetado (fim de ano)' : `${INDICE_POS[id].rotulo} projetado`} · {siglaCusto(id)}</span>{ajuda(`Projeção ${INDICE_POS[id].rotulo}`, <><p>{id === 'tfbd' ? 'Dólar de fim de cada ano, em R$ por US$: mediana do Focus (Banco Central). A trajetória parte do dólar do dia (moeda 604 do BNDES) e passa por esses valores; depois do último ano, fica constante.' : id === 'lcd' ? 'Selic média de cada ano, em % a.a.: no ano da liberação, a Selic atual; nos seguintes, a média entre a Selic de fim do ano anterior e a de fim do ano (mediana do Focus), porque o BNDES capitaliza a média diária. Depois do último ano, vale o último valor.' : `${INDICE_POS[id].rotulo} de cada ano, em % a.a.: mediana do Focus (Banco Central). Depois do último ano, vale o último valor.`}</p><p>É hipótese de projeção: edite para testar outro cenário. Não altera o Focus do painel. O CET da parte fixa tira o índice, como pede a Res. CMN 4.881/2020 (art. 5º).</p>{macro.data?.focus?.date && <p>Focus de {dmy(macro.data.focus.date)}.</p>}</>)}</span>
            <div className="fm-proj-anos" role="group" aria-labelledby={`fm-proj-${id}-l`}>
              {id === 'tfbd' && <label className="fm-proj-ano"><span>Hoje</span><input inputMode="decimal" autoComplete="off" aria-label="Dólar do dia da liberação (R$ por US$)" value={cambioManual ?? (dolarPainel ? String(dolarPainel.valor).replace('.', ',') : '')} onChange={event => setCambioManual(event.target.value)} onBlur={cambioManual == null ? undefined : formatarAoSair(parseDecimal, setCambioManual)} /></label>}
              {projecoes[id].map(item => <label key={item.ano} className={`fm-proj-ano${item.manual ? ' fm-proj-manual' : ''}`}><span>{item.ano}</span><input inputMode="decimal" autoComplete="off" aria-label={`${INDICE_POS[id].rotulo} ${item.ano}${id === 'tfbd' ? ' (R$ por US$)' : ' (% a.a.)'}`} value={item.texto} onChange={event => setTrajetoriaManual(previous => ({ ...previous, [id]: { ...previous[id], [item.ano]: event.target.value } }))}
                onBlur={item.manual ? formatarAoSair(parseSignedDecimal, texto => setTrajetoriaManual(previous => ({ ...previous, [id]: { ...previous[id], [item.ano]: texto } }))) : undefined} /></label>)}
            </div>
            {(trajetoriaManual[id] && Object.keys(trajetoriaManual[id]).length > 0 || (id === 'tfbd' && cambioManual != null)) && <button type="button" className="fm-rate-reset" onClick={() => { setTrajetoriaManual(previous => ({ ...previous, [id]: {} })); if (id === 'tfbd') setCambioManual(null) }}>Usar Focus</button>}
            <p className="cx-hint">{projecoes[id].length ? `Focus ${macro.data?.focus?.date ? `de ${dmy(macro.data.focus.date)}` : ''} · ${id === 'tfbd' ? 'R$ por US$' : '% a.a.'}${id === 'tfbd' ? ' · não operado nesta instituição' : ''}` : 'Focus indisponível agora.'}</p>
          </div>)}
          {/* As telas próprias continuam disponíveis para cronogramas informados à mão (combinado de 19/11/2026). */}
          {emUso.filter(id => ['tlp', 'lcd'].includes(id)).map(id => { const opt = finameFundingOption(id); return <p key={id} className="cx-hint fm-projecao-propria">Cronograma do contrato em mãos? <a className="cx-action" href={`#calculadora/${opt.calculatorId}`} onClick={event => { if (onFundingView) { event.preventDefault(); onFundingView(opt.calculatorId) } }}>{id === 'lcd' ? 'Abrir projeção Selic + LCD' : 'Abrir projeção TLP exigível'}</a> (não transfere as condições do Finame).</p> })}
          {field('bndes', 'Taxa BNDES', <div className="cx-rate">{input('bndes', bndesText, setBndesText, { 'aria-label': 'Taxa do BNDES (% a.a.)', fixar: setBndesText })}<span className="fm-unidade">% a.a.</span></div>, 'Taxa do BNDES conforme porte e região; editável para refletir a proposta da instituição.')}
          {field('agente', 'Spread do agente', <div className="cx-rate">{input('agente', agenteText, setAgenteText, { fixar: setAgenteText })}<span className="fm-unidade">% a.a.</span></div>, `É a "taxa do agente financeiro" na nomenclatura do BNDES: a remuneração do banco, negociada com o cliente conforme risco, garantias e relacionamento${texto?.agente ?? '; não há teto público'}. Compõe a taxa final junto com o custo financeiro e a taxa do BNDES.`)}
          {field('tac', 'TAC (R$)', <MoneyInput id="fm-tac" aria-invalid={!!erros.tac} aria-describedby="fm-tac-err" value={tacText} onChange={setTacText} />, 'Tarifa de abertura de crédito cobrada pelo agente financeiro na contratação. Pré-preenchida com R$ 2.600,00 e editável; use zero se não houver. É somada ao custo total como despesa à vista, na liberação, e não entra no cronograma de juros. Confirme o valor na proposta do agente.')}
          <div className="fm-fgi">
            <label htmlFor="fm-fgi"><input id="fm-fgi" type="checkbox" role="switch" checked={fgiOn} onChange={e => setFgiOn(e.target.checked)} />FGI Tradicional</label>
            {fgiOn && field('fgipct', '% garantido', <select id="fm-fgipct" aria-invalid={!!erros.fgi} aria-describedby="fm-fgipct-err" value={fgiText} onChange={event => setFgiText(event.target.value)}>{Array.from({ length: (FGI.percentualMax - FGI.percentualMin) / FGI.percentualMultiplo + 1 }, (_, k) => String(FGI.percentualMin + k * FGI.percentualMultiplo)).map(v => <option key={v} value={v}>{v}%</option>)}</select>,
              <><p>{`De ${FGI.percentualMin} a ${FGI.percentualMax}% do financiamento, em múltiplos de ${FGI.percentualMultiplo} (art. 15 do Regulamento do FGI Tradicional). O agente define o percentual dentro do regulamento.`}</p><p>O FGI cobre parte da perda do banco. O agente pode repassar o ECG (Encargo por Concessão de Garantia) ao cliente, e aqui ele entra no custo total e no CET como despesa à vista, sem financiamento.</p>{prazo && hoje ? <p>{`Fator K da faixa de ${prazo} meses: ${nf(fatorKFgi(prazo), 2)}% por período de 30 dias. P = ${periodosFgi(prazo)} períodos de 30 dias entre a liberação (${data(hoje)}) e o último vencimento (${data(vencimentoDia15(hoje, prazo, holidayCtx, calendarios, formalizacao))}); o ECG muda com a data da liberação.${periodosFgi(prazo) === 0 ? ' Com P zero o ECG é zero: o prazo é menor que 30 dias.' : ''}`}</p> : null}<p>O ECG é pago à vista na liberação (item 2.1.3 do Anexo V), sem incorporar ao saldo devedor e sem juros sobre o encargo. Só vale o FGI Tradicional; o FGI PEAC tem regras próprias e não é calculado aqui. A garantia não é seguro de crédito e não isenta o cliente de pagar. Limites: crédito garantido de até {brl(FGI.limiteCredito)} por cliente em cada agente, somadas as outras operações; não há teto para o valor do ECG. {FGI.vedacoes} Por isso a garantia vale aqui para TFC e TFB, com juros pagos na carência.</p></>)}
            {fgiOn && erros.fgi && <p className="cx-error" role="alert">{erros.fgi}</p>}
          </div>
          <ul className="fm-pills" aria-label="Condições fixas"><li>Amortização <b>SAC</b></li><li>Liberação <b>até 90 dias</b></li>{fgiOn && <li>ECG <b>à vista{res?.fgi ? ` · ${brl(res.fgi.ecg)}` : ''}</b></li>}</ul>
          <p className="fm-iof-nota">{giro ? 'IOF: 0,38% + 0,0082% ao dia (teto de 365 dias), cobrado na liberação — regra geral de PJ, sem alíquota zero de FINAME nesta linha.' : 'IOF: zero — operações com recursos FINAME são isentas (Decreto 6.306/2007, art. 8º, IX).'}</p>
          </div></section>
        </div>
        <section className="fm-group fm-cenarios" aria-labelledby="fm-cenarios-h">
          <h3 id="fm-cenarios-h">{step(3, 'Cenários')}<span className="fm-recalc" role="status" title="Status: qualquer alteração recalcula na hora, sem botão Simular" aria-label="Status: recálculo automático, qualquer alteração recalcula na hora, sem botão Simular"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z"/></svg>Recalcula ao alterar</span></h3>
          <p className="cx-hint fm-cen-intro">Grade ao vivo: prazo, carência e custo por coluna; taxa final, 1ª parcela, total e CET na hora. Detalhes mostra fluxo e e-mail.{giro ? ' Compare pelo total: prazo maior pode custar mais.' : ''}</p>
          <div className="fm-cen-scroll" role="region" aria-label="Grade de cenários" tabIndex={0} onMouseOver={destacarColuna} onFocus={destacarColuna} onMouseLeave={limparColuna} onBlur={limparColuna}>
            <table className="fm-cen-grade">
              <thead><tr>
                <th scope="col"><span className="fm-cen-sr">Atributo</span></th>
                {grade.cenarios.map((cenario, i) => <th scope="col" key={i} className={classeColuna(i)}>
                  <span className="fm-cen-cabecalho">
                    <button type="button" className="fm-cen-titulo" onClick={() => escolher(i)} aria-pressed={i === escolhidoIndice}
                      aria-label={`Cenário ${i + 1}: mostrar fluxo e e-mail`}
                      title="Mostrar fluxo e e-mail deste cenário">Detalhes</button>
                    <button type="button" className="fm-cen-remover" disabled={grade.cenarios.length <= 1}
                      onClick={() => { const proxima = removerCenario(grade, i); if (proxima !== grade) { setCenarioRemovido(grade); guardaGrade(proxima) } }}
                      aria-label={`Tirar cenário ${i + 1}`}>×</button>
                  </span>
                </th>)}
                <td rowSpan={fgiOn ? 10 : 9} className="fm-cen-adicionar-cel">
                  <button type="button" className="fm-cen-adicionar"
                    onClick={() => guardaGrade(adicionarCenario(grade))}><span aria-hidden="true">+</span> Adicionar cenário</button>
                </td>
              </tr></thead>
              <tbody>
                <tr>
                  <th scope="row">Prazo</th>
                  {grade.cenarios.map((cenario, i) => <td key={i} className={classeColuna(i)}>
                    <div className="fm-cen-unit"><input inputMode="numeric" autoComplete="off" aria-label={`Prazo do cenário ${i + 1} em meses`} {...erroCampoGrade(i, 'prazo')}
                      value={cenario.prazo} onChange={event => mudaCenario(i, { prazo: event.target.value.replace(/\D/g, '').slice(0, 3) })} /><span aria-hidden="true">meses</span></div>
                  </td>)}
                </tr>
                <tr>
                  <th scope="row">Carência</th>
                  {grade.cenarios.map((cenario, i) => <td key={i} className={classeColuna(i)}>
                    <div className="fm-cen-unit"><input inputMode="numeric" autoComplete="off" aria-label={`Carência do cenário ${i + 1} em meses`} {...erroCampoGrade(i, 'carencia')}
                      value={cenario.carencia} onChange={event => mudaCenario(i, { carencia: event.target.value.replace(/\D/g, '').slice(0, 3) })} /><span aria-hidden="true">meses</span></div>
                  </td>)}
                </tr>
                <tr>
                  <th scope="row">Custo financeiro</th>
                  {grade.cenarios.map((cenario, i) => <td key={i} className={classeColuna(i)}>{celulaCusto(cenario, i)}</td>)}
                </tr>
                <tr>
                  <th scope="row">Taxa final a.a.</th>
                  {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? pct(item.result.taxa, 2) : '—'}</td>)}
                </tr>
                <tr>
                  <th scope="row">1ª parcela</th>
                  {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? brl(primeiraParcela(item)) : '—'}</td>)}
                </tr>
                {fgiOn && <tr>
                  <th scope="row">ECG à vista</th>
                  {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? (item.result.fgi ? brl(item.result.fgi.ecg) : '—') : '—'}</td>)}
                </tr>}
                <tr>
                  <th scope="row">Líquido liberado</th>
                  {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok && item.cet ? brl(item.cet.liquido) : '—'}</td>)}
                </tr>
                <tr className="fm-cen-total">
                  <th scope="row">Total</th>
                  {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? brl(item.result.total) : '—'}</td>)}
                </tr>
                <tr className="fm-cen-cet">
                  <th scope="row">CET estimado a.a.</th>
                  {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok && item.cet ? pct(item.cet.anual, 2) : '—'}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
          <button type="button" className="fm-cen-adicionar-fixo"
            onClick={() => guardaGrade(adicionarCenario(grade))}><span aria-hidden="true">+</span> Adicionar cenário</button>
          {calculados.map((item, i) => !item.ok && <p key={i} id={`fm-cen-erro-${i}`} className="cx-error fm-cen-erro" role="alert">{`Cenário ${item.numero}: ${item.error}`}</p>)}
          {/* Aviso de Desfazer não é erro: classe própria (fm-cen-aviso), senão o smoke lê aviso como erro da grade. */}
          {taxaManualRemovida && <p className="cx-hint fm-cen-aviso" role="status">Taxa manual removida: a coluna voltou à taxa de referência. <button type="button" className="fm-rate-reset" onClick={() => { const lista = taxaManualRemovida.lista ?? [taxaManualRemovida]; guardaGrade({ ...grade, cenarios: grade.cenarios.map((c, i) => { const achado = lista.find(item => item.indice === i); return achado ? { ...c, taxaManual: achado.taxaManual } : c }) }); setTaxaManualRemovida(null) }}>Desfazer</button> <button type="button" className="fm-rate-reset" onClick={() => setTaxaManualRemovida(null)}>Fechar aviso</button></p>}
          {cenarioRemovido && <p className="cx-hint fm-cen-aviso" role="status">Cenário removido da grade. <button type="button" className="fm-rate-reset" onClick={() => { guardaGrade(cenarioRemovido); setCenarioRemovido(null) }}>Desfazer</button> <button type="button" className="fm-rate-reset" onClick={() => setCenarioRemovido(null)}>Fechar aviso</button></p>}
          <div className="fm-cen-acoes">
            <button type="button" className="fm-cen-copiar" onClick={copiarTabela}>Copiar tabela</button>
            {copiaTabela === 'ok' && <small role="status">Tabela copiada.</small>}
            {copiaTabela === 'falhou' && <small className="cx-error" role="alert">O navegador não deixou copiar a tabela.</small>}
          </div>
        </section>
      </article>

      {/* O quadro de resultado é o que o modo Apresentar mostra em "Resultado". */}
      <div className="fm-results">
      <ExpandablePanel title="Resultado · custo final para o cliente" heading={step(4, 'Resultado · custo final para o cliente')} className="fm-result-workspace" toggleLabel="Modo apresentação" open={cotacaoAmpliada} onOpenChange={setCotacaoAmpliada}>
      <article className="desk-panel cx-panel" id="fm-result" tabIndex={-1}>
        <p className="fm-cen-sr" role="status">{res ? `Total ${brl(res.total)}. Valor líquido liberado ${cet ? brl(cet.liquido) : '—'}.` : 'Sem resultado: confira os campos indicados.'}</p>
        <header><div><h3 className="cx-heading">Cotação da operação</h3><small>Projeção · CET estimado</small></div>{ajuda('Limites da projeção', 'Estimativa com as regras do produto e os custos financeiros do painel. Inclui a TAC e o custo da garantia FGI quando informados; sem outras tarifas ou seguros. O CET mostrado é estimado a partir deste fluxo e não substitui o CET do contrato. A proposta do agente financeiro prevalece. O envelope baixa um arquivo de e-mail do Outlook (.eml), já formatado e com o cronograma completo: aberto, vira um rascunho pronto para enviar. O envelope PDF baixa outro rascunho: resumo no corpo e cronograma no PDF anexo. O WhatsApp com PDF envia o mesmo PDF: no celular abre o compartilhar; no computador baixa o arquivo para anexar na conversa.')}</header>
        {res && <div className="fm-cen-cliente">
          <label>Nome do cliente<input value={grade.cliente.nome} onChange={event => mudaCliente({ nome: event.target.value })} placeholder="[Nome do cliente]" /></label>
          <label>Empresa<input value={grade.cliente.empresa} onChange={event => mudaCliente({ empresa: event.target.value })} placeholder="[empresa]" /></label>
          <label>E-mail do cliente<input type="email" value={grade.cliente.email} onChange={event => mudaCliente({ email: event.target.value })} placeholder="[e-mail do cliente]" /></label>
        </div>}
        {res && <div className="fm-export-acoes" aria-label="Enviar a cotação">{res && <><EmailEnvelope itens={emailAlternatives} escolhido={escolhidoIndice} cliente={grade.cliente} base={{ valorMateriais: money.value, participacao, praca: PRACAS_CONTRATO.find(p => p.id === praca)?.label, porte: PORTES.find(p => p.id === porte)?.label }} linha={produto !== 'materiais' ? REGRAS.nome : undefined} /><EmailEnvelopePdf itens={emailAlternatives} historico={historicoPdf} /><WhatsAppPdf itens={emailAlternatives} historico={historicoPdf} /></>}{res && <WhatsAppCotacao dados={imagemDados} />}</div>}
        {!res && <p className="cx-hint cx-pad" role="status">Complete os campos indicados para calcular.</p>}
        {res && (
          <>
            <BndesExecutiveResult
              annualCet={cetTexto(cet)} monthlyCet={cet ? cetTexto(cet, 'mensal') : null}
              cetLabel={res.indice ? 'Custo com índice projetado' : 'CET estimado'}
              total={brl(res.total)} tax={taxaResumo(res)} help={ajuda('CET estimado', cetAjuda)}
              totalHelp={ajuda('Custo total estimado', quadros.find(item => item.id === 'total')?.ajuda)}
              equivalent={spread != null ? `CDI + ${pct(spread, 2)} a.a.` : null}
              cdiReference={cdi != null ? `CDI de ${pct(cdi, 2)} a.a. em ${new Date(macro.data.cdi.at(-1)[0]).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}` : null}
              reference={{ name: isCenarioSoberano(escolhido) ? 'Brasil Soberano' : siglaCusto(custo), code: quotes[custo]?.codigo,
                rate: `${pct(custoFinanceiro)} a.a.`, date: quotes[custo]?.data ? dmy(quotes[custo].data) : null,
                source: 'Painel BNDES', manual: rates[custo].manual, retained: referenceRetained }}
              conditions={[
                ['Valor financiado', brl(res.liberado)], ['Valor líquido liberado', cet ? brl(cet.liquido) : '—'], ['Prazo total', `${prazo} meses`], ['Carência', `${carencia} meses`],
                ['Amortização', sistema.toUpperCase()], ['Parcelas com amortização', res.parcelasAmortizacao],
                ['Porte e região', PORTES.find(item => item.id === porte).label], ['Formalização', dmy(formalizacaoText || liberacaoText)], ['Liberação', dmy(liberacaoText)],
              ]}
              installments={[['Primeira parcela após carência', brl(res.primeiraParcela)], ['Última parcela', brl(res.ultimaParcela)]]}
              expenses={[
                ['Juros totais', parcelaDoCusto(res.juros, res)],
                res.correcao !== 0 && Number.isFinite(res.correcao) && ['Correção do saldo', parcelaDoCusto(res.correcao, res)],
                ['TAC à vista', parcelaDoCusto(res.tac, res)], ['IOF', parcelaDoCusto(res.iof, res)],
                res.fgi && ['ECG à vista', parcelaDoCusto(res.fgi.ecg, res)],
              ]}
              extraMetrics={[
                res.indice && [`${res.indice.rotulo} projetado`, quadros.find(item => item.id === 'indice')?.valor],
                res.cetFixo !== undefined && ['CET · parte fixa', cetResumo(res.cetFixo)],
              ].filter(Boolean)}
            />
            {detalhamento}
            {spread != null && <p className="cx-hint cx-pad fm-rotulo">Equivale a <b>CDI + {pct(spread, 2)} a.a.</b>{ajuda('Equivale a CDI +', `Spread capitalizado sobre o CDI de hoje (${pct(cdi, 2)}) que dá a mesma taxa nominal: serve para comparar com o capital de giro.`)}</p>}
            {res.avisos.map((a) => <Estado key={a} tipo="aviso">{a}</Estado>)}
          </>
        )}
      </article>

      </ExpandablePanel>
      </div>
      </div>

      {/* Depois do resultado, em largura total: parcelas e memória do fluxo (recolhidos). Premissas e limites fecham a página. */}
      <div className="fm-secondary">
      {res && <details id="fm-parcelas" ref={parcelasRef} className="desk-panel cx-panel fm-parcels-callout fm-fluxo-panel">
        <summary>Parcelas da operação</summary>
        <div className="fm-installments-content">
        <p className="cx-hint">Datas projetadas{ajuda('Leitura das parcelas', 'A tabela inclui juros na carência. Despesas à vista permanecem na composição e na memória completa.')}</p>
        <div className="fm-parcel-scroll" role="region" tabIndex={0} aria-label="Datas e parcelas"><table className="cx-matrix fm-fit" style={fitStyle}><thead><tr><th scope="col">Data</th><th scope="col">Parcela · Cenário {escolhidoIndice + 1}</th></tr></thead><tbody>{parcelDates.map(date => { const row = res.parcelas.find(p => p.vencimento === date); return <tr key={date}><th scope="row">{dmy(date)}</th><td>{row ? brl(row.parcela) : '—'}</td></tr> })}</tbody></table></div>
        </div>
      </details>}
      {res && (
        <BndesDetails title="Memória completa do fluxo"><div className="desk-panel cx-panel fm-fluxo-panel">
          <header><h3 className="cx-heading">Fluxo parcela a parcela{ajuda('Fluxo parcela a parcela', `Formalização em ${data(formalizacao)}; liberação em ${data(hoje)}. Vencimentos todo dia 15; se não for dia útil (fim de semana ou feriado nacional), no próximo dia útil. Os juros de cada linha contam os dias corridos desde o vencimento anterior, sobre os dias do ano civil; não é memória contratual. O indexador é o da cotação em uso. Em TLP e LCD, os juros usam os dias úteis do período sobre 252 (feriados nacionais e da praça); em TFBD, os dias corridos sobre 360. "Juros pagos" é o que vence no mês: na carência, os juros acumulam e são pagos na periodicidade escolhida. ${giro ? 'IOF PJ geral cobrado na liberação; na tabela, o IOF diário aparece na linha da parcela só para fechar o total.' : 'IOF zero pela premissa de recursos FINAME elegíveis.'} Na linha de liberação, "Total pago" soma as despesas à vista: IOF adicional, TAC e ECG do FGI quando pago à vista.`)}</h3></header>
          <p className="cx-hint cx-pad" id="fm-calendario-hipotetico">Calendário estimado. Não use como memória contratual.{ajuda('Calendário do fluxo', 'Vencimentos definidos pela formalização, com ajuste para o próximo dia útil. Juros a partir da liberação.')}</p>
          <div className="cx-wrap fm-fluxo" role="region" aria-label="Fluxo parcela a parcela" aria-describedby="fm-calendario-hipotetico" tabIndex={0}>
            <table className="cx-matrix fm-tabela">
              <thead><tr><th scope="col">Nº</th><th scope="col">Vencimento</th><th scope="col">Saldo inicial</th>{res.correcao !== 0 && <th scope="col">Correção</th>}<th scope="col">Juros pagos</th><th scope="col">Amortização</th><th scope="col">Parcela</th><th scope="col">Total pago</th><th scope="col">Saldo final</th></tr></thead>
              <tbody>
                <tr className="fm-liberacao"><th scope="row">0 · liberação</th><td>{data(hoje)}</td><td>—</td>{res.correcao !== 0 && <td>—</td>}<td>—</td><td>—</td><td>—</td><td>{brl(res.iofFixo + res.tac + (res.fgi && !res.fgi.incorporado ? res.fgi.ecg : 0))}</td><td>{brl(res.financiado)}</td></tr>
                {res.parcelas.map((p) => <tr key={p.mes} className={p.carencia ? 'fm-carencia' : undefined}><th scope="row">{p.mes}{p.carencia ? ' · carência' : ''}</th><td>{venceEm(p)}</td><td>{brl(p.saldoInicial)}</td>{res.correcao !== 0 && <td>{brl(p.correcao)}</td>}<td>{brl(p.juros)}</td><td>{brl(p.amortizacao)}</td><td>{brl(p.parcela)}</td><td>{brl(p.pago)}</td><td>{brl(p.saldo)}</td></tr>)}
              </tbody>
              <tfoot><tr><th scope="row">Total</th><td>{res.parcelas.length} meses</td><td>—</td>{res.correcao !== 0 && <td>{brl(res.correcao)}</td>}<td>{brl(res.juros)}</td><td>{brl(res.financiado + res.correcao)}</td><td>{brl(res.juros + res.financiado + res.correcao)}</td><td>{brl(res.total)}</td><td>—</td></tr></tfoot>
            </table>
          </div>
        </div></BndesDetails>
      )}
      </div>

      {historyItems.length > 0 && <BndesDetails title="Histórico dos indexadores" className="fm-indexers-callout">
        <p className="cx-hint">DI x pré no prazo da operação e indexador no mesmo gráfico, nos últimos 12 meses, em % a.a.{ajuda('Histórico dos indexadores', 'A linha do DI é a taxa DI x pré da última curva publicada pela B3, no prazo desta operação (21 dias úteis por mês). Ela fica reta porque usa só a curva mais recente: é a referência de mercado de hoje, não o histórico do DI. A outra linha é a referência pública do indexador escolhido, publicada pelo BNDES em cada data. As duas usam a mesma escala; ao passar o mouse, cada uma mostra o último valor até aquela data. Taxas manuais não mudam o histórico. Para TLP, LCD e TFBD, entram também a parte fixa e o indexador observado: IPCA em 12 meses ou meta Selic. O dólar tem gráfico separado porque não é uma taxa. A curva por vencimento aparece logo abaixo.')}</p>
        {referenceRetained && <p className="status stale">Referência retida ou atualização indisponível; confira as datas abaixo.</p>}
        <ComparaSeries compactHelp fixo items={historyChart} destaque={historyItems[0]?.id} loading={bndes.status === 'loading' || moedas.status === 'loading' || ipca.status === 'loading' || macro.status === 'loading' || curvas.status === 'loading'} period={{ preset: 12, custom: null }} />
        {historyCurrency.length > 0 && <><h4>Dólar · R$ por US$</h4><ComparaSeries compactHelp fixo items={historyCurrency} loading={moedas.status === 'loading'} period={{ preset: 12, custom: null }} /></>}
        {res && <><div className="fm-di-resumo">
          {diNoPrazo ? <>
            <p><b>DI no prazo de {prazo} meses:</b> {pct(diNoPrazo.taxa)} a.a. · curva de {dmy(diNoPrazo.data)}.{ajuda('Comparação com o DI', 'Referência DI x pré no prazo final da operação (21 dias úteis por mês), interpolada entre vértices, quando necessário. Compara somente as taxas anuais brutas de referência, sem encargos ou diferenças no fluxo. Não equivale ao CET nem entra no cálculo.')}</p>
            <ul>{emailAlternatives.map(item => {
              const fixa = CUSTOS_FIXOS.has(item.custo)
              const dif = item.custoFinanceiro - diNoPrazo.taxa
              return <li key={item.numero}><b>Cenário {item.numero} · {siglaCusto(item.custo)}:</b> {pct(item.custoFinanceiro)} a.a.{fixa ? ` · diferença de ${Math.abs(dif) < .005 ? '' : dif > 0 ? '+' : '−'}${nf(Math.abs(dif), 2)} p.p. frente ao DI` : ' · componente fixo, sem comparação direta ao DI'}</li>
            })}</ul>
          </> : <p role="status">DI indisponível para o prazo informado. A taxa não é estimada fora da curva.</p>}
        </div><ReferenciaMercado tipos={['pre', ...referenciaTipos.filter(tipo => tipo !== 'pre')]} prazoMeses={prazo ?? undefined} /></>}
      </BndesDetails>}
      {res && <BndesDetails title="Fluxo de pagamentos da cotação" className="bndes-flow-callout">
        <FluxoPagamentos rows={linhasDoFluxoBndes(res?.parcelas)} nota="Nos custos pós-fixados (TLP, LCD, TFBD), o principal de cada parcela inclui a correção do saldo." inicio={liberacaoText} />
      </BndesDetails>}
      {/* Premissas e limites por último, depois do fluxo de pagamentos (pedido do Fernando em 25/11/2026). */}
      <BndesDetails title="Premissas e limites da simulação" className="fm-premises-callout">
        <p role="status">{giro ? 'BNDES Giro: IOF PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias) cobrado na liberação. Limite, porte e taxa do BNDES vigentes são confirmados na proposta do agente.' : 'Recursos FINAME elegíveis e IOF zero (Decreto 6.306/2007, art. 8º, IX). Confirme o enquadramento com a instituição na contratação; outras origens de recursos exigem análise tributária.'}</p>
        <div className="fm-rotulo">Método da projeção{ajuda('Método da projeção', <>
          <p>SAC · taxa capitalizada · liberação em até 90 dias para TFC e TFB · ECG à vista, quando houver FGI.</p>
          <p>TLP, Taxa LCD e TFBD: taxa do painel (J, LD1 ou TFBD) mais a hipótese do índice pelo Focus ano a ano, editável. TLP: IPCA cobrado com os juros, sem corrigir o saldo, dias úteis/252. LCD: Selic capitalizada no saldo (média dos fins de ano do Focus; no ano da liberação, a Selic atual), dias úteis/252. TFBD: saldo pela variação do dólar e juros proporcionais, dias corridos/360; não operado nesta instituição. FGI Tradicional só na TLP (o regulamento veda Selic/LCD capitalizada e TFBD). Projeção, não memória contratual: o contrato usa índices mensais defasados e arredondamentos próprios.</p>
          <p>Simulação indicativa, sujeita à análise e aprovação. Não constitui proposta ou compromisso de crédito.</p>
        </>)}</div>
      </BndesDetails>
    </section>
  )
}
