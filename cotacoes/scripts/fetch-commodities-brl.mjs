// IC-Br (SGS 27574–27577) e soja em R$/saca. Requer Node 20+. Sem chave de API.
import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { windows } from './macro-lib.mjs'
import { ICBR, SOJA_SACA, FX_CODE, SGS_API, GLOBAL_DEADLINE_MS, attemptBudget, icbrItem, monthlyFx, sojaSacaItem, itemFallback } from './commodities-brl-lib.mjs'
const output = new URL('../public/commodities-brl.json', import.meta.url), now = new Date()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const readJson = async url => { try { return JSON.parse(await readFile(url, 'utf8')) } catch { return null } }
const [local, remote] = [await readJson(output), await loadPrevious('commodities-brl.json')]
const previous = [local, remote].flatMap(f => Array.isArray(f?.commodities) ? f.commodities : [])
// Prazo global de 150s (o passo do workflow morre aos 180s): nenhuma tentativa,
// espera ou janela passa dele; ao esgotar, cada item cai no fallback e preserva
// o dado anterior como stale, em vez de derrubar a publicação inteira.
const deadline = Date.now() + GLOBAL_DEADLINE_MS
// O SGS responde 502/lento com frequência: várias tentativas, dentro do prazo.
async function getJson(url, tries = 5) {
  let last
  for (let i = 1; i <= tries; i++) {
    const budget = attemptBudget(deadline)
    if (!budget) throw last ?? new Error('Prazo global da coleta esgotado (150s)')
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)', accept: 'application/json' }, signal: AbortSignal.timeout(budget) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) {
      last = e
      const wait = Math.min(2500 * i, attemptBudget(deadline))
      if (wait > 0 && i < tries) await sleep(wait)
    }
  }
  throw last
}
// Janelas da série em paralelo, mantendo a ordem cronológica na concatenação.
async function series(code, from) {
  const parts = await Promise.all(windows(from).map(([a, b]) => getJson(SGS_API(code, a, b))))
  return parts.flat()
}
// Câmbio da soja começa junto com os IC-Br, não depois deles.
const fxRows = series(FX_CODE, 2006).then(rows => ({ rows }), error => ({ error }))
// Os quatro IC-Br são independentes: uma série que falha preserva a anterior.
const items = await Promise.all(ICBR.map(async def => {
  try { return icbrItem(def, await series(def.code, 2005), now) }
  catch (error) { console.warn(`${def.id}: ${error.message}`); return itemFallback(def.id, previous, error) }
}))
try {
  const commodities = await readJson(new URL('../public/commodities.json', import.meta.url))
  const soy = commodities?.commodities?.find(c => c.id === 'soybeans')
  if (!soy?.history?.length) throw new Error('Soja em dólar (Pink Sheet) indisponível')
  const fx = await fxRows
  if (fx.error) throw fx.error
  items.push(sojaSacaItem(soy.history, monthlyFx(fx.rows), now))
} catch (error) { console.warn(`${SOJA_SACA.id}: ${error.message}`); items.push(itemFallback(SOJA_SACA.id, previous, error)) }
await writeFile(output, `${JSON.stringify({ schemaVersion: 1, generatedAt: now.toISOString(), commodities: items })}\n`)
for (const c of items) console.log(`${c.label}: ${c.value ?? 'indisponível'} ${c.unit}; ${c.period ?? 'sem referência'}; stale=${c.stale}`)
