import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ler = (arquivo) => readFileSync(new URL(`../${arquivo}`, import.meta.url), 'utf8')

test('Ata do Copom: número e unidade não se separam, e o botão tem altura de toque', () => {
  const tela = ler('src/AtaCopom.jsx'), estilo = ler('src/AtaCopom.css')
  assert.match(tela, /<strong>\{juntos\(ata\.decisao\)\}<\/strong>/)
  assert.match(tela, /<dd>\{juntos\(item\.valor\)\}<\/dd>/)
  assert.match(estilo, /\.ata-botao \{[^}]*min-height: 44px/)
  assert.match(estilo, /\.ata-linha \{ margin: 8px 0 14px/)
})

test('filtro marcado no tema claro: texto preto sobre o âmbar vivo', () => {
  const regra = ler('src/Theme.css').match(/\.update-notice button \{\s*background:var\(--brand-fill\)[^}]*\}/)?.[0]
  assert.match(regra ?? '', /color:var\(--p-on-orange, #000\)/)
})

test('título do topo no celular não quebra no meio da palavra', () => {
  const regra = ler('src/ThemeControl.css').match(/\.top:has\(\.theme-mobile\) > h1 \{[^}]*\}/)?.[0]
  assert.match(regra ?? '', /min-width:min-content/)
  assert.doesNotMatch(regra ?? '', /anywhere/)
})

test('selo Pendente: uma regra só, e o texto cabe dentro da borda', () => {
  const regras = ler('src/Terminal.css').match(/^\.kpi-stale-badge \{[^}]*\}/gm)
  assert.equal(regras?.length, 1)
  assert.match(regras[0], /max-width: 100%/)
  assert.doesNotMatch(regras[0], /nowrap/)
})

test('quadros do "?" no Giro avisam quando há texto abaixo', () => {
  assert.match(ler('giro/dist/cet.js'), /classList\.toggle\('temMais'/)
  assert.match(ler('giro/dist/complementos.css'), /\.temMais::after/)
})
