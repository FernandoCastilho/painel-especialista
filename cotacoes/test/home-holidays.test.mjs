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
    Date.now = () => Date.parse('2026-11-10T15:00:00Z')
    const amanha = renderToStaticMarkup(createElement(Notice, { pracas: ['NY'], hol: { pracas: ['NY'], loaded: true } }))
    assert.match(amanha, /\(amanhã\)/)
  } finally { Date.now = original }
})
