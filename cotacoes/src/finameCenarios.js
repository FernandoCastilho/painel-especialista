// Grade de cenários do BNDES Finame (11/12/2026, decisão de Fernando): simular vários prazos, carências e
// custos financeiros de uma vez, lado a lado, com comparação ao vivo. Só orquestra a conta (simular /
// simularPos) por cenário e guarda a lista na sessão; nenhuma regra de cálculo mora aqui. O motor continua
// intacto: cada cenário é uma chamada do motor com a mesma base da operação e os seus próprios prazo,
// carência e custo — o padrão do compareFinamePair, generalizado para N colunas.
import { CUSTOS_FIXOS, REGRAS_SOBERANO, TFC_SERIES_ONIBUS, regrasFiname } from './finameMateriais.js'
import { finameFundingOption } from './finameFunding.js'
import { parseDecimal } from './emprestimo.js'

export const FINAME_CENARIOS_KEY = 'painel-finame-cenarios'
// BNDES Giro tem grade própria: cenários do giro não vazam para o Finame nem o contrário.
export const BNDES_GIRO_CENARIOS_KEY = 'painel-bndes-giro-cenarios'
export const chaveCenariosDoProduto = produto => produto === 'bndes-giro' ? BNDES_GIRO_CENARIOS_KEY : FINAME_CENARIOS_KEY

// Cenário: { prazo, carencia, custo, taxaManual, serieTfc, setor } — tudo texto, como os campos digitados.
// taxaManual null usa a cotação do painel (ou o custo fixo do programa, no Brasil Soberano); texto usa a taxa digitada.
// serieTfc só vale para TFC nos Veículos (geral, C25 ou C26); setor só vale para o Brasil Soberano (demais 8% ou AIT 3%).
export function cenarioPadrao({ prazo = '48', carencia = '3', custo = 'tfc', taxaManual = null, serieTfc = 'geral', setor = 'demais' } = {}) {
  return { prazo, carencia, custo, taxaManual, serieTfc, setor }
}

// O primeiro cenário é o comportamento atual: prazo, carência e custo da demanda, taxa da cotação ou digitada.
export function cenarioDaDemanda(demanda = {}) {
  return cenarioPadrao(demanda)
}

// O Brasil Soberano é um cenário da grade, não uma linha à parte: custo fixo do programa (8% MPMEs / 3% AIT),
// simulado com o perfil do programa (prazo até 60 meses, carência até 12, juros na carência trimestrais ou
// semestrais, spread com teto de 5%). A taxa do BNDES da coluna é a do programa (1,5% a.a.).
export const isCenarioSoberano = cenario => cenario?.custo === 'cf'
export const regrasDoCenario = (cenario, produto) => regrasFiname(isCenarioSoberano(cenario) ? 'brasil-soberano-bk' : produto)
export const custoFixoDoCenario = cenario => isCenarioSoberano(cenario) ? REGRAS_SOBERANO.custoFixo[cenario.setor] ?? null : null
export const taxaBndesDoCenario = (cenario, produto, porte, taxaBndes) =>
  isCenarioSoberano(cenario) ? REGRAS_SOBERANO.taxaBndes[porte] ?? REGRAS_SOBERANO.taxaBndes.mpme : taxaBndes
export const produtoDoCenario = (cenario, produto) => isCenarioSoberano(cenario) ? 'brasil-soberano-bk' : produto

export function sanitizarCenario(raw) {
  if (!raw || typeof raw !== 'object') return null
  const prazo = /^\d+$/.test(String(raw.prazo ?? '').trim()) ? String(Number(raw.prazo)) : null
  const carencia = /^\d+$/.test(String(raw.carencia ?? '').trim()) ? String(Number(raw.carencia)) : null
  const custo = typeof raw.custo === 'string' && finameFundingOption(raw.custo) ? raw.custo : null
  const taxaManual = raw.taxaManual == null || String(raw.taxaManual).trim() === '' ? null
    : (parseDecimal(raw.taxaManual) !== null || (typeof raw.taxaManual === 'string' && /^-/.test(raw.taxaManual.trim()) && parseDecimal(raw.taxaManual.trim().slice(1)) !== null)
      ? String(raw.taxaManual).trim() : 'inválida')
  const serieTfc = raw.serieTfc === 'geral' || Object.hasOwn(TFC_SERIES_ONIBUS, raw.serieTfc) ? raw.serieTfc : 'geral'
  const setor = raw.setor === 'ait' ? 'ait' : 'demais'
  if (prazo === null || Number(prazo) < 1 || Number(prazo) > 120) return null
  if (carencia === null || Number(carencia) < 0 || Number(carencia) > 24) return null
  if (!custo || taxaManual === 'inválida') return null
  return { prazo, carencia, custo, taxaManual, serieTfc, setor }
}

