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

test('falha de reprodução: a TV tenta de novo sozinha e, sem sinal, mostra Tentar novamente (parte A do #689)', () => {
  const jsx = read('TvDock.jsx')
  assert.match(jsx, /from '\.\/tvPlayer\.js'/)
  assert.match(jsx, /observarPlayer\(video\.current/)
  assert.match(jsx, /const \[tentativa, setTentativa\] = useState\(0\)/)
  assert.match(jsx, /const \[estado, setEstado\] = useState\('carregando'\)/)
  assert.match(jsx, /Sem sinal disponível para \{canal\.nome\} no momento\./)
  assert.match(jsx, /Tentar novamente/)
  assert.match(jsx, /Conectando ao sinal…/)
  assert.match(jsx, /Se a reprodução não começar, toque no play do próprio vídeo\./)
  assert.match(jsx, /A nova tentativa acontece aqui no Painel\./)
  assert.match(jsx, /tvFonteTentativa\(canal, dados, tentativa\)/)
  assert.match(read('TvDock.css'), /\.tv-dock-retry/)
  assert.match(read('tvCanais.js'), /export function tvFonteTentativa/)
  assert.match(read('tvCanais.js'), /enablejsapi/)
  // Sem vídeo fixo por canal e sem apagar oficial/youtube do modelo (partes B e C do #689 descartadas).
  assert.doesNotMatch(jsx, /uqU21SbzK0M|QB5BNdBFujE/)
  assert.doesNotMatch(read('tvCanais.js'), /videoId: '/)
  for (const canal of TV_CANAIS) {
    assert.match(canal.oficial, /^https:\/\//)
    assert.match(canal.youtube, /^https:\/\/www\.youtube\.com\//)
  }
})
