// Barra / da Lousa (item 56): busca no índice de 655 itens, leitura do comando e das modalidades.
// Lógica pura, sem tela: a Lousa usa para montar a lista e o Painel usa para desenhar o cartão vivo.
import { LOUSA_INDICE, LOUSA_INDICE_META } from './lousaIndice.generated.js'

export { LOUSA_INDICE_META }
export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const limpo = (t) => semAcento(t).replace(/[^a-z0-9]+/g, ' ').trim()

// Tupla do índice gerado -> item nomeado.
export const ITENS = LOUSA_INDICE.map(([id, comando, nome, busca, grupo, subgrupo, tipo, parametros, fonte, tela, blocoId, estado, descricao]) => ({
  id, comando, nome, busca: busca ? busca.split('|') : [], grupo, subgrupo, tipo,
  parametros: parametros ? parametros.split('|') : [], fonte, tela, blocoId: blocoId || null, estado, descricao,
  _alvo: limpo(`${comando} ${nome} ${busca} ${grupo} ${subgrupo} ${descricao}`),
}))
export const ITEM_POR_ID = Object.fromEntries(ITENS.map((i) => [i.id, i]))

// Distância de edição curta, para erro de digitação (usbbrl -> usdbrl, anfavia -> anfavea).
function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 0; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

