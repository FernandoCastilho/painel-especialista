import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { canonicalNewsUrl } from './sectorNews.js'
import { canOpenRoute, clamp } from './knowledgeMapBase.js'

export function contextPoint(e) {
  const trigger = e.currentTarget, box = trigger.getBoundingClientRect()
  return { clientX: e.clientX || box.left + box.width / 2, clientY: e.clientY || box.top + box.height / 2, trigger }
}

export function contextPosition(point, width = 280, height = 160) {
  const vw = (typeof document !== 'undefined' && document.documentElement?.clientWidth) || (typeof window !== 'undefined' && window.innerWidth) || 1200
  const vh = (typeof document !== 'undefined' && document.documentElement?.clientHeight) || (typeof window !== 'undefined' && window.innerHeight) || 800
  const maxWidth = Math.max(0, vw - 16)
  return { x: clamp(point.clientX, 8, Math.max(8, vw - Math.min(width, maxWidth) - 8)), y: clamp(point.clientY, 8, Math.max(8, vh - height - 8)), maxWidth }
}

export function NodeContextMenu({ node, point, onClose, onSelect, onOpen, portalTarget }) {
  const menu = useRef(null)
  const [position, setPosition] = useState(() => contextPosition(point))
  const isEntity = node.type === 'entity'
  // Notícias e entidades abrem um site externo; os demais pontos abrem uma página do painel.
  let href = null
  if (node.type === 'news') href = canonicalNewsUrl(node.href)
  else if (isEntity && /^https:\/\//.test(node.href || '')) href = node.href
  const canOpen = node.type === 'news' || isEntity ? Boolean(href) : canOpenRoute(node.route)
  useEffect(() => {
    const el = menu.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    setPosition(contextPosition(point, rect.width, rect.height))
    el.querySelector('[role="menuitem"]:not([aria-disabled="true"])')?.focus({ preventScroll: true })
    const outside = e => { if (!((typeof Node === 'undefined' || e.target instanceof Node) && el.contains(e.target))) onClose() }
    const dismiss = () => onClose()
    // o próprio clique às vezes gera um ajuste de rolagem logo após abrir; rolagem só fecha o menu passado esse instante
    const openedAt = Date.now()
    const dismissScroll = () => { if (Date.now() - openedAt > 250) onClose() }
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', dismissScroll, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('wheel', dismiss, { capture: true, passive: true })
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', dismissScroll, true)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('wheel', dismiss, true)
    }
  }, [point, onClose])
  return createPortal(<div ref={menu} className="km-context-menu" role="menu" aria-label="Ações do ponto" style={{ left: position.x, top: position.y, maxWidth: position.maxWidth }} onContextMenu={e => e.preventDefault()} onKeyDown={e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true) }
    if (e.key === 'Tab') onClose()
    const items = [...menu.current.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')]
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      const at = items.indexOf(document.activeElement)
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
      items[next]?.focus({ preventScroll: true })
    }
  }}>
    <p className="km-context-title">{node.label}</p>
    {href ? <a role="menuitem" href={href} target="_blank" rel="noopener noreferrer" onClick={() => onClose()}>{isEntity ? 'Abrir site oficial ↗' : 'Ir para a página ↗'}</a> : <button type="button" role="menuitem" aria-disabled={!canOpen || undefined} disabled={!canOpen} onClick={() => onOpen(node)}>Ir para a página ↗</button>}
    {!canOpen && <p className="km-context-unavailable">{['category', 'classification'].includes(node.subtype) ? 'Este ponto organiza o mapa e não tem página própria.' : isEntity ? 'Sem site indicado. Pesquise pelo nome.' : 'Página ainda não disponível.'}</p>}
    <button type="button" role="menuitem" onClick={() => { onSelect(node.id); onClose(true) }}>Ver conexões</button>
  </div>, portalTarget || document.fullscreenElement || document.body)
}
