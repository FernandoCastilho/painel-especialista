// Grade de cenários das projeções próprias do BNDES (TLP exigível e Selic + LCD), Frente C 15/12/2026.
// Reusa o perfil da grade do Capital de Giro/BNDES Giro: cenários em colunas, atributos em linhas,
// Detalhes neutro abrindo o fluxo da coluna, sem selo nem coluna de vencedor, e Total com
// hierarquia maior que o CET. O cronograma informado é o mesmo em todas as colunas — a grade varia só a
// hipótese do índice (IPCA ou Selic) e, se informado, o spread do agente; nenhuma data ou dia útil é
// inventado. Campo vazio usa o valor do formulário. Nenhuma regra de cálculo mora aqui: cada coluna é
// uma chamada do motor do perfil (simulateTlpExigivel / simulateLcdCap) com a mesma base.
export const TLP_CENARIOS_KEY = 'painel-bndes-tlp-cenarios'
export const LCD_CENARIOS_KEY = 'painel-bndes-lcd-cenarios'

// Cenário: { indice, agente } — texto como digitado (% a.a.); vazio = valor do formulário.
export const cenarioPadrao = ({ indice = '', agente = '' } = {}) => ({ indice, agente })
export const estadoInicialCenarios = () => ({ cenarios: [cenarioPadrao()], detalhes: 0 })

export function sanitizarCenario(raw) {
  if (!raw || typeof raw !== 'object') return null
  const texto = v => typeof v === 'string' && v.length <= 20 ? v : null
  const indice = texto(raw.indice ?? ''), agente = texto(raw.agente ?? '')
  return indice === null || agente === null ? null : { indice, agente }
}

const store = () => { try { return globalThis.sessionStorage ?? null } catch { return null } }
export function carregarCenarios(chave) {
  try {
    const raw = JSON.parse(store()?.getItem(chave) ?? 'null')
    if (!raw || !Array.isArray(raw.cenarios)) return null
    const cenarios = raw.cenarios.map(sanitizarCenario).filter(Boolean)
    if (!cenarios.length) return null
    const detalhes = Number.isInteger(raw.detalhes) && raw.detalhes >= 0 && raw.detalhes < cenarios.length ? raw.detalhes : 0
    return { cenarios, detalhes }
  } catch { return null }
}
export function salvarCenarios(estado, chave) {
  try { store()?.setItem(chave, JSON.stringify(estado)) } catch { /* sem armazenamento: segue sem guardar */ }
}

// "+" copia a última coluna, para variar só a hipótese; mínimo de 1 coluna.
export const adicionarCenario = estado => ({ ...estado, cenarios: [...estado.cenarios, { ...estado.cenarios.at(-1) }] })
export function removerCenario(estado, indice) {
  if (estado.cenarios.length <= 1 || indice < 0 || indice >= estado.cenarios.length) return estado
  const cenarios = estado.cenarios.filter((_, i) => i !== indice)
  const detalhes = indice < estado.detalhes ? estado.detalhes - 1 : Math.min(estado.detalhes, cenarios.length - 1)
  return { cenarios, detalhes }
}
export const atualizarCenario = (estado, indice, patch) =>
  indice < 0 || indice >= estado.cenarios.length ? estado
    : { ...estado, cenarios: estado.cenarios.map((c, i) => i === indice ? { ...c, ...patch } : c) }
export const abrirDetalhes = (estado, indice) =>
  indice < 0 || indice >= estado.cenarios.length ? estado : { ...estado, detalhes: indice }

// Total da coluna: tudo o que o cliente paga — parcelas projetadas + IOF e tarifa cobrados na
// liberação (que não estão nas parcelas). É o número que manda na comparação entre colunas.
export const totalDoCenario = result => result.totals.paymentCents + result.iof.totalCents + (result.cet.releaseFeeCents ?? 0)

// simularCenario(cenario, indice) devolve o resultado do motor ({ ok, ... }).
export function calcularCenarios({ cenarios, simularCenario }) {
  return cenarios.map((cenario, indice) => {
    const result = simularCenario(cenario, indice)
    return result?.ok
      ? { cenario, numero: indice + 1, ok: true, result, totalCents: totalDoCenario(result) }
      : { cenario, numero: indice + 1, ok: false, result: result ?? null, error: result?.error?.message ?? 'Não foi possível calcular este cenário.' }
  })
}
