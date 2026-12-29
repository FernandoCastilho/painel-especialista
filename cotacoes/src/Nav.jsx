import { useEffect, useLayoutEffect, useId, useRef, useState } from 'react'
import './Nav.css'
// Navegação por abas: barra inferior fixa no celular e no computador (a posição muda só no CSS).
const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p) => <path key={p} d={p} />)}
  </svg>
)

function CalculatorIcon() {
  return <svg className="nav-rpn-icon" viewBox="0 0 36 22" width="34" height="21" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="34" height="20" rx="3" fill="#292b2b" stroke="#a18452" strokeWidth="1.4" />
    <path d="M4 4h28v6H4z" fill="#d7c39b" />
    <rect x="6" y="5" width="19" height="4" rx=".6" fill="#a8b693" />
    <path d="M27 7h3" stroke="#716348" strokeWidth="1.2" />
    <path d="M7 13h2m3 0h2m3 0h2m3 0h2m3 0h2M7 17h2m3 0h2m3 0h2m3 0h2m3 0h2" stroke="#eee9dc" strokeWidth="1.7" strokeLinecap="round" />
    <path d="M7 17h2" stroke="#e7ad54" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M12 17h2" stroke="#86bded" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
}

function LousaIcon() {
  return <svg className="nav-rpn-icon" viewBox="0 0 36 22" width="34" height="21" aria-hidden="true" focusable="false">
    <rect x="1" y="1" width="34" height="18" rx="2.5" fill="#292b2b" stroke="#a18452" strokeWidth="1.4" />
    <rect x="5" y="6.5" width="8" height="6" rx="1" fill="none" stroke="#eee9dc" strokeWidth="1.5" />
    <path d="M14.5 9.5h6m-2-2 2 2-2 2" fill="none" stroke="#e7ad54" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="27" cy="9.5" r="3.4" fill="none" stroke="#86bded" strokeWidth="1.5" />
    <path d="M12 20.8h12" stroke="#d7c39b" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
}
// No computador, estas seções aparecem só pelo desenho, à esquerda do menu.
const DESENHOS = { rpn: CalculatorIcon, lousa: LousaIcon }

export { APP_SECTIONS as TABS } from './appSections.js'
import { APP_SECTIONS as TABS } from './appSections.js'

import { MOBILE_PRIMARY, DESKTOP_PRIMARY, MORE_GROUPS, shortcutTitle } from './navigationPriority.js'
import { useModoCliente } from './modoCliente.js'
const DOTS = ['M5 12h.01M12 12h.01M19 12h.01']
// Abre a TvDock; o nome do evento é TV_EVENTO em tvCanais.js.
const TV = ['M4 7h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z', 'M8 3l4 4 4-4']

