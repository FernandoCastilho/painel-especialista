import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Ícone "?" com explicação: abre ao passar o mouse, ao focar pelo teclado ou ao tocar/clicar (fixa).
// `fixed`: o balão sai do contêiner (portal no corpo da página) e se posiciona pela janela, para não ser cortado nem ficar atrás de células de uma tabela com rolagem.
// `areaRef`: elemento vizinho que também abre o balão sob o mouse (ex.: o cartão do dólar); o clique nele segue sendo dele e fecha o balão.
// `aoMudar(aberto)`: avisa quem usa, para mostrar algo junto com o balão.
// `icone` e `className`: outro gatilho com o mesmo comportamento (ex.: a lâmpada do resumo executivo, em Lampada.jsx).
export default function Help({ label, align = 'left', wide = false, fixed = false, portalTarget, icone = '?', className = '', areaRef, aoMudar, children }) {
  const [pinned, setPinned] = useState(false)
  const [hover, setHover] = useState(false)
  const ref = useRef(null)
  const id = useId()
  // foco dentro do balão (ex.: campo da calculadora da Finimp) o mantém aberto, mesmo se o mouse sair dele
  const [focusIn, setFocusIn] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const show = !dismissed && (pinned || hover || focusIn)
  const popRef = useRef(null)
  // Toque abre só no clique: abrir já no foco punha um balão alto por cima do botão antes de o dedo soltar, e ele fechava sozinho.
  const toque = useRef(false)
  const mobile = typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 560px)').matches
  const [shift, setShift] = useState(0)
  const [pos, setPos] = useState(null)
  // Balões longos ("wide", ex.: gráficos com "Como ler") também flutuam pela janela, como os de tabela.
  const floating = (fixed || wide) && !mobile
  // O balão flutuante fica fora do "?": um intervalo curto deixa o mouse atravessar até ele sem fechar.
  const leaveTimer = useRef(null)
  const enter = () => { clearTimeout(leaveTimer.current); setDismissed(false); setHover(true) }
  const leave = () => { clearTimeout(leaveTimer.current); leaveTimer.current = setTimeout(() => setHover(false), floating ? 220 : 0) }
  useEffect(() => () => clearTimeout(leaveTimer.current), [])
  useEffect(() => { aoMudar?.(show) }, [show, aoMudar])
  useEffect(() => {
    const area = areaRef?.current
    if (!area || mobile) return
    // Pausa curta: o mouse só de passagem pelo cartão não abre o balão.
    const entrar = (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(leaveTimer.current); leaveTimer.current = setTimeout(() => { setDismissed(false); setHover(true) }, 200) }
    const sair = () => { clearTimeout(leaveTimer.current); leaveTimer.current = setTimeout(() => setHover(false), 220) }
    const clicar = (e) => { if (e.target instanceof Node && ref.current?.contains(e.target)) return; clearTimeout(leaveTimer.current); setPinned(false); setHover(false) }
    area.addEventListener('pointerenter', entrar)
    area.addEventListener('pointerleave', sair)
    area.addEventListener('click', clicar)
    return () => { area.removeEventListener('pointerenter', entrar); area.removeEventListener('pointerleave', sair); area.removeEventListener('click', clicar) }
  }, [areaRef, mobile])
  // um balão aberto por vez: abrir outro "?" fecha este na hora (sem esperar o intervalo de saída)
  useEffect(() => {
    if (!show) return
    window.dispatchEvent(new CustomEvent('help-open', { detail: id }))
    const other = (e) => { if (e.detail !== id) { clearTimeout(leaveTimer.current); setHover(false); setPinned(false); setFocusIn(false) } }
    window.addEventListener('help-open', other)
    return () => window.removeEventListener('help-open', other)
  }, [show, id])

  // Mantém o balão dentro da janela (perto da borda direita ou esquerda ele deslocava para fora da tela).
  useLayoutEffect(() => {
    if (floating) return
    if (!show || !popRef.current) return setShift(0)
    const r = popRef.current.getBoundingClientRect()
    const base = r.left - shift
    const w = r.width
    const max = window.innerWidth - 8
    setShift(base + w > max ? max - (base + w) : base < 8 ? 8 - base : 0)
  }, [show]) // eslint-disable-line react-hooks/exhaustive-deps

  // Balão "fixed" (tabelas e gráficos): portal no corpo da página, ao lado do "?", sem rolagem interna. Começa estreito e alarga
  // (formato retangular, deitado) até caber inteiro na altura da janela; prefere a direita do botão, depois a esquerda, e só então
  // embaixo/em cima. Fecha ao rolar a página.
  useLayoutEffect(() => {
    if (!floating || !show || !ref.current || !popRef.current) return setPos(null)
    const el = popRef.current, b = (areaRef?.current ?? ref.current).getBoundingClientRect()
    const vw = window.innerWidth, vh = window.innerHeight, room = vh - 16
    // Com `areaRef`, o balão fica ao lado da área sempre que couber ali: por cima dela, taparia o que o mouse está lendo.
    const lado = Math.max(vw - 16 - b.right, b.left - 16)
    const maxW = areaRef && lado >= 420 ? lado : Math.max(240, vw - 16)
    let w = Math.min(el.offsetWidth || 290, maxW), h
    for (const cand of [w, 420, 520, 640, 760, 900, maxW]) {
      w = Math.min(cand, maxW)
      el.style.width = `${w}px`
      h = areaRef ? el.scrollHeight + 2 : el.offsetHeight
      if (h <= Math.min(room, areaRef ? room : 440)) break // deitado: alarga até ficar baixo (ou até a largura máxima)
    }
    if (areaRef) h = Math.min(h, room)
    const right = vw - 8 - (b.right + 8), leftRoom = b.left - 8 - 8
    let left
    if (w <= right) left = b.right + 8
    else if (w <= leftRoom) left = b.left - 8 - w
    else left = Math.min(Math.max(8, b.left - 8), Math.max(8, vw - w - 8))
    const side = w <= right || w <= leftRoom
    let top
    if (side) top = Math.min(Math.max(8, b.top + b.height / 2 - h / 2), Math.max(8, vh - 8 - h)) // ao lado, centralizado no botão
    else top = b.bottom + 6 + h <= vh - 8 ? b.bottom + 6 : b.top - 6 - h >= 8 ? b.top - 6 - h : Math.max(8, vh - 8 - h)
    setPos({ top, left, width: w })
  }, [show, floating, areaRef])
  useEffect(() => {
    if (!floating || !show) return
    // Fecha só quando a rolagem tira o "?" do lugar: uma rolagem que não mexe nele (por exemplo, a janela de detalhe
    // terminando de se acomodar) não fecha o balão que acabou de abrir.
    const start = ref.current?.getBoundingClientRect()
    const moved = () => {
      const now = ref.current?.getBoundingClientRect()
      return !start || !now || Math.abs(now.top - start.top) > 2 || Math.abs(now.left - start.left) > 2
    }
    const close = () => { setHover(false); setPinned(false); setFocusIn(false) }
    const onScroll = () => { if (moved()) close() }
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', close) }
  }, [floating, show])

  useEffect(() => {
    if (!pinned) return
    const onDown = (e) => !((typeof Node === 'undefined' || e.target instanceof Node) && ref.current?.contains(e.target)) && !((typeof Node === 'undefined' || e.target instanceof Node) && popRef.current?.contains(e.target)) && setPinned(false)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('pointerdown', onDown)
    }
  }, [pinned])

  useEffect(() => {
    if (!show) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      // Dentro de um modal, ajuda só sob o mouse não toma o Esc do controle com foco.
      const modal = e.target?.closest?.('dialog:modal')
      if (modal && (!modal.contains(ref.current) || (!pinned && !((typeof Node === 'undefined' || e.target instanceof Node) && ref.current?.contains(e.target)) && !((typeof Node === 'undefined' || e.target instanceof Node) && popRef.current?.contains(e.target))))) return
      e.preventDefault()
      e.stopPropagation()
      clearTimeout(leaveTimer.current)
      setDismissed(true)
      setPinned(false)
      setHover(false)
      setFocusIn(false)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [show, pinned])

  // Keep tooltips inside a modal top layer; body portals become inert behind native dialogs.
  const portalRoot = portalTarget || ref.current?.closest('dialog[open]') || (typeof document !== 'undefined' ? document.body : null)

  const pop = (
        <span role="tooltip" id={id} ref={popRef} className={`pop ${align}${wide ? ' wide' : ''}`} style={floating ? { position: 'fixed', zIndex: 70, top: pos?.top ?? -9999, left: pos?.left ?? 0, right: 'auto', maxWidth: 'none', ...(areaRef ? { maxHeight: 'calc(100vh - 16px)', overflowY: 'auto' } : {}), ...(pos?.width ? { width: pos.width } : {}) } : shift ? { transform: `translateX(${shift}px)` } : undefined}
          onPointerEnter={floating ? enter : undefined} onPointerLeave={floating ? leave : undefined}
          onFocus={() => setFocusIn(true)} onBlur={(e) => { if (!((typeof Node === 'undefined' || e.relatedTarget instanceof Node) && popRef.current?.contains(e.relatedTarget))) setFocusIn(false) }}>
          {children}
          {(pinned || fixed) && mobile && <button type="button" className="pop-close" onClick={() => { clearTimeout(leaveTimer.current); setDismissed(true); setPinned(false); setHover(false); setFocusIn(false) }}>Fechar</button>}
        </span>
  )

  return (
    <span
      className={className ? `help ${className}` : 'help'}
      ref={ref}
      onPointerEnter={(e) => !mobile && e.pointerType === 'mouse' && enter()}
      onPointerLeave={areaRef ? undefined : leave}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={show}
        aria-describedby={show ? id : undefined}
        onPointerDown={(e) => { toque.current = e.pointerType === 'touch' }}
        onPointerCancel={() => { toque.current = false }}
        onClick={() => { toque.current = false; setDismissed(false); setPinned((p) => !p) }}
        onFocus={() => { if (toque.current) return; setDismissed(false); setHover(true) }}
        onBlur={() => { toque.current = false; setHover(false) }}
      >
        {icone}
      </button>
      {/* no celular o balão vira uma folha fixa na base da tela: vai para o corpo da página, senão a coluna fixa (sticky) das
          linhas de baixo de uma tabela fica por cima dele */}
      {show && pinned && mobile && createPortal(<span className="pop-backdrop" onClick={() => { clearTimeout(leaveTimer.current); setDismissed(true); setPinned(false); setHover(false); setFocusIn(false) }} aria-hidden="true" />, portalRoot)}
      {show && (floating || mobile ? createPortal(pop, portalRoot) : pop)}
    </span>
  )
}
