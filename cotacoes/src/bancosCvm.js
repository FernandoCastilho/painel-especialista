// Balanço contábil consolidado dos bancos listados, vindo dos dados abertos da CVM.
// Base separada da do Banco Central: perímetro e critério são outros (contábil, não prudencial).
// Valores monetários em reais; a tela mostra R$ bilhões.
export const CVM_SOURCE_PAGE = 'https://dados.cvm.gov.br/dataset/cia_aberta-doc-dfp'
export const CVM_ITR_PAGE = 'https://dados.cvm.gov.br/dataset/cia_aberta-doc-itr'
// Caixa e Safra não têm registro de companhia aberta na CVM e ficam só na base do Banco Central.
export const CVM_BANKS = [
  ['itau', 'Itaú', 19348], ['bb', 'Banco do Brasil', 1023], ['bradesco', 'Bradesco', 906],
  ['santander', 'Santander', 20532], ['btg', 'BTG Pactual', 22616],
].map(([id, name, cvmCode]) => ({ id, name, cvmCode }))
export const CVM_NOT_LISTED = ['Caixa', 'Safra']

// O plano de contas muda de banco para banco (o número 2.03 é "Provisões" em uns e "Passivos
// financeiros" em outros). Por isso cada indicador é reconhecido pelo nome da conta, não pelo código.
const plain = text => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
export const CVM_METRICS = {
  assets: { label: 'Ativo total', statement: 'BPA', kind: 'stock', match: (code, name) => code === '1' && plain(name) === 'ativo total' },
  funding: { label: 'Passivos financeiros ao custo amortizado', short: 'Passivos financeiros', statement: 'BPP', kind: 'stock', match: (code, name) => /^2\.\d\d$/.test(code) && plain(name) === 'passivos financeiros ao custo amortizado' },
  equity: { label: 'Patrimônio líquido consolidado', short: 'Patrimônio líquido', statement: 'BPP', kind: 'stock', match: (code, name) => /^2\.\d\d$/.test(code) && plain(name) === 'patrimonio liquido consolidado' },
  revenue: { label: 'Receitas da intermediação financeira', short: 'Receita de intermediação', statement: 'DRE', kind: 'flow', match: (code, name) => code === '3.01' && /^receitas? (da|de) intermediacao financeira$/.test(plain(name)),
    // No BTG, o que entra na conta 3.01 muda de um balanço para outro: no anual de 2024 ela somou tarifas e
    // equivalência e descontou perdas de crédito (R$ 34,66 bi; o próprio banco reapresentou R$ 21,81 bi no anual de 2025).
    // Na subconta abaixo os três trimestres fecham com os nove meses em 2023, 2024, 2025 e 2026. Ela já desconta a captação:
    // no anual de 2021 o banco juntou nela as receitas e as despesas com juros de 2020.
    byBank: { btg: { label: 'Resultado líquido com instrumentos financeiros', match: (code, name) => /^3\.01\.\d\d$/.test(code) && plain(name) === 'resultado liquido com instrumentos financeiros' } } },
  profit: { label: 'Lucro líquido consolidado (contábil)', short: 'Lucro líquido', statement: 'DRE', kind: 'flow', match: (code, name) => /^3\.\d\d$/.test(code) && /^lucro(\/| ou )prejuizo (liquido )?consolidado do periodo$/.test(plain(name)) },
}
export const CVM_METRIC_KEYS = Object.keys(CVM_METRICS)
// Regra do indicador para um banco: a geral ou a própria do banco, quando a conta geral não é estável nele.
export const cvmSpec = (metric, bankId) => ({ ...CVM_METRICS[metric], ...CVM_METRICS[metric].byBank?.[bankId] })

// Trimestres que o banco entregou à CVM com erro comprovado nos próprios documentos dele.
// "calculated" marca o valor que é conta nossa, não número entregue pelo banco; a tela diz isso.
// "published" é o valor errado na fonte: se o banco reenviar o documento e ele mudar, a correção deixa de valer sozinha.
export const CVM_CORRECTIONS = [
  { bank: 'santander', metric: 'profit', period: 202306, published: 2_585_057_000, value: 1_604_893_000,
    note: 'usamos R$ 1,60 bi, valor que o Santander corrigiu no balanço do 2T2024. Na CVM ainda consta R$ 2,59 bi no balanço do 2T2023, que não fecha com o lucro de nove meses.' },
  { bank: 'santander', metric: 'profit', period: 202606, published: 3_393_953_000, value: 2_962_683_000, calculated: true,
    note: 'R$ 2,96 bi é conta do Painel, não número do banco. Na CVM consta R$ 3,39 bi, porque o balanço saiu com imposto zero. A conta: lucro de nove meses menos o 1º e o 3º trimestres.' },
]

