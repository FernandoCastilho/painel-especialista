import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { ESTR_API, buscarBce, estrEsperado, estrFile, estrRetido, parseEstr } from './estr-lib.mjs'
const output = new URL('../public/estr.json', import.meta.url), now = new Date().toISOString()
let local
try { local = JSON.parse(await readFile(output, 'utf8')) } catch { /* sem arquivo local */ }
const remote = await loadPrevious('estr.json')
const previous = [local, remote].filter((f) => f?.series?.id === 'estr' && f.series.points?.length).sort((a, b) => Date.parse(b.series.checkedAt) - Date.parse(a.series.checkedAt))[0]
let result
try {
  const points = parseEstr(await buscarBce(ESTR_API))
  if (previous && points.at(-1).date < previous.series.points.at(-1).date) throw new Error('BCE retornou cobertura anterior à preservada')
  // O BCE pode responder bem e ainda estar com a série velha: também é atraso.
  result = estrFile(points, now, { stale: points.at(-1).date < estrEsperado(Date.parse(now)) })
} catch (error) {
  result = previous ? estrRetido(previous, error, Date.parse(now)) : estrFile([], now, { stale: true, error: error.message })
}
await writeFile(output, JSON.stringify(result) + '\n')
console.log(`€STR (BCE): ${result.series.points.length} dias; último ${result.series.points.at(-1)?.date || 'ausente'}; pendente=${!!result.series.stale}${result.series.error ? `; falha: ${result.series.error}` : ''}`)
