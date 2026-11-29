// Recuperação judicial e falência: novos pedidos por mês e por estado, na base pública do CNJ (DataJud).
// O servidor do CNJ costuma ficar sobrecarregado; por isso a coleta vai por rodízio: em cada execução lê os
// estados vencidos (mais de 20 h) dentro de um tempo limite. Estado que falha mantém o último dado, marcado.
// Nunca derruba a publicação: sem nada novo, regrava o que havia.
import { readFile, writeFile } from 'node:fs/promises'
import { loadPrevious } from './prev-lib.mjs'
import { UF_NAMES } from '../src/recoveryHistory.js'
import { CNJ_FOCUS, CNJ_TRIBUNAL, cnjMonths, validateCnj } from '../src/recuperacaoCnj.js'
import { DATAJUD_KEY, DATAJUD_URL, PAGE_SIZE, buildQuery, collectionOrder, tally, trimState } from './recuperacao-cnj-lib.mjs'

const output = new URL('../public/recuperacao-cnj.json', import.meta.url)
const now = Date.now()
const deadline = now + (Number(process.env.CNJ_BUDGET_MS) || 6 * 60000)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const valid = data => { try { return validateCnj(data) } catch { return null } }

let local
try { local = valid(JSON.parse(await readFile(output, 'utf8'))) } catch { /* primeira coleta */ }
const remote = valid(await loadPrevious('recuperacao-cnj.json'))
const previous = [local, remote].filter(Boolean).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt))[0] ?? null
const months = cnjMonths(now)
const states = Object.fromEntries(Object.entries(previous?.states ?? {}).map(([uf, s]) => [uf, trimState(s, months)]))
const varas = { ...(previous?.varas ?? {}) }

async function post(tribunal, body) {
  let error
  for (let attempt = 1; attempt <= 4; attempt++) {
    const left = deadline - Date.now()
    if (left < 10000) break
    try {
      const res = await fetch(DATAJUD_URL(tribunal), {
        method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(Math.min(90000, left)),
        headers: { Authorization: `APIKey ${DATAJUD_KEY}`, 'Content-Type': 'application/json' },
      })
      if (res.status === 400) return { badRequest: true }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (!Array.isArray(data?.hits?.hits)) throw new Error('resposta sem lista de processos')
      return { hits: data.hits.hits }
    } catch (e) { error = e }
    await sleep(Math.min(4000 * attempt, Math.max(0, deadline - Date.now() - 10000)))
  }
  throw error ?? new Error('tempo esgotado')
}

async function collectUf(uf) {
  const docs = []
  let after, withRange = true
  while (docs.length < 100000) {
    const page = await post(CNJ_TRIBUNAL[uf], buildQuery(months, after, { withRange }))
    if (page.badRequest) {
      if (!withRange || after) throw new Error('consulta recusada pelo CNJ (HTTP 400)')
      withRange = false
      continue
    }
    docs.push(...page.hits)
    if (page.hits.length < PAGE_SIZE) return { ...tally(docs, months), read: docs.length }
    after = page.hits.at(-1).sort
  }
  throw new Error('processos demais na resposta')
}

const cities = new Map((Object.values(varas).flat()).filter(v => v.ibge && v.city).map(v => [v.ibge, v.city]))
async function city(code) {
  if (!code) return null
  if (cities.has(code)) return cities.get(code)
  try {
    const res = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${code}`, { signal: AbortSignal.timeout(15000) })
    const name = res.ok ? (await res.json())?.nome : null
    if (typeof name === 'string' && name) cities.set(code, name)
    return cities.get(code) ?? null
  } catch { return null }
}

const order = collectionOrder(process.env.CNJ_UFS ? process.env.CNJ_UFS.split(',') : Object.keys(UF_NAMES), states, months, now)
const log = []
for (const uf of order) {
  if (deadline - Date.now() < 30000) { log.push(`${uf}: fica para a próxima execução`); continue }
  try {
    const { rj, falencia, excluded, varas: top, read } = await collectUf(uf)
    states[uf] = { checkedAt: new Date().toISOString(), stale: false, rj, falencia, excluded }
    if (CNJ_FOCUS.includes(uf)) varas[uf] = await Promise.all(top.map(async v => ({ name: v.name, city: await city(v.ibge), ibge: v.ibge, count: v.count })))
    const total = kind => Object.values(states[uf][kind]).reduce((a, b) => a + b, 0)
    log.push(`${uf}: ${read} lidos, ${total('rj')} RJ e ${total('falencia')} falências em ${months.length} meses, ${excluded} superendividamento fora`)
  } catch (e) {
    if (states[uf]) states[uf] = { ...states[uf], stale: true, error: e.message }
    log.push(`${uf}: falhou (${e.message})${states[uf] ? ', mantido o anterior' : ', sem dado anterior'}`)
  }
}

const data = validateCnj({ schemaVersion: 1, generatedAt: new Date().toISOString(), months, states, varas })
await writeFile(output, JSON.stringify(data) + '\n')
console.log(`recuperacao-cnj.json: ${Object.keys(states).length} de 27 estados com dado. ${log.join(' | ') || 'Nenhum estado vencido.'}`)
