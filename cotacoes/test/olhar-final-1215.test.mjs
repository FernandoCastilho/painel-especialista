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
    assert.match(css, /\[data-theme="light"\][^{]*thead th\.is-detalhes \{[^}]*background: #DCE7FB; color: #1E1E1E;/)
  }
  assert.match(giro, /thead th\.is-detalhes \.giro-grade-titulo \{ color: #002B8F; \}/)
  assert.match(finame, /thead th\.is-detalhes \.fm-cen-titulo \{ color: #002B8F; \}/)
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

test('Mercado volta às cores anteriores sem mexer nas calculadoras', async () => {
  const css = await read('Paleta.css')
  assert.match(css, /\[data-theme="dark"\] body main\.app\[data-tab="resumo"\] \{[^}]*--bg:#050505;[^}]*--amber:#ffb000;/)
  assert.match(css, /body:has\(main\.app\[data-tab="resumo"\]\) \.topbar-brand \{ background:#ffb000;/)
  assert.doesNotMatch(css, /data-tab="calculadora"[^}]*--bg:#050505/)
})
