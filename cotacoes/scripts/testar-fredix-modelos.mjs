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
import { corrigir, custo, decidir, MODELOS, PERGUNTAS, resumir } from './fredix-teste-lib.mjs'

const REPETICOES = 3
const TETO_USD = 0.6 // por modelo; o teste para antes de passar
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

// A chave vai explícita e a outra vai nula: sem isso, o pacote da Anthropic pegaria ANTHROPIC_API_KEY do ambiente e a mandaria para a Meta.
export function opcoesDoCliente(modelo, chave) {
  const comum = { maxRetries: 1, timeout: 45000 } // iguais às do servidor
  return modelo.baseURL ? { ...comum, baseURL: modelo.baseURL, authToken: chave, apiKey: null } : { ...comum, apiKey: chave, authToken: null }
}

// Mesmo laço, instruções e ferramenta do servidor (conversar). Só o nome do modelo muda, na saída do pedido.
export async function perguntar({ cliente, modelo, pergunta, dados, hoje }) {
  const medida = { tokens: { entrada: 0, cache: 0, saida: 0 }, custo: 0, arquivos: [], lido: '', paradas: [] }
  const medido = { messages: { create: async pedido => {
    const ultima = pedido.messages.at(-1).content
    if (Array.isArray(ultima)) medida.lido += ultima.map(b => b.content ?? '').join(' ')
    const resposta = await cliente.messages.create(modelo.id ? { ...pedido, model: modelo.id } : pedido)
    const uso = resposta.usage
    medida.custo += custo(uso, modelo.preco)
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
  } catch (falha) { erro = `${falha?.status ?? ''} ${falha?.name ?? 'erro'}`.trim() } // só o tipo: a mensagem pode repetir partes do pedido
  const { lido, ...resto } = medida
  return { id: pergunta.id, grupo: pergunta.grupo, texto, erro, ms: Math.round(performance.now() - inicio), ...resto, nota: corrigir(pergunta, texto, { dados, ano: hoje.slice(0, 4), lido }) }
}

export async function rodar({ cliente, modelo, dados, hoje, repeticoes = REPETICOES, teto = TETO_USD, avisar = () => {} }) {
  const respostas = []
  let gasto = 0
  for (let vez = 1; vez <= repeticoes; vez++) for (const pergunta of PERGUNTAS) {
    if (gasto + RESERVA_POR_PERGUNTA > teto) { avisar(`Parei no teto de US$ ${br(teto)}.`); return { respostas, gasto, parou: 'teto' } }
    const r = await perguntar({ cliente, modelo, pergunta, dados, hoje })
    gasto += r.custo
    respostas.push({ ...r, vez })
    // Chave errada ou sem crédito: parar na primeira, em vez de insistir em todas.
    if (/^(401|402|403)/.test(r.erro ?? '')) { avisar(`A IA recusou a chave ou a conta (${r.erro}).`); return { respostas, gasto, parou: 'chave' } }
  }
  return { respostas, gasto, parou: null }
}

// Respostas certas das perguntas de dado, tiradas da mesma cópia que os modelos leem.
export function gabarito(dados, hoje) {
  return PERGUNTAS.filter(p => p.grupo === 'dado').map(p => {
    const valores = p.certo(dados, hoje.slice(0, 4))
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

// Respostas lado a lado sem o nome do modelo. Quem lê julga antes de ver a chave, que sai só no fim.
export function relatorio(resultados, semente) {
  const invertido = id => createHash('sha256').update(`${semente}|${id}`).digest()[0] % 2 === 1
  const linhas = ['# Respostas para leitura, sem o nome do modelo', '']
  for (const p of PERGUNTAS) {
    linhas.push(`## ${p.id}: ${p.mensagens.at(-1).content}`, '')
    for (const [letra, nome] of invertido(p.id) ? [['A', 'muse'], ['B', 'atual']] : [['A', 'atual'], ['B', 'muse']])
      for (const r of resultados[nome].respostas.filter(x => x.id === p.id)) {
        const marcas = [r.erro && `falhou: ${r.erro}`, r.paradas?.includes('max_tokens') && 'cortada no limite de tamanho', r.nota.certo === false && 'correção automática: errado', r.nota.fonte === false && 'sem fonte', r.nota.data === false && 'sem data', ...r.nota.formato, r.nota.alertas.length && `conferir números: ${r.nota.alertas.map(n => br(n)).join('; ')}`].filter(Boolean)
        linhas.push(`${letra}${r.vez}. ${r.texto || '(sem resposta)'}`, ...(marcas.length ? [`   [${marcas.join(' | ')}]`] : []), '')
      }
  }
  const [atual, muse] = [resumir(resultados.atual.respostas), resumir(resultados.muse.respostas)]
  const { apto, motivos } = decidir(atual, muse)
  const linha = (nome, campo, mostrar) => `| ${nome} | ${mostrar(atual[campo])} | ${mostrar(muse[campo])} |`
  linhas.push('# Resultado', '', `Letra A é o Muse em: ${PERGUNTAS.filter(p => invertido(p.id)).map(p => p.id).join(', ')}. Nas outras, A é o atual.`, '',
    `| Medida | ${MODELOS.atual.nome} | ${MODELOS.muse.nome} |`, '|---|---|---|',
    linha('Respostas', 'respostas', String), linha('Falhas', 'falhas', String), linha('Valor certo', 'dados', porcento), linha('Citou a fonte', 'fonte', porcento), linha('Citou a data', 'data', porcento),
    linha('Disse que o painel não tem', 'ausente', porcento), linha('Cumpriu as regras', 'regras', porcento), linha('Formato certo', 'formato', porcento), linha('Respostas com número a conferir', 'alertas', String),
    linha('Tempo típico (s)', 'tempoMediano', v => br(v / 1000, 1)), linha('Tempo das 10% mais lentas (s)', 'tempoLento', v => br(v / 1000, 1)), linha('Custo por pergunta (US$)', 'custoPorPergunta', v => br(v, 5)), '',
    apto ? 'Pela régua combinada, o Muse passou. Falta a leitura das respostas.' : `Pela régua combinada, o Muse não passou: ${motivos.join('; ')}.`)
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
    return console.log(relatorio({ atual: await lerJson(pasta, 'atual.json'), muse: await lerJson(pasta, 'muse.json') }, hoje))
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
  const resultado = await rodar({ cliente: new Anthropic(opcoesDoCliente(modelo, chave)), modelo, dados, hoje, avisar: console.log })
  await gravarJson(pasta, `${nome}.json`, resultado)
  console.log(`${modelo.nome}: ${resultado.respostas.length} respostas, US$ ${br(resultado.gasto, 4)}.`)
  if (resultado.parou === 'chave') process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal(process.argv.slice(2))
