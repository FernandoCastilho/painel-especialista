import { useEffect, useRef, useState } from 'react'

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return
    const update = () => setReduced(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return reduced
}

export function useMapFullscreen(containerRef) {
  const [expanded, setExpanded] = useState(false)
  const nativeActive = useRef(false), pending = useRef(false), buttonRef = useRef(null)
  async function toggleFullscreen() {
    if (pending.current) return
    if (expanded) {
      if (document.fullscreenElement === containerRef.current) {
        try { await document.exitFullscreen(); return } catch { return }
      }
      setExpanded(false)
      return
    }
    pending.current = true
    try {
      if (containerRef.current?.requestFullscreen) await containerRef.current.requestFullscreen()
      nativeActive.current = document.fullscreenElement === containerRef.current
      setExpanded(true)
    } catch { setExpanded(true) } // Expanded view also works when the browser denies native fullscreen.
    finally { pending.current = false }
  }
  useEffect(() => {
    const element = containerRef.current
    const sync = () => {
      if (document.fullscreenElement === element && element) { nativeActive.current = true; setExpanded(true) }
      else if (nativeActive.current) { nativeActive.current = false; setExpanded(false) }
    }
    document.addEventListener('fullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      if (element && document.fullscreenElement === element) document.exitFullscreen()?.catch(() => {})
    }
  }, [containerRef])
  useEffect(() => {
    if (!expanded) return
    const overflow = document.body.style.overflow
    const button = buttonRef.current
    document.body.style.overflow = 'hidden'
    button?.focus({ preventScroll: true })
    const keys = e => {
      if (e.defaultPrevented) return
      if (e.key === 'Escape') {
        e.preventDefault()
        if (document.fullscreenElement === containerRef.current) document.exitFullscreen()?.catch(() => {})
        else setExpanded(false)
      }
      if (e.key === 'Tab') {
        const items = [...(containerRef.current?.querySelectorAll('button:not(:disabled), input, summary, [href], [tabindex="0"]') || [])].filter(el => el.getClientRects?.().length !== 0)
        if (!items.length) return
        const first = items[0], last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', keys)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', keys)
      button?.focus({ preventScroll: true })
    }
  }, [expanded, containerRef])
  return { expanded, toggleFullscreen, buttonRef }
}

// One press opens an article; holding opens actions without also following it.
export function useNodeLongPress(onMenu) {
  const pending = useRef(null), suppressed = useRef('')
  const cancel = () => { if (pending.current) clearTimeout(pending.current.timer); pending.current = null }
  useEffect(() => cancel, [])
  return {
    start(id, e, trigger) {
      cancel()
      suppressed.current = ''
      if (!['touch', 'pen'].includes(e.pointerType)) return
      const press = { id, x: e.clientX, y: e.clientY, trigger, timer: null }
      press.timer = setTimeout(() => {
        if (pending.current !== press) return
        suppressed.current = id
        pending.current = null
        onMenu?.(id, { clientX: press.x, clientY: press.y, trigger: press.trigger })
      }, 500)
      pending.current = press
    },
    move(e) { const p = pending.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4) cancel() },
    cancel,
    consume(id, clear = true) { if (suppressed.current !== id) return false; if (clear) suppressed.current = ''; return true },
  }
}
