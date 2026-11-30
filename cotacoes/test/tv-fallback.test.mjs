import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TV_CANAIS } from '../src/tvCanais.js'
const read = name => readFileSync(new URL('../src/'+name, import.meta.url), 'utf8')

test('dentro da TV só ficam os botões das emissoras: sem "Assistir no site" e "Transmissões no YouTube" (Fernando, 29/11/2026)', () => {
  assert.deepEqual(TV_CANAIS.map(c => c.nome), ['CNN Brasil', 'Bloomberg TV', 'CNN Brasil Money', 'BM&C News'])
  const jsx = read('TvDock.jsx')
  assert.doesNotMatch(jsx, /tv-dock-links|href=\{canal\.(oficial|youtube)\}|site oficial/)
  assert.doesNotMatch(read('TvDock.css'), /tv-dock-links/)
})

test('TV muda de tamanho puxando as bordas e os cantos (Fernando, 29/11/2026)', () => {
  const jsx = read('TvDock.jsx'), css = read('TvDock.css')
  assert.match(jsx, /\['s', 'e', 'w', 'se', 'sw'\]/, 'sem alças em cima, onde ficam os botões de tamanho e fechar')
  assert.match(jsx, /aria-label="Redimensionar TV: puxe as bordas ou use as setas"/)
  assert.match(css, /\.tv-dock-resize\s*\{[^}]*touch-action:\s*none/)
})

test('player pequeno mantém a altura mínima de 200px exigida pelo YouTube', () => {
  assert.match(read('TvDock.css'), /\.tv-dock-screen\s*\{[^}]*min-block-size:\s*200px/)
})

test('selecionar um canal não é prova de transmissão no ar: selo Ao vivo só com o vídeo confirmado pelo robô', () => {
  const jsx = read('TvDock.jsx')
  assert.match(jsx, /const aoVivoConfirmado = fonte\?\.tipo === 'video'/)
  assert.match(jsx, /\{aoVivoConfirmado \? <><b className="tv-dock-live">/)
})
