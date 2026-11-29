// Coleta dos pedidos de recuperação judicial e de falência na API pública do DataJud (CNJ).
// A data de ajuizamento chega em formatos diferentes conforme o tribunal ("20250304101500" ou ISO), e o índice
// do CNJ lê a forma compacta como milissegundos. Por isso não se usa agregação de datas do servidor: os processos
// do período vêm em páginas (só os campos necessários) e a contagem por mês é feita aqui.
import { CNJ_KINDS, CNJ_FOCUS, cnjMonthOf } from '../src/recuperacaoCnj.js'

export const DATAJUD_URL = tribunal => `https://api-publica.datajud.cnj.jus.br/api_publica_${tribunal}/_search`
// Chave pública publicada pelo CNJ em https://datajud-wiki.cnj.jus.br/api-publica/acesso (pode mudar; conferir lá).
export const DATAJUD_KEY = 'cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw=='
export const PAGE_SIZE = 5000
export const REFRESH_MS = 20 * 3600000
// Assunto "Superendividamento" (pessoa física) às vezes é cadastrado na classe de recuperação judicial: fica de fora.
export const EXCLUDED_SUBJECTS = new Set([15048])
const CODES = Object.values(CNJ_KINDS).map(k => k.codigo)
const KIND_BY_CODE = Object.fromEntries(Object.entries(CNJ_KINDS).map(([kind, k]) => [k.codigo, kind]))

// Período de busca: o mês inicial da janela até o fim do último mês. Duas faixas porque a data compacta é lida
// como milissegundos (20240101000000 ms) e a ISO como data de verdade.
export function buildQuery(months, searchAfter, { withRange = true } = {}) {
  const [y, m] = months[0].split('-')
  const [ly, lm] = months.at(-1).split('-').map(Number)
  const end = lm === 12 ? `${ly + 1}-01` : `${ly}-${String(lm + 1).padStart(2, '0')}`
  const filter = [{ terms: { 'classe.codigo': CODES } }]
  if (withRange) filter.push({ bool: { minimum_should_match: 1, should: [
    { range: { dataAjuizamento: { gte: `${y}-${m}-01`, lt: `${end}-01` } } },
    { range: { dataAjuizamento: { gte: Number(`${y}${m}01000000`), lt: Number(`${end.replace('-', '')}01000000`) } } },
  ] } })
  return {
    size: PAGE_SIZE,
    _source: ['numeroProcesso', 'dataAjuizamento', 'classe.codigo', 'grau', 'orgaoJulgador.nome', 'orgaoJulgador.codigoMunicipioIBGE', 'assuntos.codigo'],
    query: { bool: { filter } },
    sort: [{ '@timestamp': { order: 'asc' } }],
    ...(searchAfter ? { search_after: searchAfter } : {}),
  }
}

// Conta processos únicos de 1º grau por classe e mês. Varas: só recuperação judicial, nos últimos 12 meses.
export function tally(docs, months) {
  const window = new Set(months), last12 = new Set(months.slice(-12))
  const series = Object.fromEntries(Object.keys(CNJ_KINDS).map(kind => [kind, Object.fromEntries(months.map(m => [m, 0]))]))
  const seen = new Set(), varas = new Map()
  let excluded = 0
  for (const doc of docs) {
    const s = doc?._source ?? doc
    const kind = KIND_BY_CODE[s?.classe?.codigo]
    const month = cnjMonthOf(s?.dataAjuizamento)
    if (!kind || !month || !window.has(month) || (s.grau && s.grau !== 'G1') || !s.numeroProcesso) continue
    const key = `${kind}:${s.numeroProcesso}`
    if (seen.has(key)) continue
    seen.add(key)
    if ((s.assuntos ?? []).some(a => EXCLUDED_SUBJECTS.has(a?.codigo))) { excluded++; continue }
    series[kind][month]++
    const name = typeof s.orgaoJulgador?.nome === 'string' ? s.orgaoJulgador.nome.trim().replace(/\s+/g, ' ') : ''
    if (kind === 'rj' && last12.has(month) && name) {
      const v = varas.get(name) ?? { name, ibge: s.orgaoJulgador.codigoMunicipioIBGE ?? null, count: 0 }
      v.count++
      varas.set(name, v)
    }
  }
  const topVaras = [...varas.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 5)
  return { ...series, excluded, varas: topVaras }
}

// Ordem de coleta: SP, MG e PR primeiro entre os vencidos; depois os que estão há mais tempo sem leitura.
export function collectionOrder(ufs, states, months, now) {
  const due = uf => {
    const s = states?.[uf]
    return !s || s.stale || now - Date.parse(s.checkedAt) >= REFRESH_MS ||
      Object.keys(CNJ_KINDS).some(kind => months.some(m => !Number.isInteger(s[kind]?.[m])))
  }
  const age = uf => states?.[uf] ? Date.parse(states[uf].checkedAt) : 0
  return ufs.filter(due).sort((a, b) => (CNJ_FOCUS.includes(b) - CNJ_FOCUS.includes(a)) || age(a) - age(b) || a.localeCompare(b))
}

// Mantém só os meses da janela; um estado com meses faltando (janela avançou) volta a ser coletado.
export function trimState(state, months) {
  if (!state) return null
  const out = { ...state }
  for (const kind of Object.keys(CNJ_KINDS)) out[kind] = Object.fromEntries(months.filter(m => Number.isInteger(state[kind]?.[m])).map(m => [m, state[kind][m]]))
  return out
}
