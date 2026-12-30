// Item 54: Capital de Giro não mistura página nova com arquivo velho guardado.
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { versionarIndice } from '../scripts/copiar-giro.mjs'

test('índice do Giro: arquivo local ganha a versão do conteúdo, link externo fica igual', () => {
  const html = '<link href="complementos.css"><script src="motor.js"></script><a href="https://www.bcb.gov.br/x.css">BCB</a><a href="fontes.txt">fontes</a>'
  const saida = versionarIndice(html, (arquivo) => ({ 'complementos.css': 'aaa111', 'motor.js': 'bbb222' })[arquivo] ?? '')
  assert.match(saida, /href="complementos\.css\?v=aaa111"/)
  assert.match(saida, /src="motor\.js\?v=bbb222"/)
  assert.match(saida, /href="https:\/\/www\.bcb\.gov\.br\/x\.css"/)
  assert.match(saida, /href="fontes\.txt"/)
})

function worker() {
  const handlers = {}, entries = new Map()
  let versao = 0, online = true
  const cache = {
    async put(key, response) { entries.set(String(key), response.clone()) },
    async match(key) { return entries.get(String(key))?.clone() },
  }
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), {
    self: { registration: { scope: 'https://panel.example/' }, location: { origin: 'https://panel.example' }, addEventListener(type, handler) { handlers[type] = handler } },
    URL, Response, caches: { async open() { return cache } },
    fetch: async () => {
      if (!online) throw Error('offline')
      return new Response(JSON.stringify({ versao: ++versao }))
    },
  })
  return {
    entries,
    online(v) { online = v },
    async request(path) {
      let result
      handlers.fetch({ request: { method: 'GET', url: `https://panel.example/${path}` }, respondWith(p) { result = p }, waitUntil() {} })
      return result ? await result : undefined
    },
  }
}

test('Giro: com cópia velha guardada, a primeira abertura já traz o arquivo novo; sem rede, abre o guardado', async () => {
  const sw = worker()
  sw.entries.set('https://panel.example/giro/motor.js', new Response(JSON.stringify({ versao: 0 })))
  sw.entries.set('https://panel.example/giro/complementos.css', new Response(JSON.stringify({ versao: 0 })))
  // Endereço com versão nova: não existe cópia dele, vem da rede mesmo com o service worker de hoje.
  assert.equal((await (await sw.request('giro/motor.js?v=nova')).json()).versao, 1)
  // Endereço sem versão: rede primeiro, nunca a cópia velha com rede disponível.
  assert.equal((await (await sw.request('giro/complementos.css')).json()).versao, 2)
  sw.online(false)
  assert.equal((await (await sw.request('giro/motor.js?v=nova')).json()).versao, 1, 'sem rede, abre a última versão guardada')
})
