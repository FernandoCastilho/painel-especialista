import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const jsx = await readFile(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')
const css = await readFile(new URL('../src/FinameComparisonLayout.css', import.meta.url), 'utf8')

// Grade de cenários do Finame (11/12/2026): a comparação de 2 custos virou uma coluna por cenário
// na grade; a tabela de parcelas mostra só o cenário escolhido, sem comparar A e B lado a lado.
// As tabelas de opções ocupam só o necessário e crescem a cada cenário, em vez de esticar pela tela toda.
test('tabelas de opções do Finame têm largura pelo número de colunas', () => {
  // A grade é uma coluna por cenário, sem largura fixa por alternativa.
  assert.match(jsx, /<table className="fm-cen-grade">/)
  assert.match(jsx, /const classeColuna = \(\) => undefined/, 'nenhuma coluna marcada como melhor')
  // A tabela de parcelas do cenário escolhido ocupa só o necessário (uma coluna).
  assert.match(jsx, /const fitStyle = \{ '--fm-opcoes': 1 \}/)
  assert.match(jsx, /aria-label="Datas e parcelas"><table className="cx-matrix fm-fit" style=\{fitStyle\}>/)
  assert.match(css, /table\.cx-matrix\.fm-fit[^{]*\{[^}]*width:min\(100%,calc\(var\(--fm-rotulo\) \+ var\(--fm-opcoes,2\) \* var\(--fm-coluna\)\)\) !important;[^}]*table-layout:fixed;/)
})

test('grade de cenários: sem selo de menor CET, uma tabela só, sem veredito nem marcos da comparação antiga', () => {
  // A comparação antiga de 2 custos saiu: sem veredito, sem matriz, sem marcos e sem "abrir parcelas".
  assert.doesNotMatch(jsx, /className="fm-verdict"/)
  assert.doesNotMatch(jsx, /grupoComparado\(/)
  assert.doesNotMatch(jsx, /className="fm-marcos-todas"/)
  assert.doesNotMatch(jsx, /abrirParcelas/)
  assert.doesNotMatch(jsx, /fm-exec-matrix/)
  // Sem selo "Menor CET" nem coluna verde (14/12/2026): total e CET visíveis, sem destaque que induza pelo prazo maior.
  assert.doesNotMatch(jsx, /fm-cen-selo/)
  assert.doesNotMatch(jsx, /is-melhor/)
  // Taxas, parcelas e composição do custo ficam na grade e no detalhamento, com os rótulos que os demais testes e o cliente já conhecem.
  for (const linha of ['Prazo', 'Carência', 'Custo financeiro', 'Taxa final a.a.', '1ª parcela', 'ECG à vista', 'Total', 'CET estimado a.a.']) assert.ok(jsx.includes(`<th scope="row">${linha}</th>`), linha)
  // Composição consolidada: o resumo executivo substitui o segundo quadro duplicado.
  assert.doesNotMatch(jsx, /title="Composição do resultado"/)
  assert.match(jsx, /BndesExecutiveResult/)
  assert.match(jsx, /\{detalhamento\}/)
  // A lista completa só abre a pedido, pelo sumário.
  assert.match(jsx, /<details id="fm-parcelas" ref=\{parcelasRef\}[^>]*>/)
  assert.doesNotMatch(jsx, /<details id="fm-parcelas"[^>]*\bopen[= >]/)
})
