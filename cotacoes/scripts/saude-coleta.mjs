// Gera o arquivo de saúde da coleta (public/saude.json no prebuild; o build o copia para dist/saude.json).
// Junta num só lugar o que hoje vive espalhado: idade de cada dado (stale.json, com os
// limiares por indicador do S1), último deploy (painel-release.json), tabela oficial da
// reforma tributária (painel vs. Receita) e uso do Fredix (GET /saude).
// Nunca derruba o deploy: o que não conseguir ler vira "desconhecido" e o arquivo sai
// mesmo assim. Roda no prebuild (package.json), sem passo novo no workflow: o
// check-stale já rodou antes do build no pages.yml e o deploy vem das variáveis do CI.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ARQUIVOS = ['macro', 'curves', 'news', 'indexadores', 'bndes', 'moedas']
const OFICIAL = { owner: 'ReceitaFederal', repo: 'calculadora-rtc-regime-regular' }

const stampOf = (v) => (typeof v === 'string' ? Date.parse(v) : Number(v)) || 0
const idadeMin = (generatedAt, agora) => {
  const t = stampOf(generatedAt)
  return t ? Math.max(0, Math.round((agora - t) / 60000)) : null
}
const isoOuNull = (v) => {
  const t = stampOf(v)
  return t ? new Date(t).toISOString() : null
}

async function lerJson(caminho) {
  try {
    return JSON.parse(await readFile(caminho, 'utf8'))
  } catch {
    return null
  }
}

async function buscarJson(url, { headers = {}, timeoutMs = 10000, buscar = fetch } = {}) {
  try {
    const r = await buscar(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
    if (!r.ok) return null
    return await r.json()
  } catch {
    return null
  }
}

// Versão oficial da calculadora e da tabela da Receita, como em reforma-oficial-versao.yml.
// Sem token usa o limite anônimo da API (60/h); o deploy passa GH_TOKEN quando há.
export async function versaoOficialRtc({ buscar = fetch, token = '' } = {}) {
  const headers = { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) }
  const pom = await buscarJson(`https://api.github.com/repos/${OFICIAL.owner}/${OFICIAL.repo}/contents/pom.xml`, { headers, buscar })
  const pomTexto = pom?.content ? Buffer.from(String(pom.content).replace(/\s/g, ''), 'base64').toString('utf8') : ''
  const versaoCalculadora = pomTexto.match(/<artifactId>CalculadorTributo<\/artifactId>\s*<version>([^<]+)<\/version>/)?.[1]
  const pasta = await buscarJson(`https://api.github.com/repos/${OFICIAL.owner}/${OFICIAL.repo}/contents/flyway/sql/manutencao`, { headers, buscar })
  const numeros = (Array.isArray(pasta) ? pasta : []).map((f) => f.name?.match(/^V(\d+)__/)?.[1]).filter(Boolean).map(Number)
  if (!versaoCalculadora || !numeros.length) return null
  return { calculadora: versaoCalculadora, tabela: `V${String(Math.max(...numeros)).padStart(4, '0')}` }
}

