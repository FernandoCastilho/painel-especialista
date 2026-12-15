import assert from 'node:assert/strict'
import test from 'node:test'
import { validateQuotes } from '../scripts/validate-lib.mjs'
import { buildBndes, fillSeriesFromPrevious } from '../scripts/bndes-lib.mjs'
import { buildMoedas, fillSeriesFromPrevious as fillMoedas, ld1CollectionDue, moedaUrl } from '../scripts/moedas-lib.mjs'

// Issue #819: silêncio 20h-4h de Brasília não é parada de coleta.
const quotesFile = generatedAt => ({ generatedAt, quotes: Object.fromEntries(['USDBRL','EURBRL','JPYBRL','USDCNH'].map(k => [k, { bid: 5, ask: 5.01, high: 5.02, low: 4.99, timestamp: generatedAt / 1000, pctChange: 0 }])) })
test('819: noite e madrugada dentro do silêncio não geram alerta de parada', () => {
  // Última coleta seg 14/12/2026 18h Brasília (21h UTC); leitura ter 01h30 Brasília.
  const last = Date.UTC(2026, 11, 14, 21), now = Date.UTC(2026, 11, 15, 4, 30)
  const findings = validateQuotes(quotesFile(last), now).filter(f => f.message.includes('parada'))
  assert.deepEqual(findings, [])
})
test('819: parada real em horário de coleta continua alertando', () => {
  const last = Date.UTC(2026, 11, 14, 13), now = Date.UTC(2026, 11, 15, 15) // seg 10h -> ter 12h Brasília
  const findings = validateQuotes(quotesFile(last), now).filter(f => f.message.includes('parada'))
  assert.equal(findings.length, 1)
})
test('819: série BNDES regredida não substitui o histórico publicado', () => {
  const prev = buildBndes({ TFB_60_30: '30/09/2026;14,968491' }, [], 1000)
  const fresh = buildBndes({ TFB_60_30: '23/04/2026;14,3356' }, [], 2000)
  const out = fillSeriesFromPrevious(fresh, prev)
  assert.equal(out.series.TFB_60_30.points.at(-1)[0], '2026-09-30')
  assert.equal(out.series.TFB_60_30.lastDate, '2026-09-30')
  assert.ok(out.stale.TFB_60_30)
  assert.match(out.errors.join(' '), /anterior ao publicado/)
})
test('LD1: janela trimestral 28 do mês anterior a 10 da vigência', () => {
  assert.equal(ld1CollectionDue(Date.UTC(2026, 11, 28, 15)), true)
  assert.equal(ld1CollectionDue(Date.UTC(2027, 0, 5, 15)), true)
  assert.equal(ld1CollectionDue(Date.UTC(2026, 11, 15, 15)), false)
  assert.equal(ld1CollectionDue(Date.UTC(2026, 10, 5, 15)), false)
})
test('LD1: faixa plausível e salto acima de 1 p.p. preservam o anterior', () => {
  const prev = buildMoedas({ LD1: '01/10/2026;-0,110000' }, [], 1000)
  const wild = buildMoedas({ LD1: '01/01/2027;9,500000' }, [], 2000)
  assert.equal(wild.series.LD1, undefined)
  const jump = buildMoedas({ LD1: '01/01/2027;1,500000' }, [], 2000)
  const out = fillMoedas(jump, prev)
  assert.deepEqual(out.series.LD1.points.at(-1), ['2026-10-01', -0.11])
  assert.match(out.errors.join(' '), /acima de 1 p\.p\./)
  assert.equal(moedaUrl('LD1'), 'https://www.bndes.gov.br/Moedas/umLD1.txt')
})
