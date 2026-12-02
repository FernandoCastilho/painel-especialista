import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/PanoramaCapture.jsx', import.meta.url), 'utf8')
const compact = source.split('<button type="button"')[1]
const full = source.split('<button type="button"')[2]

test('Panorama identifica o cartão do WhatsApp e conserva a câmera da imagem completa', () => {
  assert.match(compact, /aria-label="Compartilhar cartão do Panorama para WhatsApp"/)
  assert.match(compact, /M3\.5 20\.5/)
  assert.match(compact, /M9 8\.6/)
  assert.match(full, /aria-label="Copiar imagem do Panorama do dia"/)
  assert.match(full, /<circle cx="12" cy="13"/)
})
