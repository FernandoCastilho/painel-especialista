// Grade de cenários do Capital de Giro (11/12/2026, decisão de Fernando): simular vários prazos, taxas e
// carências de uma vez, lado a lado, com comparação ao vivo. Só orquestra a conta (giroConta) por cenário e
// guarda a lista na sessão; nenhuma regra de cálculo mora aqui. O motor continua intacto: cada cenário é uma
// chamada de giroConta com os mesmos encargos e a mesma base da operação.
import { giroConta, giroParcelas } from './giroConta.js'
import { lmSchedule } from './linhaMestra.js'
import { addMonths } from './creditModalities.js'
import { parseDecimal } from './emprestimo.js'

export const GIRO_CENARIOS_KEY = 'painel-giro-cenarios'
const SYSTEMS = ['price', 'sac', 'bullet']

// Cenário: { term, grace, rate, unit, system } — tudo texto, como os campos digitados.
export function cenarioPadrao({ term = '12', grace = '0', rate = '2,00', unit = 'am', system = 'price' } = {}) {
  return { term, grace, rate, unit, system }
}

// O primeiro cenário é o comportamento atual: prazo, carência e amortização da linha mestra, taxa do formulário.
export function cenarioDaDemanda(lm, rate = '2,00', unit = 'am') {
  return cenarioPadrao({ term: lm.term, grace: lm.grace, rate, unit, system: lm.system })
}

export function sanitizarCenario(raw) {
  if (!raw || typeof raw !== 'object') return null
  const term = /^\d+$/.test(String(raw.term ?? '').trim()) ? String(Number(raw.term)) : null
  const grace = /^\d+$/.test(String(raw.grace ?? '').trim()) ? String(Number(raw.grace)) : null
  const rate = parseDecimal(raw.rate)
  const unit = raw.unit === 'aa' ? 'aa' : raw.unit === 'am' ? 'am' : null
  const system = SYSTEMS.includes(raw.system) ? raw.system : null
  if (term === null || Number(term) < 1 || Number(term) > 600) return null
  if (grace === null || Number(grace) < 0 || Number(grace) > 599) return null
  if (rate === null || rate > 1000) return null
  if (!unit || !system) return null
  return { term, grace, rate: String(raw.rate).trim(), unit, system }
}

const sanitizarCliente = raw => {
  const text = v => typeof v === 'string' ? v.slice(0, 120) : ''
  return raw && typeof raw === 'object'
    ? { nome: text(raw.nome), empresa: text(raw.empresa), email: text(raw.email) }
    : { nome: '', empresa: '', email: '' }
}

// Prazos padrão da grade (12/12/2026, pedido do Fernando): a grade já nasce com 12, 24, 36, 48 e 60 meses,
// um por coluna, cada coluna com o prazo fixo do seu termo — não se pergunta o prazo em cada cenário.
export const GIRO_PRAZOS_PADRAO = Object.freeze([12, 24, 36, 48, 60])
// Escada de prazos do botão "+": o próximo prazo da escada que ainda não está na grade; sem prazo livre
// na escada, soma 12 ao maior prazo presente.
const GIRO_PRAZOS_ESCADA = Object.freeze([6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 72, 84, 96, 120])

export function estadoInicialCenarios(lm, rate = '2,00', unit = 'am') {
  const base = cenarioDaDemanda(lm, rate, unit)
  const cenarios = GIRO_PRAZOS_PADRAO.map(term => ({ ...base, term: String(term) }))
  const escolhido = cenarios.findIndex(cenario => cenario.term === String(lm.term))
  return { cenarios, escolhido: escolhido >= 0 ? escolhido : cenarios.findIndex(cenario => cenario.term === '36'), cliente: { nome: '', empresa: '', email: '' } }
}

const store = () => { try { return globalThis.sessionStorage ?? null } catch { return null } }

