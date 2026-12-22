import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = name => readFile(new URL(`../src/${name}`, import.meta.url), 'utf8')

// Olhar final 15/12/2026: cabeçalho da coluna em Detalhes ilegível no claro (classe
// renomeada no JSX sem acompanhar o CSS), aviso de recálculo ausente no Finame e
// aviso do laser sobre o menu.
test('cabeçalho em Detalhes legível no claro nas duas calculadoras', async () => {
  const giro = await read('CapitalDeGiro.css')
  const finame = await read('FinameCenarios.css')
  for (const css of [giro, finame]) {
    assert.doesNotMatch(css, /\.is-escolhido/, 'classe morta não volta')
    assert.match(css, /\[data-theme="light"\][^{]*thead th\.is-detalhes \{[^}]*background: var\(--p-accent-soft\); color: #1E1E1E;/)
  }
  assert.match(giro, /thead th\.is-detalhes \.giro-grade-titulo \{ color: var\(--p-accent\); \}/)
  assert.match(finame, /thead th\.is-detalhes \.fm-cen-titulo \{ color: var\(--p-accent\); \}/)
})

test('Finame mostra Recalcula ao alterar como status, sem cara de botão', async () => {
  const jsx = await read('FinameMateriais.jsx')
  const css = await read('FinameCenarios.css')
  assert.match(jsx, /className="fm-recalc" role="status"[^>]*>.*Recalcula ao alterar/)
  assert.match(css, /\.fm-recalc \{[^}]*border: 0; background: transparent; cursor: default;/)
})

test('aviso do laser ligado fica embaixo, sem cobrir o menu', async () => {
  const css = await read('Laser.css')
  assert.match(css, /\.laser-hint \{[^}]*bottom: 18px;/)
  assert.doesNotMatch(css, /\.laser-hint \{[^}]*top:/)
})

// D9 (decisão de Fernando, 21/12/2026): preto e âmbar no Painel inteiro, calculadoras
// incluídas, nos dois temas — sem paleta por aba. No claro, texto de aviso, links e foco
// usam o âmbar escuro #865500 (PR #867, não regredir); o âmbar vivo é superfície.
test('D9: preto e âmbar no Painel inteiro, sem exceção por aba', async () => {
  const css = await read('Paleta.css')
  assert.match(css, /html:root\[data-theme="dark"\] \{[^}]*--p-bg:#050505;[^}]*--p-accent:#ffb000;[^}]*--p-orange:#ffb000;[^}]*--p-focus:#ffc240;/)
  assert.match(css, /html:root\[data-theme="light"\] \{[^}]*--p-bg:#F4F4F4;[^}]*--p-accent:#865500;[^}]*--p-orange:#FFB000;[^}]*--p-warn-text:#865500;[^}]*--p-focus:#865500;/)
  assert.doesNotMatch(css, /:not\(:has\(main\.app\[data-tab="resumo"\]\)\) \{[^}]*--p-/, 'sem paleta separada fora do Mercado')
  assert.doesNotMatch(css, /#10254A|#FF6200|#0D47C9|#124F9D|#EFF3F8/i, 'azul e laranja antigos não voltam à paleta')
})
