// Barra / da Lousa (item 56): busca no índice de itens, leitura do comando e das modalidades.
// Lógica pura, sem tela: a Lousa usa para montar a lista e o Painel usa para desenhar o cartão vivo.
import { LOUSA_INDICE, LOUSA_INDICE_META } from './lousaIndice.generated.js'

export { LOUSA_INDICE_META }
export const LIMITE_CARTOES = 12
export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const limpo = (t) => semAcento(t).replace(/[^a-z0-9]+/g, ' ').trim()

// Arquivo de outra pessoa pode trazer comando defeituoso: só texto curto e válido vira cartão.
// Surrogate solto quebra encodeURIComponent e apagava a Lousa inteira, mesmo recarregando.
export function comandoValido(v) {
  if (typeof v !== 'string') return false
  const t = v.trim()
  if (!t || t.length > 500 || !t.startsWith('/')) return false
  if ([...t].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) return false
  try { encodeURIComponent(t) } catch { return false }
  return true
}
export const tituloValido = (v, reserva = 'Cartão do Painel') =>
  typeof v === 'string' && v.trim() && v.length <= 160 && comandoValido(`/${v}`) ? v.trim() : reserva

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
  if (/\b(semanal|semana a semana)\b/.test(t)) return 'semanal'
  if (/\b(diario|diaria|dia a dia)\b/.test(t)) return 'diário'
  return null
}

// Modalidades da comparação: as do comparador (creditModalities) + BNDES em linhas distintas.
// CDC e CPR têm calculadora própria e parâmetros próprios: entram declaradas, sem cotação inventada.
// Comparação de investimento: backlog de Fernando em 29/12/2026 às 20h44, não construir agora.
export const MODALIDADES_COMANDO = [
  { id: 'giro-pre', nome: 'Capital de Giro prefixado', apelidos: ['capitaldegiro', 'capital de giro', 'giro', 'giro prefixado', 'giro pre'], origem: '#calculadora/giro' },
  { id: 'giro-cdi', nome: 'Capital de Giro pós-CDI', apelidos: ['giro cdi', 'giro pos', 'giro pós-cdi', 'capital de giro cdi'], origem: '#calculadora/giro' },
  { id: 'desconto', nome: 'Desconto de duplicata', apelidos: ['desconto', 'desconto de duplicata', 'desconto de recebiveis', 'antecipacao'], origem: '#calculadora/analise-desconto' },
  { id: 'conta-garantida', nome: 'Conta Garantida', apelidos: ['conta garantida', 'contagarantida', 'cg'], origem: '#calculadora/conta-garantida' },
  { id: 'bndes-finame', nome: 'BNDES Finame Materiais · TFB', apelidos: ['bndes finame materiais', 'finame materiais', 'finame', 'bndes finame'], origem: '#calculadora/finame-materiais' },
  { id: 'bndes-giro', nome: 'BNDES Giro', apelidos: ['bndes giro'], origem: '#bndes' },
  { id: 'bndes-tlp', nome: 'BNDES Finame · TLP', apelidos: ['bndes tlp', 'tlp', 'finame tlp'], origem: '#calculadora/finame-materiais' },
  { id: 'bndes-tfb', nome: 'BNDES TFB (linha do Finame Materiais)', apelidos: ['bndes tfb', 'tfb'], origem: '#calculadora/finame-materiais' },
  { id: '4131', nome: '4131 com NDF', apelidos: ['4131', 'emprestimo externo', 'ndf'], origem: '#calculadora/emprestimo-4131' },
  { id: 'finimp', nome: 'FINIMP', apelidos: ['finimp'], origem: '#calculadora/finimp' },
  { id: 'cdc', nome: 'CDC', apelidos: ['cdc'], propria: 'cdc', origem: '#calculadora/cdc' },
  { id: 'cpr', nome: 'CPR', apelidos: ['cpr'], propria: 'cpr', origem: '#calculadoras' },
  { id: 'outra', nome: 'Outra modalidade', apelidos: ['outra modalidade', 'outra'], origem: '#calculadora/comparador-credito' },
]
export function lerModalidades(texto) {
  const t = ` ${limpo(texto)} `
  if (/\b(todas|todos|todas as modalidades|todas elegiveis)\b/.test(t)) return MODALIDADES_COMANDO.map((m) => m.id)
  const achadas = []
  for (const m of [...MODALIDADES_COMANDO].sort((a, b) => Math.max(...b.apelidos.map((x) => limpo(x).length)) - Math.max(...a.apelidos.map((x) => limpo(x).length))))
    if (m.apelidos.some((a) => t.includes(` ${limpo(a)} `) || t.includes(` ${limpo(a)};`))) achadas.push(m.id)
  return [...new Set(achadas)]
}

