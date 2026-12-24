import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { correlacao, leituraFluxo, medidasFluxo, mesesDoHistorico } from '../src/fluxoLeitura.js'

const mesDe = (i) => `${2025 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`
const monta = (linhas) => ({ ate: '2026-02-10', meses: linhas.map(([total, varDolar, comercial = total], i) => ({ m: mesDe(i), total, comercial, financeiro: total - comercial, dolar: 5 + i / 100, dolarEm: `${mesDe(i)}-10`, varDolar })) })
const alternado = (n, f) => Array.from({ length: n }, (_, i) => f(i))

test('correlação confere com valores conhecidos', () => {
  assert.equal(correlacao([1, 2, 3], [2, 4, 6]).toFixed(6), '1.000000')
  assert.equal(correlacao([1, 2, 3], [6, 4, 2]).toFixed(6), '-1.000000')
  // Exemplo feito à mão: soma dos produtos 1, somas dos quadrados 2 e 2 -> 0,5.
  assert.equal(correlacao([1, 2, 3], [1, 3, 2]).toFixed(6), '0.500000')
  assert.equal(correlacao([1, 1, 1], [1, 3, 2]), null)
})

test('contagens usam só meses fechados e o ano compõe a variação do dólar', () => {
  const meses = monta([...alternado(12, (i) => [i % 2 ? -1000 : 1000, i % 3 ? 1 : -1]), [500, 10], [-9999, 10]]).meses
  const x = medidasFluxo(meses)
  assert.deepEqual([x.n, x.de, x.ate, x.saida, x.entrada], [13, '2025-01', '2026-01', 6, 7])
  assert.equal(x.saidaComAlta, 4)
  assert.equal(x.entradaComQueda, 2)
  assert.equal(x.saldoAno, -9499)
  assert.equal(x.varDolarAno.toFixed(4), '21.0000')
})

test('leitura não afirma relação que os números não mostram', () => {
  const fraca = leituraFluxo(monta(alternado(14, (i) => [i % 2 ? -1000 : 1000, i % 4 < 2 ? 1 : -1])))
  const texto = fraca.pontos.map((p) => p.texto).join(' ')
  assert.match(texto, /quase não acompanhou o dólar em 13 meses fechados\. Em 6 meses de saída/)
  assert.match(texto, /não para prever o dólar/)
  assert.doesNotMatch(texto, /tendeu a ser maior/)
  const forte = leituraFluxo(monta(alternado(14, (i) => [i % 2 ? -1000 : 1000, i % 2 ? 1 : -1])))
  assert.match(forte.pontos.map((p) => p.texto).join(' '), /acompanhou em parte.*Correlação forte, de −1,00/)
  assert.doesNotMatch(forte.pontos.map((p) => p.rotulo).join(), /anos anteriores/)
  assert.match(forte.nota, /Andar junto não é causa/)
})

test('arquivo sem histórico, curto ou com buraco não gera leitura', () => {
  assert.equal(leituraFluxo(undefined), null)
  assert.equal(mesesDoHistorico(monta(alternado(5, () => [1, 1]))), null)
  const buraco = monta(alternado(14, () => [1, 1])); buraco.meses.splice(5, 1)
  assert.equal(leituraFluxo(buraco), null)
  const nulo = monta(alternado(14, () => [1, 1])); nulo.meses[3].dolar = null
  assert.equal(leituraFluxo(nulo), null)
})

test('arquivo guardado no repositório: histórico completo e coerente com o card', () => {
  const s = JSON.parse(readFileSync(new URL('../public/fluxo-cambial.json', import.meta.url), 'utf8')).series
  const meses = mesesDoHistorico(s.historico)
  assert.equal(meses.length, 61)
  assert.equal(meses.at(-1).m, s.mes)
  assert.ok(Math.abs(meses.at(-1).total - s.total.saldo) < 0.01)
  assert.ok(Math.abs(meses.at(-2).total - s.total.mesAnterior) < 0.01)
  assert.ok(Math.abs(medidasFluxo(meses).saldoAno - s.total.saldoAno) < 0.1)
})
