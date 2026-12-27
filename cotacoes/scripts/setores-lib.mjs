// Séries oficiais dos estudos de setor (IBGE/SIDRA e Banco Central). Lib pura: monta o endereço, confere a resposta e gera o arquivo.
// Cada série é conferida todo dia útil; o número só muda quando a fonte divulga. Valor ausente é omitido, nunca vira zero.
const SIDRA = 'https://apisidra.ibge.gov.br/values/t/'
// `consulta`: só o último período (barata), para saber se saiu dado novo. `serie`: a base inteira, relida quando sai período novo ou quando
// a última leitura completa tem mais de 7 dias (o IBGE corrige meses antigos).
const sidra = (tabela, resto) => ({
  consulta: `${SIDRA}${tabela}/n1/all/${resto.replace('{p}', 'last 1')}`,
  serie: `${SIDRA}${tabela}/n1/all/${resto.replace('{p}', 'all')}`,
})
export const SERIES = {
  'ibge-8888': { tipo: 'mes', desde: '2016-01', ...sidra(8888, 'v/11603/p/{p}/c544/129320,129321,129332,129333,129334,129337,129338'), chave: 'D4C', dezembro: true },
  'ibge-8688': { tipo: 'mes', desde: '2016-01', ...sidra(8688, 'v/11625/p/{p}/c12355/39321,39322,56696/c11046/56726'), chave: 'D4C', dezembro: true },
  'ibge-8694': { tipo: 'mes', desde: '2025-01', ...sidra(8694, 'v/11624/p/{p}/c11046/56728'), chave: 'D4C' },
  'ibge-8882': { tipo: 'mes', desde: '2025-01', ...sidra(8882, 'v/11709/p/{p}/c11046/56734/c85/90672,90673'), chave: 'D5C' },
  'ibge-6903': { tipo: 'mes', desde: '2025-01', ...sidra(6903, 'v/1396/p/{p}/c842/46608'), chave: 'D4C' },
  'ibge-2296': { tipo: 'mes', desde: '2025-01', ...sidra(2296, 'v/48/p/{p}'), chave: null },
  'ibge-291': { tipo: 'ano', desde: '2015', ...sidra(291, 'v/142/p/{p}/c194/3459'), chave: 'D4C' },
  'ibge-1092': { tipo: 'tri', desde: '2015-T1', ...sidra(1092, 'v/284/p/{p}'), chave: null },
  'ibge-1086': { tipo: 'tri', desde: '2015-T1', ...sidra(1086, 'v/282/p/{p}'), chave: null },
  'bcb-22741': { tipo: 'mes', desde: '2025-01', formato: 'sgs', consulta: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.22741/dados/ultimos/1?formato=json', serie: 'https://api.bcb.gov.br/dados/serie/bcdata.sgs.22741/dados?formato=json&dataInicial=01/01/2025', chave: null },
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

// Símbolos do SIDRA que não são número. "-" é o zero absoluto da tabela, mas nas séries daqui ele marca período sem dado
// (transporte rodoviário de cargas, 2016 a 2022): também fica de fora.
function valorSidra(v) {
  if (['-', '..', '...', 'X', 'x'].includes(v)) return null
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
export async function atualizarSerie(spec, anterior, getJson, agora, agenda = []) {
  const agoraIso = new Date(agora).toISOString()
  if (anterior && !anterior.erro && agora - Date.parse(anterior.conferidoEm) < CONFERIR_MS) return anterior
  try {
    const { ultimo } = lerSerie(await getJson(spec.consulta), spec)
    if (anterior?.ultimo && ultimo < anterior.ultimo) throw new Error('a fonte devolveu período anterior ao já publicado')
    if (anterior && ultimo === anterior.ultimo && agora - Date.parse(anterior.lidoEm) < RELER_TUDO_MS) return { ...anterior, conferidoEm: agoraIso, erro: null }
    const novo = recortar(lerSerie(await getJson(spec.serie), spec), spec)
    if (novo.ultimo !== ultimo) throw new Error('a base completa não traz o último período')
    const fixo = (p) => !spec.dezembro || p.endsWith('-12')
    const encolheu = Object.entries(anterior?.valores ?? {}).some(([c, v]) => Object.keys(v).some((p) => fixo(p) && p >= spec.desde && novo.valores[c]?.[p] === undefined))
    if (encolheu) throw new Error('a fonte deixou de trazer períodos já publicados')
    const visto = { ...anterior?.visto }, hoje = agoraIso.slice(0, 10)
    // Vale a data marcada pela fonte, também para o período que saiu e foi superado entre duas leituras; sem ela, o dia em que o Painel viu o número.
    if (anterior && ultimo !== anterior.ultimo) {
      visto[ultimo] = hoje
      for (const [dia, p] of agenda) if (p > anterior.ultimo && p <= ultimo && dia <= hoje) visto[p] = dia
    }
    return { ...novo, visto, lidoEm: agoraIso, conferidoEm: agoraIso, erro: null }
  } catch (e) {
    // Falha: fica o último valor, com a data dele. Sem base anterior, a série fica fora do arquivo.
    return anterior ? { ...anterior, erro: e.message } : null
  }
}

// Entre a base que veio com o código e a que está no ar, vale a mais nova de cada série; no empate, a que está no ar.
export function juntarBases(noAr, doCodigo) {
  const series = { ...noAr?.series }
  for (const [id, s] of Object.entries(doCodigo?.series ?? {})) if (!series[id] || s.conferidoEm > series[id].conferidoEm) series[id] = s
  return { series }
}

// `prazo`: hora de parar de consultar. As séries que não deu tempo de ver ficam como estavam e entram na próxima rodada.
export async function coletarSetores({ anterior, getJson, agora = Date.now(), series = SERIES, agendas = {}, prazo = Infinity }) {
  const saida = {}
  // Uma fonte por vez, para não sobrecarregar os serviços públicos.
  for (const [id, spec] of Object.entries(series)) {
    const antes = anterior?.series?.[id]
    const r = Date.now() > prazo ? antes : await atualizarSerie(spec, antes, getJson, agora, agendas[id])
    if (r) saida[id] = r
  }
  // A hora do arquivo é a da série conferida há mais tempo: se uma fonte para de responder, o atraso aparece em Configurações.
  const horas = Object.values(saida).map((s) => Date.parse(s.conferidoEm))
  return { schemaVersion: 1, generatedAt: horas.length ? Math.min(...horas) : agora, series: saida }
}
