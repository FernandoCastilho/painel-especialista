import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/Paleta.css', import.meta.url), 'utf8')

// A exceção deve alcançar a raiz, pois a barra superior e os diálogos ficam fora de main.
function paleta(tema, foraDoMercado = false) {
  const guarda = foraDoMercado ? ':not(:has(main.app[data-tab="resumo"]))' : ''
  const seletor = `html:root[data-theme="${tema}"]${guarda} {`
  const bloco = css.split(seletor)[1]?.split('}')[0]
  assert.ok(bloco, seletor)
  return Object.fromEntries([...bloco.matchAll(/--p-([\w-]+):\s*#([\da-f]{6})/gi)]
    .map(([, nome, valor]) => [nome, valor.toUpperCase()]))
}

function luminancia(hex) {
  const [r, g, b] = hex.match(/../g).map(par => parseInt(par, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

test('Mercado mantém a base e as demais telas herdam as cores do Giro', () => {
  const mercado = paleta('dark')
  assert.equal(mercado.card, '121215')
  assert.equal(mercado.accent, 'FFB000')
  assert.equal(paleta('light').accent, '0D47C9')
  const escuro = paleta('dark', true)
  assert.deepEqual([escuro.card, escuro.field, escuro.strong, escuro.orange, escuro.accent],
    ['171A21', '0D0F14', '10254A', 'FF6200', 'FF9452'])
  const claro = paleta('light', true)
  assert.deepEqual([claro.bg, claro.strong, claro.orange, claro.accent],
    ['EFF3F8', '062C57', 'FF7400', '124F9D'])
})

for (const tema of ['dark', 'light']) {
  test(`contraste do Giro no tema ${tema}`, () => {
    const cores = { ...paleta(tema), ...paleta(tema, true) }
    const conferir = (frente, fundo, minimo = 4.5) => {
      const a = luminancia(cores[frente])
      const b = luminancia(cores[fundo])
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= minimo, `${frente} sobre ${fundo}`)
    }
    for (const fundo of ['bg', 'card', 'field', 'surface-2', 'accent-soft']) {
      for (const texto of ['fg', 'mut', 'accent']) conferir(texto, fundo)
    }
    conferir('on-orange', 'orange')
    conferir('on-strong', 'strong')
    conferir('on-strong', 'result-head')
    conferir('on-accent', 'accent')
    conferir('line-strong', 'field', 3)
  })
}
