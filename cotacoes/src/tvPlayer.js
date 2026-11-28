// API pública do player incorporado: https://developers.google.com/youtube/iframe_api_reference
let carregamento

function carregarApi(w = window, doc = document) {
  if (w.YT?.Player) return Promise.resolve(w.YT)
  if (!carregamento) {
    carregamento = new Promise((resolve, reject) => {
      const script = doc.createElement('script')
      const anterior = w.onYouTubeIframeAPIReady
      const concluir = (erro) => {
        clearTimeout(prazo)
        if (w.onYouTubeIframeAPIReady === pronto) w.onYouTubeIframeAPIReady = anterior
        if (erro) { script.remove(); reject(erro) }
        else resolve(w.YT)
      }
      const pronto = () => { concluir(); anterior?.() }
      const prazo = setTimeout(() => concluir(new Error('API do YouTube indisponível')), 8000)
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => concluir(new Error('API do YouTube indisponível'))
      w.onYouTubeIframeAPIReady = pronto
      doc.head.appendChild(script)
    }).catch(error => { carregamento = undefined; throw error })
  }
  return carregamento
}

export function observarPlayer(iframe, eventos, obterApi = carregarApi) {
  let ativo = true, player, tocou = false, falhou = false
  const emitir = (nome) => { if (ativo && !falhou) eventos[nome]() }
  const handlers = {
    onReady: () => emitir('aoAguardar'),
    onAutoplayBlocked: () => emitir('aoAguardar'),
    onStateChange: ({ data }) => {
      if (data === 1) { tocou = true; emitir('aoReproduzir') }
      if (data === 0 && tocou) handlers.onError()
    },
    onError: () => { if (ativo && !falhou) { falhou = true; eventos.aoFalhar() } },
  }
  obterApi().then(api => {
    if (ativo) player = new api.Player(iframe, { events: handlers })
  }).catch(() => emitir('aoAguardar'))
  return () => {
    ativo = false
    // O React é dono do iframe; destroy() o removeria por fora da renderização.
    if (player) for (const [nome, fn] of Object.entries(handlers)) player.removeEventListener?.(nome, fn)
  }
}
