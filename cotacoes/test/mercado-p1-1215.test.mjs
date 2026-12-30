import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { quoteAgeLabel } from '../src/quoteFreshness.js'
import { tapeItems, brentItem } from '../src/terminal.js'
import { ptaxLabel } from '../src/marketReturns.js'
import { fonteModulo } from './helpers/fonteModulo.mjs'
const src = f => ['Resumo.jsx','HistoryChart.jsx','FinameMateriais.jsx','KnowledgeMap.jsx'].includes(f) ? fonteModulo(f) : readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')
test('P1 Mercado: selo com idade, ticker e Brent sinalizados', () => {
  const now = Date.parse('2026-12-15T15:00:00Z')
  assert.match(quoteAgeLabel({ timestamp: now - 37 * 60000 }, now).text, /Dado antigo · há 37 min/)
  // 3 dias atrás, não 1 h: fora da janela de coleta, cotação de até 1 h antes do fim da janela é
  // referência neutra esperada (note null), e o teste quebrava à noite/fim de semana.
  const old = { bid: 5, ask: 5, high: 5, low: 5, pct: 1, timestamp: Date.now() - 3 * 24 * 60 * 60000, source: 'USD' }
  assert.match(tapeItems({ USD: old }, []).find(i => i.code === 'USD').note, /Dado antigo · há/)
  assert.match(brentItem({ benchmark: 'Brent', kind: 'spot', unit: 'USD/barril', value: 60, observationDate: '2026-12-01', points: [] }).note, /dado antigo/)
})
test('P1 Mercado: código textual, cor da variação, período e unidades', () => {
  assert.match(src('TerminalDesk.jsx'), /pair\.join\('\/'\)/)
  assert.match(src('Resumo.jsx'), /\{series\}\/BRL<\/b>/)
  assert.match(src('TerminalDesk.jsx'), /tone=\{linha\.tone\}/)
  assert.doesNotMatch(src('TerminalDesk.jsx'), /sparkTone\(points\)/)
  assert.match(src('TerminalDesk.jsx'), /período do gráfico|mín\/máx do dia/)
  assert.doesNotMatch(src('TerminalDesk.jsx'), /máx\. gráfico/)
  assert.match(src('Resumo.jsx'), /CDS em pb|sem PTAX|market-legend/)
  assert.equal(ptaxLabel({ cross: true }), 'referência cruzada')
})
