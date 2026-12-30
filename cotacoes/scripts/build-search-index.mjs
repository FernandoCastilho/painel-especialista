import { readFile, writeFile } from 'node:fs/promises'
import { parse } from '@babel/parser'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { CONCEITOS } from '../src/educacao.js'
// Explicit routes prevent indexing hidden prototypes and private/transient forms.
export const SEARCH_PAGES = {
  'Ma.jsx':['ma','Fusões e aquisições — panorama e transações'],
  'BndesTlpExigivel.jsx':['calculadora/bndes-tlp-exigivel','BNDES TLP exigível: projeção e cronograma'],
  'BndesCreditoTfb.jsx':['calculadora/bndes-credito-tfb','BNDES Crédito TFB: conferência do exemplo de 34 parcelas'],
  'FinameMateriais.jsx':['calculadora/finame-materiais','BNDES Finame Materiais: taxas, carência e parcelas'],
  'ContaGarantida.jsx':['calculadora/conta-garantida','Conta Garantida: utilização, amortização, juros e IOF'],
  'Emprestimo4131.jsx':['calculadora/emprestimo-4131','Empréstimo externo (4131): custo em dólar, swap para CDI e NDF'],
  'CambioFuturoFluxo.jsx':['calculadora/cambio-futuro','Câmbio futuro: parcelas, comissões, fluxo em reais e TIR base 252'],
  'CambioFuturoJornada.jsx':['calculadora/cambio-futuro/euro-yuan','Câmbio futuro: cotação via euro ou yuan'],
  'CambioFuturoCenario.jsx':['calculadora/cambio-futuro/cenarios','Câmbio futuro: parcelas, trava e cenário cambial'],
  'CambioFuturo.jsx':['calculadora/cambio-futuro/tir-usd','Câmbio futuro: TIR da parcela em dólar'],
  'CreditComparison.jsx':['calculadora/comparador-credito','Necessidade do Cliente: comparação de propostas, CET e garantias'],
  'AnaliseDesconto.jsx':['calculadora/analise-desconto','Análise de desconto: títulos e capital de giro Price'],
  'DividendosEmprestimo.jsx':['calculadora/dividendos-emprestimo','Dividendos via empréstimo: lucro real, juros dedutíveis e aplicação do sócio'],
  'Faturamento.jsx':['calculadora/faturamento','Faturamento x endividamento: comparação com o ano anterior'],
  'Bancos.jsx':['bancos','Bancos — Basileia, carteiras PJ e PF, provisões, inadimplência e balanço histórico (CVM)'],
  'finimpHelpContent.js':['calculadora/finimp','FINIMP: fórmulas e explicações'],
  'FinimpComparacao.jsx':['calculadora/finimp','FINIMP: comparação de propostas e atingir meta'],
  'HeavyVehicles.jsx':['setores/veiculos-pesados','Veículos pesados — ANFAVEA'],
  'Resumo.jsx':['resumo','Mercado hoje'], 'Macro.jsx':['juros','Juros e indicadores'], 'RatesSnapshot.jsx':['juros','Juros de referência'],
  'Curves.jsx':['juros','Curvas de juros'], 'CdiFuturo.jsx':['juros','CDI futuro'], 'CupomLeitura.jsx':['juros','Cupom cambial'], 'Sofr.jsx':['juros','SOFR'],
  'FocusHistorico.jsx':['cenarios/projecoes','Histórico semanal do Focus'], 'Projecoes.jsx':['cenarios/projecoes','Projeções'], 'JurosBancarios.jsx':['cenarios/juros-bancarios','Juros bancários'], 'Calendario.jsx':['cenarios/calendario','Calendário econômico'],
  'RecoveryHistoryPanel.jsx':['cenarios/recuperacao','Recuperação judicial'], 'Inadimplencia.jsx':['cenarios/inadimplencia','Inadimplência PF e PJ'], 'MarketContext.jsx':['cenarios/commodities','Commodities e atividade'],
  'ComercioExterior.jsx':['cenarios/comercio-exterior','Comércio exterior: frete da importação e exportação por produto, porto e país'],
  'Outros.jsx':['cenarios/inflacao','Inflação e fiscal'], 'Indexadores.jsx':['cenarios/indexadores','Indexadores'],
  'InflacaoPesos.jsx':['cenarios/inflacao','Inflação: o que pesa'], 'Bndes.jsx':['bndes','BNDES'], 'Setores.jsx':['setores','Setores e insumos'],
  'BndesLcdCap.jsx':['calculadora/bndes-selic-lcd','BNDES Selic capitalizada + LCD'], 'CapitalDeGiro.jsx':['calculadora/giro','Capital de Giro'], 'Cdc.jsx':['calculadora/cdc','CDC: financiamento de veículo'], 'Feriados.jsx':['feriados','Feriados'], 'News.jsx':['noticias','Notícias'],
  'ReformaTributaria.jsx':['resumo','Notícias do Mercado'], 'Aprender.jsx':['aprender','Aprender'],
  'AlertaVariacao.jsx':['resumo','Alerta de variação'], 'IpcaGrupoChart.jsx':['cenarios/inflacao','IPCA por grupos'],
}
const SKIP_ATTR = new Set(['className','id','key','href','src','d','style','type','role','target','rel','name','value','fill','stroke','viewBox'])
export function extractSearchText(source) {
  const ast = parse(source, { sourceType:'module', plugins:['jsx'] }), texts=[], explain=[], byRoute={}, explainRoutes={}
  const visit = (node,parent,contextRoute='') => {
    const add=text=>{texts.push(text);(byRoute[contextRoute]??=[]).push(text)}
    if (!node || typeof node!=='object') return
    if(node.type==='JSXElement' && node.openingElement?.name?.name==='section') {
      const section=node.openingElement.attributes.find(a=>a.name?.name==='aria-labelledby')?.value?.value
      contextRoute=({'market-context-heading':'cenarios/atividade','commodities-context-heading':'cenarios/commodities','freight-heading':'cenarios/commodities/frete','outros-title':'cenarios/inflacao','fiscal-heading':'cenarios/inflacao/fiscal'})[section] || contextRoute
    }
    if (node.type==='ImportDeclaration'  || node.type==='CommentLine' || node.type==='CommentBlock')return
    if (node.type==='JSXAttribute' && SKIP_ATTR.has(node.name?.name))return
    if (node.type==='JSXOpeningElement' && node.name?.name==='Explain') { const id=node.attributes.find(a=>a.name?.name==='id')?.value?.value;if(id){explain.push(id);if(contextRoute)explainRoutes[id]=contextRoute} }
    if (node.type==='JSXText') { const text=node.value.replace(/\s+/g,' ').trim();if(text)add(text) }
    if (node.type==='StringLiteral' && !(parent?.type==='ObjectProperty' && parent.key===node) && !(parent?.type==='MemberExpression') && !/^https?:|^\.|^#|^[Mm][0-9]/.test(node.value) && /[\p{L}]{2,}\s+[\p{L}]{2,}/u.test(node.value))add(node.value)
    for(const [key,value] of Object.entries(node))if(!['loc','start','end','extra','comments','leadingComments','trailingComments'].includes(key)){ if(Array.isArray(value))value.forEach(v=>visit(v,node,contextRoute));else if(value && typeof value==='object')visit(value,node,contextRoute) }
  }
  visit(ast)
  return {text:[...new Set(texts)].join(' · '),explain,byRoute:Object.fromEntries(Object.entries(byRoute).map(([route,values])=>[route,[...new Set(values)].join(' · ')])),explainRoutes}
}
export async function buildSearchIndex() {
  const documents=[],glossaryRoutes={}
  const PECAS = {
    'FinameMateriais.jsx': ['finameMateriaisTela.js', 'FinameMateriaisGrade.jsx', 'FinameMateriaisRegras.jsx', 'FinameMateriaisParcelas.jsx', 'FinameMateriaisResultado.jsx'],
    'Resumo.jsx': ['resumoFormat.jsx', 'ResumoCambio.jsx', 'ResumoGrafico.jsx', 'ResumoPainel.jsx'],
  }
  for(const [file,[route,title]] of Object.entries(SEARCH_PAGES)) {
    const partes = [file, ...(PECAS[file] ?? [])]
    const extraidos = await Promise.all(partes.map(async nome => extractSearchText(await readFile(new URL('../src/'+nome, import.meta.url), 'utf8'))))
    const text = extraidos.map(item => item.text).filter(Boolean).join(' · ')
    const explain = extraidos.flatMap(item => item.explain)
    const byRoute = Object.assign({}, ...extraidos.map(item => item.byRoute))
    const explainRoutes = Object.assign({}, ...extraidos.map(item => item.explainRoutes))
    if(['MarketContext.jsx','Outros.jsx'].includes(file)) {
      for(const [target,body] of Object.entries(byRoute))if(target)documents.push({id:'page:'+file+':'+target,title:({'cenarios/atividade':'Atividade e emprego','cenarios/commodities':'Commodities','cenarios/commodities/frete':'Frete marítimo','cenarios/inflacao/fiscal':'Fiscal · dívida pública','cenarios/inflacao':'Inflação'})[target],body,route:target,kind:'Área do painel'})
    } else {
      let body = text
      if (file === 'CambioFuturo.jsx') {
        const referencia = await readFile(new URL('../src/ReferenciaMesa.jsx', import.meta.url), 'utf8')
        body = [extractSearchText(referencia).text, text].join(' · ')
      }
      documents.push({id:'page:'+file,title,body,route,kind:'Área do painel'})
    }
    for(const id of explain)glossaryRoutes[id]??=explainRoutes[id] || route
    if(file==='FinameMateriais.jsx')glossaryRoutes.fgi??=route // texto do glossário exibido dentro da ajuda modal, sem "?" aninhado
  }
  // Subsections with conditional JSX need their own navigable entries.
  for(const [route,title,body] of [
    ['cenarios/atividade','Atividade e emprego','Indicadores de mercado ISM indústria serviços Caged desemprego payroll'],
    ['cenarios/commodities/frete','Frete marítimo','Referência de transporte marítimo de mercadorias e Japão'],
    ['cenarios/inflacao/fiscal','Fiscal · dívida pública','Dívida bruta do governo geral em reais e em percentual do PIB'],
  ])documents.push({id:'route:'+route,title,body,route,kind:'Área do painel'})
  return {documents,glossaryRoutes}
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const index=await buildSearchIndex()
  const resumos = CONCEITOS.map(({ id, nome, frase, analogia, lacunas }) => ({ id, nome, frase, analogia, lacunas }))
  const modulo = '// Gerado de educacao.js por scripts/build-search-index.mjs.\n' +
    `export const APRENDER_RESUMOS = ${JSON.stringify(resumos, null, 2)}\n`
  const saidas = [
    ['../src/searchContent.generated.json', JSON.stringify(index) + '\n'],
    ['../src/aprenderResumos.generated.js', modulo],
  ]
  if (process.argv.includes('--check')) {
    for (const [caminho, esperado] of saidas) {
      if (esperado !== await readFile(new URL(caminho, import.meta.url), 'utf8')) throw new Error(`Índice de busca desatualizado (${caminho}). Execute node scripts/build-search-index.mjs.`)
    }
    console.log(`Busca: índice conferido (${index.documents.length} áreas estáticas)`)
  } else {
    await Promise.all(saidas.map(([caminho, conteudo]) => writeFile(new URL(caminho, import.meta.url), conteudo)))
    console.log(`Busca: ${index.documents.length} áreas estáticas indexadas`)
  }
}
