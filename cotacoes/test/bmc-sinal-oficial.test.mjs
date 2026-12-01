import test from 'node:test'
import assert from 'node:assert/strict'
import { TV_CANAIS, tvFonte } from '../src/tvCanais.js'

test('BM&C toca o sinal 24h da emissora mesmo sem live no endereço genérico', () => {
  const canal = TV_CANAIS.find(c => c.id === 'bmc-news')
  const agora = Date.parse('2026-11-29T13:14:00Z')
  const semLive = { canais: { [canal.id]: { estado: 'sem-live', conferido: new Date(agora).toISOString() } } }
  for (const dados of [undefined, semLive]) {
    const fonte = tvFonte(canal, dados, agora)
    assert.equal(fonte.tipo, 'video')
    const url = new URL(fonte.url)
    assert.equal(url.origin + url.pathname, 'https://www.youtube-nocookie.com/embed/ekyHmosOuYM')
    assert.equal(url.searchParams.get('mute'), '1')
  }
})
