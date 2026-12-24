import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FINAME_DESTAQUES, destaquesFiname } from '../src/finameResumo.js'

const quadros = ['taxa', 'financiado', 'carencia', 'parcelas', 'spread', 'juros', 'iof', 'tac', 'fgi', 'total'].map((id) => ({ id, valor: `valor-${id}` }))

test('destaques do Finame: de 3 a 5 números, escolhidos entre os quadros da composição e na ordem definida', () => {
  assert.ok(FINAME_DESTAQUES.length >= 3 && FINAME_DESTAQUES.length <= 5)
  assert.deepEqual(destaquesFiname(quadros).map((q) => q.id), ['taxa', 'parcelas', 'juros', 'total'])
})

test('destaques usam o próprio quadro da composição, sem cópia nem conta nova', () => {
  for (const destaque of destaquesFiname(quadros)) assert.equal(destaque, quadros.find((q) => q.id === destaque.id))
})

test('quadro ausente ou lista inválida não quebra a tela', () => {
  assert.deepEqual(destaquesFiname(quadros.filter((q) => q.id !== 'juros')).map((q) => q.id), ['taxa', 'parcelas', 'total'])
  assert.deepEqual(destaquesFiname([null, undefined, { id: 'total' }]).map((q) => q.id), ['total'])
  assert.deepEqual(destaquesFiname(null), [])
  assert.deepEqual(destaquesFiname(undefined), [])
})

test('tela: grade sem selo "Menor CET" e colunas com nome próprio', () => {
  const source = readFileSync(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /fm-cen-selo/)
  assert.match(source, /<b>Cenário \{i \+ 1\}<\/b><small>\{i === escolhidoIndice \? 'Em detalhe' : 'Ver detalhes'\}<\/small><\/button>/)
  assert.match(source, /não inclui seguros nem outras tarifas/)
  // A tela não faz conta nova com o resultado para os destaques: o arquivo de seleção não importa o cálculo.
  assert.doesNotMatch(readFileSync(new URL('../src/finameResumo.js', import.meta.url), 'utf8'), /import /)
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
