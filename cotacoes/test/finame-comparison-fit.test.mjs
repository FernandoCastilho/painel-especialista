import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const jsx = await readFile(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')

// Grade de cenários do Finame (11/12/2026): a comparação de 2 custos virou uma coluna por cenário
// na grade; 24/12/2026: a tabela de parcelas saiu.
// As tabelas de opções ocupam só o necessário e crescem a cada cenário, em vez de esticar pela tela toda.
test('tabelas de opções do Finame têm largura pelo número de colunas', () => {
  // A grade é uma coluna por cenário, sem largura fixa por alternativa.
  assert.match(jsx, /<table className="fm-cen-grade">/)
  assert.match(jsx, /'is-detalhes'/, 'marcador neutro da coluna em Detalhes')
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
  for (const linha of ['Prazo', 'Carência', 'Taxa final a.a.', '1ª parcela', 'ECG à vista', 'Total']) assert.ok(jsx.includes(`<th scope="row">${linha}</th>`), linha)
  assert.doesNotMatch(jsx, /title="Composição do resultado"/)
  assert.match(jsx, /<th scope="row">CET estimado a\.a\.\{ajuda\('CET estimado', cetAjuda\)\}<\/th>/)
  // Pedido de Fernando em 24/12/2026: saem Copiar tabela, quadro 4, Parcelas da operação, Premissas e o texto da grade.
  assert.doesNotMatch(jsx, /Copiar tabela|step\(4|BndesExecutiveResult|fm-parcelas|Parcelas da operação|Premissas e limites|Grade ao vivo/)
  // Os avisos de teto e de regra do produto não se perdem com o quadro 4: ficam junto da grade.
  assert.match(jsx, /\{res\?\.avisos\.map\(aviso => <Estado key=\{aviso\} tipo="aviso">/)
})
