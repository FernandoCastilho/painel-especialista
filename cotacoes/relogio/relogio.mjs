/* global console, fetch */
import { b3ClosedDay } from '../scripts/data-schedules.mjs'

export const CRON_PRINCIPAL = '50 11 * * MON-FRI' // 8h50 em São Paulo (UTC-3)
export const CRON_RESERVA = '20 12 * * MON-FRI' // 9h20 em São Paulo (UTC-3)

const API = 'https://api.github.com/repos/FernandoCastilho/painel-especialista/actions/workflows/quotes.yml'
const ATIVOS = new Set(['queued', 'in_progress', 'waiting', 'requested', 'pending'])

function cabecalhos(env) {
  if (!env?.GITHUB_TOKEN) throw new Error('Segredo GITHUB_TOKEN ausente no Worker relogio-cotacoes')
  return {
    accept: 'application/vnd.github+json',
    authorization: `Bearer ${env.GITHUB_TOKEN}`,
    'x-github-api-version': '2022-11-28',
    'user-agent': 'relogio-cotacoes',
  }
}

async function disparar(env, fetchImpl) {
  const resposta = await fetchImpl(`${API}/dispatches`, {
    method: 'POST',
    headers: { ...cabecalhos(env), 'content-type': 'application/json' },
    body: JSON.stringify({ ref: 'main' }),
  })
  if (resposta.status < 200 || resposta.status >= 300) {
    throw new Error(`GitHub recusou o disparo de quotes.yml: HTTP ${resposta.status}`)
  }
}

async function reservaNecessaria(env, fetchImpl, scheduledTime) {
  try {
    const resposta = await fetchImpl(`${API}/runs?branch=main&per_page=20`, {
      headers: cabecalhos(env),
    })
    if (resposta.status < 200 || resposta.status >= 300) return true
    const dados = await resposta.json()
    const execucoes = Array.isArray(dados?.workflow_runs) ? dados.workflow_runs : null
    if (!execucoes) return true
    if (execucoes.some((execucao) => ATIVOS.has(execucao?.status))) return false
    const desde = scheduledTime - 30 * 60 * 1000 // 8h50 de hoje, 30 min antes da reserva
    return !execucoes.some((execucao) =>
      execucao?.status === 'completed' &&
      execucao?.conclusion === 'success' &&
      Date.parse(execucao?.created_at ?? '') >= desde)
  } catch {
    return true // leitura falhou: pior caso é uma coleta a mais
  }
}

function decisao(disparou, motivo) {
  console.log(`Relógio de cotações: ${disparou ? 'disparou' : 'não disparou'} — ${motivo}`)
  return { disparou, motivo }
}

export async function handleScheduled(event, env, fetchImpl = fetch, closedDay = b3ClosedDay) {
  const scheduledTime = event?.scheduledTime ?? Date.now()
  const fechado = closedDay(scheduledTime)
  if (fechado === true) return decisao(false, 'dia sem pregão B3')
  if (fechado === null) {
    console.error('Relógio de cotações: ano sem calendário B3 conferido; disparo suspenso')
    return decisao(false, 'ano sem calendário B3 conferido')
  }
  if (event?.cron === CRON_PRINCIPAL) {
    await disparar(env, fetchImpl)
    return decisao(true, 'disparo principal das 8h50')
  }
  if (event?.cron === CRON_RESERVA) {
    if (!await reservaNecessaria(env, fetchImpl, scheduledTime)) {
      return decisao(false, 'coleta rodando, na fila ou já concluída desde as 8h50')
    }
    await disparar(env, fetchImpl)
    return decisao(true, 'disparo reserva das 9h20')
  }
  console.error(`Relógio de cotações: cron desconhecido ${event?.cron ?? '(ausente)'}`)
  return decisao(false, 'cron desconhecido')
}

export default {
  scheduled(event, env) {
    return handleScheduled(event, env)
  },
}
