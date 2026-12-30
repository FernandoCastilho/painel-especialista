import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { guardarBancos } from '../scripts/guardar-bancos.mjs'

async function rodar(local, carregar) {
  const dir = await mkdtemp(join(tmpdir(), 'bancos-'))
  const arquivo = join(dir, 'bancos.json')
  await writeFile(arquivo, JSON.stringify(local))
  try {
    let erro
    await guardarBancos(pathToFileURL(arquivo), carregar).catch(e => { erro = e })
    return { erro, data: JSON.parse(await readFile(arquivo, 'utf8')) }
  } finally { await rm(dir, { recursive: true, force: true }) }
}
const antiga = { generatedAt: 1, latestBcPeriod: 202606, stale: false, errors: [], banks: [] }
const publicada = { generatedAt: 2, latestBcPeriod: 202609, stale: false, errors: [], banks: [] }

test('mantém a base publicada, com a data dela e o aviso de falha', async () => {
  const { data } = await rodar(antiga, async () => publicada)
  assert.equal(data.latestBcPeriod, 202609)
  assert.equal(data.generatedAt, 2)
  assert.equal(data.stale, true)
  assert.equal(data.errors.length, 1)
})

test('arquivo publicado ilegível interrompe sem tocar na base', async () => {
  const { erro, data } = await rodar(antiga, async () => { throw new Error('ilegível') })
  assert.match(erro.message, /ilegível/)
  assert.deepEqual(data, antiga)
})

test('sem publicação anterior, usa a do repositório já com o aviso', async () => {
  const { data } = await rodar(antiga, async () => null)
  assert.equal(data.generatedAt, 1)
  assert.equal(data.stale, true)
})
