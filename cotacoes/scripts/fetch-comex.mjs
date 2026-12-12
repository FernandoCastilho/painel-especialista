// Coleta mensal do Comex Stat (MDIC) para Cenários > Comércio exterior. Uso: node scripts/fetch-comex.mjs <arquivo comex.json>
// Roda no GitHub Actions (comex.yml), que publica o arquivo na branch `comex-data`. Em falha, preserva a última base.
import { readFile, writeFile } from 'node:fs/promises'
import { collectComex, isComexFile, staleComex } from './comex-lib.mjs'

const output = process.argv[2]
if (!output) { console.error('Informe o caminho do comex.json'); process.exit(2) }
let previous = null
try { previous = JSON.parse(await readFile(output, 'utf8')) } catch { /* primeira coleta */ }
if (previous && !isComexFile(previous)) previous = null

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// Uma consulta por vez, com pausa, e até 3 tentativas em erro passageiro (limite de uso, servidor ou rede).
async function getJson(url, body) {
  let last
  for (let i = 1; i <= 3; i++) {
    await sleep(i === 1 ? 2000 : 15000 * i)
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(180000), headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) })
      if (response.ok) {
        const json = await response.json()
        // Registro da conferência: quantas linhas cada consulta trouxe (ajuda a ver resposta cortada).
        if (body) console.log(`Comex Stat: ${body.flow} · ${(body.details || []).join(' + ')} · ${json?.data?.list?.length ?? 'sem lista'} linhas`)
        return json
      }
      last = new Error(`Comex Stat: HTTP ${response.status}`)
      if (![429, 500, 502, 503, 504].includes(response.status)) break
    } catch (error) { last = error }
  }
  throw last
}

try {
  const { file, changed } = await collectComex(getJson, previous)
  if (changed) await writeFile(output, JSON.stringify(file) + '\n')
  console.log(`Comex Stat: ${changed ? 'base nova' : 'sem mês novo; base mantida'} · ${file.period.from} a ${file.period.to} · ${file.produtos.length} produtos`)
} catch (error) {
  if (!previous) { console.error(`Comex Stat: ${error.message}. Sem base anterior; nada publicado.`); process.exit(1) }
  await writeFile(output, JSON.stringify(staleComex(previous, error.message)) + '\n')
  console.log(`::warning::Comex Stat: ${error.message}. Última base (${previous.period.to}) preservada e marcada como não confirmada.`)
  process.exitCode = 3
}
