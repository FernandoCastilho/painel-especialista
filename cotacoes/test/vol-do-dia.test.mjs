import test from 'node:test'
import assert from 'node:assert/strict'
import { PREGOES, pregoesAnteriores, volDoDia } from '../src/volDoDia.js'

const perto = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`)
// Dias úteis de 30/11 a 29/12/2026, 19h de Brasília (22h UTC), todos com mínima 5 e máxima 5,05 (1%).
const serie = (extra = []) => {
  const points = []
  for (let t = Date.parse('2026-11-30T22:00:00Z'); t <= Date.parse('2026-12-29T22:00:00Z'); t += 864e5) points.push({ t, bid: 5.02, high: 5.05, low: 5 })
  return { points: [...points, ...extra] }
}
const cotacao = (hora, high, extra = {}) => ({ bid: 5.02, low: 5, high, timestamp: Date.parse(`2026-12-30T${hora}:00Z`), ...extra })

test('usa 20 pregões completos: fora fim de semana, 24 e 25/12, dia parado antes das 17h e o próprio dia', () => {
  const dias = pregoesAnteriores(serie([{ t: Date.parse('2026-12-30T15:00:00Z'), bid: 5, high: 6, low: 5 }]).points, Date.parse('2026-12-30T18:00:00Z'))
  assert.equal(dias.length, PREGOES)
  const datas = dias.map((p) => new Date(p.t).toISOString().slice(0, 10))
  for (const d of ['2026-12-05', '2026-12-06', '2026-12-24', '2026-12-25', '2026-12-30']) assert.ok(!datas.includes(d), d)
  const parado = serie().points.map((p) => (new Date(p.t).getUTCDate() === 29 ? { ...p, t: Date.parse('2026-12-29T17:34:00Z') } : p))
  assert.equal(pregoesAnteriores(parado, Date.parse('2026-12-30T18:00:00Z')), null, 'ficam 19 pregões')
})

test('contas conferidas à mão', () => {
  const v = volDoDia(cotacao('18:45', 5.1), serie())
  perto(v.hoje, 2); perto(v.normal, 1); perto(v.vezes, 2)
  perto(v.centavos.hoje, 10); perto(v.centavos.normal, 5)
  // Parkinson de 1%: ln(1,01) / (2 × raiz(ln 2)) × raiz(252) = 9,4864%
  perto(v.vol20, 9.4864, 1e-3)
  perto(v.mes.alto, 5.02 * Math.exp(0.094864 / Math.sqrt(12)), 1e-4)
  perto(v.mes.baixo * v.mes.alto, 5.02 ** 2, 1e-9)
  perto(v.mes.porMilhao, (v.mes.alto - v.mes.baixo) / 2 * 1e6, 1e-6)
})

test('antes das 17h só afirma agitação; depois, também calmo e normal', () => {
  assert.equal(volDoDia(cotacao('13:00', 5.02), serie()).estado, 'em-curso')
  assert.equal(volDoDia(cotacao('13:00', 5.07), serie()).estado, 'agitado')
  assert.equal(volDoDia(cotacao('21:00', 5.03), serie()).estado, 'calmo')
  assert.equal(volDoDia(cotacao('21:00', 5.05), serie()).estado, 'normal')
})

test('cotação de reserva, retida ou sem máxima: não compara o dia, mas mostra o dia comum e a faixa', () => {
  for (const extra of [{ directSource: 'Yahoo Finance' }, { stale: true }, { fallback: true }, { high: NaN }, { pernaReserva: true }]) {
    const v = volDoDia(cotacao('18:00', 5.1, extra), serie())
    assert.equal(v.estado, 'sem-leitura'); assert.equal(v.motivo, 'reserva')
    assert.equal(v.vezes, null); assert.equal(v.hoje, null); assert.equal(v.centavos.hoje, null)
    perto(v.centavos.normal, 5.02); perto(v.vol20, 9.4864, 1e-3)
    perto(v.mes.baixo * v.mes.alto, 5.02 ** 2, 1e-9)
  }
})

test('dia sem pregão: mesma tela, com o motivo próprio', () => {
  const v = volDoDia({ ...cotacao('18:00', 5.1), timestamp: Date.parse('2026-12-31T18:00:00Z') }, serie())
  assert.equal(v.estado, 'sem-leitura'); assert.equal(v.motivo, 'sem-pregao')
})

test('sem cotação, sem histórico ou com histórico de outra série, não há quadro', () => {
  assert.equal(volDoDia(null, serie()), null)
  assert.equal(volDoDia(cotacao('18:00', 5.1), undefined), null)
  assert.equal(volDoDia(cotacao('18:00', 5.1, { source: 'CNY' }), { ...serie(), source: 'CNH' }), null)
  assert.equal(volDoDia(cotacao('18:00', 5.1), { points: serie().points.slice(5) }), null)
  assert.equal(volDoDia({ ...cotacao('18:00', 5.1), timestamp: Date.parse('2027-01-20T18:00:00Z') }, serie()), null, 'histórico velho')
})

test('yuan (cruzamento): a volatilidade vem dos fechamentos, com 21 pregões para 20 variações', () => {
  const points = []
  let alta = false
  for (let t = Date.parse('2026-11-20T22:00:00Z'); t <= Date.parse('2026-12-29T22:00:00Z'); t += 864e5) points.push({ t, bid: 5, high: 5.05, low: 5 })
  const dias = pregoesAnteriores(points, Date.parse('2026-12-30T18:00:00Z'), PREGOES + 1)
  assert.equal(dias.length, PREGOES + 1)
  for (const p of dias) { p.bid = alta ? 5.05 : 5; alta = !alta }
  const v = volDoDia(cotacao('18:00', 5.1, { cross: true }), { points })
  perto(v.vol20, Math.log(1.01) * Math.sqrt(252) * 100, 1e-9)
  assert.equal(v.estado, 'agitado')
  assert.equal(volDoDia(cotacao('18:00', 5.1, { cross: true }), serie()), null, 'com 20 pregões falta uma variação')
})
