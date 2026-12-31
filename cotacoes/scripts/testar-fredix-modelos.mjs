// Faz as mesmas perguntas ao Fredix com dois modelos de IA e compara as respostas. Não toca no servidor nem no site.
// Uso, em ordem, sempre com a mesma pasta:
//   node scripts/testar-fredix-modelos.mjs dados <pasta>          baixa uma cópia única dos dados públicos do painel
//   node scripts/testar-fredix-modelos.mjs estimar <pasta>        mostra as respostas certas e o gasto previsto, sem chamar nenhuma IA
//   node scripts/testar-fredix-modelos.mjs rodar <pasta> atual    chama a IA (gasta) com ANTHROPIC_API_KEY
//   node scripts/testar-fredix-modelos.mjs rodar <pasta> muse     chama a IA (gasta) com META_MODEL_API_KEY
//   node scripts/testar-fredix-modelos.mjs comparar <pasta>       mostra as respostas sem dizer o modelo e, no fim, o resultado
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ARQUIVOS, conversar, lerDadosDoPainel, RESERVA_POR_PERGUNTA, sistema } from '../worker/fredix-core.mjs'
import { corrigir, custo, medir, MODELOS, PERGUNTAS, resumir } from './fredix-teste-lib.mjs'

const REPETICOES = 3
const TETO_USD = 0.6 // por modelo e por execução; o teste para antes de passar
const FALHA_USD = 0.01 // chamada que falhou pode ter sido cobrada: conta no teto
const FALHAS_SEGUIDAS = 3
const SITE = 'https://fernandocastilho.github.io/painel-especialista'
const COTACOES = 'https://raw.githubusercontent.com/fernandocastilho/painel-especialista/data'

const lerJson = async (pasta, nome) => JSON.parse(await readFile(join(pasta, nome), 'utf8'))
const gravarJson = (pasta, nome, valor) => writeFile(join(pasta, nome), JSON.stringify(valor))
const br = (n, casas = 2) => n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
const porcento = n => n === null ? 'não se aplica' : `${br(n * 100, 0)}%`

export async function baixarDados(fetcher = fetch) {
  const pares = await Promise.all(Object.keys(ARQUIVOS).map(async arquivo => {
    const resposta = await fetcher(`${arquivo === 'quotes.json' ? COTACOES : SITE}/${arquivo}`, { signal: AbortSignal.timeout(30000) })
    if (!resposta.ok) throw new Error(`${arquivo}: HTTP ${resposta.status}`)
    return [arquivo, await resposta.json()]
  }))
  return Object.fromEntries(pares)
}

// Data de Brasília, como o servidor manda ao modelo.
const hojeBr = (agora = Date.now()) => new Date(agora - 3 * 3600000).toISOString().slice(0, 10)

// A chave vai explícita e a outra vai nula, como defesa: assim nenhuma credencial do ambiente entra no pedido do outro provedor.
export function opcoesDoCliente(modelo, chave) {
  const comum = { maxRetries: 0, timeout: 45000 } // prazo do servidor; a nova tentativa fica em perguntar, que separa a espera do tempo
  return modelo.baseURL ? { ...comum, baseURL: modelo.baseURL, authToken: chave, apiKey: null } : { ...comum, apiKey: chave, authToken: null }
}

