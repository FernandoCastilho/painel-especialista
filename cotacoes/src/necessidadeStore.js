// Necessidade do Cliente: o que foi digitado fica guardado neste navegador entre visitas (pedido de Fernando, 15/12/2026).
// Nada sai do aparelho. A conferência dos encargos nunca é gravada: a cada visita, ela é pedida de novo.
import { CAMPOS_DA_COTACAO, DEFAULT_MODALITIES, MAX_COLUMNS, MODALITIES, blankColumn, initialColumns } from './creditModalities.js'
import { lmSanitize } from './linhaMestra.js'
import { temDadoSensivel } from './fredixSeguranca.js'
import { PRODUCTS, REGIMES } from './aplicacaoPj.js'

export const CHAVE = 'painel-necessidade-cliente'
const INVEST_INITIAL = { on: false, product: 'cdb-pos', rate: '100', adminFee: '0,50' }
export const estadoInicial = () => ({ columns: initialColumns(), count: 3, scenario: 'Base', manual: false, cdiText: '', cdiFromCurve: true, shock: '2', equivalent: false, target: '500.000,00', invest: INVEST_INITIAL })

// Copia só o que tem o mesmo tipo do padrão; o resto fica no padrão.
const doMesmoTipo = (padrao, bruto) => Object.fromEntries(Object.entries(padrao).map(([k, v]) =>
  [k, typeof bruto?.[k] === typeof v && String(bruto[k]).length <= 4000 ? bruto[k] : v]))
const semDadoSensivel = nome => (temDadoSensivel(nome) ? '' : nome)

function coluna(bruta, k) {
  const conhecida = MODALITIES.some(m => m.id === bruta?.modality)
  const c = doMesmoTipo(blankColumn(conhecida ? bruta.modality : DEFAULT_MODALITIES[k]), conhecida ? bruta : null)
  return { ...c, name: semDadoSensivel(c.name), em: Object.fromEntries(CAMPOS_DA_COTACAO.map(key => [key, c.em?.[key]]).filter(([, d]) => /^\d{4}-\d{2}-\d{2}$/.test(d))) }
}

export function sanear(bruto, hoje) {
  const base = estadoInicial()
  if (!bruto || typeof bruto !== 'object') return base
  const { columns, invest, ...simples } = base
  const out = { ...doMesmoTipo(simples, bruto), columns: columns.map((_, k) => coluna(bruto.columns?.[k], k)), invest: doMesmoTipo(invest, bruto.invest) }
  if (!Number.isInteger(out.count) || out.count < 1 || out.count > MAX_COLUMNS) out.count = base.count
  if (!['Queda', 'Base', 'Alta'].includes(out.scenario)) out.scenario = base.scenario
  if (!PRODUCTS.some(p => p.id === out.invest.product)) out.invest = { ...out.invest, product: base.invest.product }
  if (bruto.shared && typeof bruto.shared === 'object') out.shared = { ...lmSanitize(bruto.shared, hoje),
    ...(REGIMES.some(r => r.id === bruto.shared.regime) && { regime: bruto.shared.regime }), ...(typeof bruto.shared.adicional === 'boolean' && { adicional: bruto.shared.adicional }) }
  return out
}

const loja = () => { try { return globalThis.localStorage ?? null } catch { return null } }
export function lerNecessidade(hoje, storage = loja()) {
  try { return sanear(JSON.parse(storage?.getItem(CHAVE) ?? 'null'), hoje) } catch { return estadoInicial() }
}
// Devolve false quando o navegador não deixa gravar, para a tela avisar.
export function gravarNecessidade(estado, storage = loja()) {
  try {
    if (!storage) return false
    storage.setItem(CHAVE, JSON.stringify({ ...estado, columns: estado.columns.map(c => ({ ...c, name: semDadoSensivel(c.name) })) }))
    return true
  } catch { return false }
}
