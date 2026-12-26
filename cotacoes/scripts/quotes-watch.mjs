// Vigia da coleta de cotações: o agendamento do GitHub às vezes pula a partida do pregão (03/11/2026: coleta parada das 7h44
// às 11h15). De 10 em 10 min, no pregão (9h05 às 18h de Brasília, dias de pregão da B3), se o quotes.json da branch `data` tiver mais de
// 10 min e não houver coleta rodando ou na fila, dispara a coleta (quotes.yml), que fica ligada até o fim do pregão.
// Antes da abertura (4h a 9h04, dia de pregão) também liga a coleta da manhã se ela não rodou (ver quotesWatchDecision).
// O mesmo vigia avisa o dono (issue + Teams, em quotes-watch.yml) quando a cotação fica parada por 30 min dentro do pregão.
import { appendFile, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { antesDaAbertura, b3ClosedDay, fxSessionOpen, FX_ABERTURA as ABERTURA, saoPauloParts } from './data-schedules.mjs'

export const LIMITE_MIN = 10
// Relógio do pregão em Brasília: minuto do dia e se o câmbio está aberto (9h05 às 18h, dia de pregão da B3).
function pregao(now) {
  const p = saoPauloParts(now)
  return { min: Number(p.hour) * 60 + Number(p.minute), aberto: fxSessionOpen(now) }
}
// Antes da abertura (4h a 9h04, dia de pregão): o GitHub não disparou nenhuma partida da madrugada em 21 e 22/12/2026,
// e a tela abria o dia com o dado da véspera. Se a última coleta tem mais de 75 min e nada roda, liga a coleta, que fica
// esperando a abertura (quotes.yml) e coleta de hora em hora até lá.
export const LIMITE_ANTES_MIN = 75
export function quotesWatchDecision({ generatedAt, running = false, recent = false, now = Date.now() }) {
  if (antesDaAbertura(now)) {
    const idade = Number.isFinite(generatedAt) ? Math.round((now - generatedAt) / 60000) : Infinity
    if (idade <= LIMITE_ANTES_MIN) return { run: false, reason: `antes da abertura, coleta em dia (${idade} min)` }
    if (running) return { run: false, reason: `antes da abertura, coleta com ${idade} min, mas já há execução rodando ou na fila` }
    // Uma coleta que falha logo ao começar não pode virar laço de disparos de madrugada: espera 15 min entre tentativas.
    if (recent) return { run: false, reason: `antes da abertura, coleta com ${idade} min, mas houve tentativa há menos de 15 min` }
    return { run: true, reason: `antes da abertura, coleta parada há ${idade === Infinity ? '?' : idade} min: disparando` }
  }
  if (!fxSessionOpen(now)) return { run: false, reason: b3ClosedDay(now) === true ? 'sem pregão (fim de semana ou feriado da B3)' : 'fora do pregão' }
  const idade = Number.isFinite(generatedAt) ? Math.round((now - generatedAt) / 60000) : Infinity
  if (idade <= LIMITE_MIN) return { run: false, reason: `coleta em dia (${idade} min)` }
  if (running) return { run: false, reason: `coleta com ${idade} min, mas já há execução rodando ou na fila` }
  return { run: true, reason: `coleta parada há ${idade === Infinity ? '?' : idade} min: disparando` }
}

// Aviso ao dono: cotação parada há 30 min ou mais dentro do pregão. Devolve `alert`:
// - true: abrir a pendência (se ainda não houver uma aberta);
// - false: tudo em dia, pode fechar a pendência aberta;
// - null: não mexer (fora do pregão, feriado da B3, arquivo não lido ou atraso ainda abaixo de 30 min).
// "Parada" é a coleta sem publicar (generatedAt velho) ou uma cotação da tela (dólar, euro, iene, yuan, euro/dólar) retida pela régua de segurança (stale) há 30 min.
// O tempo só conta a partir da abertura (9h05): o que ficou parado antes do pregão não gera aviso às 9h06.
// Euro parado alerta sempre: a tela usa cotação direta (AwesomeAPI ou Yahoo), nunca cruzamento.
export const ALERTA_MIN = 30
// O yuan da tela (cnh) é uma conta entre dólar em reais e dólar em yuan; entra pelo horário da própria conta.
const PARES = { USDBRL: 'do dólar', EURBRL: 'do euro', JPYBRL: 'do iene', CNH: 'do yuan', EURUSD: 'da paridade euro/dólar' }
export function quotesAlertDecision({ generatedAt, quotes: pares, cnh, now = Date.now() }) {
  const quotes = { ...pares, ...(cnh ? { CNH: { ...cnh, timestamp: Number(cnh.timestamp) / 1000 } } : {}) }
  const idade = Number.isFinite(generatedAt) ? (now - generatedAt) / 60000 : null
  const retidos = Object.keys(PARES).filter((par) => {
    const q = quotes[par]
    if (!q) return false
    return q.stale || (Number.isFinite(Number(q.timestamp)) && now - Number(q.timestamp) * 1000 > 3600000)
  })
  // Arquivo sem o yuan: não dá para dizer que está tudo em dia, nem há quanto tempo falta.
  if (cnh === null && !retidos.length) return { alert: null, reason: 'yuan ausente no arquivo de cotações' }
  if (idade !== null && idade >= 0 && idade <= LIMITE_MIN && !retidos.length) return { alert: false, reason: `cotações em dia (coleta há ${Math.round(idade)} min)` }
  if (b3ClosedDay(now) === true) return { alert: null, reason: 'feriado no calendário da B3' }
  const { min, aberto } = pregao(now)
  if (!aberto) return { alert: null, reason: 'fora do pregão' }
  if (idade === null) return { alert: null, reason: 'não foi possível ler a data da última coleta; sem aviso para não dar alarme falso' }
  const desdeAbertura = min - ABERTURA
  if (Math.min(idade, desdeAbertura) >= ALERTA_MIN) return { alert: true, reason: `A coleta de cotações não publica nada novo há ${Math.round(idade)} min, em pleno pregão.` }
  for (const par of retidos) {
    const semValida = (now - Number(quotes[par].timestamp) * 1000) / 60000
    if (Number.isFinite(semValida) && Math.min(semValida, desdeAbertura) >= ALERTA_MIN) return { alert: true, reason: `A cotação ${PARES[par]} está parada há ${Math.round(semValida)} min, em pleno pregão: a fonte parou de atualizar esse par ou a régua de segurança está recusando o dado.` }
  }
  return { alert: null, reason: `atraso abaixo de ${ALERTA_MIN} min dentro do pregão` }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // QUOTES_FILE: quotes.json baixado da branch `data` pelo workflow (vazio ou ilegível = data desconhecida)
  let file = null
  try { file = JSON.parse(await readFile(process.env.QUOTES_FILE, 'utf8')) } catch { /* arquivo ilegível */ }
  const generatedAt = Number(file?.generatedAt ?? process.env.GENERATED_AT)
  const running = process.env.RUNNING === 'true'
  const recent = process.env.RECENT === 'true'
  const d = quotesWatchDecision({ generatedAt, running, recent })
  const a = quotesAlertDecision({ generatedAt, quotes: file?.quotes, cnh: file?.cnh })
  console.log('Cotações:', d.reason)
  console.log('Aviso ao dono:', a.alert === true ? `ABRIR. ${a.reason}` : a.alert === false ? `em dia (${a.reason})` : `nada a fazer (${a.reason})`)
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `run=${d.run}\nalert=${a.alert ?? ''}\nalert_reason=${a.reason.replace(/[\r\n]+/g, ' ')}\n`)
}