const sanitizarCliente = raw => {
  const text = v => typeof v === 'string' ? v.slice(0, 120) : ''
  return raw && typeof raw === 'object'
    ? { nome: text(raw.nome), empresa: text(raw.empresa), email: text(raw.email) }
    : { nome: '', empresa: '', email: '' }
}

export function estadoInicialCenarios(demanda = {}) {
  return { cenarios: [cenarioDaDemanda(demanda)], escolhido: 0, cliente: { nome: '', empresa: '', email: '' } }
}

// Grade inicial do BNDES Giro, no perfil do Capital de Giro: 12, 24, 36, 48 e 60 meses, um por coluna,
// mesma carência e mesmo custo; Detalhes abre em 36 meses. Sem selo, recomendação ou coluna de escolha:
// a ordem é a de prazo e o total tem hierarquia maior que o CET (CSS da grade).
export const BNDES_GIRO_PRAZOS_PADRAO = Object.freeze([12, 24, 36, 48, 60])
export function estadoInicialBndesGiro(demanda = {}) {
  const base = cenarioDaDemanda({ prazo: '36', carencia: '3', custo: 'tfb', ...demanda })
  const cenarios = BNDES_GIRO_PRAZOS_PADRAO.map(prazo => ({ ...base, prazo: String(prazo) }))
  return { cenarios, escolhido: cenarios.findIndex(c => c.prazo === '36'), cliente: { nome: '', empresa: '', email: '' } }
}

const store = () => { try { return globalThis.sessionStorage ?? null } catch { return null } }

export function carregarCenarios(chave = FINAME_CENARIOS_KEY) {
  try {
    const raw = JSON.parse(store()?.getItem(chave) ?? 'null')
    if (!raw || !Array.isArray(raw.cenarios)) return null
    const cenarios = raw.cenarios.map(sanitizarCenario).filter(Boolean)
    if (!cenarios.length) return null
    const escolhido = Number.isInteger(raw.escolhido) && raw.escolhido >= 0 && raw.escolhido < cenarios.length ? raw.escolhido : 0
    return { cenarios, escolhido, cliente: sanitizarCliente(raw.cliente) }
  } catch { return null }
}

export function salvarCenarios(estado, chave = FINAME_CENARIOS_KEY) {
  try { store()?.setItem(chave, JSON.stringify(estado)) } catch { /* sem armazenamento: segue sem guardar */ }
}

