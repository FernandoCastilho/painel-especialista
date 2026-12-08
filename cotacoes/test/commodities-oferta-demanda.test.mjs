import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { OFERTA_DEMANDA_FILE, validarOfertaDemanda } from '../src/commoditiesOfertaDemanda.js'

const pacote = JSON.parse(await readFile(new URL('../public/' + OFERTA_DEMANDA_FILE, import.meta.url)))

test('boletins preservam competência, escopo e valores oficiais em Mt', () => {
  const [usda, conab] = validarOfertaDemanda(pacote)
  assert.deepEqual([usda.scope, usda.cropYear, usda.publishedAt], ['Mundo', '2026/27', '2026-11-10'])
  assert.deepEqual([conab.scope, conab.cropYear, conab.publishedAt], ['Brasil', '2026/27', '2026-11-13'])
  assert.equal(usda.rows.find(part => part.measure === 'Estoques finais').value, 123.5)
  assert.equal(conab.rows.find(part => part.measure === 'Exportações').value, 43)
})

test('falha explícita para data, dado ausente ou fonte não oficial e não substitui por zero', () => {
  for (const change of [
    { publishedAt: '2026-02-31' },
    { rows: [{ commodity: 'Soja', measure: 'Produção', value: null }] },
    { sourceUrl: 'https://www.gov.br.example/conab/boletim' },
  ]) assert.throws(() => validarOfertaDemanda({ ...pacote, reports: [{ ...pacote.reports[0], ...change }] }))
})

test('Cenários monta o quadro só no ramo Commodities e preserva a tabela cotada', async () => {
  const src = await readFile(new URL('../src/MarketContext.jsx', import.meta.url), 'utf8')
  assert.match(src, /useContextFile\([^\n]*OFERTA_DEMANDA_FILE : null, validarOfertaDemanda\)/)
  assert.match(src, /<CommodityTable items=\{filteredUsd\}/)
  assert.match(src, /!so && <CommoditiesOfertaDemanda data=\{ofertaDemanda.data\} failed=\{ofertaDemanda.failed\}/)
})
