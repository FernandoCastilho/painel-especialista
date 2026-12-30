// Antes da coleta IF.data: deixa em public/bancos.json a última base publicada, já com o aviso de falha.
// Se a coleta estourar o prazo ou quebrar, a publicação segue com esses dados e a data deles; se terminar, sobrescreve.
// Arquivo publicado ilegível interrompe a rodada: seguir publicaria a cópia antiga do repositório por cima do que está no ar.
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { loadPreviousOrFail } from './prev-lib.mjs'

export async function guardarBancos(output = new URL('../public/bancos.json', import.meta.url), carregar = () => loadPreviousOrFail('bancos.json')) {
  const publicado = await carregar()
  const local = await readFile(output, 'utf8').then(JSON.parse).catch(() => null)
  const base = publicado && (publicado.generatedAt ?? 0) >= (local?.generatedAt ?? 0) ? publicado : local
  if (!base) return null
  const guardada = { ...base, stale: true, errors: ['A coleta IF.data não terminou; mantida a última base publicada.'] }
  await writeFile(output, JSON.stringify(guardada, null, 2) + '\n')
  return guardada
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = await guardarBancos()
  console.log(base ? `bancos.json guardado: base de ${new Date(base.generatedAt).toISOString()}, BC ${base.latestBcPeriod}` : 'bancos.json: sem base anterior')
}
