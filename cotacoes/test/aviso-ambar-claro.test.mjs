import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { paletas } from '../../docs/design-system/cores.mjs'

// Contraste WCAG entre duas cores #RRGGBB.
function luminancia(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contraste = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

test('texto de aviso tem contraste de 4,5:1 nos dois temas, no Painel e no Mercado', () => {
  const todas = paletas()
  for (const tela of ['painel', 'mercado']) {
    for (const tema of ['escuro', 'claro']) {
      const p = todas[tela][tema]
      for (const fundo of ['--p-card', '--p-bg']) {
        if (!p[fundo]) continue
        assert.ok(contraste(p['--p-warn-text'], p[fundo]) >= 4.5,
          `${tela} ${tema}: --p-warn-text sobre ${fundo} abaixo de 4,5:1`)
      }
    }
  }
})

test('nas calculadoras, --warn usa o tom de texto de aviso, não o âmbar de superfície', async () => {
  const css = await readFile(new URL('../src/Paleta.css', import.meta.url), 'utf8')
  assert.match(css, /--warn:var\(--p-warn-text\);/)
  assert.doesNotMatch(css, /--warn:var\(--p-warn\);/)
})

test('o ponto de exclamação do alerta do Comparador tem 4,5:1 sobre o âmbar nos quatro temas', async () => {
  const css = await readFile(new URL('../src/CalcPattern-comparador.css', import.meta.url), 'utf8')
  assert.match(css, /background:var\(--cp-alert-line\); color:var\(--p-on-orange/)
  const todas = paletas()
  for (const tela of ['painel', 'mercado']) {
    for (const tema of ['escuro', 'claro']) {
      const p = todas[tela][tema]
      assert.ok(contraste(p['--p-on-orange'], p['--p-warn']) >= 4.5, `${tela} ${tema}: exclamação abaixo de 4,5:1`)
    }
  }
})
