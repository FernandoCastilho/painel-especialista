import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ATA_COPOM } from '../src/ataCopom.js'

test('ata do Copom: dado conferido, com fonte, data e próxima reunião', () => {
  assert.equal(ATA_COPOM.reuniao, 283)
  assert.equal(ATA_COPOM.selic, 13.75)
  assert.match(ATA_COPOM.decisao, /13,75% a\.a\./)
  assert.match(ATA_COPOM.fonte, /Banco Central do Brasil/)
  assert.match(ATA_COPOM.divulgadaEm, /^\d{2}\/\d{2}\/\d{4}$/)
  assert.ok(ATA_COPOM.proximaReuniao.length > 0)
  assert.equal(ATA_COPOM.leitura.length, 3)
  assert.equal(ATA_COPOM.analise.length, 3)
})

test('ata do Copom: card abaixo do fluxo cambial e linha junto do Focus', () => {
  const resumo = readFileSync(new URL('../src/Resumo.jsx', import.meta.url), 'utf8')
  assert.ok(resumo.indexOf('<FluxoCambial />') < resumo.indexOf('<AtaCopom />'))
  const projecoes = readFileSync(new URL('../src/Projecoes.jsx', import.meta.url), 'utf8')
  assert.ok(projecoes.indexOf('<FocusExecutivo') < projecoes.indexOf('<AtaCopomLinha />'))
})
