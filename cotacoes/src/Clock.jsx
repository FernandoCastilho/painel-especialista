import { useEffect, useState } from 'react'
import { flagSvg } from './flags.js'

// Relógio de cada praça, no fuso do mercado que representa.
// open/close: horário aproximado de negociação local (dias úteis).
export const ZONES = {
  BRL: { flag: 'BRL', city: 'São Paulo', place: 'Brasil', short: 'SP', tz: 'America/Sao_Paulo', open: 9, close: 18 },
  USD: { flag: 'USD', city: 'Nova York', place: 'EUA', short: 'NY', tz: 'America/New_York', open: 8, close: 17 },
  GBP: { flag: 'GBP', city: 'Londres', place: 'Reino Unido', short: 'LDN', tz: 'Europe/London', open: 8, close: 17 },
  JPY: { flag: 'JPY', city: 'Tóquio', place: 'Japão', short: 'TYO', tz: 'Asia/Tokyo', open: 9, close: 17 },
  CNH: { flag: 'CNH', city: 'Xangai', place: 'China', short: 'SHA', tz: 'Asia/Shanghai', open: 9, close: 17 },
}

function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10000)
    return () => clearInterval(id)
  }, [])
  return now
}

const part = (now, tz, opts) => new Intl.DateTimeFormat('pt-BR', { timeZone: tz, ...opts }).format(now)

export function isUsualTradingTime(now, zone) {
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: zone.tz, weekday: 'short' }).format(now)
  if (wd === 'Sat' || wd === 'Sun') return false
  const h = Number(part(now, zone.tz, { hour: '2-digit', hourCycle: 'h23' }))
  return h >= zone.open && h < zone.close
}

function One({ zone, now }) {
  const withinHours = isUsualTradingTime(now, zone)
  const time = part(now, zone.tz, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const status = `${zone.place} (${zone.city}) — ${withinHours ? 'dentro' : 'fora'} do horário habitual de negociação. Feriados e horários especiais não verificados.`
  return (
    <span className="clock-one" role="group" title={status} aria-label={`${zone.place}, ${time}. ${status}`}>
      <span className="clock-flag" aria-hidden="true" dangerouslySetInnerHTML={{ __html: flagSvg(zone.flag, 'width="20" height="14"') }} />
      <span className="clock-text">
        <small>{zone.place}</small>
        <b><span className={`clock-dot${withinHours ? ' is-open' : ''}`} aria-hidden="true" />{time}</b>
      </span>
    </span>
  )
}

export default function Clock({ codes: all, extraCodes = [] }) {
  const now = useNow()
  const codes = all.filter((c) => ZONES[c])
  const extra = extraCodes.filter((c) => ZONES[c] && !codes.includes(c))
  if (!codes.length && !extra.length) return null
  return (
    <div className="clock" role="timer" aria-label={`Horários locais: ${[...codes, ...extra].map((c) => ZONES[c].place).join(', ')}`}>
      {codes.map((c) => <One key={c} zone={ZONES[c]} now={now} />)}
      {extra.length > 0 && (
        <details className="clock-more">
          <summary aria-label={`Mostrar horários de ${extra.map((c) => ZONES[c].place).join(' e ')}`} title={`Outros horários: ${extra.map((c) => ZONES[c].place).join(' e ')}`}>
            <span aria-hidden="true">+</span>
          </summary>
          <div className="clock-more-panel">
            {extra.map((c) => <One key={c} zone={ZONES[c]} now={now} />)}
          </div>
        </details>
      )}
    </div>
  )
}
