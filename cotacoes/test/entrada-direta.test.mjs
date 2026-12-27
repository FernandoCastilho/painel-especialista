import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { REGRAS } from '../src/governanca.js'

const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')

test('o Painel abre direto: sem janela inicial nem botão que a reabra; conceito e panorama não abrem sozinhos', () => {
  const app = read('App.jsx')
  assert.doesNotMatch(app, /AvisoInicial|avisoInicial|aviso de entrada/)
  assert.equal(existsSync(new URL('../src/AvisoInicial.jsx', import.meta.url)), false)
  assert.doesNotMatch(app, /<ConceitoDiario/)
  assert.match(app, /<MarketPopup open=\{panorama\.aberto\} slot=\{panorama\.momento\} onClose=\{panorama\.fechar\}/)
  assert.doesNotMatch(read('MarketPopup.jsx'), /setInterval|setTimeout|navigator\.locks/)
})

test('o recado da administração continua: espera outra janela fechar e não cobre a tela dos testes', () => {
  assert.match(read('App.jsx'), /<Recado \/>/)
  const recado = read('Recado.jsx')
  assert.match(recado, /document\.querySelector\('dialog:modal'\)/)
  assert.match(recado, /navigator\.webdriver/)
  assert.match(read('AlertaVariacao.jsx'), /navigator\.webdriver/)
})

test('o que a janela dizia sobre fontes e ressalvas continua no Painel', () => {
  // No "i" de todas as telas: a ressalva geral e a frequência de cada dado.
  const app = read('App.jsx')
  assert.match(app, /meramente informativo e ilustrativo[\s\S]*não constituem recomendação, oferta ou garantia/)
  assert.match(app, /câmbio, a cada poucos minutos em dias úteis \(9h05 às 18h\), sem garantia de tempo real; curvas de juros da B3, uma referência por dia útil; Focus, às segundas; projeções dos bancos, conferidas à mão, cada uma com a sua data/)
  assert.ok(REGRAS.includes('Informação ilustrativa, que não representa compromisso nem informações atualizadas on-line.'))
})

test('o anúncio de aplicativo educacional saiu das telas', () => {
  for (const name of ['App.jsx', 'governanca.js', 'Config.jsx', 'Recado.jsx']) assert.doesNotMatch(read(name), /aplicativo educa/i, name)
})
