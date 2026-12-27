// Séries oficiais dos estudos de setor (IBGE/SIDRA e Banco Central). Lib pura: monta o endereço, confere a resposta e gera o arquivo.
// Cada série é conferida todo dia útil; o número só muda quando a fonte divulga. Valor ausente é omitido, nunca vira zero.
const SIDRA = 'https://apisidra.ibge.gov.br/values/t/'
// `consulta`: só o último período (barata), para saber se saiu dado novo. `serie`: a base inteira, relida quando sai período novo ou quando
// a última leitura completa tem mais de 7 dias (o IBGE corrige meses antigos).
const sidra = (tabela, resto) => ({
  pagina: `https://sidra.ibge.gov.br/tabela/${tabela}`,
  consulta: `${SIDRA}${tabela}/n1/all/${resto.replace('{p}', 'last 1')}`,
  serie: `${SIDRA}${tabela}/n1/all/${resto.replace('{p}', 'all')}`,
})
export const SERIES = {
  'ibge-8888': { nome: 'IBGE, produção industrial (PIM-PF)', tipo: 'mes', desde: '2016-01', ...sidra(8888, 'v/11603/p/{p}/c544/129320,129321,129332,129333,129334,129337,129338'), chave: 'D4C', dezembro: true },
  'ibge-8688': { nome: 'IBGE, volume de serviços (PMS)', tipo: 'mes', desde: '2016-01', ...sidra(8688, 'v/11625/p/{p}/c12355/39321,39322,56696/c11046/56726'), chave: 'D4C', dezembro: true },
  'ibge-8694': { nome: 'IBGE, atividades turísticas (PMS)', tipo: 'mes', desde: '2025-01', ...sidra(8694, 'v/11624/p/{p}/c11046/56728'), chave: 'D4C' },
  'ibge-8882': { nome: 'IBGE, vendas do varejo (PMC)', tipo: 'mes', desde: '2025-01', ...sidra(8882, 'v/11709/p/{p}/c11046/56734/c85/90672,90673'), chave: 'D5C' },
  'ibge-6903': { nome: 'IBGE, preços na saída da fábrica (IPP)', tipo: 'mes', desde: '2025-01', ...sidra(6903, 'v/1396/p/{p}/c842/46608'), chave: 'D4C' },
  'ibge-2296': { nome: 'IBGE, custo da construção (SINAPI)', tipo: 'mes', desde: '2025-01', ...sidra(2296, 'v/48/p/{p}'), chave: null },
  'ibge-291': { nome: 'IBGE, silvicultura (PEVS)', tipo: 'ano', desde: '2015', ...sidra(291, 'v/142/p/{p}/c194/3459'), chave: 'D4C' },
  'ibge-1092': { nome: 'IBGE, abate de bovinos', tipo: 'tri', desde: '2015-T1', ...sidra(1092, 'v/284/p/{p}'), chave: null },
  'ibge-1086': { nome: 'IBGE, leite cru adquirido', tipo: 'tri', desde: '2015-T1', ...sidra(1086, 'v/282/p/{p}'), chave: null },
  'bcb-22741': { nome: 'Banco Central, receita de viagens internacionais', tipo: 'mes', desde: '2025-01', formato: 'sgs', pagina: 'https://dadosabertos.bcb.gov.br/dataset/22741-viagens---mensal---receita', consulta: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.22741/dados/ultimos/1?formato=json', serie: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.22741/dados?formato=json&dataInicial=01/01/2025', chave: null },
}
const DIA = 864e5
export const RELER_TUDO_MS = 7 * DIA
export const CONFERIR_MS = 6 * 3600e3

export function periodoIso(codigo, tipo) {
  const m = /^(\d{4})(\d{2})?$/.exec(codigo)
  if (tipo === 'ano' && m && !m[2]) return m[1]
  if (tipo === 'mes' && m?.[2] >= '01' && m[2] <= '12') return `${m[1]}-${m[2]}`
  if (tipo === 'tri' && m?.[2] >= '01' && m[2] <= '04') return `${m[1]}-T${Number(m[2])}`
  throw new Error(`período inesperado: ${codigo}`)
}

// Símbolos do SIDRA: "-" é zero absoluto; "..", "..." e "X" são ausência.
function valorSidra(v) {
  if (['..', '...', 'X', 'x'].includes(v)) return null
  if (v === '-') return 0
  const n = typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN
  if (!Number.isFinite(n)) throw new Error(`valor inesperado: ${String(v).slice(0, 20)}`)
  return n
}

