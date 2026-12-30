// Fluxo cambial (Banco Central, Movimento de câmbio contratado, SGS): fluxo diário em US$ milhões.
// Saldo positivo = entrada maior que saída. Comercial: exportação − importação.
// Financeiro: compras − vendas. Total = comercial + financeiro. Contratos fechados,
// sem interbancário nem operações do BCB. O mês corrente é parcial e preliminar.
import { addDays, dow, isBusinessDay, nextBusinessDay } from '../src/holidays.js'

export const FLUXO_CODES = { total: 13961, exportacao: 13962, importacao: 13966, comercial: 13967, compras: 13968, vendas: 13969, financeiro: 13970 }
export const FLUXO_SOURCE = 'Banco Central do Brasil · Movimento de câmbio contratado (SGS 13961, 13962, 13966, 13967, 13968, 13969 e 13970)'
export const fluxoApi = (code, a, b) => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json&dataInicial=${a}&dataFinal=${b}`

const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/
// SGS: [{data:"04/12/2026", valor:"123.4"}] -> Map "2026-12-04" -> número (US$ milhões)
export function parseFluxo(rows, label) {
  if (!Array.isArray(rows) || !rows.length) throw new Error(`SGS devolveu poucas linhas (${label})`)
  const map = new Map()
  for (const r of rows) {
    const m = DATE.exec(r?.data ?? ''), v = Number(r?.valor)
    if (!m || r?.valor === '' || r?.valor == null || !Number.isFinite(v)) throw new Error(`Linha SGS inválida (${label})`)
    map.set(`${m[3]}-${m[2]}-${m[1]}`, v)
  }
  return map
}

// Dia em que o BCB deve divulgar a semana seguinte à do último dado (`ate`): quarta-feira, com dados até a sexta anterior.
// Terça ou quarta sem expediente passa para o próximo dia útil: em 2026 saiu na quinta depois do Carnaval (19/02) e de
// Tiradentes (23/04), e na quarta mesmo com feriado na segunda (09/09 e 04/11).
export function proximaDivulgacaoFluxo(ate) {
  const quarta = addDays(ate, 17 - dow(ate))
  return nextBusinessDay(isBusinessDay(addDays(quarta, -1), 'BR') ? quarta : addDays(quarta, 1), ['BR'])
}
// Atrasado só a partir do dia seguinte à divulgação esperada. `hoje` = AAAA-MM-DD em São Paulo.
export const fluxoAtrasado = (ate, hoje) => hoje > proximaDivulgacaoFluxo(ate)

const sum = (map, pred) => [...map].reduce((acc, [d, v]) => (pred(d) ? acc + v : acc), 0)
const near = (a, b, label) => { if (Math.abs(a - b) > 0.01) throw new Error(`Fluxo cambial não fecha (${label}): ${a} × ${b}`) }

// series: { total, exportacao, importacao, comercial, compras, vendas, financeiro } em Map data->US$ mi.
// Referência = última data do saldo total; mês parcial é o mês dessa data, ano é o ano dela.
export function aggregateFluxo(series) {
  const dates = [...series.total.keys()].sort()
  if (!dates.length) throw new Error('Fluxo cambial sem datas')
  // Cobertura igual nas 7 séries: série faltando data não vira zero silencioso.
  for (const [key, map] of Object.entries(series)) {
    if (map.size !== dates.length || dates.some((d) => !map.has(d))) throw new Error(`Fluxo cambial com cobertura diferente (${key})`)
  }
  const ate = dates.at(-1), mes = ate.slice(0, 7), ano = ate.slice(0, 4)
  const [y, m] = mes.split('-').map(Number)
  const mesAnterior = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  const noMes = (d) => d.startsWith(mes), noAno = (d) => d.startsWith(ano), noAnterior = (d) => d.startsWith(mesAnterior)
  const bloco = (entrada, saida, saldo) => ({
    entrada: sum(series[entrada], noMes), saida: sum(series[saida], noMes), saldo: sum(series[saldo], noMes), saldoAno: sum(series[saldo], noAno),
  })
  const comercial = bloco('exportacao', 'importacao', 'comercial')
  const financeiro = bloco('compras', 'vendas', 'financeiro')
  const total = { saldo: sum(series.total, noMes), saldoAno: sum(series.total, noAno), mesAnterior: sum(series.total, noAnterior) }
  near(comercial.entrada - comercial.saida, comercial.saldo, 'comercial do mês')
  near(financeiro.entrada - financeiro.saida, financeiro.saldo, 'financeiro do mês')
  near(comercial.saldo + financeiro.saldo, total.saldo, 'total do mês')
  near(comercial.saldoAno + financeiro.saldoAno, total.saldoAno, 'total do ano')
  if (!dates.some(noAnterior)) throw new Error('Fluxo cambial sem mês anterior na janela')
  near(sum(series.comercial, noAnterior) + sum(series.financeiro, noAnterior), total.mesAnterior, 'total do mês anterior')
  return { ate, mes, mesAnterior, total, comercial, financeiro }
}

// Histórico mensal: saldo do mês (US$ milhões) ao lado da variação do dólar no MESMO período.
// Dólar: PTAX de venda (SGS 1). Mês fechado: último dia com PTAX do mês contra o do mês anterior.
// O último mês é sempre tratado como parcial: o dólar para na data do último dado do fluxo.
export const DOLAR_CODE = 1
export const HISTORICO_MESES = 60
const mesAntes = (m) => { const [y, n] = m.split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}` }
const cent = (v) => Math.round(v * 100) / 100

export function historicoMensal({ total, comercial, financeiro, dolar }, meses = HISTORICO_MESES) {
  const dates = [...total.keys()].sort()
  for (const [key, map] of [['comercial', comercial], ['financeiro', financeiro]]) {
    if (map.size !== dates.length || dates.some((d) => !map.has(d))) throw new Error(`Histórico do fluxo com cobertura diferente (${key})`)
  }
  const ate = dates.at(-1), ultimo = ate.slice(0, 7)
  const ptax = [...dolar.keys()].sort().filter((d) => d <= ate)
  const fim = (m) => ptax.findLast((d) => d.startsWith(m))
  const linhas = []
  for (let m = ultimo, i = 0; i <= meses; i++, m = mesAntes(m)) {
    const noMes = (d) => d.startsWith(m)
    if (!dates.some(noMes)) throw new Error(`Histórico do fluxo sem ${m}`)
    const de = fim(mesAntes(m)), a = fim(m)
    if (!de || !a || !(dolar.get(de) > 0) || !(dolar.get(a) > 0)) throw new Error(`Histórico do dólar sem ${m}`)
    const t = sum(total, noMes), c = sum(comercial, noMes), f = sum(financeiro, noMes)
    near(c + f, t, `histórico de ${m}`)
    linhas.push({ m, total: cent(t), comercial: cent(c), financeiro: cent(f), dolar: dolar.get(a), dolarEm: a, varDolar: Math.round((dolar.get(a) / dolar.get(de) - 1) * 1e6) / 1e4 })
  }
  return { ate, dolarFonte: 'Banco Central do Brasil · PTAX de venda (SGS 1)', meses: linhas.reverse() }
}

export function fluxoFile(agg, checkedAt, { stale = false, error = null } = {}) {
  return {
    schemaVersion: 1, generatedAt: checkedAt,
    series: { id: 'fluxo-cambial', sourceName: FLUXO_SOURCE, sourceUrl: 'https://www.bcb.gov.br/estatisticas/fluxocambial', checkedAt, stale, error, unit: 'US$ milhões', preliminary: true, ...agg },
  }
}