// Número em português: 5.000.000 · 5,5 · 1.5 (ponto decimal) · 5MM · 1 milhão · 5 bilhões.
export function numeroPt(texto) {
  const m = semAcento(texto).match(/(\d+(?:[.,]\d+)*)\s*(trilhoes|trilhao|tri|bilhoes|bilhao|bi|milhoes|milhao|mm|mi|mil|k)?\b/)
  if (!m) return null
  let bruto = m[1]
  if (bruto.includes('.') && bruto.includes(',')) bruto = bruto.replace(/\./g, '').replace(',', '.')
  else if (bruto.includes(',')) bruto = bruto.replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(bruto)) bruto = bruto.replace(/\./g, '')
  let v = Number(bruto)
  if (!Number.isFinite(v)) return null
  const u = m[2]
  if (['trilhoes', 'trilhao', 'tri'].includes(u)) v *= 1e12
  else if (['bilhoes', 'bilhao', 'bi'].includes(u)) v *= 1e9
  else if (['milhoes', 'milhao', 'mm', 'mi'].includes(u)) v *= 1e6
  else if (['mil', 'k'].includes(u)) v *= 1e3
  return v
}

// /cálculo capitaldegiro;5MM;36meses;0 carência;1,5%;compare com BNDES finame materiais
// Cada campo separado por ponto e vírgula é lido com a sua unidade. Sem ponto e vírgula,
// os rótulos (carência, %, meses) separam os campos. Ambíguo vira pergunta em `faltam`,
// nunca número chutado: sinal negativo, taxa ao ano, CDI + x% e unidade desconhecida param aqui.
export function lerCalculo(texto) {
  const bruto = String(texto ?? '').replace(/^\s*\/?\s*(calculo|cálculo)\b/i, '').trim()
  const semAc = semAcento(bruto)
  const corte = semAc.search(/\bcompare(?:\s+com)?\b/)
  const antes = corte >= 0 ? bruto.slice(0, corte) : bruto
  const comparar = corte >= 0 ? lerModalidades(bruto.slice(corte)) : []
  const faltam = []
  let principal = null, valor = null, prazo = null, carencia = null, taxa = null
  let taxaPedida = false

  const confirmar = (msg) => { if (!faltam.includes(msg)) faltam.push(msg) }
  const inteiro = (campo, rotulo) => {
    const m = semAcento(campo).match(/(\d+)(?:[.,](\d+))?/)
    if (!m) return null
    if (m[2] && Number(m[2]) !== 0) { confirmar(`confirmar ${rotulo} inteiro (veio ${m[0]})`); return null }
    return Number(m[1])
  }
  const lerTaxa = (campo) => {
    const t = semAcento(campo)
    taxaPedida = true
    if (/\b(cdi|selic|ipca|igpm|tr)\b/.test(t)) { confirmar('confirmar taxa: indexador (CDI/Selic/IPCA) não é taxa fixa mensal; informe a taxa fixa ou use a modalidade pós-CDI'); return }
    if (/\b(ao ano|a\.a\.?|anual)\b/.test(t)) { confirmar('confirmar taxa: veio ao ano; informe a taxa ao mês'); return }
    const v = numeroPt(t.replace('%', ''))
    if (v === null || !(v > 0)) { confirmar('confirmar taxa ao mês'); return }
    taxa = v
  }
  const lerValor = (campo) => {
    const t = semAcento(campo).replace(/r\$/g, ' ').trim()
    const m = t.match(/^(\d+(?:[.,]\d+)*)\s*([a-z]+)?$/)
    if (!m) { confirmar(`confirmar valor (não entendi “${campo.trim()}”)`); return }
    const unidades = ['trilhoes', 'trilhao', 'tri', 'bilhoes', 'bilhao', 'bi', 'milhoes', 'milhao', 'mm', 'mi', 'mil', 'k', 'reais', 'real']
    if (m[2] && !unidades.includes(m[2])) { confirmar(`confirmar unidade do valor (“${m[2]}” não é conhecida; use mil, MM, milhões ou bilhões)`); return }
    const v = numeroPt(t)
    if (!(v > 0)) { confirmar('confirmar valor maior que zero'); return }
    valor = v
  }
  const classificar = (campoOriginal) => {
    let campo = campoOriginal.trim()
    if (!campo) return
    const t = semAcento(campo)
    if (/-\s*\d/.test(t)) { confirmar(`confirmar sinal negativo em “${campo}”`); return }
    // Modalidade pode vir junto do valor no mesmo campo (giro 5MM): tira o nome e segue com o resto.
    const mods = lerModalidades(campo)
    if (mods.length && principal === null && !/%|carencia|meses|anos/.test(t)) {
      principal = mods[0]
      const apelido = MODALIDADES_COMANDO.find((m) => m.id === principal).apelidos
        .map((a) => limpo(a)).sort((a, b) => b.length - a.length).find((a) => ` ${limpo(campo)} `.includes(` ${a} `))
      const resto = limpo(campo).replace(apelido ?? '', '').trim()
      if (!resto) return
      campo = resto
    } else if (mods.length && principal === null && campo.trim() === '4131') { principal = '4131'; return }
    const tc = semAcento(campo)
    if (/carencia/.test(tc)) { carencia = inteiro(tc, 'carência'); return }
    if (tc.includes('%') || /\b(cdi|selic|ipca)\s*\+/.test(tc)) { lerTaxa(campo); return }
    if (/(meses|mes)\b/.test(tc)) { prazo = inteiro(tc, 'prazo'); return }
    if (/(anos|ano)\b/.test(tc)) { const n = inteiro(tc, 'prazo'); prazo = n === null ? null : n * 12; return }
    if (/^(valor|principal)\b/.test(tc)) { lerValor(tc.replace(/^(valor|principal)\s*(de)?\s*/, '')); return }
    if (/^(prazo)\b/.test(tc)) { prazo = inteiro(tc, 'prazo'); return }
    if (/^(taxa)\b/.test(tc)) { lerTaxa(tc); return }
    lerValor(campo)
  }

  if (antes.includes(';')) {
    for (const campo of antes.split(';')) classificar(campo)
  } else {
    // Sem ponto e vírgula: recorta pelos rótulos, nesta ordem, e o que sobra é modalidade/valor.
    let resto = ` ${antes.trim()} `
    const recortar = (re, fn) => { const m = resto.match(re); if (m) { fn(m[0]); resto = resto.replace(m[0], ' ') } }
    if (/-\s*\d/.test(semAcento(resto))) confirmar('confirmar sinal negativo no comando')
    recortar(/\d+\s*(?:meses\s*)?(?:de\s*)?carência\b|carência\s*(?:de\s*)?\d+\s*(?:meses)?/i, (c) => { carencia = inteiro(c, 'carência') })
    recortar(/[\d.,]+\s*%\s*(?:ao ano|a\.a\.?|ao mês|a\.m\.?)?/i, lerTaxa)
    if (/\b(cdi|selic|ipca)\s*\+/i.test(resto)) { confirmar('confirmar taxa: indexador (CDI/Selic/IPCA) não é taxa fixa mensal'); resto = resto.replace(/\b(cdi|selic|ipca)\s*\+\s*[\d.,]+\s*%?/i, ' ') }
    recortar(/\d+(?:[.,]\d+)?\s*(?:meses|mês|mes)\b/i, (c) => { prazo = inteiro(c, 'prazo') })
    recortar(/\d+(?:[.,]\d+)?\s*(?:anos|ano)\b/i, (c) => { const n = inteiro(c, 'prazo'); prazo = n === null ? null : n * 12 })
    const mods = lerModalidades(resto)
    if (mods.length) {
      principal = mods[0]
      for (const a of MODALIDADES_COMANDO.find((m) => m.id === principal).apelidos)
        resto = resto.replace(new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ')
    }
    resto = resto.replace(/\b(valor|principal|prazo|taxa|de)\b/gi, ' ').trim()
    if (resto) lerValor(resto)
  }

  if (!principal) faltam.unshift('modalidade')
  if (!(valor > 0) && !faltam.some((f) => f.includes('valor'))) faltam.push('valor')
  if (!prazo && !faltam.some((f) => f.includes('prazo'))) faltam.push('prazo em meses')
  if (carencia === null && !faltam.some((f) => f.includes('carência'))) faltam.push('carência em meses')
  const bndes = principal && principal.startsWith('bndes')
  if (taxa === null && principal && !bndes && !taxaPedida) faltam.push('taxa ao mês')
  if (corte >= 0 && !comparar.length) faltam.push('modalidade da comparação')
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

const ORIGEM_TELA = {
  Mercado: '#resumo', Juros: '#juros', Cenários: '#cenarios', BNDES: '#bndes', Bancos: '#bancos',
  Setores: '#setores', Notícias: '#noticias', Calculadoras: '#calculadoras', Aprender: '#aprender', Dados: '#setores/veiculos-pesados',
}
export const origemDoItem = (item) => {
  if (!item) return '#resumo'
  const rota = item.id.startsWith('rota-') ? item.id.slice(5).replace(/-/g, '/') : null
  if (rota && /^(calculadora|cenarios|setores|bancos|juros|resumo|bndes|noticias|aprender|feriados|config|ma)/.test(rota)) return `#${rota}`
  return ORIGEM_TELA[item.tela] ?? ORIGEM_TELA[item.grupo] ?? '#resumo'
}

// Comando inteiro -> cartão para inserir. Nunca inventa: item sem bloco entra declarado.
export function lerComando(texto) {
  const bruto = String(texto ?? '').trim()
  const semBarra = bruto.replace(/^\//, '')
  if (/^(calculo|cálculo)\b/i.test(semBarra)) {
    const calculo = lerCalculo(bruto)
    const meta = MODALIDADES_COMANDO.find((m) => m.id === calculo.principal)
    return { tipo: 'calculo', titulo: 'Cálculo comparado', fonte: 'motores das calculadoras do Painel', calculo, comando: bruto, origem: meta?.origem ?? '#calculadora/comparador-credito' }
  }
  if (/^calculadora\s*$/i.test(semBarra)) return { tipo: 'calculadoras', titulo: 'Calculadoras utilizáveis', fonte: 'catálogo de calculadoras do Painel', comando: bruto, origem: '#calculadoras' }
  if (/^iof\b/i.test(semBarra)) {
    const resto = semBarra.replace(/^iof/i, '')
    const dias = Number(semAcento(resto).match(/(\d+)\s*dias?\b/)?.[1]) || null
    const valor = numeroPt(semAcento(resto).replace(/\d+\s*dias?\b/, ''))
    return { tipo: 'iof', titulo: 'IOF', fonte: 'Decreto 6.306/2007, art. 7º e art. 8º, IX (Finame)', valor, dias, comando: bruto, origem: '#aprender' }
  }
  const periodo = lerPeriodo(semBarra), frequencia = lerFrequencia(semBarra)
  const busca = semAcento(semBarra)
    .replace(/\d+\s*(meses|mes|anos|ano|dias|dia)\b/g, '')
    .replace(/\b(mensal|semanal|diario|diaria)\b/g, '').trim()
  const item = buscarItens(busca, 1)[0] ?? null
  if (!item) return { tipo: 'nao-achou', titulo: 'Item não encontrado', fonte: '', comando: bruto, busca, origem: '#resumo' }
  return {
    tipo: item.estado === 'bloco vivo' ? 'bloco' : 'falta-bloco', item, titulo: item.nome, fonte: item.fonte,
    periodo, frequencia, comando: bruto, origem: origemDoItem(item),
  }
}
