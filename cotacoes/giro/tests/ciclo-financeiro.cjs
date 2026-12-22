// Ciclo financeiro: descasamento exato = estoque + recebimento - fornecedores.
// Casos conferidos pelo Auditor Independente em 22/12/2026.
const assert = require('node:assert')
const { calcular } = require('../dist/ciclo.js')
// Foto de Fernando: estoque 30-40, recebimento ~90, fornecedores ~60.
assert.deepEqual(calcular(30, 90, 60), { operacional: 120, descasamento: 60 })
assert.deepEqual(calcular(40, 90, 60), { operacional: 130, descasamento: 70 })
assert.deepEqual(calcular(35, 90, 60), { operacional: 125, descasamento: 65 })
// Zero e negativo não truncam.
assert.deepEqual(calcular(30, 30, 60), { operacional: 60, descasamento: 0 })
assert.deepEqual(calcular(10, 30, 90), { operacional: 40, descasamento: -50 })
// Extremos.
assert.deepEqual(calcular(365, 365, 0), { operacional: 730, descasamento: 730 })
assert.deepEqual(calcular(0, 0, 365), { operacional: 0, descasamento: -365 })
console.log('ciclo-financeiro ok')
