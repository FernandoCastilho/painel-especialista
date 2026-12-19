import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fonteImagem } from '../src/fonteImagem.js'

const ler = caminho => readFile(new URL('../' + caminho, import.meta.url), 'utf8')
const fontes = await ler('src/Fonts.css')
const familias = await ler('giro/dist/tipografia.css')

test('Painel, Giro e catálogo compartilham as famílias locais sem baixar arquivos Itaú', async () => {
  assert.match(fontes, /@import ['"]\.\.\/giro\/dist\/tipografia\.css['"]/)
  assert.match(await ler('giro/dist/index.html'), /href="tipografia\.css"/)
  assert.match(await ler('../docs/design-system/index.html'), /href="\.\.\/\.\.\/cotacoes\/giro\/dist\/tipografia\.css"/)
  assert.match(familias, /--fonte-texto:\s*'Itaú Text Pro',.*Arial,.*sans-serif;/)
  assert.match(familias, /--fonte-titulo:\s*'Itaú Display Pro',.*var\(--fonte-texto\);/)
  assert.doesNotMatch(familias, /url\(|@import|@font-face/i)
  for (const [, url] of fontes.matchAll(/url\(['"]?([^'")]+)/g)) {
    assert.ok(url.startsWith('@fontsource-variable/jetbrains-mono/'), url)
  }
})

test('a tipografia da interface preserva a fonte das cotações e diferencia os destaques do Giro', async () => {
  const terminal = await ler('src/Terminal.css')
  const giro = await ler('giro/dist/giro23.css')
  assert.match(terminal, /--sans:\s*var\(--fonte-texto\)/)
  assert.match(terminal, /--mono:\s*'JetBrains Mono Variable'/)
  assert.match(terminal, /\.market-price\s*\{[^}]*font-family:\s*var\(--mono\)/)
  assert.match(fontes, /@font-face\s*\{\s*font-family:\s*'JetBrains Mono Variable'/)
  assert.match(giro, /input[^{]*\{font-family:var\(--fonte-texto\)/)
  assert.match(giro, /\.rMetrics b[^{]*\{font-family:var\(--fonte-titulo\)/)
})

test('o Panorama mantém cotações monoespaçadas e o destaque das calculadoras usa Display', async () => {
  const panorama = await ler('src/MarketPopup.css')
  for (const seletor of ['.mp-values strong', '.mp-di-row strong', '.mp-change']) {
    assert.ok(panorama.split('}').some(bloco => bloco.includes(seletor) && bloco.includes('var(--mono)')), seletor)
  }
  for (const seletor of ['.cbs-primary-value', '.cf-c-metrics dd', '.fm-kpi > b', '.fm-headline b', '.bnp-facts dd']) {
    assert.ok(fontes.split('}').some(bloco => bloco.includes(seletor) && bloco.includes('var(--fonte-titulo)')), seletor)
  }
})

test('os textos da imagem têm alternativa sem janela do navegador', () => {
  assert.match(fonteImagem(14), /Arial/)
  assert.match(fonteImagem(24), /sans-serif/)
})