// Busca: comando exato primeiro, depois nome/apelido, depois todas as palavras, depois parecido.
export function buscarItens(texto, limite = 12) {
  const q = limpo(String(texto ?? '').replace(/^\//, ''))
  if (!q) return ITENS.filter((i) => ['dado-caminhao', 'calculadora', 'aprender-iof'].includes(i.id) || i.blocoId === 'mercado-moeda-USD' || i.id === 'cen-projecoes')
  const palavras = q.split(' ')
  const nota = (item) => {
    const cmd = limpo(item.comando), nome = limpo(item.nome)
    if (cmd === q) return 0
    if (item.busca.some((a) => limpo(a) === q)) return 1
    if (cmd.startsWith(q) || nome.startsWith(q)) return 2
    if (palavras.every((p) => item._alvo.includes(p))) return 3
    const perto = palavras.some((p) => p.length >= 4 && item._alvo.split(' ').some((w) => distancia(p, w) <= (p.length > 6 ? 2 : 1)))
    return perto ? 4 : 9
  }
  return ITENS.map((item) => [nota(item), item]).filter(([n]) => n < 9)
    .sort((a, b) => a[0] - b[0] || distancia(q, limpo(a[1].comando)) - distancia(q, limpo(b[1].comando)) || (a[1].estado === 'bloco vivo' ? 0 : 1) - (b[1].estado === 'bloco vivo' ? 0 : 1) || a[1].nome.localeCompare(b[1].nome, 'pt-BR'))
    .slice(0, limite).map(([, item]) => item)
}

const PERIODOS = [[/(\d+)\s*(mes|meses)\b/, (n) => ({ meses: n, rotulo: `${n} ${n === 1 ? 'mês' : 'meses'}` })],
  [/(\d+)\s*(ano|anos)\b/, (n) => ({ meses: n * 12, rotulo: `${n} ${n === 1 ? 'ano' : 'anos'}` })],
  [/(\d+)\s*(dia|dias)\b/, (n) => ({ dias: n, rotulo: `${n} ${n === 1 ? 'dia' : 'dias'}` })]]
export function lerPeriodo(texto) {
  const t = semAcento(texto)
  for (const [re, faz] of PERIODOS) { const m = t.match(re); if (m) return faz(Number(m[1])) }
  return null
}
export const lerFrequencia = (texto) => {
  const t = semAcento(texto)
  if (/\b(mensal|mes a mes)\b/.test(t)) return 'mensal'
  if (/\b(semanal|semana)\b/.test(t)) return 'semanal'
  if (/\b(diario|diaria|dia a dia)\b/.test(t)) return 'diário'
  return null
}

// Modalidades da comparação: as do comparador (creditModalities) + BNDES em duas linhas.
// CDC e CPR têm calculadora própria e parâmetros próprios: entram declaradas, sem cotação inventada.
// Comparação de investimento: backlog de Fernando em 29/12/2026 às 20h44, não construir agora.
export const MODALIDADES_COMANDO = [
  { id: 'giro-pre', nome: 'Capital de Giro prefixado', apelidos: ['capitaldegiro', 'capital de giro', 'giro', 'giro prefixado', 'giro pre'] },
  { id: 'giro-cdi', nome: 'Capital de Giro pós-CDI', apelidos: ['giro cdi', 'giro pos', 'giro pós-cdi', 'capital de giro cdi'] },
  { id: 'desconto', nome: 'Desconto de duplicata', apelidos: ['desconto', 'desconto de duplicata', 'desconto de recebiveis', 'antecipacao'] },
  { id: 'conta-garantida', nome: 'Conta Garantida', apelidos: ['conta garantida', 'contagarantida', 'cg'] },
  { id: 'bndes-finame', nome: 'BNDES Finame Materiais', apelidos: ['bndes finame materiais', 'finame materiais', 'finame', 'bndes finame'] },
  { id: 'bndes-giro', nome: 'BNDES Giro', apelidos: ['bndes giro'] },
  { id: 'bndes-tlp', nome: 'BNDES TLP', apelidos: ['bndes tlp', 'tlp'] },
  { id: 'bndes-tfb', nome: 'BNDES TFB', apelidos: ['bndes tfb', 'tfb'] },
  { id: '4131', nome: '4131 com NDF', apelidos: ['4131', 'emprestimo externo', 'ndf'] },
  { id: 'finimp', nome: 'FINIMP', apelidos: ['finimp'] },
  { id: 'cdc', nome: 'CDC', apelidos: ['cdc'], propria: 'cdc' },
  { id: 'cpr', nome: 'CPR', apelidos: ['cpr'], propria: 'cpr' },
  { id: 'outra', nome: 'Outra modalidade', apelidos: ['outra modalidade', 'outra'] },
]
export function lerModalidades(texto) {
  const t = ` ${limpo(texto)} `
  if (/\b(todas|todos|todas as modalidades|todas elegiveis)\b/.test(t)) return MODALIDADES_COMANDO.map((m) => m.id)
  const achadas = []
  for (const m of [...MODALIDADES_COMANDO].sort((a, b) => Math.max(...b.apelidos.map((x) => x.length)) - Math.max(...a.apelidos.map((x) => x.length))))
    if (m.apelidos.some((a) => t.includes(` ${limpo(a)} `) || t.includes(` ${limpo(a)};`))) achadas.push(m.id)
  return [...new Set(achadas)]
}

const numero = (t) => {
  const m = semAcento(t).match(/([\d.,]+)\s*(mm|milhoes|milhao|mi|mil|k)?\b/)
  if (!m) return null
  let v = Number(m[1].replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'))
  if (!Number.isFinite(v)) return null
  if (['mm', 'milhoes', 'milhao', 'mi'].includes(m[2])) v *= 1e6
  else if (['mil', 'k'].includes(m[2])) v *= 1e3
  return v
}

// /cálculo capitaldegiro;5MM;36meses;0 carência;1,5%;compare com BNDES finame materiais
// Aceita ponto e vírgula ou espaços. Campo que falta volta em `faltam`, sem inventar.
export function lerCalculo(texto) {
  const bruto = String(texto ?? '').replace(/^\s*\/?\s*(calculo|cálculo)\b/i, '').trim()
  const [antes, ...resto] = bruto.split(/\bcompare(?:\s+com)?\b/i)
  const comparar = resto.length ? lerModalidades(resto.join(' compare ')) : []
  const partes = antes.split(';').map((p) => p.trim()).filter(Boolean)
  const junto = partes.length > 1 ? partes.join(';') : antes
  const modalidades = lerModalidades(partes[0] ?? antes)
  const principal = modalidades[0] ?? null
  const valor = numero(junto.match(/(?:valor\s*)?([\d.,]+\s*(?:mm|milhoes|milhao|mi|mil|k)?)\b/i)?.[1] ?? '')
  const prazo = Number(semAcento(junto).match(/(\d+)\s*(?:meses|mes)\b/)?.[1]) || null
  const carenciaM = semAcento(junto).match(/(\d+)\s*(?:meses\s*)?(?:de\s*)?carencia|carencia\s*(?:de\s*)?(\d+)/)
  const carencia = carenciaM ? Number(carenciaM[1] ?? carenciaM[2]) : null
  const taxaM = junto.match(/([\d.,]+)\s*%/)
  const taxa = taxaM ? Number(taxaM[1].replace(',', '.')) : null
  const faltam = []
  if (!principal) faltam.push('modalidade')
  if (!(valor > 0)) faltam.push('valor')
  if (!prazo) faltam.push('prazo em meses')
  if (carencia === null) faltam.push('carência em meses')
  if (taxa === null && principal && !['bndes-finame', 'bndes-giro', 'bndes-tlp', 'bndes-tfb'].includes(principal)) faltam.push('taxa')
  if (resto.length && !comparar.length) faltam.push('modalidade da comparação')
  return { principal, comparar, valor, prazo, carencia, taxa, faltam, texto: bruto }
}

// Estado do tooltip do /cálculo: campos na ordem, feito/atual/próximo e texto fantasma.
export const CAMPOS_CALCULO = ['produto', 'valor', 'prazo', 'carência', 'taxa', 'compare (opcional)']
export function estadoTooltip(texto) {
  const t = String(texto ?? '')
  if (!/^\s*\/?\s*(calculo|cálculo)\b/i.test(t)) return null
  const c = lerCalculo(t)
  const feitos = [!!c.principal, c.valor > 0, !!c.prazo, c.carencia !== null, c.taxa !== null, c.comparar.length > 0]
  const atual = feitos.findIndex((f, i) => !f && i < 5)
  return {
    campos: CAMPOS_CALCULO.map((nome, i) => ({ nome, estado: feitos[i] ? 'feito' : i === atual ? 'atual' : 'próximo' })),
    fantasma: atual === -1 ? ';compare com todas' : ['capitaldegiro', ';5MM', ';36meses', ';0 carência', ';1,5%'][atual],
    sintaxe: '/cálculo capitaldegiro;5MM;36meses;0 carência;1,5%;compare com BNDES finame materiais',
    faltam: c.faltam,
  }
}

// Comando inteiro -> cartão para inserir. Nunca inventa: item sem bloco entra declarado.
export function lerComando(texto) {
  const bruto = String(texto ?? '').trim()
  const semBarra = bruto.replace(/^\//, '')
  if (/^(calculo|cálculo)\b/i.test(semBarra)) {
    const calculo = lerCalculo(bruto)
    return { tipo: 'calculo', titulo: 'Cálculo comparado', fonte: 'motores das calculadoras do Painel', calculo, comando: bruto }
  }
  if (/^calculadora\s*$/i.test(semBarra)) return { tipo: 'calculadoras', titulo: 'Calculadoras utilizáveis', fonte: 'catálogo de calculadoras do Painel', comando: bruto }
  if (/^iof\b/i.test(semBarra)) {
    const valor = numero(semBarra.replace(/^iof/i, '')), dias = Number(semAcento(semBarra).match(/(\d+)\s*dias?\b/)?.[1]) || null
    return { tipo: 'iof', titulo: 'IOF', fonte: 'Decreto 6.306/2007, art. 7º e art. 8º, IX (Finame)', valor, dias, comando: bruto }
  }
  const periodo = lerPeriodo(semBarra), frequencia = lerFrequencia(semBarra)
  const busca = semBarra.replace(/\d+\s*(meses|mes|anos|ano|dias|dia)\b/gi, '').replace(/\b(mensal|semanal|diario|diaria)\b/gi, '').trim()
  const item = buscarItens(busca, 1)[0] ?? null
  if (!item) return { tipo: 'nao-achou', titulo: 'Item não encontrado', fonte: '', comando: bruto, busca }
  return {
    tipo: item.estado === 'bloco vivo' ? 'bloco' : 'falta-bloco', item, titulo: item.nome, fonte: item.fonte,
    periodo, frequencia, comando: bruto,
  }
}
