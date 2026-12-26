import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('tela: grade sem selo "Menor CET" e colunas com nome próprio', () => {
  const source = readFileSync(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /fm-cen-selo/)
  assert.match(source, /<b>Cenário \{i \+ 1\}<\/b><small>\{i === escolhidoIndice \? 'Em detalhe' : 'Ver detalhes'\}<\/small><\/button>/)
  assert.match(source, /não inclui seguros nem outras tarifas/)
})


test('grade mantém cabeçalho limpo e resultados usam a taxa adotada com origem visível', () => {
  const source = readFileSync(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')
  // Cabeçalho da coluna igual ao Capital de Giro: botão Detalhes neutro, sem escolher/escolhido nem selo.
  assert.match(source, /<button type="button" className="fm-cen-titulo" onClick=\{[^}]*\} aria-pressed=\{i === escolhidoIndice\}/)
  assert.doesNotMatch(source, /fm-cen-selo/)
  // Taxa adotada com origem visível em cada coluna: cotação do painel com a data, taxa manual com reset, ou "Sem cotação".
  assert.match(source, /fm-chip-manual/)
  assert.match(source, /fm-chip-painel/)
  assert.match(source, /Painel · \$\{dmy\(quote\.data\)\}/)
  assert.match(source, />Taxa manual\{quote && <button type="button" className="fm-rate-reset"/)
  assert.match(source, />Usar cotação<span className="sr-only"> \{siglaCusto\(cenario\.custo\)\}<\/span>/)
})