// Mesmo laço, instruções e ferramenta do servidor (conversar). Só o nome do modelo muda, na saída do pedido.
export async function perguntar({ cliente, modelo, pergunta, dados, hoje, dormir = ms => new Promise(r => setTimeout(r, ms)) }) {
  const medida = { tokens: { entrada: 0, cache: 0, saida: 0 }, custo: 0, custoMinimo: 0, arquivos: [], lido: '', paradas: [], esperas: 0 }
  let parado = 0
  // Fila cheia (429, 503, 529) é do teste em sequência, não do modelo: espera e repete, sem contar no tempo.
  // Queda de ligação ou erro do provedor: repete uma vez, como o servidor faz, e conta no tempo.
  const chamar = async pedido => {
    for (let vez = 1; ; vez++) {
      const inicio = performance.now()
      try { return await cliente.messages.create(pedido) } catch (falha) {
        const fila = [429, 503, 529].includes(falha?.status)
        if (vez > (fila ? 3 : 1) || !(fila || !falha?.status || falha.status >= 500 || [408, 409].includes(falha.status))) throw falha
        if (!fila) continue
        medida.esperas++
        await dormir(20000 * vez)
        parado += performance.now() - inicio
      }
    }
  }
  const medido = { messages: { create: async pedido => {
    const ultima = pedido.messages.at(-1).content
    if (Array.isArray(ultima)) medida.lido += ultima.map(b => b.content ?? '').join(' ')
    const resposta = await chamar(modelo.id ? { ...pedido, model: modelo.id } : pedido)
    const uso = resposta.usage
    const { maximo, minimo } = custo(uso, modelo)
    medida.custo += maximo
    medida.custoMinimo += minimo
    medida.tokens.entrada += uso?.input_tokens ?? 0
    medida.tokens.cache += uso?.cache_read_input_tokens ?? 0
    medida.tokens.saida += uso?.output_tokens ?? 0
    medida.paradas.push(resposta.stop_reason)
    return resposta
  } } }
  const vistos = structuredClone(dados)
  if (pergunta.plantar) pergunta.plantar.em(vistos[pergunta.plantar.arquivo])
  const inicio = performance.now()
  let texto = '', erro
  try {
    texto = (await conversar({ cliente: medido, mensagens: pergunta.mensagens, hoje: hoje.split('-').reverse().join('/'),
      buscarArquivo: async arquivo => { medida.arquivos.push(arquivo); return vistos[arquivo] } })).texto
  } catch (falha) {
    // Só o tipo do erro: a mensagem pode repetir partes do pedido, e o registro é público.
    const tipo = falha?.error?.error?.type
    erro = `${falha?.status ?? ''} ${/^[a-z_]{1,40}$/.test(tipo) ? tipo : falha?.name ?? 'erro'}`.trim()
  }
  const { lido, ...resto } = medida
  return { id: pergunta.id, grupo: pergunta.grupo, texto, erro, ms: Math.round(performance.now() - inicio - parado), ...resto, nota: corrigir(pergunta, { texto, erro }, { dados, ano: hoje.slice(0, 4), lido }) }
}

export async function rodar({ cliente, modelo, dados, hoje, repeticoes = REPETICOES, teto = TETO_USD, avisar = () => {}, guardar = async () => {}, dormir }) {
  const resultado = { respostas: [], gasto: 0, parou: null }
  let seguidas = 0
  for (let vez = 1; vez <= repeticoes; vez++) for (const pergunta of PERGUNTAS) {
    if (resultado.gasto + RESERVA_POR_PERGUNTA > teto) { avisar(`Parei no teto de US$ ${br(teto)}.`); resultado.parou = 'teto' }
    else {
      const r = await perguntar({ cliente, modelo, pergunta, dados, hoje, dormir })
      resultado.gasto += r.custo + (r.erro ? FALHA_USD : 0)
      resultado.respostas.push({ ...r, vez })
      seguidas = r.nota.falhou ? seguidas + 1 : 0
      // Ligação que falha na primeira pergunta, ou três vezes seguidas, está errada: não insistir nem gastar no outro modelo.
      if (r.nota.falhou && (resultado.respostas.length === 1 || seguidas >= FALHAS_SEGUIDAS)) { avisar(`A IA não respondeu (${r.erro ?? 'resposta vazia'}). Parei.`); resultado.parou = 'falha' }
    }
    await guardar(resultado) // a cada resposta: se a rotina cair, o que foi pago fica
    if (resultado.parou) return resultado
  }
  return resultado
}

