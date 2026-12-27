// Coleta das séries oficiais dos estudos de setor. Roda na rodada de hora em hora do Pages; consulta cada fonte no máximo a cada 6 h.
import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { coletarSetores, juntarBases } from './setores-lib.mjs'

const saida = new URL('../public/setores.json', import.meta.url)
const registro = JSON.parse(await readFile(new URL('../src/idadeSetores.json', import.meta.url), 'utf8'))
const local = await readFile(saida, 'utf8').then(JSON.parse).catch(() => null)
const noAr = await loadPrevious('setores.json')
const anterior = juntarBases(noAr, local)

// Uma nova tentativa e 20 s por consulta: com o prazo de 3 min, a pior rodada termina antes do limite de 6 min do passo.
async function getJson(url, tentativas = 2) {
  try {
    const r = await fetch(encodeURI(url), { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)' }, signal: AbortSignal.timeout(20000) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return await r.json()
  } catch (e) {
    if (tentativas === 1) throw e
    await new Promise((ok) => setTimeout(ok, 3000))
    return getJson(url, tentativas - 1)
  }
}

const agendas = Object.fromEntries(Object.entries(registro.series).map(([id, s]) => [id, s.agenda]))
const arquivo = await coletarSetores({ anterior, getJson: (url) => getJson(url), agendas, prazo: Date.now() + 180000 })
await writeFile(saida, JSON.stringify(arquivo) + '\n')
for (const [id, { label }] of Object.entries(registro.series)) {
  const s = arquivo.series[id]
  console.log(`${label}: ${s ? `até ${s.ultimo}` : 'sem dados'}`)
  // Aviso já na primeira falha: dado mensal não pode esperar três rodadas.
  if (!s || s.erro) console.log(`::warning::Setores: ${label} não atualizou (${s?.erro ?? 'sem base anterior'}).`)
}
