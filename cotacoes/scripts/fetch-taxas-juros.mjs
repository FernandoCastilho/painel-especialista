// Juros bancários: taxas médias por banco e modalidade, de empresas e de pessoas (Banco Central).
// Cada público é coletado à parte. Falha em um deles preserva a última janela daquele público, com aviso.
import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { TAXAS_API, TAXAS_SEGMENTS, parseTaxas } from '../src/taxasJuros.js'
import { MARKET_CODES, MARKET_SGS, parseMarket } from '../src/mediaMercado.js'

const output = new URL('../public/taxas-juros.json', import.meta.url)
let local
try { local = JSON.parse(await readFile(output, 'utf8')) } catch { /* primeira coleta */ }
const remote = await loadPrevious('taxas-juros.json')
const now = Date.now()

// Último dado válido de cada público, entre a cópia local e a publicada (a janela mais recente vence).
const previousOf = id => [local, remote].map(f => Array.isArray(f?.segments) ? f.segments.find(s => s.id === id) : null)
  .filter(s => s?.period?.inicio && s.modalities?.length).sort((a, b) => b.period.inicio.localeCompare(a.period.inicio))[0]

async function odata(params) {
  const url = `${TAXAS_API}?$format=json&${Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`
  let error
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(25000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const body = await res.json()
      if (!Array.isArray(body?.value)) throw new Error('Resposta do BC sem lista')
      return body.value
    } catch (e) { error = e }
  }
  throw error
}

async function collect({ id, bc, label }) {
  const previous = previousOf(id)
  try {
    const segment = `Segmento eq '${bc}'`
    const [latest] = await odata({ $filter: segment, $orderby: 'InicioPeriodo desc', $top: '1', $select: 'InicioPeriodo,FimPeriodo' })
    if (!latest) throw new Error('BC sem período disponível')
    const period = { inicio: latest.InicioPeriodo, fim: latest.FimPeriodo }
    if (previous && period.inicio < previous.period.inicio) throw new Error('BC devolveu janela anterior à preservada')
    const rows = await odata({ $filter: `${segment} and InicioPeriodo eq '${period.inicio}'`, $select: 'Modalidade,InstituicaoFinanceira,TaxaJurosAoMes,TaxaJurosAoAno', $top: '5000' })
    const data = parseTaxas(rows, period)
    if (previous && period.inicio === previous.period.inicio && data.modalities.length < previous.modalities.length) throw new Error('Cobertura do BC inferior à preservada')
    return { id, label, stale: false, ...data }
  } catch (error) {
    if (!previous) throw error
    return { ...previous, id, label, stale: true, error: error.message }
  }
}

// Média do mercado (SGS, mensal): coleta no máximo a cada 6 horas. Série que falha mantém os últimos meses guardados;
// sem nada guardado, fica de fora e a tela mostra "—". Falha aqui não derruba as taxas por banco.
const toBr = t => new Date(t).toLocaleDateString('en-GB', { timeZone: 'UTC' })
async function sgs(code) {
  const url = `${MARKET_SGS(code)}&dataInicial=${toBr(now - 460 * 864e5)}&dataFinal=${toBr(now)}`
  let error
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return parseMarket(await res.json())
    } catch (e) { error = e }
  }
  throw error
}
async function collectMarket() {
  const previous = [local?.market, remote?.market].filter(m => m?.series && Object.keys(m.series).length).sort((a, b) => b.checkedAt - a.checkedAt)[0]
  if (previous && !previous.stale && now - previous.checkedAt < 6 * 3600000) return previous
  const series = {}, failed = []
  const queue = [...MARKET_CODES]
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let code; (code = queue.shift());) {
      const kept = previous?.series?.[code]
      try {
        const points = await sgs(code)
        if (kept?.length && points.at(-1)[0] < kept.at(-1)[0]) throw new Error('SGS devolveu mês anterior ao guardado')
        series[code] = points
      } catch (e) {
        failed.push(`${code}: ${e.message}`)
        if (kept?.length) series[code] = kept
      }
    }
  }))
  return { checkedAt: now, stale: failed.length > 0, ...(failed.length ? { error: failed.sort().join('; ') } : {}), series }
}

const segments = []
for (const segment of TAXAS_SEGMENTS) segments.push(await collect(segment))
const market = await collectMarket()
const result = { generatedAt: now, checkedAt: now, stale: segments.some(s => s.stale), segments, market }
await writeFile(output, JSON.stringify(result) + '\n')
for (const s of segments) console.log(`taxas-juros ${s.id}: ${s.period.inicio} a ${s.period.fim}, ${s.modalities.length} modalidades, pendente=${s.stale}${s.error ? ` (${s.error})` : ''}`)
console.log(`taxas-juros mercado: ${Object.keys(market.series).length} séries, pendente=${market.stale}${market.error ? ` (${market.error})` : ''}`)
