// TV ao vivo: só canais oficiais no YouTube, com o site de cada emissora como alternativa. O endereço genérico
// "o que está ao vivo no canal" (embed/live_stream?channel=) dá "vídeo indisponível" quando o canal faz uma live por
// programa, como a CNN Brasil. Por isso o robô da TV (scripts/fetch-tv.mjs) descobre o vídeo que cada canal transmite
// agora; sem dado recente do robô, o Painel usa o endereço do canal e o YouTube tenta mostrar o que estiver no ar.
export const TV_CANAIS = [
  { id: 'cnn-brasil', nome: 'CNN Brasil', idioma: 'Português', canal: 'UCvdwhh_fDyWccR42-rReZLw', youtube: 'https://www.youtube.com/@CNNbrasil/streams', oficial: 'https://www.cnnbrasil.com.br/ao-vivo/' },
  { id: 'bloomberg', nome: 'Bloomberg TV', idioma: 'Inglês', canal: 'UCIALMKvObZNtJ6AmdCLP7Lg', youtube: 'https://www.youtube.com/@markets/streams', oficial: 'https://www.bloomberg.com/live/us' },
  // Pedidos por Fernando em 29/11/2026. IDs conferidos no YouTube (@cnnbrmoney e @bmcnewstv).
  { id: 'cnn-money', nome: 'CNN Brasil Money', idioma: 'Português', canal: 'UCqfm5IQhpMlfeAWMmVL_uNg', youtube: 'https://www.youtube.com/@cnnbrmoney/streams', oficial: 'https://www.cnnbrasil.com.br/tudo-sobre/cnn-money/' },
  { id: 'bmc-news', nome: 'BM&C News', idioma: 'Português', canal: 'UCoja0MNI4SIvXqJR3szbSfw', youtube: 'https://www.youtube.com/@bmcnewstv/streams', oficial: 'https://bmcnews.com.br/bmc-news-ao-vivo/', sinalOficial: 'ekyHmosOuYM' },
]

export const TV_TAMANHOS = [
  { id: 'p', rotulo: 'P', nome: 'Pequena', largura: 320 },
  { id: 'm', rotulo: 'M', nome: 'Média', largura: 480 },
  { id: 'g', rotulo: 'G', nome: 'Grande', largura: 720 },
]

// Menor largura ao redimensionar pelas bordas: abaixo disso os botões dos canais não cabem.
export const TV_LARGURA_MIN = 280

export const TV_EVENTO = 'painel:tv'
const CHAVE = 'painel-tv'

// Dado do robô vale por 1 hora: o robô confere de 10 em 10 minutos, e uma live de programa acaba e outra começa
// (29/11/2026: a CNN Brasil Money trocou de vídeo e o Painel ficou com o da véspera). Dado mais velho: endereço do canal.
export const TV_VALIDADE_MS = 60 * 60 * 1000

// Releitura do tv.json com a TV aberta: de 10 em 10 min com dado recente. Sem dado ou com dado vencido
// (robô parado à noite e agenda do GitHub atrasada no retorno das 4h, como em 30/12/2026, quando o
// último dado era das 19h52 da véspera), tenta de novo a cada 1 min até o robô voltar: a tela troca
// sozinha do endereço do canal (que dá "vídeo indisponível") para o vídeo certo, sem reabrir a TV.
export const TV_RELEITURA_MS = 10 * 60 * 1000
export const TV_RELEITURA_RAPIDA_MS = 60 * 1000
export function tvProximaLeituraMs(dados, agora = Date.now()) {
  const recente = Object.values(dados?.canais || {}).some(item => {
    const idade = agora - Date.parse(item?.conferido)
    return idade >= -5 * 60 * 1000 && idade <= TV_VALIDADE_MS
  })
  return recente ? TV_RELEITURA_MS : TV_RELEITURA_RAPIDA_MS
}

// O que tocar: o vídeo que o robô achou (ao-vivo), um aviso sem vídeo (sem-live, nao-libera) ou, sem dado recente,
// o endereço do canal (canal). Começa sem som; o som liga no próprio player do YouTube.
export function tvFonte(canal, dados, agora = Date.now()) {
  const params = { autoplay: '1', mute: '1', playsinline: '1', rel: '0' }
  // A BM&C publica o sinal 24h em seu próprio player, independente da live genérica do canal.
  if (canal.sinalOficial) {
    return { tipo: 'video', url: `https://www.youtube-nocookie.com/embed/${canal.sinalOficial}?${new URLSearchParams(params)}` }
  }
  const item = dados?.canais?.[canal.id]
  const idade = agora - Date.parse(item?.conferido)
  const recente = idade >= -5 * 60 * 1000 && idade <= TV_VALIDADE_MS
  if (recente && item.estado === 'ao-vivo' && /^[A-Za-z0-9_-]{11}$/.test(item.videoId || '')) {
    return { tipo: 'video', url: `https://www.youtube.com/embed/${item.videoId}?${new URLSearchParams(params)}` }
  }
  if (recente && (item.estado === 'sem-live' || item.estado === 'nao-libera')) return { tipo: item.estado }
  return { tipo: 'canal', url: tvEmbedUrl(canal) }
}

export function tvEmbedUrl(canal) {
  const params = new URLSearchParams({ channel: canal.canal, autoplay: '1', mute: '1', playsinline: '1', rel: '0' })
  return `https://www.youtube.com/embed/live_stream?${params}`
}

// Arquivo do robô: fica na branch tv do repositório, ao lado da branch data das cotações.
export function tvDadosUrl(dataBase) {
  if (!dataBase) return null
  return `${String(dataBase).replace(/\/+$/, '').replace(/\/data$/, '/tv')}/tv.json`
}

export function lerPreferencia(storage = globalThis.localStorage) {
  try {
    const salvo = JSON.parse(storage?.getItem(CHAVE) || '{}')
    const pos = salvo.posicao
    return {
      canal: TV_CANAIS.some(c => c.id === salvo.canal) ? salvo.canal : null,
      tamanho: TV_TAMANHOS.some(t => t.id === salvo.tamanho) ? salvo.tamanho : 'p',
      posicao: Number.isFinite(pos?.x) && Number.isFinite(pos?.y) ? { x: pos.x, y: pos.y } : null,
      largura: Number.isFinite(salvo.largura) && salvo.largura >= TV_LARGURA_MIN ? Math.round(salvo.largura) : null,
    }
  } catch { return { canal: null, tamanho: 'p', posicao: null, largura: null } }
}

export function gravarPreferencia(pref, storage = globalThis.localStorage) {
  try { storage?.setItem(CHAVE, JSON.stringify(pref)) } catch { /* Sem armazenamento: vale só nesta visita. */ }
}
