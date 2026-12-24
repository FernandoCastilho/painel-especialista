import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { DOLAR_CODE, FLUXO_CODES, HISTORICO_MESES, aggregateFluxo, fluxoApi, fluxoFile, historicoMensal, parseFluxo } from './fluxo-cambial-lib.mjs'
const output = new URL('../public/fluxo-cambial.json', import.meta.url), now = new Date().toISOString(), inicio = Date.now()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let local
try { local = JSON.parse(await readFile(output, 'utf8')) } catch { /* sem arquivo local */ }
const remote = await loadPrevious('fluxo-cambial.json')
const previous = [local, remote].filter((f) => f?.series?.id === 'fluxo-cambial' && f.series.ate).sort((a, b) => b.series.ate.localeCompare(a.series.ate) || Date.parse(b.series.checkedAt) - Date.parse(a.series.checkedAt))[0]
// O SGS responde 502/lento com frequência: várias tentativas.
async function getJson(url, tries = 5, prazo) {
  let last
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (cotacoes-coleta)', accept: 'application/json' }, signal: prazo ? AbortSignal.any([prazo, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) { last = e; if (prazo?.aborted) break; await sleep(2500 * i) }
  }
  throw last
}
// Desde janeiro do ano anterior (ano de São Paulo): cobre acumulado do ano e mês anterior
// fechado também na virada, quando o BCB ainda está em dezembro do ano que acabou.
const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const ano = Number(hoje.slice(6))
const de = `01/01/${ano - 1}`, ate = hoje
let result, consultado = false
// Fonte diária com defasagem: no máximo uma consulta a cada 6 h, nunca uma por visitante.
if (previous && !previous.series.stale && previous.series.historico && Date.now() - Date.parse(previous.series.checkedAt) < 6 * 3600e3) result = previous
else try {
  const series = {}
  for (const [key, code] of Object.entries(FLUXO_CODES)) series[key] = parseFluxo(await getJson(fluxoApi(code, de, ate)), key)
  const agg = aggregateFluxo(series)
  if (previous && agg.ate < previous.series.ate) throw new Error('SGS retornou cobertura anterior à preservada')
  // BCB parado com API respondendo também é dado velho: mais de 7 dias corridos vira stale.
  const idadeDias = (Date.parse(`${hoje.slice(6)}-${hoje.slice(3, 5)}-${hoje.slice(0, 2)}`) - Date.parse(agg.ate)) / 86400e3
  result = fluxoFile(agg, now, idadeDias > 7 ? { stale: true, error: `último dado de ${agg.ate}` } : {})
  consultado = true
} catch (error) {
  result = previous ? { ...previous, series: { ...previous.series, stale: true, error: error.message } } : fluxoFile({ ate: null, mes: null, mesAnterior: null, total: null, comercial: null, financeiro: null }, now, { stale: true, error: error.message })
}
// Histórico de 5 anos: complemento. O anterior acompanha sempre o card, com a data dele: fonte parada ou falha nunca o apaga.
const anterior = previous?.series.historico ?? local?.series?.historico
if (anterior) result.series.historico = anterior
await writeFile(output, JSON.stringify(result) + '\n')
// Só busca de novo se a fonte respondeu, há dado novo (ou fonte em dia, que revisa os números) e sobra tempo no passo de 4 min do Pages.
const sobra = 200000 - (Date.now() - inicio)
if (consultado && sobra > 15000 && !(result.series.stale && anterior?.ate === result.series.ate)) {
  const mesInicio = new Date(Date.UTC(ano, Number(hoje.slice(3, 5)) - 1 - HISTORICO_MESES - 2, 1))
  const deHistorico = `01/${String(mesInicio.getUTCMonth() + 1).padStart(2, '0')}/${mesInicio.getUTCFullYear()}`
  const prazo = AbortSignal.timeout(Math.min(75000, sobra))
  try {
    const codes = { total: FLUXO_CODES.total, comercial: FLUXO_CODES.comercial, financeiro: FLUXO_CODES.financeiro, dolar: DOLAR_CODE }
    const partes = await Promise.all(Object.entries(codes).map(async ([key, code]) => [key, parseFluxo(await getJson(fluxoApi(code, deHistorico, ate), 4, prazo), `${key} histórico`)]))
    result.series.historico = historicoMensal(Object.fromEntries(partes))
    await writeFile(output, JSON.stringify(result) + '\n')
  } catch (error) { console.log(`Histórico do fluxo cambial preservado: ${error.message}`) }
}
console.log(`Fluxo cambial (BCB): até ${result.series.ate || 'ausente'}; saldo do mês ${result.series.total?.saldo ?? '—'} US$ mi; pendente=${!!result.series.stale}`)
