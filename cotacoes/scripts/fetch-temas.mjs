// Notícias por setor e por insumo (últimos 5 dias, por dia) e grava public/temas.json. Rodado a cada hora no deploy.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { TEMAS, coletarTemas, temasFile } from './temas-lib.mjs'

const output = new URL('../public/temas.json', import.meta.url)
const now = Date.now()
let local = null
try { local = JSON.parse(await readFile(output, 'utf8')) } catch { /* sem arquivo local */ }
const remote = await loadPrevious('temas.json')
const prevOf = (id) => [local, remote].map((f) => f?.temas?.[id]?.items).filter(Array.isArray).sort((a, b) => b.length - a.length)[0] ?? []

const { porTema, errors, asked, answered, lidas } = await coletarTemas({ prevOf, now })
for (const tema of TEMAS) console.log(`${tema.label}: ${porTema[tema.id].length} matérias (${lidas[tema.id]} lidas, ${prevOf(tema.id).length} no histórico)`)
const stale = answered === 0
if (errors.length) console.warn('Falhas:', errors.join(' | '))
await mkdir(new URL('../public/', import.meta.url), { recursive: true })
await writeFile(output, `${JSON.stringify(temasFile(porTema, now, { stale, errors }))}\n`)
console.log(`temas.json gravado: ${answered} de ${asked} buscas responderam; stale=${stale}`)
