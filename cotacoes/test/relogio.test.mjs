import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import relogio, { CRON_PRINCIPAL, CRON_RESERVA, handleScheduled } from '../relogio/relogio.mjs'

const env = { GITHUB_TOKEN: 'token-de-teste' }
const principal = (data) => ({ cron: CRON_PRINCIPAL, scheduledTime: Date.parse(`${data}T11:50:00Z`) })
const reserva = (data = '2026-12-30') => ({ cron: CRON_RESERVA, scheduledTime: Date.parse(`${data}T12:20:00Z`) })

function fetchFalso(respostas) {
  const chamadas = []
  const fetchImpl = async (url, opcoes = {}) => {
    chamadas.push({ url, opcoes })
    const resposta = respostas.shift()
    if (resposta instanceof Error) throw resposta
    return {
      status: resposta?.status ?? 204,
      json: async () => resposta?.json ?? {},
    }
  }
  return { chamadas, fetchImpl }
}

test('relógio: expressões de cron em UTC com MON-FRI', async () => {
  assert.equal(CRON_PRINCIPAL, '50 11 * * MON-FRI')
  assert.equal(CRON_RESERVA, '20 12 * * MON-FRI')
  const wrangler = await readFile(new URL('../relogio/wrangler.toml', import.meta.url), 'utf8')
  assert.match(wrangler, /crons = \["50 11 \* \* MON-FRI", "20 12 \* \* MON-FRI"\]/)
  assert.match(wrangler, /workers_dev = false/)
  assert.equal(typeof relogio.scheduled, 'function')
  assert.equal(relogio.fetch, undefined)
})

test('relógio: dia comum dispara quotes.yml na main às 8h50', async () => {
  const { chamadas, fetchImpl } = fetchFalso([{ status: 204 }])
  const resultado = await handleScheduled(principal('2026-12-30'), env, fetchImpl)
  assert.equal(resultado.disparou, true)
  assert.equal(chamadas.length, 1)
  assert.match(chamadas[0].url, /\/actions\/workflows\/quotes\.yml\/dispatches$/)
  assert.equal(chamadas[0].opcoes.method, 'POST')
  assert.deepEqual(JSON.parse(chamadas[0].opcoes.body), { ref: 'main' })
  assert.equal(chamadas[0].opcoes.headers.authorization, 'Bearer token-de-teste')
})

test('relógio: feriado B3 de 2026 e de 2027 não dispara', async () => {
  for (const data of ['2026-12-25', '2027-01-01']) {
    const { chamadas, fetchImpl } = fetchFalso([])
    const resultado = await handleScheduled(principal(data), env, fetchImpl)
    assert.equal(resultado.disparou, false, data)
    assert.equal(chamadas.length, 0, data)
  }
})

test('relógio: fim de semana não dispara', async () => {
  const { chamadas, fetchImpl } = fetchFalso([])
  const resultado = await handleScheduled(principal('2027-01-02'), env, fetchImpl) // sábado
  assert.equal(resultado.disparou, false)
  assert.equal(chamadas.length, 0)
})

test('relógio: 2028 sem calendário conferido não dispara e registra erro', async () => {
  const { chamadas, fetchImpl } = fetchFalso([])
  const erros = []
  const original = console.error
  console.error = (...args) => erros.push(args.join(' '))
  try {
    const resultado = await handleScheduled(principal('2028-01-03'), env, fetchImpl) // segunda
    assert.equal(resultado.disparou, false)
  } finally {
    console.error = original
  }
  assert.equal(chamadas.length, 0)
  assert.match(erros.join('\n'), /sem calendário B3 conferido/)
})

test('relógio reserva: coleta rodando ou na fila não dispara de novo', async () => {
  for (const status of ['in_progress', 'queued']) {
    const { chamadas, fetchImpl } = fetchFalso([
      { status: 200, json: { workflow_runs: [{ status, conclusion: null, created_at: '2026-12-30T11:55:00Z' }] } },
    ])
    const resultado = await handleScheduled(reserva(), env, fetchImpl)
    assert.equal(resultado.disparou, false, status)
    assert.equal(chamadas.length, 1, status)
  }
})

test('relógio reserva: sucesso criado desde as 8h50 não dispara de novo', async () => {
  const { chamadas, fetchImpl } = fetchFalso([
    { status: 200, json: { workflow_runs: [{ status: 'completed', conclusion: 'success', created_at: '2026-12-30T11:50:00Z' }] } },
  ])
  const resultado = await handleScheduled(reserva(), env, fetchImpl)
  assert.equal(resultado.disparou, false)
  assert.equal(chamadas.length, 1)
})

test('relógio reserva: sem coleta desde as 8h50 dispara', async () => {
  const { chamadas, fetchImpl } = fetchFalso([
    { status: 200, json: { workflow_runs: [{ status: 'completed', conclusion: 'success', created_at: '2026-12-29T11:55:00Z' }] } },
    { status: 204 },
  ])
  const resultado = await handleScheduled(reserva(), env, fetchImpl)
  assert.equal(resultado.disparou, true)
  assert.equal(chamadas.length, 2)
  assert.match(chamadas[1].url, /\/dispatches$/)
})

test('relógio reserva: leitura com erro dispara mesmo assim', async () => {
  for (const leitura of [new Error('rede caiu'), { status: 500 }]) {
    const { chamadas, fetchImpl } = fetchFalso([leitura, { status: 204 }])
    const resultado = await handleScheduled(reserva(), env, fetchImpl)
    assert.equal(resultado.disparou, true)
    assert.equal(chamadas.length, 2)
  }
})

test('relógio: registra motivo de disparar e de não disparar', async () => {
  const registros = []
  const original = console.log
  console.log = (...args) => registros.push(args.join(' '))
  try {
    await handleScheduled(principal('2026-12-30'), env, fetchFalso([{ status: 204 }]).fetchImpl)
    await handleScheduled(principal('2026-12-25'), env, fetchFalso([]).fetchImpl)
    await handleScheduled(reserva(), env, fetchFalso([
      { status: 200, json: { workflow_runs: [{ status: 'in_progress', conclusion: null, created_at: '2026-12-30T11:55:00Z' }] } },
    ]).fetchImpl)
  } finally {
    console.log = original
  }
  assert.deepEqual(registros, [
    'Relógio de cotações: disparou — disparo principal das 8h50',
    'Relógio de cotações: não disparou — dia sem pregão B3',
    'Relógio de cotações: não disparou — coleta rodando, na fila ou já concluída desde as 8h50',
  ])
})

test('relógio: disparo recusado lança erro sem vazar a chave', async () => {
  const { fetchImpl } = fetchFalso([{ status: 403 }])
  await assert.rejects(
    handleScheduled(principal('2026-12-30'), env, fetchImpl),
    (erro) => {
      assert.match(erro.message, /HTTP 403/)
      assert.doesNotMatch(erro.message, /token-de-teste/)
      return true
    },
  )
})
