import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { FLUXO_CODES, aggregateFluxo, fluxoApi, fluxoFile, parseFluxo } from './fluxo-cambial-lib.mjs'
const output = new URL('../public/fluxo-cambial.json', import.meta.url), now = new Date().toISOString()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let local
try { local = JSON.parse(await readFile(output, 'utf8')) } catch { /* sem arquivo local */ }
const remote = await loadPrevious('fluxo-cambial.json')
const previous = [local, remote].filter((f) => f?.series?.id === 'fluxo-cambial' && f.series.ate).sort((a, b) => b.series.ate.localeCompare(a.series.ate) || Date.parse(b.series.checkedAt) - Date.parse(a.series.checkedAt))[0]
// O SGS responde 502/lento com frequência: várias tentativas.
async function getJson(url, tries = 5) {
  let last
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)', accept: 'application/json' }, signal: AbortSignal.timeout(30000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) { last = e; await sleep(2500 * i) }
  }
  throw last
}
// Desde janeiro do ano anterior (ano de São Paulo): cobre acumulado do ano e mês anterior
// fechado também na virada, quando o BCB ainda está em dezembro do ano que acabou.
const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const ano = Number(hoje.slice(6))
const de = `01/01/${ano - 1}`, ate = hoje
let result
// Fonte diária com defasagem: no máximo uma consulta a cada 6 h, nunca uma por visitante.
if (previous && !previous.series.stale && Date.now() - Date.parse(previous.series.checkedAt) < 6 * 3600e3) result = previous
else try {
  const series = {}
  for (const [key, code] of Object.entries(FLUXO_CODES)) series[key] = parseFluxo(await getJson(fluxoApi(code, de, ate)), key)
  const agg = aggregateFluxo(series)
  if (previous && agg.ate < previous.series.ate) throw new Error('SGS retornou cobertura anterior à preservada')
  // BCB parado com API respondendo também é dado velho: mais de 7 dias corridos vira stale.
  const idadeDias = (Date.parse(`${hoje.slice(6)}-${hoje.slice(3, 5)}-${hoje.slice(0, 2)}`) - Date.parse(agg.ate)) / 86400e3
  result = fluxoFile(agg, now, idadeDias > 7 ? { stale: true, error: `último dado de ${agg.ate}` } : {})
} catch (error) {
  result = previous ? { ...previous, series: { ...previous.series, stale: true, error: error.message } } : fluxoFile({ ate: null, mes: null, mesAnterior: null, total: null, comercial: null, financeiro: null }, now, { stale: true, error: error.message })
}
await writeFile(output, JSON.stringify(result) + '\n')
console.log(`Fluxo cambial (BCB): até ${result.series.ate || 'ausente'}; saldo do mês ${result.series.total?.saldo ?? '—'} US$ mi; pendente=${!!result.series.stale}`)