export function carregarCenarios() {
  try {
    const raw = JSON.parse(store()?.getItem(GIRO_CENARIOS_KEY) ?? 'null')
    if (!raw || !Array.isArray(raw.cenarios)) return null
    const cenarios = raw.cenarios.map(sanitizarCenario).filter(Boolean)
    if (!cenarios.length) return null
    const escolhido = Number.isInteger(raw.escolhido) && raw.escolhido >= 0 && raw.escolhido < cenarios.length ? raw.escolhido : 0
    return { cenarios, escolhido, cliente: sanitizarCliente(raw.cliente) }
  } catch { return null }
}

export function salvarCenarios(estado) {
  try { store()?.setItem(GIRO_CENARIOS_KEY, JSON.stringify(estado)) } catch { /* sem armazenamento: segue sem guardar */ }
}

// O "+" inclui um cenário novo com o próximo prazo da escada que ainda não está na grade, copiando
// carência, taxa e amortização da última coluna, para variar só o prazo. Teto de 600 meses, igual ao da grade.
export function adicionarCenario(estado) {
  const usados = new Set(estado.cenarios.map(cenario => Number(cenario.term)))
  const proximo = GIRO_PRAZOS_ESCADA.find(term => !usados.has(term))
    ?? (Math.max(...estado.cenarios.map(cenario => Number(cenario.term))) + 12)
  if (proximo > 600) return estado
  return { ...estado, cenarios: [...estado.cenarios, { ...estado.cenarios.at(-1), term: String(proximo) }] }
}

export function duplicarCenario(estado, indice) {
  if (indice < 0 || indice >= estado.cenarios.length) return estado
  const cenarios = [...estado.cenarios]
  cenarios.splice(indice + 1, 0, { ...estado.cenarios[indice] })
  return { ...estado, cenarios }
}

// Tirar um cenário: com um só, não há o que tirar (mínimo 1) e nada muda.
export function removerCenario(estado, indice) {
  if (estado.cenarios.length <= 1 || indice < 0 || indice >= estado.cenarios.length) return estado
  const cenarios = estado.cenarios.filter((_, i) => i !== indice)
  const escolhido = indice < estado.escolhido ? estado.escolhido - 1 : Math.min(estado.escolhido, cenarios.length - 1)
  return { ...estado, cenarios, escolhido }
}

export function escolherCenario(estado, indice) {
  if (indice < 0 || indice >= estado.cenarios.length) return estado
  return { ...estado, escolhido: indice }
}

export function atualizarCenario(estado, indice, patch) {
  if (indice < 0 || indice >= estado.cenarios.length) return estado
  return { ...estado, cenarios: estado.cenarios.map((c, i) => i === indice ? { ...c, ...patch } : c) }
}

export function atualizarCliente(estado, patch) {
  return { ...estado, cliente: { ...estado.cliente, ...patch } }
}

// Ajuste rápido de negociação (13/12/2026, protótipo do Stitch aprovado pelo Fernando): sobe ou baixa
// a taxa de todos os cenários de uma vez, em pontos percentuais ao mês. Quem está em % a.a. é convertido
// para o mensal equivalente, ajustado e convertido de volta, para o passo ser o mesmo em todas as colunas.
// Piso e teto são os da calculadora: taxa entre 0% e 1.000% (parseDecimal não lê negativo). Cenário com
// taxa ilegível fica como está. Só muda a entrada; nenhuma regra de cálculo mora aqui.
const taxaTexto = valor => valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export function ajustarTaxaCenarios(estado, deltaMensal) {
  const cenarios = estado.cenarios.map(cenario => {
    const rate = parseDecimal(cenario.rate)
    if (rate === null || !Number.isFinite(deltaMensal)) return cenario
    const mensal = cenario.unit === 'aa' ? Math.expm1(Math.log1p(rate / 100) / 12) * 100 : rate
    const ajustada = Math.min(1000, Math.max(0, mensal + deltaMensal))
    const nova = cenario.unit === 'aa' ? Math.expm1(Math.log1p(ajustada / 100) * 12) * 100 : ajustada
    return { ...cenario, rate: taxaTexto(Math.min(1000, nova)) }
  })
  return { ...estado, cenarios }
}

