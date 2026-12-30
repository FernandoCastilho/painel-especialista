// Robô da TV ao vivo: descobre qual vídeo cada canal está transmitindo agora no YouTube e se o canal deixa exibir
// esse vídeo fora do YouTube. Grava tv.json, que o Painel lê para tocar o vídeo certo.
// Por que: o endereço "o que está ao vivo no canal" (embed/live_stream?channel=) dá "vídeo indisponível" quando o canal
// tem mais de uma transmissão ou nenhuma única, como a CNN Brasil, que faz uma live por programa.
// Uso: node scripts/fetch-tv.mjs <arquivo tv.json>. Se o YouTube não responder, o canal mantém o dado anterior.
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { TV_CANAIS } from '../src/tvCanais.js'

const ID_VIDEO = /^[A-Za-z0-9_-]{11}$/

// Lê um objeto JSON que começa em `inicio` contando chaves (o YouTube põe o objeto inteiro numa linha de script).
function objetoEm(texto, inicio) {
  let nivel = 0, aspas = false, escape = false
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (escape) escape = false
      else if (c === '\\') escape = true
      else if (c === '"') aspas = false
    } else if (c === '"') aspas = true
    else if (c === '{') nivel++
    else if (c === '}' && --nivel === 0) return texto.slice(inicio, i + 1)
  }
  return null
}

function lerObjeto(html, nome) {
  const marca = html.search(new RegExp(`(var |window\\[")${nome}("\\])? = \\{`))
  const inicio = marca < 0 ? -1 : html.indexOf('{', marca)
  const bruto = inicio < 0 ? null : objetoEm(html, inicio)
  try { return bruto ? JSON.parse(bruto) : null } catch { return null }
}

export const lerRespostaDoPlayer = html => lerObjeto(html, 'ytInitialPlayerResponse')

// Dados da página (ytInitialData): qual vídeo a página mostra, o título e o selo "assistindo agora" de transmissão no ar.
// Vêm mesmo quando o YouTube recusa o player ao robô.
export function lerDadosDaPagina(html) {
  const dados = lerObjeto(html, 'ytInitialData')
  if (!dados) return null
  const videoId = dados.currentVideoEndpoint?.watchEndpoint?.videoId
  let principal = null
  const procurar = no => {
    if (principal || !no || typeof no !== 'object') return
    if (no.videoPrimaryInfoRenderer) { principal = no.videoPrimaryInfoRenderer; return }
    for (const v of Object.values(no)) procurar(v)
  }
  procurar(dados.contents)
  return {
    videoId: ID_VIDEO.test(videoId || '') ? videoId : null,
    aoVivo: principal ? principal.viewCount?.videoViewCountRenderer?.isLive === true : null,
    titulo: (principal?.title?.runs || []).map(r => r.text).join('').slice(0, 160),
  }
}

// Resultado de uma página /channel/<id>/live:
// ao-vivo (vídeo no ar e liberado fora do YouTube), nao-libera (no ar, mas só no YouTube), sem-live (canal sem
// transmissão agora) ou falhou (o YouTube pediu login, mudou a página ou não respondeu: não dá para saber).
// Marcação da transmissão na página do vídeo (schema.org BroadcastEvent): vem no HTML mesmo quando o YouTube
// recusa o player ao robô. Ao vivo = transmissão com início no passado e sem fim.
export function lerMarcacaoAoVivo(html, agora = Date.now()) {
  const bloco = html.match(/itemtype="https?:\/\/schema\.org\/BroadcastEvent"[\s\S]{0,600}/)?.[0]
  if (!bloco) return null
  const meta = nome => bloco.match(new RegExp(`itemprop="${nome}" content="([^"]*)"`))?.[1]
  if (!/^true$/i.test(meta('isLiveBroadcast') || '')) return null
  const inicio = Date.parse(meta('startDate') || '')
  return { aoVivo: Number.isFinite(inicio) && inicio <= agora + 5 * 60 * 1000 && !meta('endDate') }
}

export function interpretarPaginaAoVivo(html, agora = Date.now()) {
  if (typeof html !== 'string' || !html) return { estado: 'falhou', motivo: 'página vazia' }
  const canonica = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] || ''
  const player = lerRespostaDoPlayer(html)
  const status = player?.playabilityStatus
  if (status?.status === 'LOGIN_REQUIRED') {
    // O YouTube recusou o player ao robô, mas a página ainda diz qual vídeo é e se está no ar.
    // A liberação fora do YouTube é conferida depois, à parte (conferirLiberacao).
    const detalhes = player?.videoDetails
    const pagina = lerDadosDaPagina(html)
    const videoId = [detalhes?.videoId, pagina?.videoId, canonica.match(/\/watch\?v=([A-Za-z0-9_-]{11})/)?.[1]].find(v => ID_VIDEO.test(v || ''))
    const marcacao = lerMarcacaoAoVivo(html, agora)
    const aoVivo = detalhes?.isLive === true ? true : typeof pagina?.aoVivo === 'boolean' ? pagina.aoVivo : marcacao ? marcacao.aoVivo : null
    if (!videoId || aoVivo === null) return { estado: 'falhou', motivo: 'o YouTube pediu login (bloqueio de robô)' }
    if (!aoVivo) return { estado: 'sem-live' }
    const titulo = String(detalhes?.title || pagina?.titulo || html.match(/<meta name="title" content="([^"]*)"/)?.[1] || '').slice(0, 160)
    return { estado: 'ao-vivo', videoId, titulo, liberacao: 'conferir' }
  }
  if (!/\/watch\?v=/.test(canonica)) {
    // Página do canal, não de um vídeo: o canal não está ao vivo agora.
    return /youtube\.com\/(channel|@)/.test(canonica) ? { estado: 'sem-live' } : { estado: 'falhou', motivo: 'página inesperada' }
  }
  const videoId = player?.videoDetails?.videoId || canonica.match(/[?&]v=([A-Za-z0-9_-]{11})/)?.[1]
  if (!ID_VIDEO.test(videoId || '')) return { estado: 'falhou', motivo: 'vídeo sem identificação' }
  const aoVivo = player?.videoDetails?.isLive === true || player?.microformat?.playerMicroformatRenderer?.liveBroadcastDetails?.isLiveNow === true
  if (!aoVivo) return { estado: 'sem-live' }
  const titulo = String(player?.videoDetails?.title || '').slice(0, 160)
  if (status?.playableInEmbed === false) return { estado: 'nao-libera', videoId, titulo }
  if (status?.status && status.status !== 'OK') return { estado: 'falhou', motivo: `situação do vídeo: ${status.status}` }
  return { estado: 'ao-vivo', videoId, titulo }
}

