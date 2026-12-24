// Fluxo cambial (Banco Central, Movimento de câmbio contratado, SGS): fluxo diário em US$ milhões.
// Saldo positivo = entrada maior que saída. Comercial: exportação − importação.
// Financeiro: compras − vendas. Total = comercial + financeiro. Contratos fechados,
// sem interbancário nem operações do BCB. O mês corrente é parcial e preliminar.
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

export function fluxoFile(agg, checkedAt, { stale = false, error = null } = {}) {
  return {
    schemaVersion: 1, generatedAt: checkedAt,
    series: { id: 'fluxo-cambial', sourceName: FLUXO_SOURCE, sourceUrl: 'https://www.bcb.gov.br/estatisticas/fluxocambial', checkedAt, stale, error, unit: 'US$ milhões', preliminary: true, ...agg },
  }
}
