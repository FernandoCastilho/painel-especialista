import { marketDate } from './marketReturns.js'
import { CROSS_MAX_GAP_MS, mergeTicks } from './parity.js'
import { fechamentoAnterior } from './alertaVariacao.js'
import { SPARK_NOTE } from './terminal.js'

// Linha dos cartões do Mercado na mesma régua da variação: parte do fechamento anterior que a fonte usou na conta (`base`),
// passa pelas amostras coletadas depois dele e termina no valor do cartão. Só valores observados: sem o fechamento, não há `base`.

const DIA_MS = 864e5
const BRASILIA_MS = 3 * 3600000
const BARRA_IBOV_MS = 5 * 60000
// Hora a partir da qual toda amostra é posterior ao fechamento anterior. Na AwesomeAPI, o dia vira às 21h de Brasília (00h UTC).
// Na reserva do Yahoo, o fechamento pode ser a última barra antes da meia-noite de Brasília: vale o corte mais tardio dos dois.
function aposFechamento(quote) {
  const utc = Math.floor(quote.timestamp / DIA_MS) * DIA_MS
  const brasilia = Math.floor((quote.timestamp - BRASILIA_MS) / DIA_MS) * DIA_MS + BRASILIA_MS
  return /yahoo/i.test(quote.directSource ?? '') ? Math.max(utc, brasilia) : utc
}
const valida = (p) => Number.isFinite(p?.t) && Number.isFinite(p.bid) && p.bid > 0

function montar(base, amostras, inicio, t, valor) {
  if (!(base > 0) || !Number.isFinite(t) || !(valor > 0)) return null
  const antes = (amostras ?? []).filter((p) => valida(p) && p.t >= inicio && p.t < t).sort((a, b) => a.t - b.t)
  return { base, points: [...antes, { t, bid: valor }], day: marketDate(t) }
}

// Paridade cruzada: as amostras do dólar com a última do euro, sem juntar pontas com mais de 30 min de diferença.
function amostrasCruzadas(usd, eur) {
  const u = (usd ?? []).filter(valida).sort((a, b) => a.t - b.t), e = (eur ?? []).filter(valida).sort((a, b) => a.t - b.t)
  return mergeTicks(u, e, true).filter((p) => e.some((q) => q.t <= p.t && p.t - q.t <= CROSS_MAX_GAP_MS))
}

export function linhaCambio(item, quotes, amostras = {}) {
  if (item.code === 'PAR' && !item.direct) {
    if (!item.comparable) return null
    const eur = fechamentoAnterior(quotes?.EUR), usd = fechamentoAnterior(quotes?.USD)
    if (!eur || !usd) return null
    const inicio = Math.max(aposFechamento(quotes.EUR), aposFechamento(quotes.USD))
    return montar(eur / usd, amostrasCruzadas(amostras.USD, amostras.EUR), inicio, Math.max(item.at.EUR, item.at.USD), item.raw)
  }
  const code = item.code === 'PAR' ? 'EURUSD' : item.code
  const quote = quotes?.[code]
  return quote ? montar(fechamentoAnterior(quote), amostras[code], aposFechamento(quote), quote.timestamp, item.raw) : null
}

// Ibovespa: barras de 5 min do mesmo pregão do último fechamento. Sem elas, não há linha do dia.
export function linhaIbov(file) {
  const s = file?.series?.ibov
  const diarios = (s?.points ?? []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && p[1] > 0)
  const ultimo = diarios.at(-1), anterior = diarios.at(-2)
  if (!ultimo || !anterior) return null
  const day = marketDate(ultimo[0])
  const barras = (s.intraday ?? []).filter(Array.isArray).map(([t, bid]) => ({ t, bid })).filter((p) => valida(p) && marketDate(p.t) === day).sort((a, b) => a.t - b.t)
  if (!barras.length) return null
  // A barra traz o horário em que começa; o último valor fica no fim dela.
  return { base: anterior[1], points: [...barras, { t: Math.max(ultimo[0], barras.at(-1).t + BARRA_IBOV_MS), bid: ultimo[1] }], day }
}

const br = (day) => day.split('-').reverse().join('/')
// O que o cartão desenha: { points, base, tone, note } ou null.
// Com o fechamento anterior, a linha leva a cor da variação. Sem ele, vai a série que houver, em cinza: ela não mede essa variação.
export function linhaDoCartao(item, { quotes, ibov, amostras, preview, spark }) {
  const dia = item.key === 'IBOV' ? linhaIbov(ibov) : ['USD', 'EUR', 'PAR'].includes(item.code) ? linhaCambio(item, quotes, amostras) : null
  if (dia) return { ...dia, tone: item.tone, note: `gráfico do dia ${br(dia.day)}, a partir do fechamento anterior` }
  if (preview) return { points: preview.points, tone: 'flat', note: `gráfico do dia ${br(preview.day)}` }
  if (!spark?.length) return null
  return { points: spark, tone: item.key === 'IBOV' ? 'flat' : item.tone, note: SPARK_NOTE[item.key] ? `${item.label.replace(/ 12m$/, '')}: ${SPARK_NOTE[item.key]}` : null }
}
