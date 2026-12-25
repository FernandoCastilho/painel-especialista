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

const texto = (l) => l.pontos.map((p) => `${p.rotulo}: ${p.texto}`).join(' ')

test('leitura diz a força e o sentido que os números mostram, sem singular errado', () => {
  const fraca = texto(leituraFluxo(monta(alternado(14, (i) => [i % 2 ? -1000 : 1000, i % 4 < 2 ? 1 : -1]))))
  assert.match(fraca, /quase não andaram juntos em 13 meses fechados\. Com saída, o dólar subiu em 3 de 6; com entrada, caiu em 3 de 7\. Correlação fraca/)
  assert.match(fraca, /retrato do mês, não previsão do dólar/)
  assert.doesNotMatch(fraca, /tendeu/)
  const oposta = texto(leituraFluxo(monta(alternado(14, (i) => [i % 2 ? -1000 : 1000, i % 2 ? 1 : -1]))))
  assert.match(oposta, /em 13 meses fechados, saldo maior tendeu a vir com dólar em queda\..*Correlação forte: −1,00/)
  assert.doesNotMatch(oposta, /anos anteriores|Comercial:/)
  const junta = texto(leituraFluxo(monta(alternado(14, (i) => [i % 2 ? -1000 : 1000, i % 2 ? -1 : 1]))))
  assert.match(junta, /tendeu a vir com dólar em alta\..*Correlação forte: \+1,00/)
})

test('leitura sem mês de saída omite a contagem e zero sai sem sinal', () => {
  const l = leituraFluxo(monta(alternado(14, (i) => [i === 13 ? -0.001 : 1000 + i, i % 2 ? 1 : -1])))
  assert.match(texto(l), /fechados\. Com entrada, o dólar caiu em 7 de 13\. /)
  assert.doesNotMatch(texto(l), /[Cc]om saída|[−+]US\$ 0,00|de 0/)
  assert.match(texto(l), /saldo de US\$\u00a00,00\u00a0bi/)
  assert.match(l.nota, /Andar junto não é causa/)
})

test('arquivo sem histórico, curto ou com buraco não gera leitura', () => {
  assert.equal(leituraFluxo(undefined), null)
  assert.equal(mesesDoHistorico(monta(alternado(5, () => [1, 1]))), null)
  const buraco = monta(alternado(14, () => [1, 1])); buraco.meses.splice(5, 1)
  assert.equal(leituraFluxo(buraco), null)
  const nulo = monta(alternado(14, () => [1, 1])); nulo.meses[3].dolar = null
  assert.equal(leituraFluxo(nulo), null)
})

test('dados reais do Banco Central até 18/12/2026: leitura conferida à parte', () => {
  const s = JSON.parse(readFileSync(new URL('./fixtures/fluxo-cambial.json', import.meta.url), 'utf8')).series
  const meses = mesesDoHistorico(s.historico)
  assert.equal(meses.length, 61)
  assert.ok(Math.abs(meses.at(-1).total - s.total.saldo) < 0.01)
  assert.ok(Math.abs(meses.at(-2).total - s.total.mesAnterior) < 0.01)
  assert.ok(Math.abs(medidasFluxo(meses).saldoAno - s.total.saldoAno) < 0.1)
  const t = texto(leituraFluxo(s.historico))
  assert.match(t, /subiu em 14 de 29; com entrada, caiu em 15 de 31\. Correlação fraca: \+0,11/)
  assert.match(t, /saldo de −US\$\u00a02,63\u00a0bi e dólar \+2,35% no mês, a R\$\u00a05,6807\. No ano, \+US\$\u00a022,44\u00a0bi e dólar \+3,24%/)
  assert.match(t, /Dezembro nos 5 anos anteriores: saída em 5 de 5, média de −US\$\u00a015,30\u00a0bi/)
  assert.match(t, /Comercial: correlação moderada com o dólar \(\+0,51\)/)
})
