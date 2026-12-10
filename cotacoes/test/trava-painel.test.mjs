import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  MENSAGEM_PADRAO_TRAVA,
  buscarEstadoTrava,
  estaTravado,
  mensagemTrava,
  urlManutencao,
} from '../src/travaPainel.js'

// Trava do painel ("Fredix está fora do ar"): travado=true mostra a tela de
// trava; travado=false (ou leitura impossível) abre o painel normalmente.

const respostaOk = (dados) => ({
  ok: true,
  json: async () => dados,
})

test('estaTravado só vale com travado === true', () => {
  assert.equal(estaTravado({ travado: true }), true)
  assert.equal(estaTravado({ travado: false }), false)
  assert.equal(estaTravado({}), false)
  assert.equal(estaTravado(null), false)
  assert.equal(estaTravado({ travado: 'sim' }), false)
})

test('mensagemTrava usa a mensagem do arquivo e cai no padrão sem ela', () => {
  assert.equal(mensagemTrava({ mensagem: 'Em manutenção.' }), 'Em manutenção.')
  assert.equal(mensagemTrava({}), MENSAGEM_PADRAO_TRAVA)
  assert.equal(mensagemTrava({ mensagem: '   ' }), MENSAGEM_PADRAO_TRAVA)
  assert.equal(mensagemTrava(null), MENSAGEM_PADRAO_TRAVA)
  assert.equal(MENSAGEM_PADRAO_TRAVA, 'Fredix está fora do ar')
})

test('urlManutencao respeita a base do Vite', () => {
  assert.equal(urlManutencao('./'), './manutencao.json')
  assert.equal(urlManutencao('/painel-especialista/'), '/painel-especialista/manutencao.json')
  assert.equal(urlManutencao(''), './manutencao.json')
})

test('buscarEstadoTrava lê travado=true com a mensagem do arquivo', async () => {
  const buscar = async (url, opcoes) => {
    assert.equal(url, './manutencao.json')
    assert.equal(opcoes.cache, 'no-store')
    return respostaOk({ travado: true, mensagem: 'Fredix está fora do ar' })
  }
  assert.deepEqual(await buscarEstadoTrava(buscar, './'), {
    travado: true,
    mensagem: 'Fredix está fora do ar',
  })
})

test('buscarEstadoTrava lê travado=false e abre o painel', async () => {
  const estado = await buscarEstadoTrava(async () => respostaOk({ travado: false }), './')
  assert.deepEqual(estado, { travado: false, mensagem: MENSAGEM_PADRAO_TRAVA })
  assert.equal(estaTravado(estado), false)
})

test('buscarEstadoTrava falha aberto: resposta não-ok, JSON inválido ou erro de rede', async () => {
  assert.equal(await buscarEstadoTrava(async () => ({ ok: false }), './'), null)
  assert.equal(
    await buscarEstadoTrava(async () => ({ ok: true, json: async () => { throw new Error('JSON inválido') } }), './'),
    null,
  )
  assert.equal(await buscarEstadoTrava(async () => { throw new Error('sem rede') }, './'), null)
  assert.equal(await buscarEstadoTrava(async () => respostaOk(null), './'), null)
  assert.equal(await buscarEstadoTrava(async () => respostaOk('texto'), './'), null)
})

// Fiação no boot: o main.jsx verifica a trava antes de montar o App.
const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')

test('main.jsx verifica a trava antes de renderizar o App', () => {
  assert.match(main, /import \{ buscarEstadoTrava, estaTravado \} from '\.\/travaPainel\.js'/)
  assert.match(main, /import TelaTrava from '\.\/TelaTrava\.jsx'/)
  const iniciar = main.match(/async function iniciar\(\) \{[\s\S]*?\n\}/)[0]
  assert.ok(iniciar.indexOf('verificarTrava') < iniciar.indexOf('renderizarApp'))
  assert.match(main, /setInterval\(verificarTrava, 5 \* 60 \* 1000\)/)
  assert.match(main, /addEventListener\('focus', verificarTrava\)/)
})

test('main.jsx não monta o App nem conta acesso na tela de trava', () => {
  assert.match(main, /if \(telaAtual !== 'trava'\) renderizarTrava\(estado\.mensagem\)/)
  assert.match(main, /if \(!travado\) renderizarApp\(\)/)
  assert.ok(main.indexOf('iniciarContagem()') > main.indexOf('function renderizarApp()'))
})

// A tela de trava é igual ao print: cartão com triângulo amarelo e o texto exato.
const tela = readFileSync(new URL('../src/TelaTrava.jsx', import.meta.url), 'utf8')

test('TelaTrava mostra o triângulo de aviso e a mensagem exata', () => {
  assert.match(tela, /MENSAGEM_PADRAO_TRAVA/)
  assert.match(tela, /<svg[^>]*>/)
  assert.match(tela, /role="alert"/)
})
