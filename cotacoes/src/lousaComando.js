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
  const q = limpo(String(texto ?? '').replace(/^\//, '').slice(0, 120))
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

// Período e frequência fora da busca: "usdbrl 1 mês" procura "usdbrl" e devolve o sufixo para o comando escolhido.
const SUFIXO = /\b\d+\s*anos?\s*e\s*(?:meio|\d+\s*(?:meses|mes))\b|\b\d+(?:[.,]\d+)?\s*(?:meses|mes|anos|ano|dias|dia)\b|\b(?:mensal|semanal|diario|diaria|mes a mes|semana a semana|dia a dia)\b/g
export function separarPeriodo(texto) {
  const t = semAcento(texto)
  return { busca: t.replace(SUFIXO, ' ').replace(/\s+/g, ' ').trim(), sufixo: (t.match(SUFIXO) ?? []).join(' ') }
}
const PERIODOS = [[/(\d+)\s*(mes|meses)\b/, (n) => ({ meses: n, rotulo: `${n} ${n === 1 ? 'mês' : 'meses'}` })],
  [/(\d+)\s*(ano|anos)\b/, (n) => ({ meses: n * 12, rotulo: `${n} ${n === 1 ? 'ano' : 'anos'}` })],
  [/(\d+)\s*(dia|dias)\b/, (n) => ({ dias: n, rotulo: `${n} ${n === 1 ? 'dia' : 'dias'}` })]]
export function lerPeriodo(texto) {
  const t = semAcento(texto)
  // "1 ano e 6 meses" é um período só; "1,5 anos" vira 18 meses. Zero ou fração de mês não é período.
  const junto = t.match(/\b\d+\s*anos?\s*e\s*(?:meio|\d+\s*(?:meses|mes))\b/)
  if (junto) return { meses: mesesPt(junto[0]), rotulo: junto[0].replace(/\s+/g, ' ').replace(/\bmes\b/, 'mês') }
  const fracao = t.match(/\b(\d+[.,]\d+)\s*(anos?|meses|mes|dias?)\b/)
  if (fracao) {
    const meses = fracao[2].startsWith('ano') ? Number(fracao[1].replace(',', '.')) * 12 : 0
    return meses > 0 && Number.isInteger(meses) ? { meses, rotulo: `${meses} meses` } : null
  }
  for (const [re, faz] of PERIODOS) { const m = t.match(re); if (m) return Number(m[1]) > 0 ? faz(Number(m[1])) : null }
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
// O apelido mais longo ganha e sai do texto: "bndes giro" não vira também "giro", "finame tlp" não vira "finame".
const APELIDOS = MODALIDADES_COMANDO.flatMap((m) => m.apelidos.map((a) => [limpo(a), m.id])).sort((a, b) => b[0].length - a[0].length)
export function separarModalidades(texto) {
  let t = ` ${limpo(texto)} `
  const achadas = []
  for (const [apelido, id] of APELIDOS) {
    for (let p = t.indexOf(` ${apelido} `); p >= 0; p = t.indexOf(` ${apelido} `)) {
      achadas.push([p, id])
      t = `${t.slice(0, p + 1)}${'_'.repeat(apelido.length)}${t.slice(p + 1 + apelido.length)}`
    }
  }
  return { ids: [...new Set(achadas.sort((a, b) => a[0] - b[0]).map(([, id]) => id))], sobra: t.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() }
}
export function lerModalidades(texto) {
  if (/\b(todas|todos)\b/.test(limpo(texto))) return MODALIDADES_COMANDO.map((m) => m.id)
  return separarModalidades(texto).ids
}

// Número em português: 5.000.000 · 5.000.000,00 · 5,5 · 1.5 (ponto decimal) · 5MM · 1 milhão · 5 bilhões.
// Só aceita o texto inteiro: sobra, sinal, separador fora do lugar ou unidade desconhecida devolvem null.
const UNIDADES = { trilhoes: 1e12, trilhao: 1e12, tri: 1e12, bilhoes: 1e9, bilhao: 1e9, bi: 1e9, milhoes: 1e6, milhao: 1e6, mm: 1e6, mi: 1e6, mil: 1e3, k: 1e3 }
export function numeroPt(texto) {
  const t = semAcento(texto).replace(/r\$/g, ' ').replace(/\b(de\s+)?(reais|real)\b/g, ' ').replace(/\s+/g, ' ').trim()
  const m = t.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s?([a-z]+)?$/) ?? t.match(/^(\d+)\.(\d{1,2})\s?([a-z]+)?$/)
  if (!m || (m[3] && !Object.hasOwn(UNIDADES, m[3]))) return null
  // “0.500MM” e “1.250MM” são ambíguos: ponto de milhar ou decimal? Quem decide é a pergunta.
  if (m[1].includes('.') && (m[1].startsWith('0') || UNIDADES[m[3]] >= 1e6)) return null
  const v = Number(`${m[1].replace(/\./g, '')}.${m[2] ?? 0}`) * (m[3] ? UNIDADES[m[3]] : 1)
  return Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null
}

// Texto inteiro -> meses. "1 ano e 6 meses" = 18; "2 anos e meio" = 30. Dias, faixa ou sobra devolvem null.
export function mesesPt(texto) {
  const t = semAcento(texto).replace(/\s+/g, ' ').trim()
  let m = t.match(/^(\d+)\s?(?:mes|meses)?$/)
  if (m) return Number(m[1])
  m = t.match(/^(\d+)\s?anos?(?:\s?e\s?(?:(meio)|(\d+)\s?(?:mes|meses)))?$/)
  return m ? Number(m[1]) * 12 + (m[2] ? 6 : Number(m[3] ?? 0)) : null
}

// /cálculo capitaldegiro;5MM;36meses;0 carência;1,5% ao mês;compare com BNDES finame materiais
// Cada campo separado por ponto e vírgula é lido com a sua unidade. Sem ponto e vírgula,
// os rótulos (carência, %, meses) separam os campos. Ambíguo vira pergunta em `faltam`,
// nunca número chutado: sinal negativo, taxa ao ano, CDI + x% e unidade desconhecida param aqui.
const INDEXADOR = /\b(cdi|di|selic|ipca|igp-?m|igpm|inpc|tlp|tjlp|sofr|libor|euribor|tr|tac)\b/
const TEM_PRAZO = /(^|[^a-z])(dias?|mes|meses|anos?|prazo)\b/
export const taxaAnual = (id) => /^(4131|finimp|bndes)/.test(id ?? '')
const emPt = (v, casas = 6) => v.toLocaleString('pt-BR', { maximumFractionDigits: casas })
// Unidade diferente da que a conta usa: pergunta. A equivalência só vale para taxa efetiva; a de FINIMP e 4131 é
// simples ou tem base própria, então ali só pergunta.
export function avisoUnidade(v, unidade, id) {
  const porAno = taxaAnual(id)
  if (unidade === (porAno ? 'ano' : 'mês')) return ''
  if (id === 'giro-pre' && unidade === 'ano') return `confirmar taxa: veio ${emPt(v)}% ao ano. É uma taxa efetiva anual?`
  const igual = porAno ? '' : `; se for efetiva, equivale a ${emPt(((1 + v / 100) ** (1 / 12) - 1) * 100, 4)}% ao mês`
  return `confirmar taxa: veio ${emPt(v)}% ao ${unidade} e aqui ela é ao ${porAno ? 'ano' : 'mês'}${igual}`
}
export function lerCalculo(texto) {
  const bruto = String(texto ?? '').normalize('NFC').replace(/^\s*\/?\s*(calculo|cálculo)(?=\s|$|;)/i, '').trim()
  // Mesmo comprimento do original, para cortar no lugar certo; sinal de menos tipográfico vira hífen.
  const plano = semAcento(bruto.normalize('NFC')).replace(/[−–—]/g, '-').replace(/\s/g, ' ')
  const corte = plano.search(/\bcompar(?:e|ar|ando)\b/)
  const antes = corte >= 0 ? plano.slice(0, corte) : plano
  const depois = corte >= 0 ? plano.slice(corte) : ''
  const comparar = corte >= 0 ? lerModalidades(depois) : []
  const faltam = [], lido = {}, vistos = new Set()
  const confirmar = (msg) => { if (!faltam.includes(msg)) faltam.push(msg) }
  // Cada campo entra uma vez. Repetido, ninguém escolhe por ele: fica vazio e vira pergunta.
  const guardar = (nome, v) => {
    if (vistos.has(nome)) { lido[nome] = null; confirmar(`confirmar ${nome}: veio mais de uma vez`); return }
    vistos.add(nome); lido[nome] = v
  }
  const lerMeses = (campo, nome, original) => {
    if (/dias?\b/.test(campo)) {
      guardar(nome, null)
      confirmar(`confirmar ${nome}: o período veio em dias. Informe em meses inteiros`)
      return
    }
    const v = mesesPt(campo)
    if (v === null || (nome === 'prazo' && !(v > 0))) { guardar(nome, null); confirmar(`confirmar ${nome} em meses (não entendi “${original.trim()}”)`); return }
    guardar(nome, v)
  }
  const lerTaxa = (campo) => {
    const t = campo.replace(/^\s*taxa\s*(de)?\s*/, '').trim()
    const m = t.match(/^(\d+(?:[.,]\d+)?)\s*%?\s*(a\.?\s?m\.?|ao mes|por mes|mensal|a\.?\s?a\.?|ao ano|no ano|por ano|anual)?$/)
    const v = m ? Number(m[1].replace(',', '.')) : null
    if (!(v > 0)) {
      guardar('taxa', null)
      if (lido.modalidade === 'giro-pre' && /\b(cdi|sofr)\b/.test(t)) {
        confirmar(`confirmar taxa: ${t.match(/\b(cdi|sofr)\b/)[0].toUpperCase()} é um indexador. Este cartão usa taxa fixa ao mês`)
      } else if (lido.modalidade === 'giro-pre' && /\b(ao dia|por dia|diaria)\b/.test(t)) {
        confirmar('confirmar taxa: a taxa ao dia não serve aqui. Informe a taxa ao mês')
      } else confirmar(INDEXADOR.test(t) ? `confirmar taxa: “${campo.trim()}” tem indexador ou custo junto; informe só a taxa fixa` : `confirmar taxa (não entendi “${campo.trim()}”)`)
      return
    }
    guardar('taxa', { v, unidade: !m[2] ? null : /^(a\.?\s?m|ao mes|por mes|mensal)/.test(m[2]) ? 'mês' : 'ano' })
  }
  const lerValor = (campo) => {
    const v = numeroPt(campo)
    if (!(v > 0)) { guardar('valor', null); confirmar(`confirmar valor (não entendi “${campo.trim()}”; use mil, MM, milhões ou bilhões)`); return }
    if (v < 1000) { guardar('valor', null); confirmar(`confirmar valor (“${campo.trim()}” seria R$ ${v.toLocaleString('pt-BR')}; use mil, MM, milhões ou bilhões)`); return }
    guardar('valor', v)
  }
  // Tira o nome da modalidade sem perder vírgula, ponto e % do resto do campo.
  const tirarModalidade = (campo) => {
    const { ids } = separarModalidades(campo)
    if (!ids.length) return campo
    if (!vistos.has('modalidade')) { vistos.add('modalidade'); lido.modalidade = ids[0] }
    if (ids.length > 1 || lido.modalidade !== ids[0]) confirmar('confirmar modalidade: para pôr outra ao lado, escreva “compare com”')
    let resto = campo
    for (const [a] of APELIDOS) resto = resto.replace(new RegExp(`(^|[^a-z0-9])${a.replace(/ /g, '[^a-z0-9]+')}(?![a-z0-9])`, 'g'), '$1 ')
    return resto.trim()
  }
  const lerCampo = (campoOriginal) => {
    const inteiro = campoOriginal.trim()
    if (!inteiro) return
    if (/(^|[^a-z0-9])-\s*\d/.test(inteiro)) {
      // O campo do sinal fica vazio, para a pendência travar o resultado e sumir quando for corrigido.
      const nome = /\bcarencia\b/.test(inteiro) ? 'carência' : /%|\btaxa\b/.test(inteiro) ? 'taxa' : TEM_PRAZO.test(inteiro) ? 'prazo' : 'valor'
      guardar(nome, null); confirmar(`confirmar ${nome}: sinal negativo em “${inteiro}”`); return
    }
    // Depois da modalidade, 4131 sozinho num campo é valor repetido ou engano: quem decide é a pergunta.
    const t = tirarModalidade(inteiro)
    if (!t) return
    if (/\bcarencia\b/.test(t)) {
      if (/^sem carencia$/.test(t)) { guardar('carência', 0); return }
      lerMeses(t.replace(/\b(de\s+)?carencia(\s+de)?\b/, ' '), 'carência', inteiro); return
    }
    if (t.includes('%') || /^taxa\b/.test(t) || INDEXADOR.test(t)) { lerTaxa(t); return }
    if (/^\d+\s*x$/.test(t)) { guardar('prazo', null); confirmar(`confirmar prazo: “${inteiro}” são ${parseInt(t, 10)} parcelas mensais?`); return }
    if (TEM_PRAZO.test(t)) { lerMeses(t.replace(/^prazo\s*(de)?\s*/, ''), 'prazo', inteiro); return }
    lerValor(t.replace(/^(valor|principal)\s*(de)?\s*/, ''))
  }

  if (antes.includes(';')) for (const campo of antes.split(';')) lerCampo(campo)
  else {
    // Sem ponto e vírgula: recorta o que tem rótulo; o que sobrar tem de ser só o valor, senão vira pergunta.
    const T = String.raw`\d+(?:[.,]\d+)?\s*(?:anos?(?:\s*e\s*(?:meio|\d+\s*mes(?:es)?))?|mes(?:es)?|dias?)`
    let resto = ` ${tirarModalidade(antes)} `
    const recortar = (re) => { const m = resto.match(re); if (m) { resto = resto.replace(m[0], ' | '); lerCampo(m[0]) } return !!m }
    if (/(^|[^a-z0-9])-\s*\d/.test(resto)) confirmar('confirmar sinal negativo no comando')
    const lados = new RegExp(`${T}\\s*carencia\\s*(?:${T}|\\d+(?![\\d.,]*\\s*%))`)
    const jaLeu = !/\bde\s+carencia\b/.test(resto) && recortar(new RegExp(`\\bcarencia\\s+de\\s+(?:${T}|\\d+(?![\\d.,]*\\s*%))`))
    if (jaLeu) { /* "carência de 6 meses": o número é o que vem depois */ }
    else if (lados.test(resto)) {
      resto = resto.replace(lados, ' | '); vistos.add('carência'); vistos.add('prazo')
      confirmar('confirmar prazo e carência: separe por ponto e vírgula')
    } else {
      recortar(/\bsem carencia\b/) || recortar(new RegExp(`(?:${T}|\\d+)\\s*(?:de\\s*)?carencia\\b`)) || recortar(new RegExp(`\\bcarencia\\s*(?:de\\s*)?(?:${T}|\\d+(?![\\d.,]*\\s*%))`))
    }
    recortar(/\b(?:cdi|sofr)\s*\+\s*[\d.,]+\s*%[^\d|]*/) || recortar(/[\d.,]+\s*%[^\d|]*/)
    recortar(new RegExp(`(?:prazo\\s*(?:de\\s*)?)?${T}\\b`))
    const sobra = resto.split('|').map((x) => x.trim()).filter((x) => x && !/^(de|com|e|em|no|na|por|valor|prazo|taxa)$/.test(x))
    if (sobra.length) lerCampo(sobra.join(' '))
  }

  const principal = lido.modalidade ?? null
  let taxa = lido.taxa?.v ?? null
  const porAno = taxaAnual(principal)
  // Sem unidade, pergunta antes de calcular (decisão de Fernando, 30/12/2026): 12% ao mês e 12% ao ano são contas muito diferentes.
  const taxaSemUnidade = lido.taxa && !lido.taxa.unidade ? lido.taxa.v : null
  if (taxaSemUnidade !== null) { confirmar(`taxa: ${emPt(taxaSemUnidade)}% é ao mês ou ao ano?`); taxa = null }
  const efetivaAnual = principal === 'giro-pre' && lido.taxa?.unidade === 'ano' ? lido.taxa.v : null
  const aviso = lido.taxa?.unidade && principal ? avisoUnidade(lido.taxa.v, lido.taxa.unidade, principal) : ''
  if (aviso) { confirmar(aviso); taxa = null }
  const valor = lido.valor ?? null, prazo = lido.prazo ?? null, carencia = lido['carência'] ?? null
  if (!principal) faltam.unshift('modalidade')
  if (valor === null && !faltam.some((f) => f.includes('valor'))) faltam.push('valor')
  if (prazo === null && !faltam.some((f) => f.includes('prazo'))) faltam.push('prazo em meses')
  if (carencia === null && !faltam.some((f) => f.includes('carência'))) faltam.push('carência em meses')
  if (taxa === null && principal && !principal.startsWith('bndes') && !faltam.some((f) => f.includes('taxa'))) faltam.push(`taxa ao ${porAno ? 'ano' : 'mês'}`)
  if (corte >= 0) {
    const sobra = separarModalidades(depois.replace(/\bcompar(?:e|ar|ando)\b/, ' ')).sobra.replace(/\b(com|e|ou|a|o|as|os|todas|todos|modalidades|elegiveis)\b/g, ' ').replace(/\s+/g, ' ').trim()
    if (sobra) confirmar(`confirmar modalidade da comparação (não entendi “${sobra}”)`)
    else if (!comparar.length) faltam.push('modalidade da comparação')
  }
  return { principal, comparar, valor, prazo, carencia, taxa, taxaSemUnidade, efetivaAnual, faltam, texto: bruto }
}

// Estado do tooltip do /cálculo: campos na ordem, feito/atual/próximo e texto fantasma.
export const CAMPOS_CALCULO = ['produto', 'valor', 'prazo', 'carência', 'taxa', 'compare (opcional)']
export function estadoTooltip(texto) {
  const t = String(texto ?? '').normalize('NFC')
  if (!/^\s*\/?\s*(calculo|cálculo)\b/i.test(t)) return null
  const c = lerCalculo(t)
  const feitos = [!!c.principal, c.valor > 0, !!c.prazo, c.carencia !== null, c.taxa !== null, c.comparar.length > 0]
  const atual = feitos.findIndex((f, i) => !f && i < 5)
  return {
    campos: CAMPOS_CALCULO.map((nome, i) => ({ nome, estado: feitos[i] ? 'feito' : i === atual ? 'atual' : 'próximo' })),
    fantasma: atual === -1 ? ';compare com todas' : ['capitaldegiro', ';5MM', ';36meses', ';0 carência', taxaAnual(c.principal) ? ';6% ao ano' : ';1,5% ao mês'][atual],
    sintaxe: '/cálculo capitaldegiro;5MM;36meses;0 carência;1,5% ao mês;compare com BNDES finame materiais',
    faltam: c.faltam,
  }
}

// /iof 5MM 6 meses: mês conta 30 dias e ano 365, com teto de 365, e o cartão escreve essa premissa.
// Sinal, fração, dois prazos ou valor não entendido deixam o campo vazio e viram pergunta.
const PRAZO_IOF = /-?\s*\d[\d.,]*\s*(?:dias?|anos?(?:\s*e\s*(?:meio|\d+\s*mes(?:es)?))?|mes(?:es)?)\b/g
export function lerIof(texto) {
  const t = ` ${semAcento(texto).replace(/[−–—]/g, '-').replace(/;/g, ' ')} `
  const prazos = (t.match(PRAZO_IOF) ?? []).map((x) => x.trim()), faltam = []
  let dias = null, premissa = ''
  if (prazos.length > 1) faltam.push(`um prazo só (vieram “${prazos.join('” e “')}”)`)
  else if (prazos.length) {
    const emDias = prazos[0].match(/^(\d+)\s*dias?$/), meses = mesesPt(prazos[0])
    if (emDias && Number(emDias[1]) > 0) dias = Math.min(365, Number(emDias[1]))
    else if (meses > 0) { dias = Math.min(365, Math.floor(meses / 12) * 365 + (meses % 12) * 30); premissa = `${prazos[0]} contados como ${dias} dias. Ajuste se souber os dias exatos.` }
    else faltam.push(`prazo em dias inteiros (não entendi “${prazos[0]}”)`)
  } else faltam.push('prazo em dias')
  const resto = t.replace(PRAZO_IOF, ' ').trim(), lido = resto ? numeroPt(resto) : null
  const valor = lido >= 1000 ? lido : null
  if (valor === null) faltam.unshift(resto ? `valor (não entendi “${resto}”)` : 'valor')
  return { valor, dias, premissa, faltam }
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
  // Mac pode mandar o acento separado da letra; espaço depois da barra é o mesmo comando.
  const bruto = String(texto ?? '').normalize('NFC').trim().replace(/^\/\s+/, '/')
  const semBarra = bruto.replace(/^\//, '')
  if (/^(calculo|cálculo)\b/i.test(semBarra)) {
    const calculo = lerCalculo(bruto)
    const meta = MODALIDADES_COMANDO.find((m) => m.id === calculo.principal)
    return { tipo: 'calculo', titulo: 'Cálculo comparado', fonte: 'motores das calculadoras do Painel', calculo, comando: bruto, origem: meta?.origem ?? '#calculadora/comparador-credito' }
  }
  if (/^calculadora\s*$/i.test(semBarra)) return { tipo: 'calculadoras', titulo: 'Calculadoras utilizáveis', fonte: 'catálogo de calculadoras do Painel', comando: bruto, origem: '#calculadoras' }
  if (/^iof\b/i.test(semBarra)) {
    const resto = semBarra.replace(/^iof/i, '')
    const { valor, dias, premissa, faltam } = lerIof(resto)
    return { tipo: 'iof', faltam, premissa, titulo: 'IOF', fonte: 'Decreto 6.306/2007, art. 7º e art. 8º, IX (Finame)', valor, dias, comando: bruto, origem: '#aprender' }
  }
  const periodo = lerPeriodo(semBarra), frequencia = lerFrequencia(semBarra)
  const { busca } = separarPeriodo(semBarra)
  const item = buscarItens(busca, 1)[0] ?? null
  if (!item) return { tipo: 'nao-achou', titulo: 'Item não encontrado', fonte: '', comando: bruto, busca, origem: '#resumo' }
  return {
    tipo: item.estado === 'bloco vivo' ? 'bloco' : 'falta-bloco', item, titulo: item.nome, fonte: item.fonte,
    periodo, frequencia, comando: bruto, origem: origemDoItem(item),
  }
}
