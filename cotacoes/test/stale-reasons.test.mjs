import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { staleReport, describeStaleItem, businessDayLimitHours, staleLimitHours } from '../scripts/stale-lib.mjs'
import { withOfficialLcdSnapshot, LCD_SNAPSHOT_CAPTURED_AT, LCD_SNAPSHOT_POINTS } from '../src/lcdOfficialSnapshot.js'
import { SOURCE_STATUS } from '../scripts/moedas-lib.mjs'

const NOW = Date.parse('2026-11-08T02:54:00Z')

test('LD1 congelada conserva idade, motivo e pontos, sem alegar fonte fora do ar', () => {
  // LD1 é trimestral (limite 2160 h): só entra no relatório após 90 dias do snapshot.
  const nowLd1 = Date.parse('2027-02-06T02:54:00Z')
  const moedas = withOfficialLcdSnapshot({ series: {}, stale: {} })
  const before = structuredClone(moedas)
  const [item] = staleReport({ moedas }, nowLd1)
  assert.equal(item.key, 'LD1')
  assert.equal(item.collectionDisabled, true)
  assert.equal(item.reason, SOURCE_STATUS.LD1.reason)
  assert.equal(item.since, Date.parse(LCD_SNAPSHOT_CAPTURED_AT))
  assert.equal(item.hours, Math.round((nowLd1 - Date.parse(LCD_SNAPSHOT_CAPTURED_AT)) / 36e5))
  assert.equal(item.limitHours, 2160)
  assert.match(item.detail, /coleta automática LD1 pendente de revisão de segurança e termos/)
  assert.match(item.detail, /2220 h sem atualizar \(limite 2160 h\)/)
  assert.match(item.detail, /não comprova falha da fonte/)
  assert.doesNotMatch(item.detail, /fonte fora do ar/)
  assert.deepEqual(moedas, before)
  assert.deepEqual(moedas.series.LD1.points, LCD_SNAPSHOT_POINTS)
  assert.equal(SOURCE_STATUS.LD1.automaticCollectionEnabled, false)
})

test('motivo LD1 não contamina retenções das outras séries nem arquivos', () => {
  // NOW é sábado 23:54 (Brasília); o limiar diário é 42.9 h, então C01 precisa de 48 h.
  const items = staleReport({ moedas: { stale: { C01: NOW - 48 * 36e5, LD1: NOW - 2200 * 36e5 } }, macro: { stale: { selic: NOW - 10 * 36e5, LD1: NOW - 2200 * 36e5 } } }, NOW)
  assert.equal(items.filter(i => i.collectionDisabled).length, 1)
  assert.equal(items.find(i => i.key === 'C01').detail, 'TFC_60.90 (C01): 48 h sem atualizar (limite 42.9 h)')
  assert.equal(items.find(i => i.file === 'macro' && i.key === 'selic').detail, 'Selic: 10 h sem atualizar')
  for (const item of items.filter(i => !i.collectionDisabled)) {
    assert.equal(item.reason, undefined)
  }
})

test('limiar e data desconhecida continuam visíveis para a coleta desativada', () => {
  assert.deepEqual(staleReport({ moedas: { stale: { LD1: NOW - 6 * 36e5 } } }, NOW), [])
  const [item] = staleReport({ moedas: { stale: { LD1: null } } }, NOW)
  assert.equal(item.hours, null)
  assert.match(item.detail, /data da coleta desconhecida/)
  assert.equal(describeStaleItem({ label: 'Série', hours: null }), 'Série: data da coleta desconhecida')
})

