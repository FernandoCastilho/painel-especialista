import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const carrega = (nome) => {
  const { outputFiles } = buildSync({ entryPoints: [fileURLToPath(new URL(`../src/${nome}.jsx`, import.meta.url))], bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react-dom', 'react/jsx-runtime'], loader: { '.css': 'empty' } })
  const module = { exports: {} }
  new Function('require', 'module', 'exports', outputFiles[0].text)(require, module, module.exports)
  return module.exports
}
const { default: Lampada, LampadaQuadro } = carrega('Lampada')
const Historico = carrega('FluxoHistorico').default
const historico = JSON.parse(readFileSync(new URL('./fixtures/fluxo-cambial.json', import.meta.url), 'utf8')).series.historico

test('lâmpada: botão com nome, fechado ao abrir a tela; sem leitura não há botão', () => {
  const html = renderToStaticMarkup(h(Lampada, { titulo: 'Fluxo', pontos: [null, 'Uma frase.'] }))
  assert.match(html, /^<span class="help lampada"><button type="button" aria-label="Leitura executiva: Fluxo" aria-expanded="false">/)
  assert.match(html, /<svg[^>]*aria-hidden="true"/)
  assert.doesNotMatch(html, /Uma frase/)
  assert.equal(renderToStaticMarkup(h(Lampada, { titulo: 'Fluxo', pontos: [false, null] })), '')
})

test('lâmpada em quadro: título de verdade, fechada por padrão, com o texto na página', () => {
  assert.match(renderToStaticMarkup(h(LampadaQuadro, { titulo: 'Resumo executivo', nivel: 'h4', id: 'r' }, 'texto')), /^<details class="lampada-quadro"><summary><svg.*<h4 id="r">Resumo executivo<\/h4><\/summary>texto<\/details>$/)
  assert.match(renderToStaticMarkup(h(LampadaQuadro, { titulo: 'x', aberto: true }, 'texto')), /^<details class="lampada-quadro" open="">/)
})

test('histórico do fluxo: 24 meses fechados mais o parcial, com valores na tabela', () => {
  const html = renderToStaticMarkup(h(Historico, { historico }))
  assert.equal((html.match(/class="fluxo-hist-barra /g) || []).length, 25)
  assert.equal((html.match(/ parcial" x=/g) || []).length, 1)
  assert.equal((html.match(/<tbody>.*<\/tbody>/s)[0].match(/<tr>/g) || []).length, 25)
  assert.doesNotMatch(html, /NaN|undefined/)
  assert.equal(renderToStaticMarkup(h(Historico, { historico: undefined })), '')
})
