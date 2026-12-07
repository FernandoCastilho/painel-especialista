// Apenas USDA; PortWatch é link para consulta individual na fonte.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { collectRadar } from './radar-impactos-lib.mjs'
import { loadPublishedFile } from './weekly-data.mjs'
import { validWasdeLink } from '../src/radarImpactos.js'

const file = 'radar-impactos-brasil.json'
const target = new URL(`../public/${file}`, import.meta.url)
const temp = new URL(`../public/${file}.tmp`, import.meta.url)

function readSnapshot(raw) {
  const out = JSON.parse(raw)
  if (!['ok', 'erro', 'sem-registro'].includes(out?.status) || !Array.isArray(out.items) ||
      out.items.length > 3 || out.items.some(row => !validWasdeLink(row?.url, row?.date)) ||
      !Number.isFinite(Date.parse(out.generatedAt)) || (out.confirmedAt !== null && !Number.isFinite(Date.parse(out.confirmedAt)))) {
    throw new Error('Radar: snapshot anterior fora do formato esperado.')
  }
  return out
}

// Em uma publicação de código, Trends ou Focus, carrega o mesmo snapshot sem nova coleta.
// No primeiro release o 404 é esperado: o novo arquivo inicial foi conferido na origem.
const firstReleaseBase = 'f74a3f961c7e27ede2cc601cf11fa102dd0e6d85'
async function previousPublished() {
  if (process.env.GITHUB_ACTIONS !== 'true') return null
  const published = await loadPublishedFile(file, { allowMissing: true })
  if (published !== null) return published
  const marker = JSON.parse(await loadPublishedFile('painel-release.json'))
  if (marker.sha !== firstReleaseBase) throw new Error('Radar: snapshot ausente fora da primeira publicação conferida.')
  return null
}
const previous = readSnapshot(await previousPublished() ?? await readFile(target, 'utf8'))
const next = process.argv.includes('--preservar') ? previous : await collectRadar(previous)
await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`)
await rename(temp, target)
console.log(`Radar USDA: ${next.items.length} publicação(ões), situação ${next.status}.`)
