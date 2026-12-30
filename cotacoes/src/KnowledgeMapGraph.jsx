import { useEffect, useMemo, useRef, useState } from 'react'
import { createKnowledgeLayout, stepKnowledgeLayout, focusKnowledgeLayout, fitKnowledgeCamera } from './knowledgeLayout.js'
import { clamp, short } from './knowledgeMapBase.js'
import { useNodeLongPress } from './knowledgeMapHooks.js'
import { contextPoint } from './KnowledgeMapMenu.jsx'

export function GraphSurface({ graph, selectedId, onSelect, onActivate = onSelect, onContextMenu, paused, reduced, restart, cameraReset, labels }) {
  const stage = useRef(null)
  const pointers = useRef(new Map())
  const gesture = useRef(null)
  const pinned = useRef(null)
  const cameraRef = useRef({ x: 0, y: 0, k: 1 })
  const cameraMotion = useRef(null), fitted = useRef('')
  const [camera, setCamera] = useState(cameraRef.current)
  const [fitting, setFitting] = useState(false)
  const [size, setSize] = useState({ width: 900, height: 540 })
  const [, draw] = useState(0)
  const [hover, setHover] = useState('')
  const [wake, setWake] = useState(0)
  const hold = useNodeLongPress(onContextMenu)
  useEffect(() => {
    if (!stage.current) return
    const update = () => {
      const r = stage.current?.getBoundingClientRect()
      if (r) setSize(old => old.width === r.width && old.height === r.height ? old : { width: Math.max(240, r.width), height: r.height })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(stage.current)
    return () => observer.disconnect()
  }, [])
  const priorLayout = useRef(null)
  const layout = useMemo(() => {
    const value = createKnowledgeLayout(graph.nodes, graph.links, size.width, size.height)
    const prior = priorLayout.current
    if (selectedId) {
      focusKnowledgeLayout(value, selectedId)
      const previous = new Map(prior?.nodes.map(n => [n.id, n]))
      if (prior?.focusId === selectedId && prior.width === size.width && prior.height === size.height && previous.size === value.nodes.length && value.nodes.every(n => previous.has(n.id))) {
        for (const node of value.nodes) {
          const old = previous.get(node.id)
          for (const key of ['x', 'y', 'vx', 'vy', 'anchorX', 'anchorY']) node[key] = old[key]
        }
      } else for (let n = 0; n < 45; n++) stepKnowledgeLayout(value, { energy: 0.6 })
    } else if (prior?.width === size.width && prior?.height === size.height) {
      const previous = new Map(prior.nodes.map(n => [n.id, n]))
      for (const node of value.nodes) {
        const old = previous.get(node.id)
        if (old) { node.x = old.x; node.y = old.y; node.vx = old.vx; node.vy = old.vy }
      }
    } else {
      for (let n = 0; n < 65; n++) stepKnowledgeLayout(value, { energy: 0.7 })
    }
    priorLayout.current = value
    return value
  }, [graph.nodes, graph.links, size, selectedId])
  const nodeMap = useMemo(() => new Map(layout.nodes.map(n => [n.id, n])), [layout])
  const degrees = useMemo(() => {
    const counts = new Map()
    for (const link of graph.links) for (const id of [link.source, link.target]) counts.set(id, (counts.get(id) || 0) + 1)
    return counts
  }, [graph.links])
  const neighbors = useMemo(() => {
    const id = hover || selectedId
    const ids = new Set(id ? [id] : [])
    for (const link of graph.links) {
      if (link.source === id) ids.add(link.target)
      if (link.target === id) ids.add(link.source)
    }
    return ids
  }, [graph.links, selectedId, hover])
  const fitKey = `${selectedId}|${size.width}|${size.height}|${cameraReset}|${graph.nodes.map(n => n.id).join(',')}`
  const compactFocus = Boolean(selectedId) && size.width <= 600
  const narrowFocus = compactFocus && size.width < 300
  const framing = useMemo(() => ({ padding: { top: 36, right: narrowFocus ? 48 : 64, bottom: 60, left: narrowFocus ? 16 : 24 }, selectedId, labelMaxLength: narrowFocus ? 16 : selectedId && !compactFocus ? 52 : 26, minLabelFontSize: compactFocus ? 11 : 0 }), [selectedId, compactFocus, narrowFocus])
  useEffect(() => () => { stopCamera(false); fitted.current = '' }, [])
  useEffect(() => {
    if (fitted.current === fitKey && !(reduced && cameraMotion.current !== null)) return
    fitted.current = fitKey
    stopCamera()
    const target = fitKnowledgeCamera(layout.nodes, size.width, size.height, framing)
    if (reduced) { changeCamera(target); return }
    setFitting(true)
    const from = cameraRef.current
    let started
    const animate = time => {
      started ??= time
      const t = Math.min(1, (time - started) / 360), ease = 1 - (1 - t) ** 3
      changeCamera({ x: from.x + (target.x - from.x) * ease, y: from.y + (target.y - from.y) * ease, k: from.k + (target.k - from.k) * ease })
      cameraMotion.current = t < 1 ? requestAnimationFrame(animate) : null
      if (t === 1) setFitting(false)
    }
    cameraMotion.current = requestAnimationFrame(animate)
  }, [fitKey, layout, size, framing, reduced])
  useEffect(() => {
    if (paused || reduced) return
    let frame, ticks = 0, last = 0
    const tick = time => {
      if (!document.hidden && time - last >= 30) {
        last = time
        stepKnowledgeLayout(layout, { energy: Math.max(0.035, Math.exp(-ticks / 90)), pinnedId: pinned.current?.id, pinnedPosition: pinned.current })
        ticks++
        draw(n => n + 1)
      }
      if (ticks < 380) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [layout, paused, reduced, restart, wake])
  function changeCamera(value) {
    cameraRef.current = value
    setCamera(value)
  }
  function stopCamera(update = true) { if (cameraMotion.current !== null) cancelAnimationFrame(cameraMotion.current); cameraMotion.current = null; if (update) setFitting(false) }
  function zoom(factor, at) {
    stopCamera()
    const c = cameraRef.current, k = clamp(c.k * factor, 0.15, 4)
    const p = at || { x: size.width / 2, y: size.height / 2 }
    changeCamera({ k, x: p.x - (p.x - c.x) * k / c.k, y: p.y - (p.y - c.y) * k / c.k })
  }
  useEffect(() => {
    const el = stage.current
    const wheel = e => {
      e.preventDefault()
      stopCamera()
      const r = el.getBoundingClientRect(), c = cameraRef.current
      const k = clamp(c.k * Math.exp(-e.deltaY * 0.0015), 0.15, 4)
      const x = e.clientX - r.left, y = e.clientY - r.top
      cameraRef.current = { k, x: x - (x - c.x) * k / c.k, y: y - (y - c.y) * k / c.k }
      setCamera(cameraRef.current)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  function point(e) {
    const r = stage.current.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  function pointerDown(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    stopCamera()
    stage.current.setPointerCapture(e.pointerId)
    const p = point(e)
    pointers.current.set(e.pointerId, p)
    if (pointers.current.size === 2) {
      hold.cancel()
      const [a, b] = [...pointers.current.values()]
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, c = cameraRef.current
      gesture.current = { mode: 'pinch', distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), world: { x: (mid.x - c.x) / c.k, y: (mid.y - c.y) / c.k }, camera: c }
      pinned.current = null
      return
    }
    const id = e.target.closest?.('[data-node-id]')?.getAttribute('data-node-id')
    if (id) { setWake(v => v + 1); hold.start(id, e, e.target.closest('[data-node-id]')) }
    gesture.current = { mode: id ? 'node' : 'pan', id, start: p, camera: cameraRef.current, moved: false }
  }
  function pointerMove(e) {
    if (!pointers.current.has(e.pointerId)) return
    hold.move(e)
    const p = point(e)
    pointers.current.set(e.pointerId, p)
    const g = gesture.current
    if (!g) return
    if (g.mode === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const k = clamp(g.camera.k * Math.hypot(a.x - b.x, a.y - b.y) / g.distance, 0.15, 4)
      changeCamera({ k, x: (a.x + b.x) / 2 - g.world.x * k, y: (a.y + b.y) / 2 - g.world.y * k })
      return
    }
    const dx = p.x - g.start.x, dy = p.y - g.start.y
    if (Math.hypot(dx, dy) > 4) g.moved = true
    if (!g.moved) return
    if (g.mode === 'pan') changeCamera({ ...g.camera, x: g.camera.x + dx, y: g.camera.y + dy })
    if (g.mode === 'node') {
      const n = nodeMap.get(g.id), c = cameraRef.current
      if (n) {
        n.x = clamp((p.x - c.x) / c.k, 20, size.width - 20)
        n.y = clamp((p.y - c.y) / c.k, 20, size.height - 20)
        n.vx = 0; n.vy = 0
        pinned.current = { id: n.id, x: n.x, y: n.y }
        draw(v => v + 1)
      }
    }
  }
  function pointerEnd(e) {
    const g = gesture.current
    hold.cancel()
    pointers.current.delete(e.pointerId)
    const held = g?.id ? hold.consume(g.id, false) : false
    if (e.type !== 'pointercancel' && g?.mode === 'node' && !g.moved && !held) onActivate(g.id)
    if (e.type === 'pointercancel') {
      pointers.current.clear()
      gesture.current = null
    } else if (g?.mode === 'pinch' && pointers.current.size === 1) {
      gesture.current = { mode: 'pan', start: [...pointers.current.values()][0], camera: cameraRef.current, moved: true }
    } else if (pointers.current.size === 0) gesture.current = null
    pinned.current = null
  }
  const labelGeometry = n => {
    const selected = n.id === selectedId
    const r = selected ? 11 : n.type === 'sector' && n.subtype !== 'subsector' ? 8 : n.type === 'news' ? 5 : 6
    const font = selected ? 12 : n.type === 'sector' && n.subtype !== 'subsector' ? 10.5 : 9.5
    const fontSize = Math.max(font * Math.sqrt(camera.k), compactFocus ? 11 : 0) / camera.k
    const text = short(n.label, narrowFocus ? 16 : compactFocus ? 26 : neighbors.has(n.id) ? 52 : 26)
    const width = text.length * fontSize * 0.58, y = n.y + r + 15 / Math.sqrt(camera.k)
    return { fontSize, text, y, box: { x: n.x - width / 2, y: y - fontSize, w: width, h: fontSize * 1.2 } }
  }
  const primary = nodeMap.get(hover || selectedId)
  const labelBoxes = primary ? [labelGeometry(primary).box] : [], nodeLabels = []
  return <div className="km-stage" ref={stage} data-camera-fitting={fitting || undefined} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}>
    <svg className="km-svg" viewBox={`0 0 ${size.width} ${size.height}`} role="group" aria-label="Mapa interativo de setores, conceitos e notícias" onKeyDown={e => {
      if (e.target !== e.currentTarget) return
      if (['+', '='].includes(e.key)) { e.preventDefault(); zoom(1.2) }
      if (e.key === '-') { e.preventDefault(); zoom(1 / 1.2) }
      if (e.key === 'Escape' && !stage.current.closest('.is-fullscreen')) { e.preventDefault(); onSelect('') }
    }} tabIndex={0}>
      <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.k})`}>
        {layout.links.map(link => {
          const a = nodeMap.get(link.source), b = nodeMap.get(link.target)
          const active = (hover || selectedId) && (link.source === (hover || selectedId) || link.target === (hover || selectedId))
          return a && b && <line key={link.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={`km-edge${active ? ' is-active' : ''}${a.type === 'news' || b.type === 'news' ? ' is-news' : ''}${neighbors.size && !active ? ' is-dim' : ''}`}><title>{`${link.label}: ${link.reason}`}</title></line>
        })}
        {layout.nodes.map((n, i) => {
          const selected = n.id === selectedId, active = neighbors.has(n.id)
          const label = labelGeometry(n)
          let showLabel = labels || active || camera.k > 1.65 || n.id.startsWith('sector:') && n.subtype === 'sector' || (degrees.get(n.id) || 0) >= 6
          if (showLabel && !labels && !selected && n.id !== hover) {
            const box = label.box
            if (labelBoxes.some(b => box.x < b.x + b.w + 5 && box.x + box.w + 5 > b.x && box.y < b.y + b.h + 3 && box.y + box.h + 3 > b.y)) showLabel = false
            else labelBoxes.push(box)
          }
          const r = selected ? 11 : n.type === 'sector' && n.subtype !== 'subsector' ? 8 : n.type === 'news' ? 5 : 6
          if (showLabel) nodeLabels.push(<text key={n.id} x={n.x} y={label.y} textAnchor="middle" className={`km-label${selected ? ' is-selected' : ''}${neighbors.size && !active ? ' is-dim' : ''}`} style={{ fontSize: `${label.fontSize}px` }}>{label.text}</text>)
          return <g key={n.id} data-node-id={n.id} className={`km-node km-${n.type}${selected ? ' is-selected' : ''}${neighbors.size && !active ? ' is-dim' : ''}`} transform={`translate(${n.x} ${n.y})`} role="button" tabIndex={selected || !selectedId && i === 0 ? 0 : -1} aria-label={`${n.label} · ${n.type === 'news' ? 'Notícia' : n.type === 'concept' ? 'Conceito' : 'Setor'}`} aria-pressed={selected} aria-haspopup="menu" onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onContextMenu?.(n.id, contextPoint(e)) }} onPointerEnter={e => { if (e.pointerType === 'mouse' && !gesture.current) setHover(n.id) }} onPointerLeave={() => setHover('')} onClick={e => { if (e.detail === 0 && !hold.consume(n.id)) onActivate(n.id) }} onKeyDown={e => {
            if (e.key === 'ContextMenu' || e.key === 'F10' && e.shiftKey) { e.preventDefault(); e.stopPropagation(); onContextMenu?.(n.id, contextPoint(e)); return }
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onActivate(n.id) }
            if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
              e.preventDefault(); e.stopPropagation()
              const next = layout.nodes[(i + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1) + layout.nodes.length) % layout.nodes.length]
              const elements = stage.current.querySelectorAll('[data-node-id]')
              for (const el of elements) if (el.getAttribute('data-node-id') === next.id) { el.focus(); break }
            }
          }}>
            <title>{n.label}</title>
            <circle className="km-hit" r={Math.max(15, 22 / camera.k)} />
            {selected && <circle className="km-halo" r={18} />}
            {n.type === 'news' ? <rect className="km-dot" x={-r} y={-r} width={r * 2} height={r * 2} rx={1.5} transform="rotate(45)" /> : n.type === 'entity' ? <rect className="km-dot" x={-r} y={-r} width={r * 2} height={r * 2} rx={2} /> : <circle className="km-dot" r={r} />}

          </g>
        })}
        <g aria-hidden="true" className="km-label-layer">{nodeLabels}</g>
      </g>
    </svg>
    <div className="km-zoom" aria-label="Zoom do mapa" onPointerDown={e => e.stopPropagation()}>
      <button type="button" aria-label="Aproximar mapa" onClick={() => zoom(1.25)}>+</button>
      <span aria-live="polite">{Math.round(camera.k * 100)}%</span>
      <button type="button" aria-label="Afastar mapa" onClick={() => zoom(0.8)}>−</button>
      <button type="button" aria-label="Centralizar mapa" onClick={() => { stopCamera(); changeCamera(fitKnowledgeCamera(layout.nodes, size.width, size.height, framing)) }}>⌖</button>
    </div>
    <p className="km-hint">Arraste para explorar · notícia: clique para ler · segure ou use botão direito para opções</p>
    {!layout.nodes.length && <div className="km-empty"><strong>Nenhum ponto encontrado</strong><p>Ajuste a busca ou os filtros.</p></div>}
  </div>
}