export async function montarSaude(opcoes = {}) {
  const agora = opcoes.agora ?? Date.now()
  const buscar = opcoes.buscar ?? fetch
  const ler = opcoes.ler ?? lerJson
  const dist = opcoes.dist ?? 'dist'
  const publico = opcoes.publico ?? new URL('../public/', import.meta.url)
  const fontes = opcoes.fontes ?? new URL('../src/', import.meta.url)
  const ambiente = opcoes.ambiente ?? process.env
  const runnerTemp = opcoes.runnerTemp ?? ambiente.RUNNER_TEMP ?? '/tmp'
  const repo = opcoes.repo ?? ambiente.GITHUB_REPOSITORY ?? 'FernandoCastilho/painel-especialista'
  const token = opcoes.token ?? ambiente.GH_TOKEN ?? ''

  const marcador = await ler(resolve(dist, 'painel-release.json'))
  const stale = await ler(resolve(runnerTemp, 'stale.json'))
  // No prebuild o marcador ainda não existe: o CI expõe sha/execução no ambiente.
  const deployAmbiente = ambiente.GITHUB_SHA
    ? { sha: ambiente.GITHUB_SHA, runId: ambiente.GITHUB_RUN_ID ?? null, runAttempt: ambiente.GITHUB_RUN_ATTEMPT ?? null }
    : null

  const coleta = {}
  for (const arquivo of ARQUIVOS) {
    const dados = await ler(new URL(`${arquivo}.json`, publico))
    coleta[arquivo] = { geradoEm: isoOuNull(dados?.generatedAt), idadeMin: idadeMin(dados?.generatedAt, agora) }
  }
  // Cotações: vivem na branch `data`, não em public/ — lidas na URL pública que o app usa.
  const quotes = await buscarJson(`https://raw.githubusercontent.com/${repo}/data/quotes.json`, { buscar })
  coleta.quotes = { geradoEm: isoOuNull(quotes?.generatedAt), idadeMin: idadeMin(quotes?.generatedAt, agora) }
  // Idade por par: arquivo novo com um par parado (EUR-BRL, 16/12/2026) não pode
  // parecer saúde perfeita. Defasado = mais de 1 h atrás do par mais novo.
  const pares = {}
  const stamps = Object.entries(quotes?.quotes ?? {}).map(([k, v]) => [k, Number(v?.timestamp) * 1000]).filter(([, t]) => t > 0)
  const newest = Math.max(0, ...stamps.map(([, t]) => t))
  const paresDefasados = []
  for (const [k, t] of stamps) {
    pares[k] = { geradoEm: isoOuNull(t), idadeMin: idadeMin(t, agora), stale: !!quotes.quotes[k].stale }
    if (newest - t > 3600000 && !(k === 'EURBRL' && quotes.eur && agora - Number(quotes.eur.timestamp) <= 3600000)) {
      paresDefasados.push({ file: 'quotes', key: k, label: k, hours: Math.round((agora - t) / 360000) / 10, limitHours: 1, detail: `${k}: cotação defasada há ${Math.round((agora - t) / 360000) / 10} h na fonte (par mais novo em dia)` })
    }
  }
  if (quotes?.eur) pares.EUR_CRUZADO = { geradoEm: isoOuNull(quotes.eur.timestamp), idadeMin: idadeMin(quotes.eur.timestamp, agora), stale: !!quotes.eur.stale }
  coleta.quotes.pares = pares

  const rtcPainel = (await ler(new URL('rtcOficial.json', fontes)))?.fonte ?? null
  const rtcOficial = await versaoOficialRtc({ buscar, token })

  // Fredix: o endpoint está em src/fredixConfig.json; /saude devolve ok + uso (agregados).
  const fredixConfig = await ler(new URL('fredixConfig.json', fontes))
  const fredix = fredixConfig?.endpoint
    ? await buscarJson(`${String(fredixConfig.endpoint).replace(/\/$/, '')}/saude`, { buscar })
    : null

  return {
    geradoEm: new Date(agora).toISOString(),
    deploy: (marcador?.sha || deployAmbiente)
      ? { sha: marcador?.sha ?? deployAmbiente.sha, curto: String(marcador?.sha ?? deployAmbiente.sha).slice(0, 8), runId: marcador?.runId ?? deployAmbiente?.runId ?? null, runAttempt: marcador?.runAttempt ?? deployAmbiente?.runAttempt ?? null }
      : null,
    coleta,
    desatualizados: stale?.items ? [...stale.items, ...paresDefasados] : (paresDefasados.length ? paresDefasados : null),
    calendarioB3: stale?.calendarioB3 ?? null,
    reformaTributaria: {
      painel: rtcPainel
        ? { calculadora: rtcPainel.versaoCalculadora ?? null, tabela: rtcPainel.versaoBaseDados ?? null, copiadaEm: rtcPainel.extraidoEm ?? null }
        : null,
      oficial: rtcOficial,
      desatualizada: rtcPainel && rtcOficial
        ? rtcOficial.calculadora !== rtcPainel.versaoCalculadora || rtcOficial.tabela !== rtcPainel.versaoBaseDados
        : null,
    },
    fredix: fredix ? { ok: fredix.ok ?? null, uso: fredix.uso ?? null } : null,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'public'
  try {
    const saude = await montarSaude({ dist })
    await writeFile(resolve(dist, 'saude.json'), `${JSON.stringify(saude, null, 2)}\n`, 'utf8')
    console.log(`Saúde da coleta: ${saude.desatualizados?.length ?? '?'} blocos desatualizados; deploy ${saude.deploy?.curto ?? 'desconhecido'}.`)
  } catch (e) {
    // Nunca derruba o deploy: registra e sai sem o arquivo.
    console.error(`Saúde da coleta indisponível: ${e?.message ?? e}`)
  }
}
