import test from 'node:test'
import assert from 'node:assert/strict'
import { ajustarVencimentosCpr } from '../src/cprFlexEntradas.js'

const entradaBase = {
  emissao: '2026-01-06', modalidade: 'di',
  parcelas: [
    { data: '2026-02-05', diasUteis: '22' }, { data: '2026-03-06', diasUteis: '21' },
    { data: '2026-04-06', diasUteis: '20' }, { data: '2026-05-06', diasUteis: '19' },
  ],
}

test('data no sábado rola para dia útil e só intervalos tocados mudam DU', () => {
  const r = ajustarVencimentosCpr({ entradaBase, ajustes: [{ indice: 1, data: '2026-03-07', pagamento: '0' }], calendarios: ['BR'] })
  assert.equal(r.entrada.parcelas[1].data, '2026-03-09')
  assert.match(r.avisos[0], /09\/03\/2026/)
  assert.equal(r.entrada.parcelas[0], entradaBase.parcelas[0])
  assert.equal(r.entrada.parcelas[3], entradaBase.parcelas[3])
  assert.notEqual(r.entrada.parcelas[2], entradaBase.parcelas[2])
  assert.equal(r.entrada.ajustesFlex[0].pagamento, '0')
})

test('rejeita data impossível, colidida ou depois do término original', () => {
  const set = (indice,data) => ajustarVencimentosCpr({ entradaBase, ajustes: [{ indice, data }], calendarios: ['BR'] })
  assert.throws(() => set(1, '2026-02-30'), /válidas/)
  assert.throws(() => set(1, '2026-04-06'), /coincidir/)
  assert.throws(() => set(3, '2026-05-07'), /vencimento final/)
})
