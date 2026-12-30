import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './RpnDock.css'

const RpnCalculator = lazy(() => import('./RpnCalculator.jsx'))
const edge = 8
const larguraGaveta = 368 // 360 da gaveta + 8 de respiro (RpnDock.css)
const telaDesktop = '(min-width: 1000px)'
const naoArrasta = 'button, a, input, select, textarea, .rpn-gaveta'

function insideViewport(x, y, panel) {
  return {
    left: Math.max(edge, Math.min(x, window.innerWidth - panel.offsetWidth - edge)),
    top: Math.max(edge, Math.min(y, window.innerHeight - panel.offsetHeight - edge)),
  }
}

// A gaveta abre do lado em que couber; só troca de lado quando o atual não serve mais.
function encaixar(x, y, panel, gaveta, lado) {
  const largura = panel.offsetWidth
  const cabe = { esquerda: x >= larguraGaveta + edge, direita: x + largura + larguraGaveta + edge <= window.innerWidth }
  const outro = lado === 'esquerda' ? 'direita' : 'esquerda'
  const novo = gaveta && !cabe[lado] && cabe[outro] ? outro : lado
  const min = edge + (gaveta && novo === 'esquerda' ? larguraGaveta : 0)
  const max = window.innerWidth - largura - edge - (gaveta && novo === 'direita' ? larguraGaveta : 0)
  return { left: Math.max(min, Math.min(x, max)), top: insideViewport(x, y, panel).top, lado: novo }
}

export default function RpnDock({ active }) {
  const inline = useRef(null), panel = useRef(null), move = useRef(null)
  const previousFloating = useRef(false)
  const [host] = useState(() => document.createElement('div'))
  const [started, setStarted] = useState(active)
  const [floating, setFloating] = useState(false)
  const [position, setPosition] = useState(null)
  const [desktop, setDesktop] = useState(() => window.matchMedia(telaDesktop).matches)
  const [gaveta, setGaveta] = useState(false)
  const solta = floating && desktop
  useLayoutEffect(() => {
    const media = window.matchMedia(telaDesktop), mudar = e => setDesktop(e.matches)
    media.addEventListener('change', mudar)
    return () => media.removeEventListener('change', mudar)
  }, [])
  useLayoutEffect(() => {
    const abrir = e => {
      setStarted(true); setPosition(null)
      setFloating(aberta => e.detail?.alternar ? !aberta : true)
    }
    window.addEventListener('painel:rpn', abrir)
    return () => window.removeEventListener('painel:rpn', abrir)
  }, [])
  // Ao abrir ou fechar a gaveta (e ao mudar o tamanho da janela), tudo continua dentro da tela.
  useLayoutEffect(() => {
    if (!solta || !gaveta) return
    const ajustar = () => {
      const r = panel.current.getBoundingClientRect()
      setPosition(p => encaixar(r.left, r.top, panel.current, true, p?.lado ?? 'esquerda'))
    }
    ajustar()
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [solta, gaveta])

  useLayoutEffect(() => {
    const target = floating ? document.body : inline.current
    if (!target) return
    target.appendChild(host)
    return () => host.remove()
  }, [host, floating])
  useLayoutEffect(() => {
    if (active) setStarted(true)
  }, [active])
  useLayoutEffect(() => {
    if (floating) {
      if (!previousFloating.current && !panel.current?.querySelector('.rpn-workspace')) panel.current?.focus()
      const resize = () => setPosition(pos => pos && panel.current ? { ...pos, ...insideViewport(pos.left, pos.top, panel.current) } : pos)
      window.addEventListener('resize', resize)
      previousFloating.current = true
      return () => window.removeEventListener('resize', resize)
    }
    if (previousFloating.current) {
      previousFloating.current = false
      if (active) host.querySelector('.rpn-float-action')?.focus()
      else document.querySelector('nav [aria-label="Calculadora RPN"]')?.focus()
    }
  }, [active, floating, host])

  const open = () => { setStarted(true); setFloating(true) }
  const close = () => { move.current = null; setFloating(false) }
  const startMove = e => {
    if (e.button !== 0 || (solta && (!(e.target instanceof Node && panel.current.contains(e.target)) || e.target.closest(naoArrasta)))) return
    const rect = panel.current.getBoundingClientRect()
    move.current = { id: e.pointerId, x: e.clientX - rect.left, y: e.clientY - rect.top }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const drag = e => {
    if (move.current?.id !== e.pointerId) return
    const x = e.clientX - move.current.x, y = e.clientY - move.current.y
    setPosition(p => solta ? encaixar(x, y, panel.current, gaveta, p?.lado ?? 'esquerda') : insideViewport(x, y, panel.current))
  }
  return <>
    <div className="rpn-inline" ref={inline} hidden={!active || floating} />
    {(started || active) && createPortal(
      <div ref={panel} className={solta ? 'rpn-float rpn-solta' : floating ? 'rpn-float' : undefined} data-gaveta={solta ? position?.lado ?? 'esquerda' : undefined}
        data-movida={(solta && Boolean(position)) || undefined}
        style={floating && position ? { left: position.left, top: position.top } : undefined}
        onPointerDown={solta ? startMove : undefined} onPointerMove={solta ? drag : undefined}
        onLostPointerCapture={solta ? () => { move.current = null } : undefined}
        role={floating ? 'dialog' : undefined} aria-label={floating ? 'Calculadora RPN flutuante' : undefined}
        tabIndex={floating ? -1 : undefined}
        onKeyDown={e => {
          if (floating && e.key === 'Escape' && !e.defaultPrevented && e.target instanceof Node && panel.current.contains(e.target)) { e.preventDefault(); close() }
        }}>
        {floating && !solta && <header className="rpn-float-bar">
          <span title="Arraste para mover" onPointerDown={startMove} onPointerMove={drag}
            onLostPointerCapture={() => { move.current = null }}>Calculadora RPN</span>
          <button type="button" onClick={close} aria-label={active ? 'Voltar à calculadora na página' : 'Recolher calculadora'}>×</button>
        </header>}
        <Suspense fallback={<p role="status">Carregando calculadora…</p>}>
          <RpnCalculator floating={floating} solta={solta} onFloat={open} onFechar={close} onGaveta={setGaveta} />
        </Suspense>
      </div>, host)}
  </>
}
