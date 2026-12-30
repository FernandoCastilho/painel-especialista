import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ATA_COPOM } from '../src/ataCopom.js'
import { fonteModulo } from './helpers/fonteModulo.mjs'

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

test('ata do Copom: card em Juros, acima do CDI, fora do Mercado; linha junto do Focus', () => {
  const resumo = fonteModulo('Resumo.jsx')
  assert.ok(!resumo.includes('AtaCopom'), 'a ata saiu da primeira tela')
  assert.ok(resumo.includes('<FluxoCambial />') && resumo.indexOf('<MoedasPanel searchTarget') < resumo.indexOf('<FluxoCambial />'), 'fluxo cambial abaixo do Mercado hoje')
  const juros = readFileSync(new URL('../src/Juros.jsx', import.meta.url), 'utf8')
  assert.equal(juros.split('<AtaCopom />').length, 2, 'um card só')
  assert.ok(juros.includes('<AtaCopom />\n        <Graficos region="brasil"'), 'logo acima dos gráficos do Brasil, que começam pelo CDI')
  const projecoes = readFileSync(new URL('../src/Projecoes.jsx', import.meta.url), 'utf8')
  assert.ok(projecoes.indexOf('<FocusExecutivo') < projecoes.indexOf('<AtaCopomLinha />'))
})
