import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const css = await readFile(new URL('../src/Paleta.css', import.meta.url), 'utf8')

// D9: uma paleta só na raiz, pois a barra superior e os diálogos ficam fora de main.
function paleta(tema) {
  const seletor = `html:root[data-theme="${tema}"] {`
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

test('D9: preto e âmbar no escuro; claro azul-marinho bem claro com âmbar de destaque (24/12/2026)', () => {
  const escuro = paleta('dark')
  assert.deepEqual([escuro.bg, escuro.card, escuro.field, escuro.strong, escuro.orange, escuro.accent, escuro.focus],
    ['050505', '18181C', '0D0B09', '222228', 'FFB000', 'FFB000', 'FFC240'])
  const claro = paleta('light')
  assert.deepEqual([claro.bg, claro.card, claro.strong, claro.orange, claro.accent, claro.focus],
    ['EEF1F4', 'FFFFFF', '21394A', 'FFB000', '865500', '865500'])
  // PR #867: texto de aviso no claro segue o âmbar escuro legível, sem regredir.
  assert.equal(claro['warn-text'], '865500')
  assert.equal(claro.warn, 'FFB000', 'faixa de aviso continua âmbar viva')
  assert.doesNotMatch(css, /:not\(:has\(main\.app\[data-tab="resumo"\]\)\) \{[^}]*--p-/)
})

for (const tema of ['dark', 'light']) {
  test(`contraste da paleta única no tema ${tema}`, () => {
    const cores = paleta(tema)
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

// 26/12/2026: no escuro, o cartão subiu um tom e a linha escolhida da tabela ganhou fundo próprio.
test('escuro: linha escolhida e filtro escolhido mantêm a leitura', () => {
  const cores = paleta('dark')
  const razao = (frente, fundo) => {
    const [a, b] = [luminancia(cores[frente]), luminancia(cores[fundo])]
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  }
  for (const texto of ['fg', 'mut', 'accent', 'up', 'down']) {
    for (const fundo of ['card', 'surface-2', 'row-sel']) assert.ok(razao(texto, fundo) >= 4.5, `${texto} sobre ${fundo}`)
  }
  assert.ok(razao('on-sel', 'sel') >= 4.5)
  assert.ok(luminancia(cores['row-sel']) > luminancia(cores['surface-2']), 'a linha escolhida se distingue da linha sob o mouse')
  assert.match(css, /\.seg:not\(\.bn-fam, \.scale-seg\) button/)
})
