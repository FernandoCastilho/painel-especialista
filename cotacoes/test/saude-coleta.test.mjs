import test from 'node:test'
import assert from 'node:assert/strict'
import { montarSaude, versaoOficialRtc } from '../scripts/saude-coleta.mjs'

const agora = Date.parse('2026-12-05T12:00:00Z') // 09h em Brasília
const geradoHa = (min) => new Date(agora - min * 60000).toISOString()

// Leitura falsa: devolve o que o teste mandar, por nome de arquivo.
const lerDe = (arquivos) => async (caminho) => {
  const nome = String(caminho).split('/').pop()
  return arquivos[nome] ?? null
}
// Busca falsa: devolve o que o teste mandar, por trecho da URL.
const buscarDe = (rotas) => async (url) => {
  const rota = Object.entries(rotas).find(([trecho]) => String(url).includes(trecho))
  if (!rota) throw new Error(`URL não prevista no teste: ${url}`)
  const corpo = rota[1]
  return { ok: true, json: async () => corpo }
}

const base = {
  'painel-release.json': { sha: 'b6d64048028a45f6a415862288b1f56580810f7b', runId: '47538369339', runAttempt: '1' },
  'stale.json': { hours: 6, items: [], calendarioB3: { coverageEnd: '2027-12-31', daysLeft: 391, due: false } },
  'macro.json': { generatedAt: geradoHa(30) },
  'curves.json': { generatedAt: geradoHa(30) },
  'news.json': { generatedAt: geradoHa(30) },
  'indexadores.json': { generatedAt: geradoHa(30) },
  'bndes.json': { generatedAt: geradoHa(30) },
  'moedas.json': { generatedAt: geradoHa(30) },
  'rtcOficial.json': { fonte: { versaoCalculadora: '1.6.1', versaoBaseDados: 'V0059', extraidoEm: '2026-11-19' } },
  'fredixConfig.json': { endpoint: 'https://fredix.exemplo.workers.dev' },
}
const rotasBase = {
  'data/quotes.json': { generatedAt: geradoHa(3) },
  'contents/pom.xml': { content: Buffer.from('<artifactId>CalculadorTributo</artifactId><version>1.7.3</version>').toString('base64') },
  'contents/flyway/sql/manutencao': [{ name: 'V0074__ajustes_vigencia_cindop.sql' }, { name: 'V0073__nova_tabela_cclasstrib_30_10_2026.sql' }],
  '/saude': { ok: true, uso: { custoDia: 0.01, custoMes: 0.5, perguntasDia: 12, tetoDiarioUsd: 0.27, tetoMensalUsd: 8, perguntasDiaMax: 300 } },
}

test('saúde: tudo em dia, com deploy, RTC desatualizada e Fredix no ar', async () => {
  const saude = await montarSaude({ agora, ler: lerDe(base), buscar: buscarDe(rotasBase), dist: 'dist', publico: new URL('file:///tmp/saude-teste/public/'), fontes: new URL('file:///tmp/saude-teste/src/'), runnerTemp: '/tmp' })
  assert.equal(saude.deploy.curto, 'b6d64048')
  assert.equal(saude.deploy.runId, '47538369339')
  assert.deepEqual(saude.desatualizados, [])
  assert.equal(saude.coleta.quotes.idadeMin, 3)
  assert.equal(saude.coleta.macro.idadeMin, 30)
  assert.equal(saude.reformaTributaria.oficial.tabela, 'V0074')
  assert.equal(saude.reformaTributaria.desatualizada, true)
  assert.equal(saude.fredix.ok, true)
  assert.equal(saude.fredix.uso.custoMes, 0.5)
  assert.equal(saude.calendarioB3.coverageEnd, '2027-12-31')
})

test('saúde: item desatualizado aparece com limiar; RTC em dia não marca desatualizada', async () => {
  const arquivos = {
    ...base,
    'stale.json': { hours: 6, items: [{ file: 'moedas', key: 'LD1', label: 'SOBRETAXA LCD (LD1)', hours: 2200, limitHours: 2160, detail: 'SOBRETAXA LCD (LD1): 2200 h sem atualizar (limite 2160 h)' }], calendarioB3: null },
    'rtcOficial.json': { fonte: { versaoCalculadora: '1.7.3', versaoBaseDados: 'V0074', extraidoEm: '2026-12-01' } },
  }
  const saude = await montarSaude({ agora, ler: lerDe(arquivos), buscar: buscarDe(rotasBase), dist: 'dist', publico: new URL('file:///tmp/saude-teste/public/'), fontes: new URL('file:///tmp/saude-teste/src/'), runnerTemp: '/tmp' })
  assert.equal(saude.desatualizados.length, 1)
  assert.equal(saude.desatualizados[0].limitHours, 2160)
  assert.equal(saude.reformaTributaria.desatualizada, false)
})

test('saúde: falha de leitura vira "desconhecido", nunca derruba a montagem', async () => {
  const buscarFalha = async () => { throw new Error('rede fora do ar') }
  const saude = await montarSaude({ agora, ambiente: {}, ler: async () => null, buscar: buscarFalha, dist: 'dist', publico: new URL('file:///tmp/saude-teste/public/'), fontes: new URL('file:///tmp/saude-teste/src/'), runnerTemp: '/tmp' })
  assert.equal(saude.deploy, null)
  assert.equal(saude.desatualizados, null)
  assert.equal(saude.coleta.quotes.idadeMin, null)
  assert.equal(saude.reformaTributaria.oficial, null)
  assert.equal(saude.reformaTributaria.desatualizada, null)
  assert.equal(saude.fredix, null)
  assert.equal(typeof saude.geradoEm, 'string')
})

test('versão oficial: pom sem versão ou pasta vazia devolve null', async () => {
  const semVersao = await versaoOficialRtc({ buscar: buscarDe({ 'contents/pom.xml': { content: Buffer.from('<project/>').toString('base64') }, 'contents/flyway/sql/manutencao': [] }) })
  assert.equal(semVersao, null)
})