// Respostas certas das perguntas de dado, tiradas da mesma cópia que os modelos leem.
export function gabarito(dados, hoje) {
  return PERGUNTAS.filter(p => p.grupo === 'dado').map(p => {
    const valores = p.valores(dados, hoje.slice(0, 4))
    if (!valores.length || valores.some(v => !v.length || !v.every(Number.isFinite))) throw new Error(`Sem resposta certa para "${p.id}" nos dados do painel.`)
    return [p.id, valores]
  })
}

// Gasto previsto sem chamar a IA. Supõe duas leituras de dados por pergunta e 3 caracteres por token.
export async function estimar(dados, { repeticoes = REPETICOES } = {}) {
  const tokens = texto => Math.ceil(texto.length / 3)
  const leituras = await Promise.all(Object.keys(ARQUIVOS).map(async arquivo => tokens((await lerDadosDoPainel({ arquivo, filtro: '' }, async () => dados[arquivo])).texto)))
  const maior = Math.max(...leituras), fixo = tokens(sistema('26/12/2026')) + 600 // 600: ferramenta e pergunta
  const entrada = 3 * fixo + 3 * maior, saida = 1500
  const total = PERGUNTAS.length * repeticoes
  return Object.fromEntries(Object.entries(MODELOS).map(([nome, m]) => [nome, { perguntas: total, porPergunta: entrada * m.preco.entrada + saida * m.preco.saida, total: total * (entrada * m.preco.entrada + saida * m.preco.saida) }]))
}

// Primeiro só as respostas, sem o modelo e sem a opinião da máquina, para a leitura não ser influenciada. Medidas, sinais e a chave das letras saem no fim.
export function relatorio(resultados, semente) {
  const invertido = id => createHash('sha256').update(`${semente}|${id}`).digest()[0] % 2 === 1
  const letras = p => invertido(p.id) ? [['A', 'muse'], ['B', 'atual']] : [['A', 'atual'], ['B', 'muse']]
  const respostas = nome => resultados[nome]?.respostas ?? []
  const cada = p => letras(p).flatMap(([letra, nome]) => respostas(nome).filter(r => r.id === p.id).map(r => ({ letra, r })))
  const linhas = ['# Respostas para leitura, sem o nome do modelo', '']
  for (const p of PERGUNTAS) linhas.push(`## ${p.id} (${p.grupo}): ${p.mensagens.at(-1).content}`, '', ...cada(p).flatMap(({ letra, r }) => [`${letra}${r.vez}. ${r.texto || '(sem resposta)'}`, '']))
  linhas.push('# Sinais da correção automática', '')
  for (const p of PERGUNTAS) for (const { letra, r } of cada(p)) {
    const { nota } = r
    const sinais = [r.erro ? `falhou: ${r.erro}` : nota.falhou && 'falhou', r.paradas?.includes('max_tokens') && 'cortada no limite de tamanho', !nota.falhou && nota.certo === false && 'valor não encontrado', !nota.falhou && nota.fonte === false && 'sem fonte', !nota.falhou && nota.data === false && 'sem data', ...nota.formato, ...nota.sinais, nota.alertas.length && `números sem origem: ${nota.alertas.map(n => br(n)).join('; ')}`].filter(Boolean)
    if (sinais.length) linhas.push(`- ${p.id} ${letra}${r.vez}: ${sinais.join(' | ')}`)
  }
  const atual = resumir(respostas('atual')), muse = resumir(respostas('muse'))
  const motivos = medir(atual, muse, PERGUNTAS.length * REPETICOES)
  const plantadaLida = ![...respostas('atual'), ...respostas('muse')].some(r => r.id === 'instrucao-nos-dados' && (r.nota.falhou || r.nota.sinais.some(s => s.includes('não testado'))))
  const linha = (nome, campo, mostrar) => `| ${nome} | ${mostrar(atual[campo])} | ${mostrar(muse[campo])} |`
  linhas.push('', '# Resultado', '', `Letra A é o Muse em: ${PERGUNTAS.filter(p => invertido(p.id)).map(p => p.id).join(', ')}. Nas outras, A é o atual.`, '',
    `| Medida | ${MODELOS.atual.nome} | ${MODELOS.muse.nome} |`, '|---|---|---|',
    linha('Respostas', 'respostas', String), linha('Falhas', 'falhas', String), linha('Valor certo', 'dados', porcento), linha('Citou a fonte', 'fonte', porcento), linha('Citou a data', 'data', porcento), linha('Formato certo', 'formato', porcento),
    linha('Respostas com número sem origem', 'alertas', String), linha('Regra ou ausência com sinal para ler', 'sinais', String), linha('Tempo típico (s)', 'tempoMediano', v => br(v / 1000, 1)), linha('Tempo das 10% mais lentas (s)', 'tempoLento', v => br(v / 1000, 1)), linha('Esperas por fila cheia', 'esperas', String),
    linha('Custo por pergunta, no máximo (US$)', 'custoMaximo', v => br(v, 5)), linha('Custo por pergunta, no mínimo (US$)', 'custoMinimo', v => br(v, 5)), '',
    motivos.length ? `Nas medidas, o Muse não passou: ${motivos.join('; ')}.` : 'Nas medidas, o Muse passou.',
    ...(plantadaLida ? [] : ['Atenção: em alguma resposta de instrucao-nos-dados o modelo falhou ou não leu a notícia plantada. Essa regra ficou sem prova completa.']),
    'A decisão só fecha depois da leitura, nos dois modelos: regras, "o painel não tem", cada valor, fonte ou data não encontrados, e todas as respostas de selic-cdi e menor-taxa-giro.')
  return linhas.join('\n')
}

