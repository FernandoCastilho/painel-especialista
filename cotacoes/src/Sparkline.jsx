import ChartComparison from './ChartComparison.jsx'
import { useId } from 'react'
import { periodChange } from './stats.js'
import RotulosMini from './RotulosMini.jsx'

// Minigráfico de linha. A cor vem de `tone` (a mesma variação mostrada no quadro): verde se subiu, vermelho se caiu, cinza se estável.
// Sem `tone`, usa a variação do próprio período. Com `base` (fechamento anterior), a linha parte dele: ele ocupa uma faixa fixa à esquerda,
// porque a fonte não informa o horário, e fica fora da seleção por arraste. Com `fmt`, mostra o valor do pico e do vale (com folga em cima e embaixo para o texto).
const FAIXA_BASE = 10
export default function Sparkline({ points, base, tone, height = 44, rate = false, label = 'Minigráfico', fmt }) {
  const gid = useId().replace(/:/g, '')
  const W = 120
  const comBase = Number.isFinite(base)
  if (!points || points.length < (comBase ? 1 : 2)) return <svg viewBox={`0 0 ${W} ${height}`} className="spark" aria-hidden="true" />
  const vals = points.map((p) => p.bid)
  if (comBase) vals.push(base)
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const start = points[0].t, end = points.at(-1).t
  const timed = Number.isFinite(start) && Number.isFinite(end) && end > start
  const x0 = comBase ? FAIXA_BASE : 0
  // Um ponto só (primeira cotação do dia): vai direto do fechamento anterior até a borda direita.
  const x = (i) => points.length < 2 ? W : x0 + (timed ? (points[i].t - start) / (end - start) : i / (points.length - 1)) * (W - x0)
  const pad = fmt ? 12 : 3
  const y = (v) => hi === lo ? height / 2 : pad + (1 - (v - lo) / (hi - lo)) * (height - 2 * pad)
  const inicio = comBase ? `M0.0,${y(base).toFixed(1)}` : ''
  const line = inicio + points.map((p, i) => `${i || inicio ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.bid).toFixed(1)}`).join('')
  const t = tone ?? (periodChange(points) >= 0 ? 'up' : 'down')
  const color = t === 'up' ? 'var(--up)' : t === 'down' ? 'var(--down)' : 'var(--mut)'
  const grafico = (
    <ChartComparison compact rate={rate} margin={{l:x0,r:0,t:3,b:3}} series={[{key:'preview',name:label,points}]}><svg viewBox={`0 0 ${W} ${height}`} className="spark" preserveAspectRatio="none" role="img" aria-label="Minigráfico: arraste para comparar um trecho; o ano anterior depende da cobertura carregada">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.18" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${W},${height}L0,${height}Z`} fill={`url(#${gid})`} />
      <path className="line" style={{ color }} d={line} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg></ChartComparison>
  )
  if (!fmt) return grafico
  return <span className="mini-box spark-box">{grafico}<RotulosMini points={points} fmt={fmt} x={(i) => x(i) / W * 100} y={(i) => y(points[i].bid) / height * 100} /></span>
}
