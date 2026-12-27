// Coleta das séries oficiais dos estudos de setor. Roda na rodada de hora em hora do Pages; consulta cada fonte no máximo a cada 6 h.
import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { coletarSetores } from './setores-lib.mjs'

const saida = new URL('../public/setores.json', import.meta.url)
const registro = JSON.parse(await readFile(new URL('../src/idadeSetores.json', import.meta.url), 'utf8'))
const local = await readFile(saida, 'utf8').then(JSON.parse).catch(() => null)
const anterior = [local, await loadPrevious('setores.json')].filter((f) => f?.schemaVersion === 1 && f.series).sort((a, b) => b.generatedAt - a.generatedAt)[0]

async function getJson(url) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(encodeURI(url), { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)' }, signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.json()
    } catch (e) {
      if (i === 3) throw e
      await new Promise((ok) => setTimeout(ok, 3000 * i))
    }
  }
}

const arquivo = await coletarSetores({ anterior, getJson })
await writeFile(saida, JSON.stringify(arquivo) + '\n')
for (const [id, { label }] of Object.entries(registro.series)) {
  const s = arquivo.series[id]
  console.log(`${label}: ${s ? `até ${s.ultimo}` : 'sem dados'}`)
  // Aviso já na primeira falha: dado mensal não pode esperar três rodadas.
  if (!s || s.erro) console.log(`::warning::Setores: ${label} não atualizou (${s?.erro ?? 'sem base anterior'}).`)
}
