import { calFlag, calLabel, upcomingHolidays } from './holidays.js'
import Flag from './Flag.jsx'
import { marketDate } from './marketReturns.js'

const today = () => marketDate(Date.now())
const dm = (s) => s.split('-').reverse().join('/')
const dmShort = (s) => { const [, m, d] = s.split('-'); return `${d}/${m}` }
const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
// A data do feriado é civil: usar UTC evita mudar o dia conforme o fuso do navegador.
const weekday = (s) => weekdays[new Date(`${s}T12:00:00Z`).getUTCDay()]
const diffDays = (d, t) => Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${t}T12:00:00Z`)) / 864e5)
const faltam = (diff) => diff === 0 ? 'hoje' : diff === 1 ? 'amanhã' : `em ${diff} dias`
// Na linha do aviso, o formato pedido por Fernando em 24/12/2026: "Feriado 25/12 · Natal BR/EUA - em 1 dia".
const contagem = (diff) => diff === 0 ? 'hoje' : diff === 1 ? 'em 1 dia' : `em ${diff} dias`

// Aviso de feriado: somente o próximo feriado nas praças escolhidas e quantos dias faltam
// (pedido de Fernando, 14/12/2026). A busca vai além de 30 dias para sempre achar o próximo.
export default function HolidayNotice({ hol, pracas = hol.pracas }) {
  const t = today()
  const up = upcomingHolidays(t, 400, pracas, hol.ctx, { includeWeekends: true })
  const first = up[0]
  if (!first) return null
  const doDia = up.filter((u) => u.date === first.date)
  const nomes = [...new Set(doDia.map((u) => u.name))]
  const pracasResumo = doDia.map((u) => ({ BR: 'BR', NY: 'EUA', JP: 'Japão', CN: 'China' }[u.cal] ?? calLabel(u.cal)))
  return (
    <details className="holiday-notice compact">
      <summary aria-label={`Próximo feriado em ${dm(first.date)}, ${weekday(first.date)}, ${faltam(diffDays(first.date, t))}. Mostrar detalhes`}>
        <span className="holiday-icon" aria-hidden="true">▦</span>
        <span className="holiday-linha"><span className="holiday-nome"><b>Feriado {dmShort(first.date)}</b> · {nomes.join(' / ')} {pracasResumo.join('/')}</span><span className="holiday-faltam"> - {contagem(diffDays(first.date, t))}</span></span>
        <span className="holiday-chevron" aria-hidden="true">⌄</span>
      </summary>
      <p role="status">
        <b>Próximo feriado:</b> {dm(first.date)} · {weekday(first.date)} ({faltam(diffDays(first.date, t))}) ·{' '}
        {doDia.map((u, i) => (
          <span key={u.date + u.cal}>
            {i > 0 && ' · '}
            <Flag code={calFlag(u.cal)} width={16} height={11} /> <b>{{ NY: 'EUA (Federal Reserve)', JP: 'Japão' }[u.cal] ?? calLabel(u.cal)}</b>: {u.name}
            {u.cal === 'NY' && ' (sem liquidação em USD)'}
          </span>
        ))}
      </p>
    </details>
  )
}