// Junta o novo com o anterior: canal que falhou fica com o último dado bom (e a data dele, para o Painel saber a idade).
export function juntar(anterior, novos, agora) {
  const canais = {}
  for (const c of TV_CANAIS) {
    const novo = novos[c.id]
    if (novo && novo.estado !== 'falhou') canais[c.id] = { ...novo, conferido: agora }
    else if (anterior?.canais?.[c.id]) canais[c.id] = anterior.canais[c.id]
  }
  return { atualizado: agora, canais }
}

// oEmbed do YouTube: 200 quando o vídeo pode ser exibido em outros sites, 401/403 quando o canal só libera no YouTube.
export async function conferirLiberacao(videoId, buscar = fetch) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`
  const r = await buscar(url, { signal: AbortSignal.timeout(15000) })
  if (r.status === 401 || r.status === 403) return false
  if (r.ok) return true
  throw new Error(`liberação: HTTP ${r.status}`)
}

async function baixar(url) {
  const ctrl = AbortSignal.timeout(20000)
  const r = await fetch(url, {
    signal: ctrl,
    redirect: 'follow',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      Cookie: 'SOCS=CAI; CONSENT=YES+',
    },
  })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.text()
}

// Nova tentativa automática: canal que falhou (YouTube não respondeu, pediu login ou mudou a página) é
// conferido de novo na mesma volta, com espera crescente, em vez de ficar com o dado vencido até a
// próxima volta de 10 min. Resultado válido (ao-vivo, sem-live, nao-libera) não repete.
// Teto de tempo da volta inteira (parecer de 30/12/2026): sem ele, todos os canais falhando com
// espera de rede passariam dos 5 min de limite da conferência. Passado o teto, canal que falhou
// fica com o dado anterior e a próxima volta tenta de novo; a primeira tentativa de cada canal
// sempre acontece.
export const TV_TETO_VOLTA_MS = 240000
export async function comNovaTentativa(tentar, { tentativas = 3, esperaMs = 5000, dormir = ms => new Promise(r => setTimeout(r, ms)), ate = Infinity, agora = Date.now } = {}) {
  let ultimo
  for (let n = 1; n <= tentativas; n++) {
    try { ultimo = await tentar(n) } catch (e) { ultimo = { estado: 'falhou', motivo: e.message } }
    if (ultimo?.estado !== 'falhou' || n === tentativas) return ultimo
    if (agora() + esperaMs * n >= ate) return ultimo
    await dormir(esperaMs * n)
  }
  return ultimo
}

async function main(arquivo) {
  if (!arquivo) throw new Error('uso: node scripts/fetch-tv.mjs <arquivo tv.json>')
  let anterior = null
  try { anterior = JSON.parse(await readFile(arquivo, 'utf8')) } catch { /* primeira vez */ }
  const novos = {}
  const ate = Date.now() + TV_TETO_VOLTA_MS
  for (const c of TV_CANAIS) {
    novos[c.id] = await comNovaTentativa(async () => {
      const html = await baixar(`https://www.youtube.com/channel/${c.canal}/live`)
      const achado = interpretarPaginaAoVivo(html)
      if (achado.liberacao === 'conferir') {
        delete achado.liberacao
        if (!(await conferirLiberacao(achado.videoId))) achado.estado = 'nao-libera'
      }
      if (achado.estado === 'falhou') {
        const sinais = { canonica: html.match(/<link rel="canonical" href="([^"]+)"/)?.[1] || '-', pagina: lerDadosDaPagina(html), tamanho: html.length }
        console.log(`  sinais ${c.nome}: ${JSON.stringify(sinais)}`)
      }
      return achado
    }, { ate })
    const n = novos[c.id]
    console.log(`${c.nome}: ${n.estado}${n.videoId ? ` (${n.videoId})` : ''}${n.titulo ? ` · ${n.titulo}` : ''}${n.motivo ? ` · ${n.motivo}` : ''}`)
  }
  const saida = juntar(anterior, novos, new Date().toISOString())
  await writeFile(arquivo, `${JSON.stringify(saida, null, 2)}\n`)
  return novos
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv[2]).catch(e => { console.error(e.message); process.exit(1) })
}
