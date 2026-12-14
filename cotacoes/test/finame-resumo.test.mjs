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

test('tela: destaques sempre abertos, composição recolhida e selo "Menor CET" na grade', () => {
  const source = readFileSync(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')
  // Todo destaque existe na lista de quadros da tela.
  for (const id of FINAME_DESTAQUES) assert.match(source, new RegExp(`\\{ id: '${id}', rotulo: '`))
  // A mesma função desenha o topo e a composição: rótulo, valor e nota não podem divergir.
  assert.match(source, /<BndesExecutiveResult/)
  for (const key of ['total', 'primeiraParcela', 'ultimaParcela']) assert.match(source, new RegExp(`brl\\(res.${key}\\)`))
  assert.match(source, /Taxa de referência/)
  assert.match(source, /Primeira parcela após carência/)
  assert.match(source, /brl\(res.total\)/)
  assert.match(source, /<details className="fm-details"><summary>Detalhamento · \{siglaCusto\(custo\)\}<\/summary>\s*<div className="fm-grade">\{quadros\.map\(quadro\)\}<\/div>/)
  assert.doesNotMatch(source, /<details className="fm-details" open/)
  // A comparação de 2 custos saiu: o cabeçalho é sempre "Cotação da operação" e o menor CET é o selo da grade.
  assert.doesNotMatch(source, /comparar \? 'Cotação comparativa' : 'Cotação da operação'/)
  assert.doesNotMatch(source, /className=\{comparar \? 'fm-hero' : undefined\}/)
  assert.doesNotMatch(source, /\{comparar && <div className="fm-comparison"/)
  assert.match(source, /<h3 className="cx-heading">Cotação da operação<\/h3>/)
  assert.match(source, /<span className="fm-cen-selo">Menor CET<\/span>/)
  assert.match(source, /<span className="fm-cen-escolhido">Escolhido<\/span>/)
  // Ressalvas do resultado continuam no cabeçalho do painel.
  assert.match(source, /<small>Projeção · CET estimado<\/small>/)
  assert.match(source, /não substitui o CET do contrato/)
  // A tela não faz conta nova com o resultado para os destaques: o arquivo de seleção não importa o cálculo.
  assert.doesNotMatch(readFileSync(new URL('../src/finameResumo.js', import.meta.url), 'utf8'), /import /)
})


test('grade mantém cabeçalho limpo e resultados usam a taxa adotada com origem visível', () => {
  const source = readFileSync(new URL('../src/FinameMateriais.jsx', import.meta.url), 'utf8')
  // Cabeçalho da coluna: título do cenário, selo no de menor CET e marca no escolhido.
  assert.match(source, /<button type="button" className="fm-cen-titulo" onClick=\{[^}]*\} aria-pressed=\{i === escolhidoIndice\}/)
  assert.match(source, /<span className="fm-cen-selo">Menor CET<\/span>/)
  assert.match(source, /<span className="fm-cen-escolhido">Escolhido<\/span>/)
  // Taxa adotada com origem visível em cada coluna: cotação do painel com a data, taxa manual com reset, ou "Sem cotação".
  assert.match(source, /fm-chip-manual/)
  assert.match(source, /fm-chip-painel/)
  assert.match(source, /Painel · \$\{dmy\(quote\.data\)\}/)
  assert.match(source, />Taxa manual\{quote && <button type="button" className="fm-rate-reset"/)
  assert.match(source, />Usar cotação<span className="sr-only"> \{siglaCusto\(cenario\.custo\)\}<\/span>/)
  assert.match(source, /code: quotes\[custo\]\?\.codigo/)
  assert.match(source, /date: quotes\[custo\]\?\.data \? dmy\(quotes\[custo\]\.data\) : null/)
  assert.match(source, /<BndesDetails title="Premissas e limites da simulação" className="fm-premises-callout">/)
  // Premissas sempre ao final: depois da cotação e do cronograma (pedido de 11/11/2026).
  assert.ok(source.indexOf('title="Premissas e limites da simulação"') > source.indexOf('fm-fluxo-panel'), 'premissas depois do cronograma')
  assert.ok(source.indexOf('title="Premissas e limites da simulação"') > source.indexOf('id="fm-result"'), 'premissas depois da cotação')
})
