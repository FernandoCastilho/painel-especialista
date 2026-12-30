import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fonteModulo } from './helpers/fonteModulo.mjs'

// Pedido do Fernando (24/11/2026): histórico em 12 meses com média, referência de mercado e premissas recolhidas,
// e o ícone do WhatsApp ao lado do envelope copiando o quadro da cotação como imagem.
const finame = fonteModulo('FinameMateriais.jsx')
const compara = readFileSync(new URL('../src/BndesCompare.jsx', import.meta.url), 'utf8')
const imagem = readFileSync(new URL('../src/cotacaoImagem.js', import.meta.url), 'utf8')

test('histórico dos indexadores fica em 12 meses, sem filtros, com média no rodapé', () => {
  assert.match(finame, /<ComparaSeries compactHelp fixo items=\{historyChart\}[^>]*period=\{\{ preset: 12, custom: null \}\}/)
  assert.match(finame, /const historyChart = \[serieDiPre\(res \? diNoPrazo : null, prazo\), \.\.\.historyRates\]/)
  assert.match(compara, /\{!fixo && <ChartFilters/)
  assert.match(compara, /Média dos últimos 12 meses/)
})

test('referência de mercado e fluxo de pagamentos viram blocos recolhíveis', () => {
  const history = finame.slice(finame.indexOf('title="Histórico dos indexadores"'))
  assert.match(history, /<ReferenciaMercado tipos=/)
  assert.doesNotMatch(history, /referencia=/)
  assert.match(finame, /<BndesQuadro id="bq-fluxo" icone="fluxo" titulo="Fluxo de pagamentos"/)
})

test('WhatsApp e e-mail têm cada um o seu ícone, sempre no cenário escolhido', () => {
  // A comparação de 2 custos saiu: não há mais "só na cotação única" — a imagem é do cenário escolhido da grade.
  assert.doesNotMatch(finame, /!comparar/)
  assert.match(finame, /<EmailEnvelope .*\s*<EmailEnvelopePdf .*\s*<\/BndesEnvios>\s*<BndesEnvios canal="whatsapp".*\s*<WhatsAppPdf .*\s*<WhatsAppCotacao dados=\{imagemDados\} \/>\s*<\/BndesEnvios>/)
})

test('a imagem só desenha textos prontos, sem conta nova', () => {
  assert.doesNotMatch(imagem, /import .*(finame|cet|simular)/i)
})