// O "+" inclui um cenário novo copiando o último, para variar só o que muda na cotação.
export function adicionarCenario(estado) {
  return { ...estado, cenarios: [...estado.cenarios, { ...estado.cenarios.at(-1) }] }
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

// Validação de um cenário com as regras da linha (regrasFiname): prazo e carência máximos da linha,
// carência de até 12 meses com custo fixo (TFB/TFC; no Brasil Soberano o teto é 12 por regra do programa),
// carência menor que o prazo, Pré 3 só para MPME e série TFC C25/C26 só acima de 60 meses nos Veículos.
// contexto: { produto, porte, periodicidade, opcoes } — opcoes são os custos que a linha oferece na grade.
// Devolve a mensagem de erro ou null quando o cenário vale.
export function validarCenario(cenario, { produto, porte, periodicidade, opcoes = [] } = {}) {
  if (!cenario || typeof cenario !== 'object') return 'Informe prazo, carência e custo do cenário.'
  const regras = regrasDoCenario(cenario, produto)
  const prazo = /^\d+$/.test(String(cenario.prazo ?? '').trim()) ? Number(cenario.prazo) : null
  const carencia = /^\d+$/.test(String(cenario.carencia ?? '').trim()) ? Number(cenario.carencia) : null
  if (produto === 'bndes-giro' && isCenarioSoberano(cenario)) return 'No BNDES Giro os custos são TFB, TLP ou Selic + LCD.'
  if (!opcoes.includes(cenario.custo) && !isCenarioSoberano(cenario)) return 'Escolha um custo financeiro aceito nesta linha.'
  if (prazo === null || prazo < 1 || prazo > regras.prazoMaxMeses) return `Prazo de 1 a ${regras.prazoMaxMeses} meses (${regras.prazoMaxMeses / 12} anos).`
  const carenciaMax = CUSTOS_FIXOS.has(cenario.custo) ? regras.carenciaMaxTfbMeses : regras.carenciaMaxMeses
  if (carencia === null || carencia < 0 || carencia > carenciaMax) return `Carência de 0 a ${carenciaMax} meses${CUSTOS_FIXOS.has(cenario.custo) ? ' com custo fixo' : ''}, menor que o prazo.`
  if (carencia >= prazo) return 'A carência precisa ser menor que o prazo total.'
  if (cenario.custo === 'pre3' && porte?.startsWith('grande')) return 'A Pré 3 vale só para micro, pequenas e médias empresas (receita bruta de até R$ 300 milhões). Escolha outro custo ou o porte MPME.'
  // A série de ônibus só vale na TFC dos Veículos; fora dela, o valor guardado não bloqueia outra linha.
  if (produto === 'veiculos-onibus' && cenario.custo === 'tfc' && cenario.serieTfc !== 'geral' && prazo <= 60) return 'As séries C25 e C26 da TFC só valem com prazo acima de 60 meses.'
  if (isCenarioSoberano(cenario)) {
    if (!['demais', 'ait'].includes(cenario.setor)) return 'Escolha o setor do Brasil Soberano (demais setores ou minerais críticos).'
    if (![3, 6].includes(periodicidade)) return 'No Brasil Soberano os juros da carência são trimestrais ou semestrais.'
  }
  return null
}

// base: { cenarios, contexto, simularCenario } — simularCenario(cenario, indice) devolve
// { ok: true, result, cet } ou { ok: false, error }. Cada item: { cenario, numero, ok, error?, result?, cet? }.
// A validação da linha vem antes do motor: cenário inválido não chama o motor.
export function calcularCenarios({ cenarios, contexto, simularCenario }) {
  return cenarios.map((cenario, indice) => {
    const numero = indice + 1
    const item = { cenario, numero, ok: false }
    const erro = validarCenario(cenario, contexto)
    if (erro) return { ...item, error: erro }
    const calculado = simularCenario(cenario, indice)
    if (!calculado?.ok) return { ...item, error: calculado?.error ?? 'Não foi possível calcular este cenário.' }
    return { ...item, ok: true, result: calculado.result, cet: calculado.cet ?? null }
  })
}

// Índice do menor CET estimado anual entre os cenários calculados; null quando nenhum calculou com CET.
export function melhorCet(calculados) {
  let best = null
  calculados.forEach((item, i) => {
    if (item.ok && Number.isFinite(item.cet?.anual) && (best === null || item.cet.anual < calculados[best].cet.anual)) best = i
  })
  return best
}

// 1ª parcela da grade: no SAC, a maior (a 1ª); a 1ª parcela após a carência.
export function primeiraParcela(item) {
  if (!item.ok) return null
  return item.result.primeiraParcela
}

// O cenário escolhido, pronto para a visão única: prazo, carência, custo e taxa vão para a simulação
// (a primeira coluna é o comportamento atual) e o fluxo, os detalhes e o e-mail passam a usar o cenário escolhido.
export function cenarioParaDemanda(cenario) {
  return { prazo: cenario.prazo, carencia: cenario.carencia, custo: cenario.custo,
    taxaManual: cenario.taxaManual ?? null, serieTfc: cenario.serieTfc, setor: cenario.setor }
}