// base: { value, start, firstDue, period, bulletPeriod, graceInterest, profile, eligible,
//   fees, financedFees, financeIof, iofOn, calendars }. Cada item: { cenario, schedule, parcels,
//   firstDue, ok, error?, result? }. O 1º vencimento de cada coluna é liberação + carência +
//   periodicidade (Bullet: no fim do prazo); o 1º vencimento informado à mão prevalece em todas.
export function calcularCenarios({ base, cenarios }) {
  const valorOk = Number.isFinite(base.value) && base.value > 0
  return cenarios.map((cenario, indice) => {
    const numero = indice + 1
    const schedule = lmSchedule({ term: cenario.term, grace: cenario.grace, system: cenario.system })
    const isBullet = cenario.system === 'bullet'
    const period = isBullet ? base.bulletPeriod : base.period
    const parcels = schedule.ok && !isBullet ? giroParcelas(schedule.term, schedule.grace, period) : null
    const item = { cenario, numero, schedule, parcels, firstDue: null, ok: false }
    if (!schedule.ok) return { ...item, error: schedule.error }
    if (parcels && !parcels.ok) return { ...item, error: parcels.error }
    const n = isBullet ? schedule.n : parcels.n
    const firstDue = base.firstDue || addMonths(base.start, isBullet ? schedule.dueMonths : schedule.grace + period)
    const rate = parseDecimal(cenario.rate)
    if (rate === null || rate > 1000) return { ...item, firstDue, error: 'Informe uma taxa entre 0% e 1.000%.' }
    if (!valorOk) return { ...item, firstDue, error: 'Informe um valor maior que zero.' }
    const graceAllowed = !isBullet && (base.firstDue ? true : schedule.grace > 0)
    const result = giroConta({ value: base.value, n, rate, unit: cenario.unit, system: cenario.system, start: base.start,
      firstDue, profile: base.profile, eligible: base.eligible, fees: base.fees, financedFees: base.financedFees,
      financeIof: base.financeIof, calendars: base.calendars, periodicidade: period,
      jurosNaCarencia: graceAllowed && base.graceInterest, semIof: !base.iofOn })
    if (!result.ok) return { ...item, firstDue, error: result.error }
    return { ...item, firstDue, ok: true, result }
  })
}

// Índices dos cenários ordenados pelo custo total, do menor para o maior. O
// custo total é a soma de todos os encargos (juros, IOF e demais), então ele
// cresce com o prazo quando a taxa é a mesma — por isso a coluna mais curta
// aparece primeiro. Cenário com erro vai para o fim, na ordem original.
// Estável: empates mantêm a ordem original.
export function ordenarPorCusto(calculados) {
  return calculados
    .map((item, i) => i)
    .sort((a, b) => {
      const custoA = calculados[a].ok ? calculados[a].result.cost : Infinity
      const custoB = calculados[b].ok ? calculados[b].result.cost : Infinity
      return custoA === custoB ? a - b : custoA - custoB
    })
}

// Índice do menor CET entre os cenários calculados; null quando nenhum calculou.
export function melhorCet(calculados) {
  let best = null
  calculados.forEach((item, i) => { if (item.ok && (best === null || item.result.cet < calculados[best].result.cet)) best = i })
  return best
}

// 1ª parcela da grade: no Bullet, o pagamento único (última linha); nos demais, a 1ª parcela.
export function primeiraParcela(item) {
  if (!item.ok) return null
  return item.cenario.system === 'bullet' ? item.result.rows.at(-1).payment : item.result.installment
}

// O cenário escolhido, pronto para a visão única: prazo, carência e amortização vão para a linha mestra
// e a taxa vai para o formulário.
export function cenarioParaDemanda(cenario) {
  return { term: cenario.term, grace: cenario.grace, system: cenario.system, rate: cenario.rate, unit: cenario.unit }
}
