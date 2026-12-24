import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'

const result = buildSync({ entryPoints: [fileURLToPath(new URL('../src/HolidayNotice.jsx', import.meta.url))], bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react/jsx-runtime'] })
const module = { exports: {} }
new Function('require', 'module', 'exports', result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports)
const Notice = module.exports.default
const linha = (html) => html.match(/class="holiday-linha">([\s\S]*?<\/span>)<\/span>/)[1].replace(/<[^>]+>/g, '')

test('aviso mostra somente o próximo feriado e quantos dias faltam', () => {
  const original = Date.now
  Date.now = () => Date.parse('2026-11-08T15:00:00Z')
  try {
    const html = renderToStaticMarkup(createElement(Notice, { pracas: ['BR', 'NY', 'CN', 'JP'], hol: { pracas: ['BR'], loaded: true, ctx: { cn: { 2026: { off: new Map(), work: new Set() } } } } }))
    assert.match(html, /Próximo feriado:/)
    assert.match(html, /11\/11\/2026 · quarta-feira \(em 3 dias\)/)
    assert.match(html, /Veterans Day/)
    assert.doesNotMatch(html, /Proclamação da República|Thanksgiving|Feriados nos próximos/)
    assert.match(readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8'), /HolidayNotice hol=\{hol\} pracas=\{\['BR', 'NY', 'CN', 'JP'\]\}/)
  } finally { Date.now = original }
})

test('feriado de hoje e de amanhã dizem hoje e amanhã', () => {
  const original = Date.now
  try {
    Date.now = () => Date.parse('2026-11-11T15:00:00Z')
    const hoje = renderToStaticMarkup(createElement(Notice, { pracas: ['NY'], hol: { pracas: ['NY'], loaded: true } }))
    assert.match(hoje, /\(hoje\)/)
    assert.match(linha(hoje), / - hoje$/)
    Date.now = () => Date.parse('2026-11-10T15:00:00Z')
    const amanha = renderToStaticMarkup(createElement(Notice, { pracas: ['NY'], hol: { pracas: ['NY'], loaded: true } }))
    assert.match(amanha, /\(amanhã\)/)
    assert.match(linha(amanha), / - em 1 dia$/)
  } finally { Date.now = original }
})

// Formato pedido por Fernando em 24/12/2026: "Feriado 25/12 · Natal BR/EUA - em 1 dia".
test('linha do feriado conta os dias que faltam no fuso de São Paulo', () => {
  const original = Date.now
  const ver = (instante) => {
    Date.now = () => Date.parse(instante)
    return linha(renderToStaticMarkup(createElement(Notice, { pracas: ['BR', 'NY'], hol: { pracas: ['BR', 'NY'], loaded: true } })))
  }
  try {
    assert.match(ver('2026-12-24T15:00:00Z'), /^Feriado 25\/12 · Natal.* BR\/EUA - em 1 dia$/)
    assert.match(ver('2026-12-23T15:00:00Z'), / - em 2 dias$/)
    // 23h59 de 24/12 em São Paulo já é dia 25 em UTC: ainda falta 1 dia. Um minuto depois é hoje.
    assert.match(ver('2026-12-25T02:59:00Z'), /^Feriado 25\/12.* - em 1 dia$/)
    assert.match(ver('2026-12-25T03:00:00Z'), /^Feriado 25\/12.* - hoje$/)
    // Depois do Natal, o próximo é em outro ano.
    assert.match(ver('2026-12-26T15:00:00Z'), /^Feriado 01\/01 · .* - em 6 dias$/)
  } finally { Date.now = original }
})