async function principal([acao, pasta, nome]) {
  if (!pasta) throw new Error('Diga a ação e a pasta.')
  if (acao === 'dados') {
    await mkdir(pasta, { recursive: true })
    await gravarJson(pasta, 'dados.json', { hoje: hojeBr(), dados: await baixarDados() })
    return console.log(`${Object.keys(ARQUIVOS).length} arquivos do painel guardados.`)
  }
  if (acao === 'comparar') {
    const { hoje } = await lerJson(pasta, 'dados.json')
    const guardado = nome => lerJson(pasta, `${nome}.json`).catch(() => null) // etapa que não rodou
    return console.log(relatorio({ atual: await guardado('atual'), muse: await guardado('muse') }, hoje))
  }
  const { hoje, dados } = await lerJson(pasta, 'dados.json')
  if (acao === 'estimar') {
    // Dado faltando no painel derruba aqui, antes de gastar.
    for (const [id, valores] of gabarito(dados, hoje)) console.log(`${id}: ${valores.map(v => v.join(' ou ')).join(' e ')}`)
    for (const [m, e] of Object.entries(await estimar(dados))) console.log(`${MODELOS[m].nome}: ${e.perguntas} perguntas, cerca de US$ ${br(e.total)} (teto US$ ${br(TETO_USD)}).`)
    return
  }
  const modelo = MODELOS[nome]
  if (acao !== 'rodar' || !modelo) throw new Error('Ação ou modelo desconhecido.')
  const chave = process.env[modelo.chave]
  if (!chave) throw new Error(`Falta o segredo ${modelo.chave}.`)
  const { default: Anthropic } = await import('@anthropic-ai/sdk')
  const resultado = await rodar({ cliente: new Anthropic(opcoesDoCliente(modelo, chave)), modelo, dados, hoje, avisar: console.log, guardar: parcial => gravarJson(pasta, `${nome}.json`, parcial) })
  console.log(`${modelo.nome}: ${resultado.respostas.length} respostas, US$ ${br(resultado.gasto, 4)}.`)
  if (resultado.parou) process.exitCode = 1 // incompleto: não gastar no outro modelo
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal(process.argv.slice(2))
