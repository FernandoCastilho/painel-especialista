import { readFile, writeFile, mkdir, rm, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// The reviewed source remains the only editorial authority. Runtime files are
// exact per-study copies, emitted during dev/build instead of bundled together.
export async function buildSectorContent(root = new URL('../', import.meta.url), { check = false } = {}) {
  const studies = JSON.parse(await readFile(new URL('src/sectorStudies/studies.json', root), 'utf8'))
  if (!Array.isArray(studies)) throw new Error('Catálogo de estudos inválido')
  const keys = studies.map(study => {
    if (!/^[a-z0-9-]+$/.test(study.group) || !Number.isSafeInteger(study.topicIndex) || study.topicIndex < 0) throw new Error('Identidade de estudo inválida')
    return `${study.group}-${study.topicIndex}`
  })
  if (new Set(keys).size !== keys.length) throw new Error('Identidade de estudo duplicada')
  const catalogo = JSON.stringify(keys) + '\n'
  if (check) {
    // Só o catálogo é versionado; os recortes em public/sector-studies/ são
    // artefato de build (ignorados pelo git) e nascem no prebuild. Se a pasta
    // existir (build local anterior), cada recorte também é conferido.
    if (catalogo !== await readFile(new URL('src/sectorStudies/catalog.generated.json', root), 'utf8')) throw new Error('Catálogo de estudos desatualizado. Execute node scripts/build-sector-content.mjs.')
    const directory = new URL('public/sector-studies/', root)
    const existentes = await readdir(directory).catch(() => null)
    if (existentes) {
      const esperados = keys.map(key => `${key}.json`).sort()
      if (JSON.stringify([...existentes].sort()) !== JSON.stringify(esperados)) throw new Error('Recortes de estudos divergem do catálogo. Execute node scripts/build-sector-content.mjs.')
      for (const [index, study] of studies.entries()) {
        if (JSON.stringify(study) + '\n' !== await readFile(new URL(`${keys[index]}.json`, directory), 'utf8')) throw new Error(`Recorte ${keys[index]} desatualizado. Execute node scripts/build-sector-content.mjs.`)
      }
    }
    return { count: studies.length, checked: true }
  }
  const directory = new URL('public/sector-studies/', root)
  await rm(directory, { recursive: true, force: true })
  await mkdir(directory, { recursive: true })
  await Promise.all(studies.map((study, index) => writeFile(new URL(`${keys[index]}.json`, directory), JSON.stringify(study) + '\n')))
  await writeFile(new URL('src/sectorStudies/catalog.generated.json', root), catalogo)
  return { count: studies.length }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check')
  const result = await buildSectorContent(new URL('../', import.meta.url), { check })
  console.log(check ? `Estudos: catálogo conferido (${result.count} recortes)` : `Estudos: ${result.count} recortes separados, preservando o conteúdo original`)
}