// Troca o valor errado na fonte pelo comprovado e marca o ponto. Só age sobre o valor exato que foi conferido.
// Vale na coleta e na tela, para cobrir também um arquivo coletado antes desta regra.
export function applyCvmCorrections(bank) {
  const quarterly = (bank.quarterly || []).map(({ corrected, ...point }) => {
    const hits = CVM_CORRECTIONS.filter(c => c.bank === bank.id && c.period === point.period &&
      (point.metrics[c.metric] === c.published || (corrected?.includes(c.metric) && point.metrics[c.metric] === c.value)))
    if (!hits.length) return point
    return { ...point, metrics: { ...point.metrics, ...Object.fromEntries(hits.map(c => [c.metric, c.value])) }, corrected: hits.map(c => c.metric) }
  })
  return { ...bank, quarterly }
}

export const cvmMoney = value => Number.isFinite(value) ? (value / 1e9).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Não disponível'
export const cvmQuarterLabel = period => /^\d{6}$/.test(String(period)) ? `${Number(String(period).slice(4)) / 3}T${String(period).slice(0, 4)}` : 'Sem período'

// Série de um indicador para um banco: [{ key, label, value, derived, corrected, source }], em ordem de data.
// Lacunas continuam como value null; nada é estimado nem preenchido com dado de outro período.
export function cvmSeries(bank, metric, frequency = 'annual') {
  const list = frequency === 'quarterly' ? bank?.quarterly : bank?.annual
  return (list || []).map(point => {
    const key = frequency === 'quarterly' ? String(point.period) : String(point.year)
    const value = point.metrics?.[metric]
    return { key, label: frequency === 'quarterly' ? cvmQuarterLabel(key) : key, value: Number.isFinite(value) ? value : null, derived: Boolean(point.derived?.includes(metric)), corrected: Boolean(point.corrected?.includes(metric)), source: point.source || '' }
  }).sort((a, b) => a.key.localeCompare(b.key))
}

// Variação contra o ponto equivalente anterior (ano anterior; ou mesmo trimestre do ano anterior).
export function cvmYearOverYear(series, frequency = 'annual') {
  const step = frequency === 'quarterly' ? 4 : 1
  return series.map((point, i) => {
    const previous = series[i - step]
    if (!Number.isFinite(point.value) || !Number.isFinite(previous?.value) || previous.value <= 0) return null
    // Confere que o ponto de comparação é mesmo o período equivalente (sem lacuna no meio).
    const expected = frequency === 'quarterly' ? `${Number(point.key.slice(0, 4)) - 1}${point.key.slice(4)}` : String(Number(point.key) - 1)
    if (previous.key !== expected) return null
    return (point.value / previous.value - 1) * 100
  })
}

// Diferenças abaixo de R$ 1 milhão são arredondamento de milhares da fonte e não
// aparecem na tela (em R$ bilhões, dariam 0,00). Só divergências materiais ganham aviso.
export const CVM_MISMATCH_MATERIAL = 1_000_000

// Anos em que os 4 trimestres somados não fecham com o total anual publicado.
// A diferença vem dos documentos do banco: conta que mudou de lugar ou erro de um deles. Só faz sentido para indicadores de
// fluxo (receita e lucro); saldos de fim de período não somam.
// Retorna [{ year, quarterlySum, annual, diff }] com diff = soma dos trimestres − ano.
export function cvmQuarterlyMismatch(bank, metric) {
  if (CVM_METRICS[metric]?.kind !== 'flow') return []
  const annual = new Map((bank?.annual || []).map(p => [p.year, p.metrics?.[metric]]))
  const byYear = new Map()
  for (const p of bank?.quarterly || []) {
    const value = p.metrics?.[metric]
    if (!Number.isFinite(value)) continue
    const year = Number(String(p.period).slice(0, 4)), q = Number(String(p.period).slice(4))
    if (!byYear.has(year)) byYear.set(year, new Map())
    byYear.get(year).set(q, value)
  }
  const out = []
  for (const [year, quarters] of [...byYear.entries()].sort((a, b) => a[0] - b[0])) {
    if (quarters.size !== 4) continue
    const annualValue = annual.get(year)
    if (!Number.isFinite(annualValue)) continue
    const sum = [...quarters.values()].reduce((a, b) => a + b, 0)
    if (sum !== annualValue) out.push({ year, quarterlySum: sum, annual: annualValue, diff: sum - annualValue })
  }
  return out
}
