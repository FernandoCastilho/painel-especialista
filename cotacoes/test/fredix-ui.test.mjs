import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import React from 'react'
import { hookRenderer, deferred } from './helpers/hooks.mjs'
import * as fredix from '../src/fredix.js'
import * as seguranca from '../src/fredixSeguranca.js'
const require = createRequire(import.meta.url)
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.props?.children)] : []

async function montar(t, { endpoint = 'https://fredix.exemplo.dev', perguntar = async () => 'Dólar a R$ 5,93.', acesso = null } = {}) {
  const ouvintes = new Map(), enviados = [], opcoesEnviadas = [], recargas = []
  const window = { addEventListener: (tipo, fn) => ouvintes.set(tipo, fn), removeEventListener: tipo => ouvintes.delete(tipo), location: { reload: () => recargas.push(true) } }
  const deps = { react: React, 'react-dom': { createPortal: el => el }, './fredixConfig.json': {}, './fredix.js': { ...fredix, perguntarAoFredix: async (config, mensagens, opcoes) => { enviados.push(mensagens); opcoesEnviadas.push(opcoes); return perguntar(config, mensagens, opcoes) } }, './fredixSeguranca.js': seguranca, './acessoEmail.js': { lerAcesso: () => acesso }, './FredixChat.css': {} }
  const { code } = await transform(await readFile(new URL('../src/FredixChat.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
  const module = { exports: {} }
  runInNewContext(code, { module, exports: module.exports, window, document: { body: {} }, require: nome => deps[nome] ?? require(nome), AbortController, setTimeout, clearTimeout })
  const r = hookRenderer(() => module.exports.default({ configuration: { endpoint, turnstileSiteKey: '' } }))
  t.after(() => r.close())
  await r.settle()
  const achar = fn => nodes(r.value).find(fn)
  const porId = id => achar(n => n.props?.id === id)
  achar(n => n.props?.className?.includes('fredix-trigger')).props.ref.current = { focus() {} }
  porId('fredix-pergunta').props.ref.current = { focus() {} }
  const dialogo = { open: false, showModal() { this.open = true }, close() { this.open = false } }
  porId('fredix-dialog').props.ref.current = dialogo
  const abrir = async () => { achar(n => n.props?.className?.includes('fredix-trigger')).props.onClick(); await r.settle() }
  const escrever = async texto => { porId('fredix-pergunta').props.onChange({ target: { value: texto } }); await r.settle() }
  const enviar = async () => { await achar(n => n.type === 'form').props.onSubmit({ preventDefault() {} }); await r.settle() }
  const mensagens = () => nodes(r.value).filter(n => n.props?.className?.startsWith?.('fredix-msg'))
  return { r, achar, porId, abrir, escrever, enviar, mensagens, dialogo, enviados, opcoesEnviadas, recargas, ouvintes }
}

test('Fredix: abre só no clique, pergunta e mostra a resposta', async t => {
  const s = await montar(t)
  assert.equal(s.dialogo.open, false)
  await s.abrir()
  assert.equal(s.dialogo.open, true)
  await s.escrever('Como está o dólar?')
  await s.enviar()
  assert.equal(JSON.stringify(s.enviados[0]), JSON.stringify([{ role: 'user', content: 'Como está o dólar?' }]))
  assert.equal(s.mensagens().length, 2)
  assert.equal(s.porId('fredix-pergunta').props.value, '')
})

test('Fredix: dado de cliente não sai do navegador', async t => {
  const s = await montar(t)
  await s.abrir()
  await s.escrever('cliente CPF 123.456.789-09 quer giro')
  await s.enviar()
  assert.equal(s.enviados.length, 0)
  assert.match(s.achar(n => n.props?.role === 'alert').props.children, /CPF/)
})

test('Fredix: falha preserva a pergunta e não mostra resposta falsa', async t => {
  const s = await montar(t, { perguntar: async () => { throw new Error('O Fredix atingiu o limite de uso de hoje.') } })
  await s.abrir()
  await s.escrever('Selic?')
  await s.enviar()
  assert.equal(s.mensagens().length, 0)
  assert.equal(s.porId('fredix-pergunta').props.value, 'Selic?')
  assert.match(s.achar(n => n.props?.role === 'alert').props.children, /limite/)
})

test('Fredix: clique duplo envia uma vez só', async t => {
  const pendente = deferred()
  const s = await montar(t, { perguntar: () => pendente.promise })
  await s.abrir()
  await s.escrever('Dólar?')
  const form = s.achar(n => n.type === 'form')
  const a = form.props.onSubmit({ preventDefault() {} })
  await s.r.settle()
  const b = s.achar(n => n.type === 'form').props.onSubmit({ preventDefault() {} })
  pendente.resolve('ok')
  await Promise.all([a, b]); await s.r.settle()
  assert.equal(s.enviados.length, 1)
})

test('Fredix: sem servidor configurado, o botão não aparece', async t => {
  const deps = { react: React, 'react-dom': { createPortal: el => el }, './fredixConfig.json': {}, './fredix.js': fredix, './fredixSeguranca.js': seguranca, './acessoEmail.js': { lerAcesso: () => null }, './FredixChat.css': {} }
  const { code } = await transform(await readFile(new URL('../src/FredixChat.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
  const module = { exports: {} }
  runInNewContext(code, { module, exports: module.exports, window: {}, document: { body: {} }, require: nome => deps[nome] ?? require(nome), AbortController, setTimeout, clearTimeout })
  const r = hookRenderer(() => module.exports.default({ configuration: { endpoint: '' } }))
  t.after(() => r.close())
  await r.settle()
  assert.equal(r.value, null)
})

test('Fredix: mudar de tela fecha a conversa', async t => {
  const s = await montar(t)
  await s.abrir()
  s.ouvintes.get('hashchange')(); await s.r.settle()
  assert.equal(s.dialogo.open, false)
})

test('Fredix: resposta antiga com dado sensível vai omitida ao servidor, mas continua na tela', async t => {
  const respostas = ['Contato da fonte: (11) 98765-4321.', 'ok']
  const s = await montar(t, { perguntar: async () => respostas.shift() })
  await s.abrir()
  await s.escrever('Fonte?'); await s.enviar()
  await s.escrever('E o dólar?'); await s.enviar()
  assert.equal(s.enviados[1][1].content, '(resposta anterior omitida)')
  assert.equal(s.mensagens().length, 4)
})

test('Fredix: manda a entrada guardada; sem entrada, preserva a pergunta e oferece recarregar', async t => {
  const recusa = Object.assign(new Error('Para usar o Fredix, recarregue o Painel.'), { semEntrada: true })
  const respostas = [() => { throw recusa }, () => { throw new Error('O Fredix está ocupado.') }, () => 'ok']
  const acesso = { email: 'ana@empresa.com.br', token: 't' }
  const s = await montar(t, { acesso, perguntar: async () => respostas.shift()() })
  const botao = () => s.achar(n => n.type === 'button' && n.props.children === 'Recarregar o Painel')
  await s.abrir()
  await s.escrever('Selic?'); await s.enviar()
  assert.deepEqual(s.opcoesEnviadas[0].acesso, acesso)
  assert.match(s.achar(n => n.props?.role === 'alert').props.children, /recarregue o Painel/)
  assert.equal(s.porId('fredix-pergunta').props.value, 'Selic?')
  assert.match(s.achar(n => n.type === 'button' && n.props.type === 'submit').props.className, /fredix-reenviar/)
  botao().props.onClick()
  assert.equal(s.recargas.length, 1)
  await s.escrever('CPF 123.456.789-09'); await s.enviar()
  assert.match(s.achar(n => n.props?.role === 'alert').props.children, /CPF/)
  assert.equal(botao(), undefined, 'aviso de dado de cliente não oferece recarregar')
  await s.escrever('Selic?')
  await s.enviar()
  assert.match(s.achar(n => n.props?.role === 'alert').props.children, /ocupado/)
  assert.equal(botao(), undefined, 'outra falha não oferece recarregar')
  await s.enviar()
  assert.equal(s.achar(n => n.props?.role === 'alert'), undefined)
})
