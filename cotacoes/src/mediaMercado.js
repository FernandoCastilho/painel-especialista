// Juros bancários › Média do mercado: taxa média das novas concessões por linha de crédito, com prazo médio,
// spread e inadimplência (Banco Central, SGS, mensal). Compartilhado pelo coletor (scripts/fetch-taxas-juros.mjs)
// e pela tela. Cada linha: taxa em % a.a. (rate) e prazo médio em meses (term), quando o BC publica.
export const MARKET_SOURCE_PAGE = 'https://www.bcb.gov.br/estatisticas/estatisticasmonetariascredito'
export const MARKET_SGS = code => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json`
export const MARKET_KEEP = 13 // último mês e o mesmo mês do ano anterior

export const MARKET_GROUPS = {
  pj: [
    ['Visão geral', [['Todas as linhas', 20715, 20853], ['Recursos livres', 20718, 20856], ['Recursos direcionados', 20757, 20896]]],
    ['Capital de giro e conta', [['Capital de giro até 365 dias', 20722, 20860], ['Capital de giro acima de 365 dias', 20723, 20861],
      ['Capital de giro rotativo', 20724, 20862], ['Conta garantida', 20726], ['Cheque especial', 20727]]],
    ['Recebíveis e fornecedores', [['Desconto de duplicatas e recebíveis', 20719, 20857], ['Antecipação de faturas de cartão', 20721, 20859],
      ['Vendor', 20734, 20870], ['Compror', 20735, 20871]]],
    ['Comércio exterior', [['ACC (em moeda estrangeira)', 20736, 20873], ['Financiamento a importações', 20737, 20874],
      ['Financiamento a exportações', 20738, 20875], ['Repasse externo', 20739, 20876]]],
    ['Bens e leasing', [['Aquisição de veículos', 20728, 20864], ['Aquisição de outros bens', 20729, 20865],
      ['Arrendamento mercantil (leasing)', 20733, 20869], ['Cartão de crédito', 22021]]],
    ['Direcionados', [['BNDES · capital de giro', 20764, 20903], ['BNDES · investimentos', 20765, 20904], ['BNDES · agroindustrial', 20766, 20905],
      ['BNDES · todas as linhas', 20767, 20906], ['Crédito rural', 20760, 20899], ['Programas para micro, pequenas e médias empresas', 29975, 29984],
      ['Financiamento imobiliário', 20763, 20902]]],
  ],
  pf: [
    ['Visão geral', [['Todas as linhas', 20716, 20854], ['Recursos livres', 20740, 20878], ['Recursos direcionados', 20768, 20908]]],
    ['Crédito pessoal', [['Não consignado', 20742, 20879], ['Consignado INSS', 20746, 20883], ['Consignado privado', 20744, 20881], ['Consignado público', 20745, 20882]]],
    ['Cartão e cheque', [['Cheque especial', 20741], ['Cartão de crédito rotativo', 22022], ['Cartão de crédito parcelado', 22023, 20892]]],
    ['Bens e direcionados', [['Aquisição de veículos', 20749, 20886], ['Financiamento imobiliário', 20774, 20914], ['Crédito rural', 20771, 20911]]],
  ],
}
// Spread (p.p.) e inadimplência da carteira (% com atraso acima de 90 dias), por público.
export const MARKET_INDICATORS = { pj: { spread: 20784, npl: 21083 }, pf: { spread: 20785, npl: 21084 } }

export const MARKET_CODES = [...new Set([
  ...Object.values(MARKET_GROUPS).flatMap(groups => groups.flatMap(([, rows]) => rows.flatMap(([, rate, term]) => term ? [rate, term] : [rate]))),
  ...Object.values(MARKET_INDICATORS).flatMap(i => [i.spread, i.npl]),
])]

// SGS [{data:"01/10/2026", valor:"21.29"}] -> [["2026-10", 21.29]], do mais antigo ao mais novo, só os últimos MARKET_KEEP meses.
export function parseMarket(rows) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('SGS sem dados')
  const points = new Map()
  for (const row of rows) {
    const m = /^01\/(\d{2})\/(\d{4})$/.exec(row?.data || '')
    const v = Number(String(row?.valor ?? '').replace(',', '.'))
    if (!m || !String(row?.valor ?? '').trim() || !Number.isFinite(v) || v < 0 || v > 1000 || +m[1] < 1 || +m[1] > 12) throw new Error('Observação SGS inválida')
    points.set(`${m[2]}-${m[1]}`, v)
  }
  return [...points].sort((a, b) => a[0].localeCompare(b[0])).slice(-MARKET_KEEP)
}

// Último mês e variação contra o mesmo mês do ano anterior (em pontos, na unidade da série).
export function marketStat(points) {
  const last = points?.at(-1)
  if (!last) return { period: null, value: null, year: null }
  const [y, m] = last[0].split('-')
  const before = points.find(p => p[0] === `${+y - 1}-${m}`)
  return { period: last[0], value: last[1], year: before ? last[1] - before[1] : null }
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const monthName = period => /^\d{4}-\d{2}$/.test(period || '') ? `${MONTHS[+period.slice(5) - 1]} de ${period.slice(0, 4)}` : '—'
const num = (v, d) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
const sign = v => v > 0 ? '+' : v < 0 ? '−' : ''
export const fmtPct = v => Number.isFinite(v) ? `${num(v, 2)}%` : '—'
export const fmtPp = v => Number.isFinite(v) ? `${sign(v)}${num(Math.abs(v), 2)} p.p.` : '—'
export const fmtPoints = v => Number.isFinite(v) ? `${num(v, 2)} p.p.` : '—'
export const fmtMonths = (v, signed = false) => Number.isFinite(v) ? `${signed ? sign(v) : ''}${num(Math.abs(v), 1)} ${Math.round(Math.abs(v) * 10) === 10 ? 'mês' : 'meses'}` : '—'
