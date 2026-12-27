// Regra de idade dos dados de setor: um dado fica velho quando a fonte já divulgou um período mais novo do mesmo tipo.
// Em dia: não saiu nada mais novo, ou saiu há até 3 dias úteis. A atualizar: de lá até 30 dias corridos, ou a fonte corrigiu o número.
// Dado antigo: mais de 30 dias. A data em que alguém revisou o estudo não conta.
import { isBusinessDay } from './holidays.js'

export const DIAS_UTEIS_EM_DIA = 3
export const DIAS_A_ATUALIZAR = 30
// "Em dia" também vence: sem coleta, vale só enquanto alguém conferiu a fonte há pouco; com coleta, só enquanto ela responde.
export const DIAS_CONFERENCIA = 45
export const DIAS_SEM_COLETA = 7
export const ROTULO = { 'em-dia': 'Em dia', atualizar: 'A atualizar', antigo: 'Dado antigo' }

const DIA = 864e5
export const hojeBrasil = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const ms = (iso) => Date.parse(`${iso}T12:00:00Z`)
const somaDias = (iso, n) => new Date(ms(iso) + n * DIA).toISOString().slice(0, 10)
// Quando só o mês da divulgação é conhecido ("2026-02"), vale o último dia dele: na dúvida, o dado não é chamado de antigo antes da hora.
const diaCerto = (d) => d.length === 10 ? d : new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10)

