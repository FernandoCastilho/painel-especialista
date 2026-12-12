// Comércio exterior: frete da importação e FOB da exportação por produto (SH4), porto ou aduana (URF) e país, do Comex Stat (MDIC).
// Lib pura: monta as consultas, confere as respostas e gera o arquivo publicado. Valor ausente fica null, nunca vira zero.
import { pulpPublication } from './pulp-lib.mjs'

export const COMEX_API = 'https://api-comexstat.mdic.gov.br'
export const COMEX_PAGE = 'https://comexstat.mdic.gov.br/pt/geral'
// Recorte (decisão desta entrega): ano corrente até o último mês publicado; os 300 SH4 de maior FOB importado mais os 100 de
// maior FOB exportado; para cada produto e fluxo, os 10 maiores portos/aduanas e os 10 maiores países pelo valor FOB.
export const COMEX_TOP_IMPORT = 300
export const COMEX_TOP_EXPORT = 100
export const COMEX_TOP_LOCAIS = 10
// Frete, seguro e CIF só existem no fluxo de importação (documentação da API).
const METRICS = { import: ['metricFOB', 'metricKG', 'metricFreight'], export: ['metricFOB', 'metricKG'] }
const DETAILS = ['urf', 'country']

// A API trata meses como janela dentro de cada ano (ver pulp-lib): o período fica sempre dentro do mesmo ano.
export const comexPeriod = (publication) => ({ from: `${publication.period.slice(0, 4)}-01`, to: publication.period })

export const totalsQuery = (flow, period) => ({ flow, monthDetail: false, period, filters: [], details: ['heading'], metrics: METRICS[flow] })
// Sem filtro de produto: o formato do código SH4 no filtro (com ou sem zero à esquerda) não está documentado, então a consulta
// traz todos os produtos e o recorte é feito aqui.
export function detailQuery(flow, period, detail) {
  if (!DETAILS.includes(detail)) throw new Error(`Detalhe não previsto: ${detail}`)
  return { flow, monthDetail: false, period, filters: [], details: ['heading', detail], metrics: METRICS[flow] }
}

