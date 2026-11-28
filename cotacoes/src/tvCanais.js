// IDs de transmissões verificadas nos canais oficiais. Atualize o ID se a emissora trocar de transmissão.
export const TV_CANAIS = [
  { id: 'cnn-brasil', nome: 'CNN Brasil', idioma: 'Português', canal: 'UCvdwhh_fDyWccR42-rReZLw', videoId: 'uqU21SbzK0M' },
  { id: 'bloomberg', nome: 'Bloomberg TV', idioma: 'Inglês', canal: 'UCIALMKvObZNtJ6AmdCLP7Lg', videoId: 'QB5BNdBFujE' },
]

export const TV_TAMANHOS = [
  { id: 'p', rotulo: 'P', nome: 'Pequena', largura: 320 },
  { id: 'm', rotulo: 'M', nome: 'Média', largura: 480 },
  { id: 'g', rotulo: 'G', nome: 'Grande', largura: 720 },
]

export const TV_EVENTO = 'painel:tv'
const CHAVE = 'painel-tv'

// Primeiro usa um vídeo oficial específico; o endereço de canal fica como segunda tentativa.
export function tvEmbedUrl(canal, { alternativa = false, origem } = {}) {
  const params = new URLSearchParams({ autoplay: '1', mute: '1', playsinline: '1', rel: '0', enablejsapi: '1' })
  if (origem) params.set('origin', origem)
  if (alternativa) params.set('channel', canal.canal)
  return `https://www.youtube.com/embed/${alternativa ? 'live_stream' : canal.videoId}?${params}`
}

export function lerPreferencia(storage = globalThis.localStorage) {
  try {
    const salvo = JSON.parse(storage?.getItem(CHAVE) || '{}')
    return {
      canal: TV_CANAIS.some(c => c.id === salvo.canal) ? salvo.canal : null,
      tamanho: TV_TAMANHOS.some(t => t.id === salvo.tamanho) ? salvo.tamanho : 'p',
    }
  } catch { return { canal: null, tamanho: 'p' } }
}

export function gravarPreferencia(pref, storage = globalThis.localStorage) {
  try { storage?.setItem(CHAVE, JSON.stringify(pref)) } catch { /* Sem armazenamento: vale só nesta visita. */ }
}