export function faixa(desde, hoje) {
  if (!desde) return 'em-dia'
  const dia = diaCerto(desde)
  if (ms(hoje) - ms(dia) > DIAS_A_ATUALIZAR * DIA) return 'antigo'
  let uteis = 0
  for (let d = somaDias(dia, 1); d <= hoje; d = somaDias(d, 1)) if (isBusinessDay(d, 'BR')) uteis++
  return uteis > DIAS_UTEIS_EM_DIA ? 'atualizar' : 'em-dia'
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export function periodoLegivel(p) {
  if (/^\d{4}$/.test(p)) return p
  const [, ano, resto, dia] = /^(\d{4})-([ST]?\d{1,2})(?:-(\d{2}))?$/.exec(p) ?? []
  if (!ano) return p
  if (dia) return `${dia}/${resto}/${ano}`
  if (resto[0] === 'T') return `${resto[1]}º tri/${ano}`
  if (resto[0] === 'S') return `${resto[1]}º sem/${ano}`
  return `${MESES[Number(resto) - 1]}/${ano}`
}
export const dataLegivel = (d) => d.length === 7 ? `${d.slice(5)}/${d.slice(0, 4)}` : d.split('-').reverse().join('/')

// Próxima data marcada pela fonte. Se já passou, a tabela diz que falta conferir, em vez de mostrar data vencida como futura.
export function proximaDivulgacao({ proxima, padrao }, agenda, hoje = hojeBrasil()) {
  const dia = agenda ? agenda.map(([d]) => d).find((d) => d >= hoje) : proxima
  if (agenda && !dia) return 'a conferir'
  if (!dia) return padrao ? `sem data; ${padrao}` : 'sem data'
  return dia >= hoje ? dataLegivel(dia) : `prevista para ${dataLegivel(dia)}, a conferir`
}

// Período da série coletada, no tipo que o item usa. Item anual lido de série mensal só considera anos fechados em dezembro.
const noTipoDo = (periodo, exemplo) => exemplo.length === 4 && /-12$/.test(periodo) ? periodo.slice(0, 4)
  : exemplo.length === 4 && /-T4$/.test(periodo) ? periodo.slice(0, 4)
    : exemplo.length === periodo.length ? periodo : null

// Divulgações mais novas que o item, vindas da coleta: [período, dia da divulgação].
const maisNovos = (item, serie) => Object.entries(serie?.visto ?? {})
  .map(([p, dia]) => [noTipoDo(p, item.periodo), dia]).filter(([p]) => p && p > item.periodo).sort((a, b) => a[1].localeCompare(b[1]))

// `agenda`: datas que a fonte já marcou. Passou a data e o Painel não tem o número: o atraso é da coleta, e a tela diz isso.
function atrasoDaColeta(item, serie, agenda, hoje) {
  if (!serie) return null
  return (agenda ?? []).map(([dia, p]) => [dia, p, noTipoDo(p, item.periodo)]).find(([dia, p, meu]) => meu && meu > item.periodo && p > serie.ultimo && faixa(dia, hoje) !== 'em-dia') ?? null
}

function conferenciaVencida(serie, conferidoEm, hoje) {
  const dia = serie ? serie.conferidoEm?.slice(0, 10) : conferidoEm
  if (!dia || ms(hoje) - ms(dia) <= (serie ? DIAS_SEM_COLETA : DIAS_CONFERENCIA) * DIA) return null
  return serie ? `O Painel não consegue atualizar este número desde ${dataLegivel(dia)}. Pode haver número novo.` : `A fonte foi conferida pela última vez em ${dataLegivel(dia)}. Pode haver número novo.`
}

// `desde` é o dia em que o número do estudo foi superado; `novo` é o período mais recente que a fonte já tem.
export function idadeDoItem(item, { serie, agenda, conferidoEm, hoje = hojeBrasil() } = {}) {
  if (item.motivo) return { faixa: 'atualizar', motivo: item.motivo }
  const novos = maisNovos(item, serie)
  const desde = [item.novo > item.periodo ? item.desde : null, novos[0]?.[1]].filter(Boolean).sort()[0] ?? null
  if (desde) {
    const novo = [item.novo > item.periodo ? item.novo : null, novos.at(-1)?.[0]].filter(Boolean).sort().at(-1)
    return { faixa: faixa(desde, hoje), novo, desde }
  }
  const atraso = atrasoDaColeta(item, serie, agenda, hoje)
  if (atraso) return { faixa: faixa(atraso[0], hoje), novo: atraso[2], desde: atraso[0], coletaAtrasada: true }
  const motivo = conferenciaVencida(serie, conferidoEm, hoje)
  return motivo ? { faixa: 'atualizar', motivo } : { faixa: 'em-dia' }
}

const fechados = { dezembro: /-12$/, ano: /^\d{4}$/, mes: /^\d{4}-\d{2}$/ }
function pontos(valores, modo) {
  if (modo !== 'trimestres') return Object.entries(valores).filter(([p]) => fechados[modo].test(p)).map(([p, v]) => [modo === 'mes' ? p : p.slice(0, 4), v])
  // Ano fechado = soma dos quatro trimestres. Ano incompleto fica de fora.
  const anos = {}
  for (const [p, v] of Object.entries(valores)) (anos[p.slice(0, 4)] ??= []).push(v)
  return Object.entries(anos).filter(([, t]) => t.length === 4).map(([ano, t]) => [ano, t.reduce((s, v) => s + v, 0)])
}

const MESES_NO_GRAFICO = 6
// Gráfico do estudo com a série coletada. Sem coleta, ou se ela não alcança o período do estudo, fica o gráfico original.
export function graficoComColeta(chart, item, serie, fonte) {
  const valores = item?.vivo && serie?.valores?.[item.vivo.cat]
  if (!valores) return { chart, item }
  const { modo, divide = 1 } = item.vivo
  const inicio = modo === 'mes' ? '' : String(chart.years[0])
  let lista = pontos(valores, modo).filter(([p]) => p >= inicio)
  if (modo === 'mes') lista = lista.slice(-MESES_NO_GRAFICO)
  const ultimo = lista.at(-1)?.[0]
  if (!ultimo || ultimo < item.periodo || (modo !== 'mes' && lista.length < chart.years.length)) return { chart, item }
  const rotulos = lista.map(([p]) => modo === 'mes' ? periodoLegivel(p) : Number(p)), values = lista.map(([, v]) => divide === 1 ? v : Math.round(v / divide))
  // A fonte mudou um número que o estudo já mostrava: o gráfico fica certo, mas o texto pode citar o valor antigo.
  const corrigido = chart.years.some((ano, i) => rotulos.includes(ano) && values[rotulos.indexOf(ano)] !== chart.series[0].values[i])
  return {
    item: { ...item, periodo: ultimo, periodoDoTexto: item.periodo, corrigido },
    chart: {
      ...chart, years: rotulos, series: [{ ...chart.series[0], values }],
      period: modo === 'mes' ? `${rotulos[0]} a ${rotulos.at(-1)}` : `${rotulos[0]}–${rotulos.at(-1)}`,
      source: fonte, consultedAt: serie.conferidoEm.slice(0, 10), method: `Série lida direto na fonte. No estudo original: ${chart.method}`,
    },
  }
}