// Métrica da API: texto ou número inteiro não negativo. Ausente (null, vazio, campo inexistente) devolve null.
function metric(value, name) {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : typeof value === 'number' ? value : NaN
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Comex Stat: ${name} inválido`)
  return n
}
const text = (value) => (typeof value === 'string' ? value.trim() : '')

// Linhas de uma resposta de /general. `detail` ('urf' ou 'country') exige o nome do local em cada linha.
export function parseComexRows(response, detail = null) {
  if (response?.success !== true || !Array.isArray(response?.data?.list)) throw new Error('Comex Stat: resposta sem lista de dados')
  const seen = new Set()
  return response.data.list.map((row) => {
    // Códigos abaixo de 1000 (capítulos 01 a 09) podem vir sem o zero à esquerda: "201" vira "0201".
    const sh4 = typeof row?.headingCode === 'string' && /^\d{3,4}$/.test(row.headingCode) ? row.headingCode.padStart(4, '0') : null
    if (!sh4) throw new Error('Comex Stat: código SH4 inválido')
    const nome = text(row.heading)
    if (!nome) throw new Error(`Comex Stat: SH4 ${sh4} sem nome`)
    const local = detail ? text(row[detail]) : null
    if (detail && !local) throw new Error(`Comex Stat: linha do SH4 ${sh4} sem ${detail}`)
    const key = `${sh4}|${local ?? ''}`
    if (seen.has(key)) throw new Error('Comex Stat: registro duplicado')
    seen.add(key)
    const fob = metric(row.metricFOB, 'valor FOB')
    if (fob === null) throw new Error(`Comex Stat: SH4 ${sh4} sem valor FOB`)
    return { sh4, nome, local, fob, kg: metric(row.metricKG, 'peso líquido'), frete: metric(row.metricFreight, 'frete') }
  })
}

const byFob = (a, b) => b.fob - a.fob || (a.sh4 + (a.local ?? '')).localeCompare(b.sh4 + (b.local ?? ''))

// Produtos publicados: os maiores na importação, depois os maiores na exportação que ainda não entraram.
export function selectProducts(importTotals, exportTotals, { imports = COMEX_TOP_IMPORT, exports = COMEX_TOP_EXPORT } = {}) {
  const picked = [...importTotals].sort(byFob).slice(0, imports).map((r) => r.sh4)
  for (const r of [...exportTotals].sort(byFob).slice(0, exports)) if (!picked.includes(r.sh4)) picked.push(r.sh4)
  return picked
}

// Soma do detalhamento contra o total do produto. Na coleta real (dez/2026) a soma por porto vem até ~0,01% abaixo
// do total (registros sem porto ou país identificado), então aceita até 1% de diferença; acima disso, resposta parcial.
export const COMEX_TOLERANCIA = 0.01
const sum = (rows, k) => rows.some((r) => r[k] === null) ? null : rows.reduce((s, r) => s + r[k], 0)
const perto = (parte, total) => parte === total || (total > 0 && parte <= total && (total - parte) / total <= COMEX_TOLERANCIA)
function reconcile(rows, total, label) {
  if (!total) { if (rows.length) throw new Error(`Comex Stat: ${label} sem total do produto`); return }
  const fob = sum(rows, 'fob'), kg = sum(rows, 'kg')
  if (!perto(fob, total.fob) || (kg !== null && total.kg !== null && !perto(kg, total.kg))) throw new Error(`Comex Stat: ${label} não confere com o total do produto; possível resposta parcial (FOB ${fob} de ${total.fob}; kg ${kg} de ${total.kg}; ${rows.length} linhas)`)
}

export function buildComex({ publication, importTotals, exportTotals, details }, now = new Date(), { top = COMEX_TOP_LOCAIS, ...limits } = {}) {
  if (importTotals.length < 100) throw new Error('Comex Stat: poucos produtos na importação; cobertura não confirmada')
  if (!exportTotals.length) throw new Error('Comex Stat: exportação sem produtos')
  if (!importTotals.some((r) => r.frete !== null)) throw new Error('Comex Stat: importação sem frete; métrica não confirmada')
  const sh4s = selectProducts(importTotals, exportTotals, limits), wanted = new Set(sh4s)
  const totals = { import: new Map(importTotals.map((r) => [r.sh4, r])), export: new Map(exportTotals.map((r) => [r.sh4, r])) }
  const nomes = [], indice = new Map()
  const ref = (nome) => { if (!indice.has(nome)) { indice.set(nome, nomes.length); nomes.push(nome) } return indice.get(nome) }
  const grouped = {}
  for (const flow of ['import', 'export']) for (const d of DETAILS) {
    const g = new Map()
    for (const r of details[flow][d]) if (wanted.has(r.sh4)) g.set(r.sh4, [...(g.get(r.sh4) ?? []), r])
    grouped[`${flow}:${d}`] = g
  }
  const fluxo = (flow, sh4) => {
    const total = totals[flow].get(sh4)
    const out = total ? { fob: total.fob, kg: total.kg, ...(flow === 'import' ? { frete: total.frete } : {}) } : null
    for (const d of DETAILS) {
      const rows = grouped[`${flow}:${d}`].get(sh4) ?? []
      reconcile(rows, total, `${flow === 'import' ? 'importação' : 'exportação'} por ${d === 'urf' ? 'porto/aduana' : 'país'} do SH4 ${sh4}`)
      if (out) out[d === 'urf' ? 'urf' : 'pais'] = [...rows].sort(byFob).slice(0, top).map((r) => flow === 'import' ? [ref(r.local), r.fob, r.kg, r.frete] : [ref(r.local), r.fob, r.kg])
    }
    return out
  }
  const produtos = sh4s.map((sh4) => {
    const any = totals.import.get(sh4) ?? totals.export.get(sh4)
    return { sh4, nome: any.nome, imp: fluxo('import', sh4), exp: fluxo('export', sh4) }
  })
  const at = now.toISOString()
  return {
    schemaVersion: 1, generatedAt: at, checkedAt: at, stale: false, error: null,
    source: { name: 'Comex Stat (MDIC)', url: COMEX_PAGE, api: `${COMEX_API}/general` },
    period: comexPeriod(publication), releaseDate: publication.releaseDate,
    recorte: { produtosImportacao: limits.imports ?? COMEX_TOP_IMPORT, produtosExportacao: limits.exports ?? COMEX_TOP_EXPORT, locaisPorProduto: top },
    // Linhas: [índice em `nomes`, FOB US$, peso líquido kg, frete US$ (só importação)]; null = a fonte não informou.
    nomes, produtos,
  }
}

export const isComexFile = (f) => f?.schemaVersion === 1 && Array.isArray(f.produtos) && f.produtos.length > 0 && Array.isArray(f.nomes) && /^\d{4}-\d{2}$/.test(f.period?.to ?? '')

// getJson(url, body?) faz GET sem corpo e POST com corpo. `previous`: arquivo publicado antes (ou null).
// Devolve { file, changed }: sem mês novo no Comex Stat, mantém o arquivo anterior e não faz as consultas pesadas.
export async function collectComex(getJson, previous, now = new Date(), options) {
  const publication = pulpPublication(await getJson(`${COMEX_API}/general/dates/updated`), now)
  const prev = isComexFile(previous) ? previous : null
  if (prev && publication.period < prev.period.to) throw new Error('Comex Stat: competência anterior à já publicada')
  if (prev && !prev.stale && prev.releaseDate === publication.releaseDate && prev.period.to === publication.period) return { file: prev, changed: false }
  const period = comexPeriod(publication), url = `${COMEX_API}/general`
  const importTotals = parseComexRows(await getJson(url, totalsQuery('import', period)))
  const exportTotals = parseComexRows(await getJson(url, totalsQuery('export', period)))
  const details = { import: {}, export: {} }
  for (const flow of ['import', 'export']) for (const d of DETAILS) details[flow][d] = parseComexRows(await getJson(url, detailQuery(flow, period, d)), d)
  return { file: buildComex({ publication, importTotals, exportTotals, details }, now, options), changed: true }
}

// Falha: preserva a última base e marca que a atualização não foi confirmada.
export const staleComex = (previous, error, now = new Date()) => ({ ...previous, stale: true, error, checkedAt: now.toISOString() })
