import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { evaluateColumn, initialShared, newColumn } from '../src/creditModalities.js'
import { referenciaDoCampo, referencias, ressalvas } from '../src/creditReferencias.js'

test('referências só com dado real', () => {
  assert.deepEqual(referencias({ prazo: '24' }, {}), { cambio: {} })
  const refs = referencias({ prazo: '24' }, { quotes: { USD: { bid: 5.1234, timestamp: Date.UTC(2026, 11, 23, 15) } } })
  assert.equal(referenciaDoCampo(refs, 'xFx', { xCurrency: 'USD' }).valor, '5,1234')
  assert.equal(referenciaDoCampo(refs, 'xFx', { xCurrency: 'EUR' }), null)
  assert.equal(referenciaDoCampo(refs, 'bCost', {}), null)
})

test('ressalvas acompanham o número: carência capitalizada e câmbio', () => {
  const comum = { ...initialShared('2026-12-23', '1.000.000,00'), term: '24', grace: '6' }
  const giro = evaluateColumn({ ...newColumn('giro-pre'), rate: '1,80' }, comum)
  assert.match(ressalvas({ estado: 'ok', r: giro, op: { avisosPerfil: ['Aviso da linha'] } }).join(' '), /Carência capitalizada.*Aviso da linha/)
  const finimp = evaluateColumn({ ...newColumn('finimp'), fDays: '180', fRate: '6,00', fFx: '5,20' }, comum)
  assert.match(ressalvas({ estado: 'ok', r: finimp, op: { avisosPerfil: [] } }).join(' '), /c[âa]mbio/i)
})

test('“Da necessidade à proposta” saiu do código, do catálogo e da busca (pedido de Fernando, 24/12/2026)', () => {
  const src = new URL('../src/', import.meta.url)
  for (const nome of readdirSync(src).filter(f => /\.(jsx?|json|css)$/.test(f))) {
    assert.doesNotMatch(readFileSync(new URL(nome, src), 'utf8'), /jornada-credito|jornadaCredito|JornadaCredito|Da necessidade à proposta/, nome)
  }
})