// Desktop mostra oito destinos; celular/tablet seis. Mais preserva os demais em grupos.
export default function Nav({ tab, onTab, desktop = false }) {
  const [modoCliente, setModoCliente] = useModoCliente()
  const PRIMARY = (desktop ? DESKTOP_PRIMARY : MOBILE_PRIMARY).filter(id => !modoCliente || id !== 'podcast')
  const [more, setMore] = useState(false)
  const ref = useRef(null), trigger = useRef(null), menu = useRef(null), firstItem = useRef(0)
  const menuId = useId()
  const [mark, setMark] = useState(null)
  // Trocar de seção por outro caminho (endereço, atalho, busca) fecha o Mais.
  useEffect(() => { setMore(false) }, [tab])
  useLayoutEffect(() => {
    if (!desktop || !ref.current) return undefined
    const nav = ref.current
    const place = () => {
      const on = nav.querySelector(':scope > button.on, :scope > .more-tab > button.on')
      if (!on || !on.offsetWidth) return setMark(null)
      const a = on.getBoundingClientRect(), b = nav.getBoundingClientRect()
      setMark({ x: a.left - b.left, y: a.bottom - b.top - 2, w: a.width })
    }
    place()
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
    watch?.observe(nav)
    document.fonts?.ready?.then(place).catch(() => {})
    return () => watch?.disconnect()
  }, [tab, desktop])

  // Configurações fica fora do menu (oculto); abre pelo endereço #config.
  const visiveis = TABS.filter((t) => !t.oculto && (!modoCliente || t.id !== 'podcast'))
  const groups = MORE_GROUPS.map(g => ({ ...g, items: g.ids.filter(id => !PRIMARY.includes(id)).map(id => visiveis.find(t => t.id === id)).filter(Boolean) })).filter(g => g.items.length)
  const secondary = groups.flatMap(g => g.items)
  useEffect(() => {
    if (!more) return
    const onDown = (e) => !((typeof Node === 'undefined' || e.target instanceof Node) && ref.current?.contains(e.target)) && setMore(false)
    const items = [...(menu.current?.querySelectorAll('[role="menuitem"]') || [])]
    items.at(firstItem.current)?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setMore(false); trigger.current?.focus(); return }
      if (e.key !== 'Tab') return
      const focusable = [...(menu.current?.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') || [])]
      if (!focusable.length) return
      const first = focusable[0], last = focusable.at(-1)
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    const onFocus = (e) => !((typeof Node === 'undefined' || e.target instanceof Node) && ref.current?.contains(e.target)) && setMore(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
    }
  }, [more])
  const abrirTv = () => { setMore(false); window.dispatchEvent(new Event('painel:tv')) }
  const menuKey = (event) => {
    if (event.key === 'Tab') return
    const items = [...(menu.current?.querySelectorAll('[role="menuitem"]') || [])]
    if (!items.length) return
    const current = items.indexOf(document.activeElement)
    const next = { ArrowDown: (current + 1) % items.length, ArrowUp: (current - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    items[next].focus()
  }
  return (
    <nav className={desktop ? "topbar-tabs priority-desktop" : "tabs"} aria-label={desktop ? "Navegação principal" : "Seções"} ref={ref}>
      {PRIMARY.map(id => visiveis.find(t => t.id === id)).map((t) => {
        const Desenho = desktop && DESENHOS[t.id]
        return <button key={t.id} type="button" className={`${t.id === tab ? 'on' : ''}${Desenho ? ' nav-rpn-shortcut' : ''}`} aria-current={t.id === tab ? 'page' : undefined} aria-label={Desenho ? t.label : !desktop && (t.mobileLabel || t.compactLabel) ? (t.terminalLabel || t.label) : undefined} title={Desenho ? t.label : shortcutTitle(t.id)} onClick={() => { setMore(false); onTab(t.id) }}>
          {!desktop && <Icon d={t.icon} />}
          {Desenho ? <Desenho /> : <span className={!desktop && t.compactLabel ? 'nav-label-full' : undefined}>{(!desktop && t.mobileLabel) || t.terminalLabel || t.label}</span>}
          {!desktop && t.compactLabel && <span className="nav-label-compact" aria-hidden="true">{t.compactLabel}</span>}
        </button>
      })}
      <div className="more-tab">
        <button type="button" className={secondary.some((t) => t.id === tab) ? 'on' : ''} aria-current={secondary.some((t) => t.id === tab) ? 'page' : undefined} ref={trigger} data-tv-trigger={desktop ? undefined : ''} id={`${menuId}-trigger`} aria-expanded={more} aria-haspopup="menu" aria-controls={more ? menuId : undefined}
          onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); firstItem.current = event.key === 'ArrowUp' ? -1 : 0; setMore(true) } }}
          onClick={() => { firstItem.current = 0; setMore((m) => !m) }}>
          {!desktop && <Icon d={DOTS} />}
          <span>Mais</span>
        </button>
        {more && (
          <div className="more-sheet" ref={menu} id={menuId} role="menu" aria-labelledby={`${menuId}-trigger`} onKeyDown={menuKey}>
            <button type="button" className="more-close" aria-label="Fechar menu Mais" onClick={() => { setMore(false); trigger.current?.focus() }}>×</button>
            {groups.map(group => <div key={group.label} role="group" aria-label={group.label}><div className="more-group-title" aria-hidden="true">{group.label}</div>{group.items.map((t) => (
              <button key={t.id} type="button" role="menuitem" title={shortcutTitle(t.id)} tabIndex={-1} aria-current={t.id === tab ? 'page' : undefined} className={t.id === tab ? 'on' : ''} onClick={() => (setMore(false), trigger.current?.focus(), onTab(t.id))}>
                <Icon d={t.icon} />
                <span>{t.label}</span>
              </button>
            ))}</div>)}
            {/* Modo cliente: esconde avisos internos, faixa corrida, TV e Podcast para mostrar ao cliente. */}
            <div role="group" aria-label="Apresentação"><div className="more-group-title" aria-hidden="true">Apresentação</div>
              <button type="button" role="menuitemcheckbox" aria-checked={modoCliente} tabIndex={-1} onClick={() => { setModoCliente(!modoCliente); setMore(false); trigger.current?.focus() }}>
                <Icon d={['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M1 14h6', 'M9 8h6', 'M17 16h6']} />
                <span>Modo cliente{modoCliente ? ' (ligado)' : ''}</span>
              </button>
            </div>
            {/* No celular o menu de baixo não tem espaço para mais um botão de 44 px: a TV fica no fim do Mais. */}
            {!desktop && !modoCliente && <div role="group" aria-label="Ao vivo"><div className="more-group-title" aria-hidden="true">Ao vivo</div>
              <button type="button" role="menuitem" tabIndex={-1} aria-haspopup="dialog" onClick={() => { trigger.current?.focus(); abrirTv() }}>
                <Icon d={TV} />
                <span>TV ao vivo</span>
              </button>
            </div>}
          </div>
        )}
      </div>
      {desktop && !modoCliente && <button type="button" className="nav-tv" data-tv-trigger aria-haspopup="dialog" aria-label="TV ao vivo" title="TV ao vivo" onClick={abrirTv}>
        <Icon d={TV} />
        <span>TV</span>
      </button>}
      {desktop && <span className="topbar-mark" aria-hidden="true" hidden={!mark} style={mark ? { width: mark.w, translate: `${mark.x}px ${mark.y}px` } : undefined} />}
    </nav>
  )
}
