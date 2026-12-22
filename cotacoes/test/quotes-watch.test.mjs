import test from 'node:test'
import assert from 'node:assert/strict'
import { quotesWatchDecision } from '../scripts/quotes-watch.mjs'

test('vigia das cotações: só no pregão, dispara com mais de 15 min sem coleta e nada rodando', () => {
  const at = (iso, minAgo, running = false) => quotesWatchDecision({ generatedAt: Date.parse(iso) - minAgo * 60000, running, now: Date.parse(iso) })
  assert.equal(at('2026-11-03T14:15:00Z', 211).run, true) // 11h15 de Brasília, coleta das 7h44 (caso real)
  assert.equal(at('2026-11-03T14:15:00Z', 10).run, false) // em dia
  assert.equal(at('2026-11-03T14:15:00Z', 211, true).run, false) // já há coleta rodando
  assert.equal(at('2026-11-03T12:04:59Z', 300).run, true) // 9h04 com coleta velha: liga a coleta, que espera a abertura
  assert.equal(at('2026-11-03T12:05:00Z', 300).run, true) // início exato 9h05
  assert.equal(at('2026-11-03T21:00:00Z', 300).run, true) // fechamento preservado
  assert.equal(at('2026-11-03T21:15:00Z', 300).run, false) // 18h15: depois do pregão
  assert.equal(at('2026-11-07T15:00:00Z', 300).run, false) // sábado
  assert.equal(quotesWatchDecision({ generatedAt: NaN, now: Date.parse('2026-11-03T15:00:00Z') }).run, true) // arquivo ilegível
})

test('vigia das cotações: feriado da B3 não religa a coleta', () => {
  const d = quotesWatchDecision({ generatedAt: Date.parse('2026-11-20T12:00:00Z'), now: Date.parse('2026-11-20T15:00:00Z') })
  assert.equal(d.run, false)
  assert.match(d.reason, /feriado/)
})

test('vigia das cotações: antes da abertura liga a coleta se a madrugada não rodou (21 e 22/12/2026)', () => {
  const at = (iso, minAgo, running = false) => quotesWatchDecision({ generatedAt: Date.parse(iso) - minAgo * 60000, running, now: Date.parse(iso) })
  // 22/12/2026 7h13 de Brasília: última coleta às 23h39 da véspera
  assert.equal(at('2026-12-22T10:13:00Z', 454).run, true)
  assert.equal(at('2026-12-22T10:13:00Z', 454, true).run, false) // já há coleta esperando a abertura
  assert.equal(at('2026-12-22T10:13:00Z', 60).run, false) // coletou há 1 h: em dia
  assert.equal(quotesWatchDecision({ generatedAt: Date.parse('2026-12-22T02:39:00Z'), recent: true, now: Date.parse('2026-12-22T10:13:00Z') }).run, false) // tentativa há menos de 15 min
  assert.equal(at('2026-12-22T10:13:00Z', 75).run, false) // limite de 75 min
  assert.equal(at('2026-12-22T10:13:00Z', 76).run, true)
  assert.equal(at('2026-12-22T07:00:00Z', 454).run, true) // 4h00 em ponto
  assert.equal(at('2026-12-22T06:50:00Z', 454).run, false) // 3h50: silêncio da madrugada
  assert.equal(at('2026-12-19T10:13:00Z', 2000).run, false) // sábado
  assert.equal(at('2026-12-25T10:13:00Z', 2000).run, false) // Natal, sem pregão
})