// Devolve { ultimo, valores: { categoria: { periodo: valor } } }. Categoria única usa a chave "total".
export function lerSerie(resposta, spec) {
  if (!Array.isArray(resposta)) throw new Error('resposta sem lista de dados')
  const valores = {}
  const guarda = (cat, periodo, valor) => {
    if (valor === null) return
    if (valores[cat]?.[periodo] !== undefined) throw new Error(`registro repetido em ${periodo}`)
    ;(valores[cat] ??= {})[periodo] = valor
  }
  if (spec.formato === 'sgs') {
    for (const { data, valor } of resposta) {
      const m = /^\d{2}\/(\d{2})\/(\d{4})$/.exec(data)
      if (!m) throw new Error('data inesperada')
      guarda('total', `${m[2]}-${m[1]}`, valorSidra(valor))
    }
  } else {
    // A primeira linha do SIDRA é o cabeçalho. Conferir o nome da coluna de período protege contra mudança de formato.
    if (!/^(Mês|Ano|Trimestre) \(Código\)$/.test(resposta[0]?.D3C ?? '')) throw new Error('formato da tabela mudou')
    for (const l of resposta.slice(1)) guarda(spec.chave ? l[spec.chave] : 'total', periodoIso(l.D3C, spec.tipo), valorSidra(l.V))
  }
  const periodos = Object.values(valores).flatMap(Object.keys).sort()
  if (!periodos.length) throw new Error('nenhum valor publicado')
  return { ultimo: periodos.at(-1), valores }
}

// Guarda só o que a tela usa: a partir de `desde` e, nas séries anuais por dezembro, os dezembros e o último mês.
export function recortar({ ultimo, valores }, spec) {
  const fica = (p) => p >= spec.desde && (!spec.dezembro || p.endsWith('-12') || p === ultimo)
  return { ultimo, valores: Object.fromEntries(Object.entries(valores).map(([c, v]) => [c, Object.fromEntries(Object.entries(v).filter(([p]) => fica(p)).sort(([a], [b]) => a.localeCompare(b)))])) }
}

// `anterior`: a mesma série no arquivo publicado. `visto` guarda o dia em que o Painel viu cada período novo pela primeira vez.
export async function atualizarSerie(spec, anterior, getJson, agora) {
  const agoraIso = new Date(agora).toISOString()
  if (anterior && !anterior.erro && agora - Date.parse(anterior.conferidoEm) < CONFERIR_MS) return anterior
  try {
    const { ultimo } = lerSerie(await getJson(spec.consulta), spec)
    if (anterior?.ultimo && ultimo < anterior.ultimo) throw new Error('a fonte devolveu período anterior ao já publicado')
    if (anterior && ultimo === anterior.ultimo && agora - Date.parse(anterior.lidoEm) < RELER_TUDO_MS) return { ...anterior, conferidoEm: agoraIso, erro: null }
    const novo = recortar(lerSerie(await getJson(spec.serie), spec), spec)
    if (novo.ultimo !== ultimo) throw new Error('a base completa não traz o último período')
    const perdidas = Object.keys(anterior?.valores ?? {}).filter((c) => !novo.valores[c])
    if (perdidas.length) throw new Error('a fonte deixou de trazer uma das séries')
    const visto = { ...anterior?.visto }
    if (anterior && ultimo !== anterior.ultimo) visto[ultimo] = agoraIso.slice(0, 10)
    return { ...novo, visto, lidoEm: agoraIso, conferidoEm: agoraIso, erro: null }
  } catch (e) {
    // Falha: fica o último valor, com a data dele. Sem base anterior, a série fica fora do arquivo.
    return anterior ? { ...anterior, erro: e.message } : null
  }
}

export async function coletarSetores({ anterior, getJson, agora = Date.now(), series = SERIES }) {
  const saida = {}
  // Uma fonte por vez, para não sobrecarregar os serviços públicos.
  for (const [id, spec] of Object.entries(series)) {
    const r = await atualizarSerie(spec, anterior?.series?.[id], getJson, agora)
    if (r) saida[id] = r
  }
  return { schemaVersion: 1, generatedAt: agora, series: saida }
}
