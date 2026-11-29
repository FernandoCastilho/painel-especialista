// Pedidos de recuperação judicial e de falência contados na base pública do CNJ (DataJud).
// Funções puras: usadas pela coleta (scripts/fetch-recuperacao-cnj.mjs), pela tela e pelos testes.
import { UF_NAMES } from './recoveryHistory.js'

export const CNJ_SOURCE_URL = 'https://datajud-wiki.cnj.jus.br/api-publica/'
export const CNJ_KINDS = { rj: { codigo: 129, label: 'Recuperação judicial' }, falencia: { codigo: 108, label: 'Falência' } }
export const CNJ_WINDOW = 24
export const CNJ_FOCUS = ['SP', 'MG', 'PR']
export const CNJ_TRIBUNAL = Object.fromEntries(Object.keys(UF_NAMES).map(uf => [uf, uf === 'DF' ? 'tjdft' : 'tj' + uf.toLowerCase()]))

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const pad = n => String(n).padStart(2, '0')

// Meses fechados até o anterior a `now` (horário de Brasília). O mês corrente fica de fora: os tribunais enviam com atraso.
export function cnjMonths(now = Date.now(), size = CNJ_WINDOW) {
  const br = new Date(now - 3 * 3600000)
  let y = br.getUTCFullYear(), m = br.getUTCMonth() // 0-11: mês anterior ao corrente em 1-12
  if (m === 0) { y -= 1; m = 12 }
  const out = []
  for (let i = 0; i < size; i++) {
    out.unshift(`${y}-${pad(m)}`)
    if (--m === 0) { y -= 1; m = 12 }
  }
  return out
}

// dataAjuizamento chega como ISO ("2025-03-04T10:00:00.000Z") ou compacta ("20250304100000"), conforme o tribunal.
export function cnjMonthOf(value) {
  if (typeof value !== 'string') return null
  const s = value.trim()
  const m = /^(\d{4})-?(\d{2})-?\d{2}/.exec(s)
  if (!m || !MONTH.test(`${m[1]}-${m[2]}`)) return null
  return `${m[1]}-${m[2]}`
}

const count = v => Number.isInteger(v) && v >= 0
const text = (v, max = 200) => typeof v === 'string' && v.trim().length > 0 && v.length <= max

export function validateCnj(input) {
  if (!input || input.schemaVersion !== 1 || typeof input.generatedAt !== 'string' || !Number.isFinite(Date.parse(input.generatedAt)) ||
      !Array.isArray(input.months) || input.months.length !== CNJ_WINDOW || input.months.some((m, i) => !MONTH.test(m) || i && m <= input.months[i - 1]) ||
      !input.states || typeof input.states !== 'object' || Array.isArray(input.states) ||
      !input.varas || typeof input.varas !== 'object' || Array.isArray(input.varas)) {
    throw new Error('Base do CNJ inválida')
  }
  for (const [uf, state] of Object.entries(input.states)) {
    if (!UF_NAMES[uf] || !state || typeof state.checkedAt !== 'string' || !Number.isFinite(Date.parse(state.checkedAt)) || typeof state.stale !== 'boolean') throw new Error('Estado inválido: ' + uf)
    for (const kind of Object.keys(CNJ_KINDS)) {
      const series = state[kind]
      if (!series || typeof series !== 'object' || Object.entries(series).some(([m, v]) => !MONTH.test(m) || !count(v))) throw new Error(`Série inválida: ${uf} ${kind}`)
    }
  }
  for (const [uf, list] of Object.entries(input.varas)) {
    if (!UF_NAMES[uf] || !Array.isArray(list) || list.length > 10 || list.some(v => !text(v?.name) || !(v.city === null || text(v.city, 80)) || !count(v.count) || !v.count)) throw new Error('Varas inválidas: ' + uf)
  }
  return input
}

const sum = (state, kind, months) => {
  let total = 0
  for (const m of months) {
    const v = state?.[kind]?.[m]
    if (!count(v)) return null
    total += v
  }
  return total
}

// Soma por mês dos estados pedidos. Mês em que algum estado não tem dado vira null (não se mostra total incompleto).
export function cnjSeries(data, kind, ufs) {
  return data.months.map(m => {
    let total = 0
    for (const uf of ufs) {
      const v = data.states[uf]?.[kind]?.[m]
      if (!count(v)) return null
      total += v
    }
    return total
  })
}

export const cnjChange = (current, previous) => current == null || previous == null || previous === 0 ? null : (current - previous) / previous

export function cnjSummary(data, kind, ufs) {
  const series = cnjSeries(data, kind, ufs)
  const total = list => list.some(v => v == null) ? null : list.reduce((a, b) => a + b, 0)
  const last = series.at(-1), sameLastYear = series.at(-13) ?? null
  const last12 = total(series.slice(-12)), prev12 = total(series.slice(-24, -12))
  return { series, last, sameLastYear, last12, prev12, lastMonth: data.months.at(-1) }
}

// Ranking por estado num conjunto de meses (estados sem dado completo ficam de fora e são listados à parte).
export function cnjRanking(data, kind, months) {
  const rows = [], missing = []
  for (const uf of Object.keys(UF_NAMES)) {
    const v = sum(data.states[uf], kind, months)
    if (v == null) missing.push(uf)
    else rows.push({ uf, count: v })
  }
  rows.sort((a, b) => b.count - a.count || a.uf.localeCompare(b.uf))
  return { rows, missing }
}

export const cnjAvailableUfs = data => Object.keys(UF_NAMES).filter(uf => data.months.every(m => Object.keys(CNJ_KINDS).every(k => count(data.states[uf]?.[k]?.[m]))))
