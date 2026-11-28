import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TV_CANAIS } from '../src/tvCanais.js'
const read = name => readFileSync(new URL('../src/'+name, import.meta.url), 'utf8')

test('a tentativa continua na TV sem mandar o usuário para um site externo', () => {
  assert.ok(TV_CANAIS.every(c => /^[\w-]{11}$/.test(c.videoId)))
  assert.doesNotMatch(read('TvDock.jsx'), /<a\s|abra o site oficial/)
  assert.match(read('TvDock.jsx'), /Tentar novamente/)
})

test('player pequeno mantém a altura mínima de 200px exigida pelo YouTube', () => {
  assert.match(read('TvDock.css'), /\.tv-dock-screen\s*\{[^}]*min-block-size:\s*200px/)
})

test('selecionar um canal não é prova de transmissão no ar', () => {
  assert.doesNotMatch(read('TvDock.jsx'), /className="tv-dock-live"/)
})
