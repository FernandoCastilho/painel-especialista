// Item 55: campo de data avisa quando a data não existe, na tela e não só no parser.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import React from 'react'
import { hookRenderer } from './helpers/hooks.mjs'
import * as dateBr from '../src/dateBr.js'
const require = createRequire(import.meta.url)
const nodes = (n) => Array.isArray(n) ? n.flatMap(nodes) : n && typeof n === 'object' ? [n, ...nodes(n.props?.children)] : []

async function campo(t, { inicial = '2026-12-29', opcional = false } = {}) {
  let valor = inicial
  const emitidos = []
  const deps = { react: React, './dateBr.js': dateBr }
  const code = (await transform(await readFile(new URL('../src/DateBR.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' })).code
  const module = { exports: {} }
  runInNewContext(code, { module, exports: module.exports, require: (n) => deps[n] ?? require(n) })
  const render = hookRenderer(() => module.exports.default({ id: 'data', value: valor, opcional, onChange: (v) => { valor = v; emitidos.push(v) } }))
  t.after(() => render.close())
  await render.settle()
  const input = () => nodes(render.value).find((n) => n.type === 'input' && n.props.type === 'text')
  const aviso = () => nodes(render.value).find((n) => n.props?.className === 'date-br-erro')
  const digitar = async (texto) => { input().props.onFocus(); await render.settle(); input().props.onChange({ target: { value: texto }, nativeEvent: {} }); await render.settle() }
  const sair = async () => { input().props.onBlur(); await render.settle() }
  const externo = async (v) => { valor = v; render.render(); await render.settle() }
  return { render, input, aviso, digitar, sair, externo, emitidos, valor: () => valor }
}

test('31/02, 31/04 e 29/02 em ano comum: texto fica, aviso aparece e resultado anterior sai', async (t) => {
  for (const invalida of ['31/02/2027', '31/04/2027', '29/02/2027']) {
    const c = await campo(t)
    await c.digitar(invalida)
    assert.equal(c.input().props.value, invalida, 'texto digitado fica no campo')
    assert.ok(c.aviso(), 'aviso no campo')
    assert.equal(c.input().props['aria-invalid'], true)
    assert.equal(c.valor(), '', 'data anterior não fica como se fosse a nova')
    await c.sair()
    assert.equal(c.input().props.value, invalida, 'ao sair, a data anterior não volta sozinha')
    assert.ok(c.aviso())
  }
})

test('29/02/2028 existe e é aceita; corrigir a inválida some o aviso e refaz', async (t) => {
  const c = await campo(t)
  await c.digitar('31/02/2027')
  assert.ok(c.aviso())
  await c.digitar('29/02/2028')
  assert.equal(c.aviso(), undefined)
  assert.equal(c.valor(), '2028-02-29')
  await c.sair()
  assert.equal(c.input().props.value, '29/02/2028')
})

test('data incompleta avisa ao sair; apagar o campo segue igual a hoje', async (t) => {
  const c = await campo(t)
  await c.digitar('15/01')
  await c.sair()
  assert.equal(c.input().props.value, '15/01')
  assert.ok(c.aviso(), 'incompleta também avisa')
  assert.equal(c.valor(), '')
  await c.digitar('')
  await c.sair()
  assert.equal(c.aviso(), undefined)
  assert.equal(c.input().props.value, '')
})

test('campo opcional: inválida avisa no campo e não vira sem data em silêncio', async (t) => {
  const c = await campo(t, { inicial: '2027-01-15', opcional: true })
  await c.digitar('31/02/2027')
  await c.sair()
  assert.ok(c.aviso())
  assert.equal(c.input().props.value, '31/02/2027')
  assert.equal(c.valor(), '2027-01-15', 'opcional mantém a anterior declarada pelo aviso, sem calcular como sem data')
})

// Parecer do NexoClaude de 29/12/2026, ajuste 2: o aviso não fica preso quando
// a data muda por fora do campo.
test('Limpar depois de data impossível: campo volta ao padrão e o aviso some', async (t) => {
  const c = await campo(t)
  await c.digitar('31/02/2027')
  await c.sair()
  assert.ok(c.aviso())
  await c.externo('2026-12-30') // Limpar volta ao padrão (hoje)
  assert.equal(c.aviso(), undefined)
  assert.equal(c.input().props.value, '30/12/2026')
  assert.equal(c.input().props['aria-invalid'], undefined)
})

test('remover linha depois de data impossível: campo acompanha a linha seguinte', async (t) => {
  const c = await campo(t)
  await c.digitar('31/02/2027')
  await c.sair()
  assert.ok(c.aviso())
  await c.externo('2027-03-15') // a linha seguinte ocupa o lugar da removida
  assert.equal(c.aviso(), undefined)
  assert.equal(c.input().props.value, '15/03/2027')
})

test('campo opcional limpo por fora depois de data impossível: aviso some e fica em branco', async (t) => {
  const c = await campo(t, { inicial: '2027-01-15', opcional: true })
  await c.digitar('31/02/2027')
  await c.sair()
  assert.ok(c.aviso())
  await c.externo('')
  assert.equal(c.aviso(), undefined)
  assert.equal(c.input().props.value, '')
})

// Parecer de 29/12/2026, ajuste 1: a Data da formalização do BNDES Finame
// Materiais é opcional; data impossível avisa e mantém a anterior, sem virar
// "em branco" (que calcularia como formalização = liberação, outro total).
test('formalização impossível mantém a data anterior e avisa que a conta segue com ela', async (t) => {
  const c = await campo(t, { inicial: '2026-12-10', opcional: true })
  await c.digitar('31/02/2027')
  await c.sair()
  assert.ok(c.aviso())
  assert.match(String(c.aviso().props.children), /conta segue com a data anterior/)
  assert.equal(c.aviso().props.id, 'data-data-erro', 'id próprio, sem repetir o erro do campo pai')
  assert.equal(c.input().props.value, '31/02/2027')
  assert.equal(c.valor(), '2026-12-10', 'não vira sem data')
})

test('Finame Materiais marca a Data da formalização como opcional', async () => {
  const fonte = await readFile(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')
  assert.match(fonte, /input\('data-form', formalizacaoText, setFormalizacaoText, \{ type: 'date', opcional: true,/)
  assert.match(fonte, /<DateBR id=\{`fm-\$\{key\}`\} opcional=\{extra\.opcional\}/)
})

// Parecer de 30/12/2026: a Data da formalização começa em branco; sem data
// anterior, o aviso não pode dizer que a conta segue com ela.
test('campo opcional que começa vazio: aviso diz que a conta segue como em branco', async (t) => {
  const c = await campo(t, { inicial: '', opcional: true })
  await c.digitar('31/02/2027')
  await c.sair()
  assert.ok(c.aviso())
  assert.match(String(c.aviso().props.children), /conta segue como se o campo estivesse em branco/)
  assert.doesNotMatch(String(c.aviso().props.children), /data anterior/)
  assert.equal(c.valor(), '', 'segue em branco, sem inventar data')
})

// Redesenho da tela com o mesmo valor não é mudança externa: sem sinal no
// valor, texto inválido e aviso continuam de pé (conserto de 30/12/2026).
test('redesenho com o mesmo valor mantém texto inválido e aviso, comum e opcional', async (t) => {
  for (const opcional of [false, true]) {
    const c = await campo(t, { inicial: opcional ? '' : '2026-12-29', opcional })
    await c.digitar('31/02/2027')
    await c.sair()
    assert.ok(c.aviso(), 'aviso de pé antes do redesenho')
    await c.externo(c.valor()) // a tela redesenha, mas o valor é o mesmo
    assert.ok(c.aviso(), 'aviso continua no redesenho com o mesmo valor')
    assert.equal(c.input().props.value, '31/02/2027', 'texto inválido continua')
    assert.equal(c.input().props['aria-invalid'], true)
  }
})
