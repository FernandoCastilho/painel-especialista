import { useEffect, useState } from 'react'
import { ZONES } from './Clock.jsx'
import Flag from './Flag.jsx'
import { OnlineBadge } from './Acessos.jsx'
import { DESK_TABS } from './terminal.js'
import ThemeControl from './ThemeControl.jsx'
import { AvisosButton } from './Avisos.jsx'
import MascotSlot from './MascotSlot.jsx'
import './TopBar.css'
import Nav from './Nav.jsx'
import { useModoCliente } from './modoCliente.js'
import FocusModeToggle from './FocusModeToggle.jsx'

const CLOCKS = [
  ['BRL', 'BRT'],
  ['USD', 'NYC'],
  ['GBP', 'LDN'],
  ['JPY', 'TYO'],
]
const STATE_TEXT = { ok: 'Dados', delayed: 'Dado antigo', idle: 'Fora do horário de coleta', err: 'Sem atualização', loading: 'Carregando' }

const part = (now, tz, opts) => new Intl.DateTimeFormat('pt-BR', { timeZone: tz, hourCycle: 'h23', ...opts }).format(now)

function Clocks() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="topbar-clocks" role="timer" aria-label="Horários de São Paulo, Nova York, Londres e Tóquio">
      {CLOCKS.map(([code, short]) => (
        <span key={code} className="topbar-clock" title={ZONES[code].city}>
          <Flag code={ZONES[code].flag} width={13} height={9} className="topbar-clock-flag" />
          <b>{short}</b>
          {part(now, ZONES[code].tz, { hour: '2-digit', minute: '2-digit', ...(code === 'BRL' ? { second: '2-digit' } : {}) })}
        </span>
      ))}
    </div>
  )
}

// Barra superior do terminal (computador): marca, seções, relógios e estado dos dados.
// Atalho: Alt+1 a Alt+9 (e Alt+0 para a 10ª) trocam de seção (as teclas F1 a F12 ficam com o navegador).
export default function TopBar({ tab, onTab, feed, feedAt, feedLabel, feedTitle }) {
  const [modoCliente, setModoCliente] = useModoCliente()
  useEffect(() => {
    const onKey = (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[0-9]$/.test(e.key)) {
        e.preventDefault()
        { const vis = DESK_TABS.filter((t) => !t.oculto); onTab(vis[(Number(e.key) + 9) % 10]?.id ?? vis[0].id) }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onTab])

  const calculadoras = tab === 'calculadora'

  return (
    <div className={calculadoras ? 'topbar topbar-calculators' : 'topbar'}>
      <div className="topbar-brand" title="Painel Especializado no Mercado">
        <abbr title="Painel Especializado no Mercado" style={{ textDecoration: 'none', cursor: 'help' }}>PME</abbr>
      </div>
      <Nav desktop tab={tab} onTab={onTab} />
      <Clocks />
      <OnlineBadge />
      <div className={`topbar-feed ${feed}`} role="status" title={feedTitle || 'Estado das referências de câmbio'}>
        <span aria-hidden="true" />
        <span className="sr-only">{feedLabel || STATE_TEXT[feed]}{feedAt && feed !== 'loading' ? ` · ${feedAt}` : ''}</span>
        {feed === 'err' && (feedLabel || STATE_TEXT[feed])}
        {feedAt && feed !== 'loading' && feed !== 'err' && <b>{feedAt}</b>}
      </div>
      <ThemeControl />
      <button type="button" className="modo-cliente-toggle" aria-pressed={modoCliente} title={modoCliente ? 'Modo cliente ligado: avisos internos, faixa, TV e Podcast escondidos. Toque para desligar.' : 'Modo cliente: esconde avisos internos, faixa corrida, TV e Podcast para mostrar ao cliente'} onClick={() => setModoCliente(!modoCliente)}>
        Cliente
      </button>
      <AvisosButton className="topbar-info" />
      <span className="laser-slot laser-slot-top" />
      <MascotSlot className={calculadoras ? 'mascot-slot-top mascot-slot-m' : 'mascot-slot-top'} />
      <FocusModeToggle />
    </div>
  )
}
