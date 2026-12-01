import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/Terminal.css', import.meta.url), 'utf8')
const panel = readFileSync(new URL('../src/TerminalDesk.jsx', import.meta.url), 'utf8')

// Só a faixa de Notícias no Resumo transborda horizontalmente.
test('Notícias mantém uma linha rolável com alvos de toque de 44px', () => {
  const faixa = css.match(/\.terminal-news \.desk-tabs\s*\{([^}]+)\}/)?.[1] ?? ''
  const botoes = css.match(/\.terminal-news \.desk-tabs button\s*\{([^}]+)\}/)?.[1] ?? ''
  assert.match(faixa, /flex-wrap:\s*nowrap/)
  assert.match(faixa, /overflow-x:\s*auto/)
  assert.match(botoes, /flex:\s*0 0 auto/)
  assert.match(botoes, /min-height:\s*44px/)
})

test('abas preservam seleção, foco e navegação por setas, Home e End', () => {
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) assert.ok(panel.includes(`e.key === '${key}'`))
  assert.match(panel, /tabRefs\.current\[next\]\?\.focus\(\)/)
  assert.match(panel, /role="tablist"/)
  assert.match(panel, /role="tab" aria-selected=/)
  assert.match(panel, /role: 'tabpanel'/)
})
