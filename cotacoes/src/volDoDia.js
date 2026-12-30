import { b3ClosedDay } from '../scripts/data-schedules.mjs'

// Vol do dia: compara a amplitude de hoje com a média dos 20 pregões anteriores e estima a volatilidade ao ano.
// Hoje e histórico saem da mesma fonte (AwesomeAPI) e da mesma janela: o dia dela vira às 21h de Brasília (00h UTC).
export const PREGOES = 20
export const CALMO = 0.75, AGITADO = 1.25 // nos últimos 2 anos do dólar: 36% dos dias abaixo de 0,75 e 23% a partir de 1,25
const FECHADO_UTC = 20 // 17h de Brasília: antes disso o dia ainda pode andar e a última leitura não serve de dia completo
const DIA = 864e5

const diaDaFonte = (t) => Math.floor(t / DIA)
// Meio-dia UTC do dia da fonte cai no mesmo dia em Brasília: evita que 22h de segunda conte como segunda.
const semPregao = (dia) => b3ClosedDay(dia * DIA + DIA / 2) === true
const faixaValida = (p) => Number.isFinite(p?.t) && p.low > 0 && p.high >= p.low && Number.isFinite(p.high)
const passouDas17 = (t) => new Date(t).getUTCHours() >= FECHADO_UTC

const amplitude = (p) => (p.high / p.low - 1) * 100
// Parkinson: variância diária pela máxima e pela mínima.
const variancia = (p) => Math.log(p.high / p.low) ** 2 / (4 * Math.LN2)
// Fechamento a fechamento: o yuan é dólar em reais ÷ dólar em yuan, e a máxima e a mínima dele juntam os extremos das duas
// pontas, que não acontecem na mesma hora. A conta pela máxima e pela mínima sairia alta (14,2% contra 11,4% em 30/12/2026).
const varianciaFechamento = (dias) => media(dias.slice(1).map((p, i) => Math.log(p.bid / dias[i].bid) ** 2))
const media = (v) => v.reduce((s, x) => s + x, 0) / v.length
const aoAno = (varDia) => Math.sqrt(varDia * 252) * 100

// Os 20 últimos pregões completos antes do dia da cotação, ou null se faltar histórico recente.
export function pregoesAnteriores(pontos, t, n = PREGOES) {
  const hoje = diaDaFonte(t)
  const dias = (pontos ?? [])
    .filter((p) => faixaValida(p) && diaDaFonte(p.t) < hoje && passouDas17(p.t) && !semPregao(diaDaFonte(p.t)))
    .sort((a, b) => a.t - b.t).slice(-n)
  if (dias.length < n || hoje - diaDaFonte(dias.at(-1).t) > 7 || hoje - diaDaFonte(dias[0].t) > 45) return null
  return dias
}

// quote: cotação do cartão ou da linha. Com cotação de reserva (Yahoo, BCE), retida ou de dia sem pregão, a amplitude de hoje não
// entra, porque misturaria fontes: em 30/12/2026, o euro da reserva daria "agitado" (1,26) e o da fonte principal, "normal" (1,04).
// Nesse caso o estado é 'sem-leitura': ficam o dia comum e a faixa de 1 mês, que vêm do histórico da fonte principal.
export function volDoDia(quote, serie) {
  if (!quote || !(quote.bid > 0) || !Number.isFinite(quote.timestamp) || (serie?.source && quote.source && serie.source !== quote.source)) return null
  const hoje = { t: quote.timestamp, high: quote.high, low: quote.low }
  const motivo = quote.fallback || quote.stale || quote.directSource || quote.pernaReserva || !faixaValida(hoje) ? 'reserva' : semPregao(diaDaFonte(hoje.t)) ? 'sem-pregao' : null
  const dias = pregoesAnteriores(serie?.points, hoje.t)
  const fechamentos = quote.cross ? pregoesAnteriores(serie?.points, hoje.t, PREGOES + 1) : null
  if (!dias || (quote.cross && !fechamentos)) return null
  const normal = media(dias.map(amplitude))
  if (!(normal > 0)) return null
  const vezes = motivo ? null : amplitude(hoje) / normal
  const completo = passouDas17(hoje.t)
  // A amplitude só cresce ao longo do dia: "agitado" vale a qualquer hora; "calmo" e "normal", só depois das 17h.
  const estado = motivo ? 'sem-leitura' : vezes >= AGITADO ? 'agitado' : !completo ? 'em-curso' : vezes < CALMO ? 'calmo' : 'normal'
  const vol20 = aoAno(fechamentos ? varianciaFechamento(fechamentos) : media(dias.map(variancia)))
  const passo = vol20 / 100 * Math.sqrt(1 / 12)
  return {
    estado, motivo, completo, vezes, hoje: motivo ? null : amplitude(hoje), normal, vol20,
    // Em centavos, com a amplitude média aplicada à mínima de hoje: a mesma régua para os dois, na proporção de `vezes`.
    centavos: { hoje: motivo ? null : (quote.high - quote.low) * 100, normal: normal * (motivo ? quote.bid : quote.low) },
    mes: { preco: quote.bid, baixo: quote.bid * Math.exp(-passo), alto: quote.bid * Math.exp(passo), porMilhao: (Math.exp(passo) - Math.exp(-passo)) / 2 * quote.bid * 1e6 },
  }
}

export const VOL_TITULO = { agitado: 'Dia agitado', normal: 'Dia normal', calmo: 'Dia calmo', 'em-curso': 'Sem agitação até agora', 'sem-leitura': 'Hoje sem comparação' }
