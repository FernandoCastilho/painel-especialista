// Frente D (21/12/2026): abertura sem internet com sessão lembrada válida (D10) e
// modo cliente que esconde avisos internos, faixa corrida, TV e Podcast (D11).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { sessaoValidaOffline, vencimentoToken, vencimentoSessaoS } from '../src/acessoEmail.js'
import { AVISO_SIMULACAO, CHAVE_MODO_CLIENTE, definirModoCliente, lerModoCliente } from '../src/modoCliente.js'

const agora = Math.floor(Date.parse('2026-06-15T18:00:00Z') / 1000)
const token = (expiraEm, assinatura = 'a'.repeat(43)) => `${expiraEm}.${assinatura}`

test('offline: reconhece meia-noite de Brasília e o vencimento de 1 dia do script anterior (item 53)', () => {
  const fim = vencimentoSessaoS(agora * 1000)
  assert.equal(sessaoValidaOffline({ token: token(fim) }, agora), true, 'formato e prazo ainda válidos')
  assert.equal(sessaoValidaOffline({ token: token(agora + 3600) }, agora), true, 'vencimento dentro do teto vale para consultar o servidor')
  assert.equal(sessaoValidaOffline({ token: token(agora + 24 * 3600) }, agora), true, '1 dia do script anterior passa')
  assert.equal(sessaoValidaOffline({ token: token(agora + 24 * 3600 + 5 * 60) }, agora), true, 'teto de 1 dia mais 5 minutos passa')
  assert.equal(sessaoValidaOffline({ token: token(agora + 24 * 3600 + 5 * 60 + 1) }, agora), false, 'acima do teto é adulteração')
  assert.equal(sessaoValidaOffline({ token: token(agora - 1) }, agora), false, 'vencida não abre')
  assert.equal(sessaoValidaOffline({ token: token(agora) }, agora), false, 'vencendo agora não abre')
  assert.equal(sessaoValidaOffline({ token: token(agora + 30 * 24 * 3600) }, agora), false, 'longe demais é adulteração')
  assert.equal(sessaoValidaOffline({ token: 'assinatura-antiga-sem-vencimento' }, agora), false, 'token antigo não abre')
  assert.equal(sessaoValidaOffline({ token: token(fim, 'curta') }, agora), false, 'assinatura malformada não abre')
  assert.equal(sessaoValidaOffline(null, agora), false)
  assert.equal(vencimentoToken(token(agora + 5)), agora + 5)
  assert.equal(vencimentoToken('lixo'), null)
})

test('modo cliente: escolha fica guardada neste navegador e pode desligar', () => {
  const mem = new Map()
  const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) }
  assert.equal(lerModoCliente(st), false, 'desligado por padrão')
  definirModoCliente(true, st)
  assert.equal(mem.get(CHAVE_MODO_CLIENTE), '1')
  assert.equal(lerModoCliente(st), true)
  definirModoCliente(false, st)
  assert.equal(lerModoCliente(st), false)
  assert.match(AVISO_SIMULACAO, /Simulação/)
  assert.doesNotMatch(AVISO_SIMULACAO, /Em construção|podem conter erros/)
})

const fonte = (nome) => readFile(new URL(`../src/${nome}`, import.meta.url), 'utf8')

test('modo cliente esconde faixa corrida, TV e Podcast e mostra de volta ao desligar', async () => {
  const app = await fonte('App.jsx')
  assert.match(app, /\{!modoCliente && <Tape /, 'faixa corrida some')
  assert.match(app, /\{!modoCliente && <TvDock \/>}/, 'TV some')
  assert.match(app, /tab === 'podcast' && !modoCliente && <Podcast \/>/, 'Podcast não abre nem pelo endereço')
  const nav = await fonte('Nav.jsx')
  assert.match(nav, /!modoCliente \|\| t\.id !== 'podcast'/, 'Podcast sai do menu')
  assert.match(nav, /desktop && !modoCliente && <button[^>]*nav-tv/, 'botão da TV some no computador')
  assert.match(nav, /!desktop && !modoCliente && <div role="group" aria-label="Ao vivo">/, 'TV some do menu do celular')
  assert.match(nav, /Modo cliente/, 'interruptor fica no menu Mais')
  const topbar = await fonte('TopBar.jsx')
  assert.match(topbar, /modo-cliente-toggle/, 'interruptor fica na barra superior')
  assert.match(topbar, /aria-pressed=\{modoCliente\}/)
})

test('modo cliente troca o aviso interno pelo aviso discreto de simulação', async () => {
  const calc = await fonte('Calculadora.jsx')
  assert.match(calc, /modoCliente\s*\n?\s*\? <p className="cx-simulacao" role="note">\{AVISO_SIMULACAO\}<\/p>/, 'catálogo mostra só a simulação')
  assert.match(calc, /const mostrarStatus = emConstrucao && !modoCliente/, 'selo Em construção some dos botões')
  assert.match(calc, /Em construção!<\/strong> Os cálculos podem conter erros/, 'aviso interno continua fora do modo cliente')
  const arvore = await fonte('ArvoreCredito.jsx')
  assert.match(arvore, /modoCliente[\s\S]*cx-simulacao/, 'Árvore de Crédito idem')
})
