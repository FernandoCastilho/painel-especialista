import test from 'node:test'
import assert from 'node:assert/strict'
import * as market from '../src/marketPopup.js'
import { readFileSync } from 'node:fs'
import { fonteModulo } from './helpers/fonteModulo.mjs'

test('cartão compacto reaproveita as cinco variações e não converte ausência em zero', () => {
  const fx = [
    { key: 'USD', value: 'R$ 5,5800', change: .42, stamp: '02/12, 11:20' },
    { key: 'EUR', value: 'R$ 6,1100', change: -.16, stamp: '02/12, 11:20' },
    { key: 'CNH', value: 'R$ 0,7700', change: 0, stamp: '01/12, 18:00', note: 'Dado antigo · AwesomeAPI' },
  ]
  const di = { date: '2026-12-01', rows: [{ years: 2, value: '12,35%', change: -.08 }, { years: 5, value: '12,85%', change: .32 }] }
  const cds = { value: '148 pb', change: null, stamp: 'Fech. 01/12' }
  assert.equal(typeof market.panoramaCardItems, 'function', 'falta a seleção de indicadores do cartão')
  const items = market.panoramaCardItems(fx, di, cds)
  assert.deepEqual(items.map(i => i.label), ['Dólar/Real', 'Euro/Real', 'Yuan/Real', 'DI ≈ 2 anos', 'CDS Brasil 5 anos'])
  assert.deepEqual(items.map(i => i.change), ['+0,42%', '−0,16%', '0,00%', '−0,08 p.p.', 'Variação indisponível'])
  assert.deepEqual(items.map(i => i.tone), ['up', 'down', 'flat', 'down', 'flat'])
  assert.equal(items[3].value, '12,35% a.a.')
  assert.match(items[2].reference, /01\/12.*Dado antigo/)
  assert.equal(items[3].reference, '01/12/2026 · B3')
  assert.equal(items[4].value, '148 p.b.')
})

test('imagem do Panorama e gráficos sem o texto referência anterior', () => {
  for (const file of ['panoramaCard.js', 'Resumo.jsx', 'HistoryChart.jsx']) {
    const src = ['Resumo.jsx','HistoryChart.jsx'].includes(file) ? fonteModulo(file) : readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
    assert.doesNotMatch(src, /referência anterior/, file)
  }
})