// Executa o script real do workflow com GitHub/FS em memória. Não envia mensagem.
async function runAlert(items) {
  const workflow = readFileSync(new URL('../../.github/workflows/pages.yml', import.meta.url), 'utf8')
  const section = workflow.split('      - name: Alertar dados desatualizados')[1].split('      - name: Alertar dados incoerentes')[0]
  const script = section.split('          script: |\n')[1].split('\n').map(line => line.startsWith('            ') ? line.slice(12) : line).join('\n')
  const sent = []
  const github = { rest: { issues: {
    listForRepo: async () => ({ data: [] }),
    create: async item => sent.push(item),
  } } }
  const fakeRequire = name => {
    assert.equal(name, 'fs')
    return { existsSync: () => true, readFileSync: () => JSON.stringify({ hours: 6, items }) }
  }
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
  await new AsyncFunction('require', 'process', 'github', 'context', 'fetch', 'core', script)(fakeRequire, { env: { RUNNER_TEMP: '/tmp' } }, github, { repo: { owner: 'fixture', repo: 'synthetic' }, serverUrl: 'https://github.com', runId: 123 }, () => { throw new Error('rede proibida no teste') }, { warning() {} })
  return sent
}

test('workflow relata motivo real e mantém itens de falha junto com LD1', async () => {
  const moedas = { stale: { C01: NOW - 48 * 36e5, LD1: NOW - 2200 * 36e5 } }
  const sent = await runAlert(staleReport({ moedas }, NOW))
  assert.equal(sent.length, 1)
  assert.match(sent[0].body, /coleta automática LD1 pendente de revisão de segurança e termos/)
  assert.match(sent[0].body, /TFC_60.90 \(C01\): 48 h sem atualizar \(limite 42.9 h\)/)
  assert.doesNotMatch(sent[0].body, /A fonte destes dados está fora do ar/)
})

test('workflow continua compatível com relatório anterior sem detail', async () => {
  const [sent] = await runAlert([{ label: 'CDI', hours: 9 }, { label: 'PTAX', hours: null }])
  assert.match(sent.body, /CDI: 9 h sem atualizar/)
  assert.match(sent.body, /PTAX: data da coleta desconhecida/)
  assert.deepEqual(await runAlert([]), [])
})

test('limiares fixos seguem a divulgação da fonte: LD1 trimestral, TLP mensal, TFBD semanal', () => {
  assert.equal(staleLimitHours('moedas', 'LD1'), 2160)
  assert.equal(staleLimitHours('bndes', 'TLP'), 840)
  assert.equal(staleLimitHours('indexadores', 'TLP'), 840)
  assert.equal(staleLimitHours('moedas', 'TD1'), 192)
  assert.equal(staleLimitHours('moedas', 'TD2'), 192)
  assert.equal(staleLimitHours('moedas', 'TD3'), 192)
  assert.equal(staleLimitHours('macro', 'selic'), 6)
})

test('limiar diário segue o último dia útil: sábado de manhã não alerta, feriado prolonga o limiar', () => {
  const round = (v) => Math.round(v * 10) / 10
  assert.equal(round(businessDayLimitHours(Date.parse('2026-12-05T11:15:00Z'))), 27.3) // sábado 08:15 (Brasília)
  assert.equal(round(businessDayLimitHours(Date.parse('2026-12-07T11:00:00Z'))), 75) // segunda 08:00 (Brasília)
  assert.equal(round(businessDayLimitHours(Date.parse('2026-11-23T11:00:00Z'))), 99) // segunda 08:00 após feriado de sexta (20/11)
  assert.equal(businessDayLimitHours(Date.parse('2028-03-10T15:00:00Z')), null) // ano sem calendário conferido
  assert.equal(staleLimitHours('moedas', 'C01', Date.parse('2028-03-10T15:00:00Z')), 72)
})

test('sábado de manhã: TLP, TFB e TFC com 10,1 h não alertam (incidente #297 de 05/12/2026)', () => {
  const now = Date.parse('2026-12-05T08:15:34Z')
  const since = now - 10.1 * 36e5
  assert.deepEqual(staleReport({ bndes: { stale: { TLP: since, TFB_36_30: since } }, moedas: { stale: { C01: since, 604: since, 143: since, 236: since, TD2: since } }, indexadores: { stale: { TLP: since } } }, now), [])
})

test('falha real de sexta ainda alerta no sábado', () => {
  const now = Date.parse('2026-12-05T08:15:34Z')
  const items = staleReport({ bndes: { stale: { TFB_36_30: now - 48 * 36e5 } } }, now)
  assert.equal(items.length, 1)
  assert.equal(items[0].key, 'TFB_36_30')
})
