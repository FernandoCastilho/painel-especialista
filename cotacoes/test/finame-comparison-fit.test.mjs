import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fonteModulo } from './helpers/fonteModulo.mjs'

const jsx = fonteModulo('FinameMateriais.jsx')

// Grade de cenários do Finame (11/12/2026): a comparação de 2 custos virou uma coluna por cenário
// na grade; 24/12/2026: a tabela de parcelas saiu.
// 28/12/2026 (desenho aprovado por Fernando): a comparação ocupa o quadro de ponta a ponta, como no Capital de Giro. A largura
// mínima cresce com o número de cenários; quando não cabe, rola dentro do quadro.
test('comparação do BNDES: ponta a ponta, com largura mínima pelo número de cenários', async () => {
  const css = await readFile(new URL('../src/FinameTelaGiro.css', import.meta.url), 'utf8')
  assert.match(jsx, /<table className="fm-cen-grade" style=\{\{ '--n': grade\.cenarios\.length \}\}>/)
  assert.match(css, /width: 100%; min-width: calc\(var\(--rot\) \+ var\(--col\) \* var\(--n\)\); max-width: none; table-layout: fixed;/)
  assert.match(jsx, /'is-detalhes'/, 'marcador neutro da coluna em Detalhes')
})

test('grade de cenários: visto no menor total e no menor CET, uma tabela só, sem veredito nem marcos da comparação antiga', () => {
  // A comparação antiga de 2 custos saiu: sem veredito, sem matriz, sem marcos e sem "abrir parcelas".
  assert.doesNotMatch(jsx, /className="fm-verdict"/)
  assert.doesNotMatch(jsx, /grupoComparado\(/)
  assert.doesNotMatch(jsx, /className="fm-marcos-todas"/)
  assert.doesNotMatch(jsx, /abrirParcelas/)
  assert.doesNotMatch(jsx, /fm-exec-matrix/)
  // 28/12/2026: o visto verde do Capital de Giro marca o menor total pago e o menor CET (muda a regra "sem destaque" de 14/12).
  // Os dois juntos, para o prazo maior não vencer só pelo CET. Continua sem selo escrito, sem coluna verde e sem "melhor".
  assert.match(jsx, /visto\(totalMostrado\(item\) === menorTotal, 'menor total pago'\)/)
  assert.match(jsx, /visto\(cetMostrado\(item\) === menorCet, 'menor CET'\)/)
  assert.match(jsx, /return valores\.length > 1 \? Math\.min\(\.\.\.valores\) : null/, 'com um cenário só não há visto')
  assert.doesNotMatch(jsx, /fm-cen-selo/)
  assert.doesNotMatch(jsx, /is-melhor/)
  // Taxas, parcelas e composição do custo ficam na grade e no detalhamento, com os rótulos que os demais testes e o cliente já conhecem.
  for (const linha of ['Prazo (meses)', 'Carência (meses)', 'Custo financeiro', 'Taxa final a.a.', '1ª parcela', 'ECG à vista', 'Valor líquido', 'Custo total', 'Total pago']) assert.ok(jsx.includes(`<th scope="row">${linha}</th>`), linha)
  assert.doesNotMatch(jsx, /title="Composição do resultado"/)
  assert.match(jsx, /<th scope="row">CET estimado a\.a\.\{ajuda\('CET estimado', cetAjuda\)\}<\/th>/)
  // Pedido de Fernando em 24/12/2026: saem Copiar tabela, quadro 4, Parcelas da operação, Premissas e o texto da grade.
  assert.doesNotMatch(jsx, /Copiar tabela|step\(4|BndesExecutiveResult|fm-parcelas|Parcelas da operação|Premissas e limites|Grade ao vivo/)
  // Os avisos de teto e de regra do produto não se perdem com o quadro 4: ficam junto da grade.
  assert.match(jsx, /\{res\?\.avisos\.map\(aviso => <Estado key=\{aviso\} tipo="aviso">/)
})
