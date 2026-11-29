import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/MediaMercado.jsx', import.meta.url))],
  bundle: true, format: 'cjs', jsx: 'automatic', external: ['react', 'react/jsx-runtime'], write: false,
})
const module = { exports: {} }
runInNewContext(outputFiles[0].text, { module, exports: module.exports, require })
const MediaMercado = module.exports.default

test('Média do mercado mantém a taxa anual e exibe a equivalente mensal para Empresas e Pessoas', () => {
  const market = { series: {
    20715: [['2025-10', 20], ['2026-10', 21.29]],
    20718: [['2026-10', 0]],
    20716: [['2026-10', 100]],
  } }
  const render = segId => renderToStaticMarkup(createElement(MediaMercado, { market, segId, label: segId }))
  const pj = render('pj'), pf = render('pf')
  assert.match(pj, /% a\.a\.<\/th><th scope="col">% a\.m\.<\/th>/)
  assert.match(pj, /colSpan="5"/i)
  assert.match(pj, /Todas as linhas<\/th><td>21,29%<\/td><td>1,62%<\/td>/)
  assert.match(pj, /Recursos livres<\/th><td>0,00%<\/td><td>0,00%<\/td>/)
  assert.match(pj, /Recursos direcionados<\/th><td>—<\/td><td>—<\/td>/)
  assert.match(pj, /\+1,29 p\.p\./)
  assert.match(pf, /Todas as linhas<\/th><td>100,00%<\/td><td>5,95%<\/td>/)
})
