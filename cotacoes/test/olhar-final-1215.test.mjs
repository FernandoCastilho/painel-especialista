import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fonteModulo } from './helpers/fonteModulo.mjs'

const read = name => ['Resumo.jsx','HistoryChart.jsx','FinameMateriais.jsx','KnowledgeMap.jsx'].includes(name) ? Promise.resolve(fonteModulo(name)) : readFile(new URL(`../src/${name}`, import.meta.url), 'utf8')

// Olhar final 15/12/2026: cabeçalho da coluna em Detalhes ilegível no claro (classe
// renomeada no JSX sem acompanhar o CSS) e
// aviso do laser sobre o menu.
test('cabeçalho em Detalhes legível no claro nas duas calculadoras', async () => {
  const giro = await read('CapitalDeGiro.css')
  const finame = await read('FinameTelaGiro.css') // desde 28/12/2026 o BNDES usa as cores do Capital de Giro
  const tokens = await read('BndesGiroTokens.css')
  for (const css of [giro, finame]) assert.doesNotMatch(css, /\.is-escolhido/, 'classe morta não volta')
  assert.match(giro, /\[data-theme="light"\][^{]*thead th\.is-detalhes \{[^}]*background: var\(--p-accent-soft\); color: #1E1E1E;/)
  assert.match(giro, /thead th\.is-detalhes \.giro-grade-titulo \{ color: var\(--p-accent\); \}/)
  assert.match(finame, /thead th\.is-detalhes \{ background: var\(--p-strong\);/)
  assert.match(tokens, /\[data-theme="light"\][^{]*\{[^}]*--p-strong: #F8F0DC; --p-on-strong: #1E1E1E;/)
  assert.match(tokens, /\[data-theme="dark"\][^{]*\{[^}]*--p-strong: #2C2C2E; --p-on-strong: #F5F5F7;/)
})

// Pedido de Fernando em 24/12/2026: sai o aviso "Recalcula ao alterar" do BNDES; no lugar dele, na faixa
// do título dos cenários, fica o botão de adicionar cenário. Os envios foram para o cabeçalho em 28/12/2026.
test('BNDES: envio ao cliente nos ícones do cabeçalho e um só botão de novo cenário', async () => {
  const jsx = await read('FinameMateriais.jsx')
  assert.doesNotMatch(jsx, /Recalcula ao alterar|fm-recalc/)
  const topo = jsx.slice(jsx.indexOf('createPortal(<>'), jsx.indexOf('</>, envios)'))
  const ordem = ['<BndesEnvios canal="email"', '<EmailEnvelope ', '<EmailEnvelopePdf ', '<BndesEnvios canal="whatsapp"', '<WhatsAppPdf ', '<WhatsAppCotacao '].map(trecho => topo.indexOf(trecho))
  assert.ok(ordem.every((posicao, i) => posicao > (ordem[i - 1] ?? -1)), `ícones na ordem: ${ordem}`)
  assert.equal((jsx.match(/onClick=\{\(\) => guardaGrade\(adicionarCenario\(grade\)\)\}/g) ?? []).length, 1, 'um só controle para adicionar cenário')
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
  assert.match(css, /html:root\[data-theme="light"\] \{[^}]*--p-bg:#EEF1F4;[^}]*--p-accent:#865500;[^}]*--p-orange:#FFB000;[^}]*--p-warn-text:#865500;[^}]*--p-focus:#865500;/)
  assert.doesNotMatch(css, /:not\(:has\(main\.app\[data-tab="resumo"\]\)\) \{[^}]*--p-/, 'sem paleta separada fora do Mercado')
  assert.doesNotMatch(css, /#10254A|#FF6200|#0D47C9|#124F9D|#EFF3F8/i, 'azul e laranja antigos não voltam à paleta')
})
