import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Suspense } from 'react'

test('BNDES: o cabeçalho não repete a linha Finame Materiais; o seletor mantém a modalidade', async () => {
  const require = createRequire(import.meta.url)
  const { code } = await transform(readFileSync(new URL('../src/BndesWorkspace.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
  const module = { exports: {} }
  const React = require('react')
  runInNewContext(code, { module, require: n => n.endsWith('.css') ? {} : n === './CalcBack.jsx' ? () => null : n === './bndesMemoria.js' ? { lerVisita: () => null } : n === 'react' ? { ...React, lazy: () => ({ profileControl }) => profileControl ?? null } : require(n), exports: module.exports })
  const render = profile => renderToStaticMarkup(createElement(Suspense, {}, createElement(module.exports.default, { profile })))
  const defaultPage = render('finame-materiais')
  const title = defaultPage.match(/<h2 id="bw-title">(.*?)<\/h2>/)?.[1]
  assert.ok(title)
  // Nome em texto no lugar do logotipo, como no Capital de Giro (desenho aprovado em 28/12/2026).
  assert.equal(title, '<b>BNDES</b>')
  assert.doesNotMatch(title, /Finame Materiais/)
  assert.match(defaultPage, /<option value="finame-materiais" selected="">Finame Materiais Industrializados<\/option>/)
  assert.match(render('bndes-tlp-exigivel'), /<span>Financiamentos<\/span><\/h2>/)
})
