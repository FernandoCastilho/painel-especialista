import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { TV_CANAIS, TV_EVENTO, TV_LARGURA_MIN, TV_TAMANHOS, gravarPreferencia, lerPreferencia, tvDadosUrl, tvFonteTentativa } from './tvCanais.js'
import { observarPlayer } from './tvPlayer.js'
import { DATA_BASE } from './useQuotes.js'
import './TvDock.css'

// Telinha de TV ao vivo, aberta pelo botão TV do menu. Continua aberta ao trocar de seção, até a pessoa fechar.
// O vídeo só carrega depois que a pessoa escolhe o canal, e fechar descarrega (não gasta internet escondido).
export default function TvDock() {
  const [aberta, setAberta] = useState(false)
  const [canalId, setCanalId] = useState(null)
  // Tentativa de reprodução e estado do player (tvPlayer.js): carregando → aguardando → reproduzindo, ou
  // indisponivel depois de 2 tentativas automáticas (1ª volta ao endereço do canal, 2ª pede dado novo ao robô).
  const [tentativa, setTentativa] = useState(0)
  const [estado, setEstado] = useState('carregando')
  const [forcarRobo, setForcarRobo] = useState(0)
  const [pref, setPref] = useState(lerPreferencia)
  const painel = useRef(null), video = useRef(null)

  useEffect(() => {
    const alternar = () => setAberta(a => !a)
    window.addEventListener(TV_EVENTO, alternar)
    return () => window.removeEventListener(TV_EVENTO, alternar)
  }, [])
  useEffect(() => {
    if (aberta) painel.current?.focus()
    else setCanalId(null)
  }, [aberta])

  // Vídeo que o robô da TV achou para cada canal (tv.json). Lido ao abrir e de 10 em 10 min com a TV aberta.
  // undefined: lendo (até 4 s); null: sem dado, e a TV usa o endereço do canal.
  const [dados, setDados] = useState(undefined)
  useEffect(() => {
    const url = tvDadosUrl(DATA_BASE)
    if (!aberta || !url) { setDados(aberta ? null : undefined); return undefined }
    let vivo = true
    // &r= só na releitura forçada (tentativa 2 e Tentar novamente): sem ele, o navegador pode devolver o
    // tv.json em cache do mesmo intervalo de 5 min e o dado "novo" seria o mesmo que acabou de falhar.
    const ler = () => fetch(`${url}?t=${Math.floor(Date.now() / 300000)}${forcarRobo ? `&r=${forcarRobo}` : ''}`, { signal: AbortSignal.timeout?.(4000) })
      .then(r => (r.ok ? r.json() : null)).catch(() => null).then(d => { if (vivo) setDados(d) })
    ler()
    const id = setInterval(ler, 10 * 60 * 1000)
    return () => { vivo = false; clearInterval(id) }
  }, [aberta, forcarRobo])

  const canal = TV_CANAIS.find(c => c.id === canalId)
  const fonte = canal && dados !== undefined ? tvFonteTentativa(canal, dados, tentativa) : null

  // Falha de reprodução (API IFrame do YouTube, tvPlayer.js): 1ª falha volta ao endereço do canal
  // (live_stream); 2ª pede dado novo ao robô; 3ª mostra "Sem sinal disponível" com Tentar novamente.
  // fonte?.url nas dependências: quando o robô traz outro vídeo, o iframe remonta e precisa ser observado de novo.
  useEffect(() => {
    if (!aberta || !canalId || !video.current) return undefined
    return observarPlayer(video.current, {
      aoReproduzir: () => setEstado('reproduzindo'),
      aoAguardar: () => setEstado('aguardando'),
      aoFalhar: () => {
        if (tentativa === 0) { setEstado('carregando'); setTentativa(1) }
        else if (tentativa === 1) { setEstado('carregando'); setTentativa(2); setDados(undefined); setForcarRobo(v => v + 1) }
        else setEstado('indisponivel')
      },
    })
  }, [aberta, canalId, tentativa, fonte?.url])

  // Abaixo de 1000 px o menu fica fixo na base e muda de altura com a tela: a TV fica logo acima dele.
  const [base, setBase] = useState(null)
  useLayoutEffect(() => {
    if (!aberta) return undefined
    const medir = () => {
      // Menu de baixo: no celular quem fica preso embaixo é o próprio nav; no tablet, a caixa .nav-top em volta dele.
      const menu = document.querySelector('.nav-top > nav')
      const fixo = menu?.offsetHeight && [menu, menu.parentElement].some(el => getComputedStyle(el).position === 'fixed')
      setBase(fixo ? window.innerHeight - menu.getBoundingClientRect().top + 8 : null)
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [aberta])

  // Arrastar pela barra de cima (mouse ou dedo) ou mover com as setas no puxador. A posição fica salva; Home volta ao canto.
  const [pos, setPos] = useState(() => pref.posicao || null)
  // Largura escolhida puxando as bordas (null: tamanho P, M ou G). Declarada antes dos efeitos que dependem dela.
  const [largura, setLargura] = useState(() => pref.largura || null)
  const arraste = useRef(null)
  const limitar = ({ x, y }) => {
    const caixa = painel.current?.getBoundingClientRect()
    if (!caixa) return { x, y }
    const chao = base ? window.innerHeight - base : window.innerHeight
    return {
      x: Math.round(Math.min(Math.max(x, 0), Math.max(0, window.innerWidth - caixa.width))),
      y: Math.round(Math.min(Math.max(y, 0), Math.max(0, chao - caixa.height))),
    }
  }
  // Ao mudar a tela ou o tamanho da TV, ela não pode ficar para fora.
  useLayoutEffect(() => {
    if (!aberta || !pos) return undefined
    const ajustar = () => setPos(p => { const n = limitar(p); return n.x === p.x && n.y === p.y ? p : n })
    ajustar()
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [aberta, pref.tamanho, largura, canalId, base, Boolean(pos)]) // eslint-disable-line react-hooks/exhaustive-deps
  const moverPara = nova => { const n = nova && limitar(nova); setPos(n); salvar({ posicao: n }) }
  const comecarArraste = e => {
    if (e.button !== 0 || e.target.closest('button:not(.tv-dock-grip)')) return
    const caixa = painel.current.getBoundingClientRect()
    arraste.current = { dx: e.clientX - caixa.left, dy: e.clientY - caixa.top, x: caixa.left, y: caixa.top }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  }
  const arrastar = e => {
    const a = arraste.current
    if (!a) return
    const n = limitar({ x: e.clientX - a.dx, y: e.clientY - a.dy })
    a.x = n.x; a.y = n.y
    setPos(n)
  }
  const soltar = () => {
    const a = arraste.current
    if (!a) return
    arraste.current = null
    salvar({ posicao: { x: a.x, y: a.y } })
  }
  const teclaPuxador = e => {
    const passo = e.shiftKey ? 60 : 20
    const atual = pos || (() => { const c = painel.current.getBoundingClientRect(); return { x: c.left, y: c.top } })()
    const mapa = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }
    if (e.key === 'Home') { e.preventDefault(); moverPara(null) }
    else if (mapa[e.key]) { e.preventDefault(); moverPara({ x: atual.x + mapa[e.key][0], y: atual.y + mapa[e.key][1] }) }
  }

  // Redimensionar puxando as bordas ou os cantos (pedido de Fernando, 29/11/2026). O vídeo é 16:9, então puxar a borda
  // de baixo também muda a largura. A largura fica salva; P, M e G voltam aos tamanhos fixos.
  const redim = useRef(null)
  const limitarLargura = w => Math.round(Math.min(Math.max(w, TV_LARGURA_MIN), Math.max(TV_LARGURA_MIN, window.innerWidth - 16)))
  const comecarRedim = lado => e => {
    if (e.button !== 0) return
    const c = painel.current.getBoundingClientRect()
    redim.current = { lado, x0: e.clientX, y0: e.clientY, w0: c.width, left: c.left, top: c.top, w: c.width }
    setPos({ x: c.left, y: c.top })
    e.currentTarget.setPointerCapture?.(e.pointerId)
    e.preventDefault()
    e.stopPropagation()
  }
  const redimensionar = e => {
    const r = redim.current
    if (!r) return
    const dx = e.clientX - r.x0, dy = (e.clientY - r.y0) * 16 / 9
    const horizontal = r.lado.includes('e') ? dx : r.lado.includes('w') ? -dx : 0
    const vertical = r.lado.includes('s') ? dy : r.lado.includes('n') ? -dy : 0
    const w = limitarLargura(r.w0 + (Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical))
    r.w = w
    setLargura(w)
    setPos({ x: r.lado.includes('w') ? r.left + r.w0 - w : r.left, y: r.lado.includes('n') ? r.top - (w - r.w0) * 9 / 16 : r.top })
  }
  const soltarRedim = () => {
    const r = redim.current
    if (!r) return
    redim.current = null
    const c = painel.current?.getBoundingClientRect()
    salvar({ largura: r.w, posicao: c ? limitar({ x: c.left, y: c.top }) : null })
  }
  const teclaRedim = e => {
    const passo = { ArrowRight: 20, ArrowDown: 20, ArrowLeft: -20, ArrowUp: -20 }[e.key]
    if (!passo) return
    e.preventDefault()
    const w = limitarLargura((largura || painel.current.getBoundingClientRect().width) + (e.shiftKey ? passo * 3 : passo))
    setLargura(w)
    salvar({ largura: w })
  }
  const escolherTamanho = id => { setLargura(null); salvar({ tamanho: id, largura: null }) }

  const salvar = mudanca => setPref(atual => { const nova = { ...atual, ...mudanca }; gravarPreferencia(nova); return nova })
  const escolher = id => { setTentativa(0); setEstado('carregando'); setCanalId(id); salvar({ canal: id }) }
  // Tentar novamente recomeça do zero, mas com dado novo do robô — não com o mesmo vídeo que acabou de falhar.
  const tentarNovamente = () => { setForcarRobo(v => v + 1); escolher(canalId) }
  const fechar = () => {
    setAberta(false)
    ;[...document.querySelectorAll('[data-tv-trigger]')].find(b => b.offsetParent)?.focus()
  }
  if (!aberta) return null

  const comVideo = fonte?.url
  // Sem vídeo na tela quando acabou o sinal: o iframe sai e entra a caixa de Tentar novamente.
  const mostrarVideo = comVideo && estado !== 'indisponivel'
  // Selo "Ao vivo" só quando o robô confirmou a transmissão no ar; escolher o canal não prova que há live.
  const aoVivoConfirmado = fonte?.tipo === 'video'
  const tamanho = TV_TAMANHOS.find(t => t.id === pref.tamanho)
  return createPortal(
    <section ref={painel} className="tv-dock" role="dialog" aria-label="TV ao vivo" tabIndex={-1}
      style={{ '--tv-largura': `${largura || tamanho.largura}px`, ...(base ? { '--tv-base': `${base}px` } : {}), ...(pos ? { left: pos.x, top: pos.y, bottom: 'auto' } : {}) }}
      onKeyDown={e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); fechar() } }}>
      <header className="tv-dock-bar" onPointerDown={comecarArraste} onPointerMove={arrastar} onPointerUp={soltar} onPointerCancel={soltar}
        onDoubleClick={e => { if (!e.target.closest('button')) moverPara(null) }}>
        <button type="button" className="tv-dock-grip" aria-label="Mover TV: arraste ou use as setas; Home volta ao canto" title="Arraste para mover"
          onKeyDown={teclaPuxador}>⠿</button>
        <span className="tv-dock-title">{aoVivoConfirmado ? <><b className="tv-dock-live">Ao vivo</b> {canal.nome}</> : canal ? canal.nome : 'TV ao vivo'}</span>
        <div className="tv-dock-tools">
          {canal && <div role="group" aria-label="Tamanho da TV">
            {TV_TAMANHOS.map(t => <button key={t.id} type="button" className="tv-dock-size" aria-pressed={!largura && t.id === tamanho.id}
              aria-label={`TV ${t.nome.toLowerCase()}`} title={t.nome} onClick={() => escolherTamanho(t.id)}>{t.rotulo}</button>)}
          </div>}
          {mostrarVideo && document.fullscreenEnabled && <button type="button" aria-label="Ver em tela cheia" title="Tela cheia"
            onClick={() => video.current?.requestFullscreen?.().catch(() => {})}>⛶</button>}
          <button type="button" aria-label="Fechar TV" title="Fechar" onClick={fechar}>×</button>
        </div>
      </header>
      <div className="tv-dock-channels" role="group" aria-label="Canal">
        {TV_CANAIS.map(c => <button key={c.id} type="button" aria-pressed={c.id === canalId} onClick={() => escolher(c.id)}>
          <b>{c.nome}</b><small>{c.idioma}{!canal && c.id === pref.canal ? ' · último assistido' : ''}</small>
        </button>)}
      </div>
      {canal ? <>
        <div className="tv-dock-screen">
          {mostrarVideo ? <iframe ref={video} key={`${canal.id}-${tentativa}-${fonte.url}`} src={fonte.url} title={`${canal.nome} ao vivo no YouTube`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox" />
            : estado === 'indisponivel' ? <div className="tv-dock-retry" role="status">
              <p>Sem sinal disponível para {canal.nome} no momento.</p>
              <button type="button" onClick={tentarNovamente}>Tentar novamente</button>
            </div>
            : <p className="tv-dock-aviso" role="status">{!fonte ? 'Procurando a transmissão ao vivo…'
              : fonte.tipo === 'sem-live' ? `A ${canal.nome} não está ao vivo no YouTube agora. Quando começar uma transmissão, ela aparece aqui sozinha.`
                : `A transmissão de agora da ${canal.nome} só pode ser vista no YouTube.`}</p>}
        </div>
        {mostrarVideo && <p className="tv-dock-note" role="status">{estado === 'carregando' ? 'Conectando ao sinal…'
          : estado === 'aguardando' ? 'Se a reprodução não começar, toque no play do próprio vídeo.'
          : estado === 'reproduzindo' ? 'Começa sem som: toque no ícone de som do vídeo.'
          : 'A nova tentativa acontece aqui no Painel.'}</p>}
      </> : <p className="tv-dock-note">Escolha o canal para começar. O vídeo só carrega depois da escolha.</p>}
      {/* Sem alças em cima: a barra de cima move a TV e tem os botões de tamanho e fechar. */}
      {['s', 'e', 'w', 'se', 'sw'].map(lado => {
        const props = { className: `tv-dock-resize tv-dock-resize-${lado}`, onPointerDown: comecarRedim(lado), onPointerMove: redimensionar, onPointerUp: soltarRedim, onPointerCancel: soltarRedim }
        return lado === 'se'
          ? <button key={lado} type="button" {...props} aria-label="Redimensionar TV: puxe as bordas ou use as setas" title="Puxe para mudar o tamanho" onKeyDown={teclaRedim} />
          : <span key={lado} aria-hidden="true" {...props} />
      })}
    </section>, document.body)
}
