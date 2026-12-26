import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('conteúdo existente conserva notícias sem preparação de visita ou seletor B3', async () => {
  const source = await readFile(new URL('../src/SetoresLegado.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /<SectorProfile/)
  assert.match(source, /<SectorNews/)
  assert.doesNotMatch(source, /<SetoresB3|Visão bancária|Referência B3/)
  assert.ok(!source.includes('BANKING_VISIT_QUESTIONS'))
  assert.ok(!source.includes("useDataFile('temas.json')"))
  assert.ok(!source.includes('insumo.visita.map'))
})
