import ChartComparison from './ChartComparison.jsx'
import { nextChartIndex } from './chartNavigation.js'
import { focoPorTeclado, saidaDeToque, useTocarFora } from './chartToque.js'
import { comparisonSeries } from './comparisonSeries.js'
import Expandable from './Expandable.jsx'
import Estado from './Estado.jsx'
import { mensagemErro } from './erro.js'
import { useEffect, useState } from 'react'
import { CURRENCIES } from './useQuotes.js'
import { centralFull, fromInput, useHistory, useIntraday, useCentralDaily } from './useHistory.js'
import { liveCross, mergeDaily, mergeTicks } from './parity.js'
import { periodChange } from './stats.js'
import { flagSvg } from './flags.js'
import Sparkline from './Sparkline.jsx'
import { formatoComo, picoEVale } from './chartMarcas.js'
import { Plot, useWidth, fmtTime } from './HistoryChart.jsx'
import { dataTimestamp } from './dataTimestamp.js'
import { marketDate } from './marketReturns.js'
import { brl, pct, toneOf, NAMES, useWindow, Arrow } from './resumoFormat.jsx'

// Paridade entre duas moedas à escolha: base à esquerda, cotada à direita (padrão EUR/USD, convenção de mercado).
// Valor ao vivo e minigráfico saem das séries em reais de cada moeda.
const cross = (v, q) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: v >= 100 ? 2 : v >= 1 ? 4 : 6, maximumFractionDigits: v >= 100 ? 2 : v >= 1 ? 4 : 6 })} ${q}`
function PairSelect({ value, onChange, label }) {
  return (
    <select className="pair-sel" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
    </select>
  )
}
export function ParityTile({ quotes, spark, onOpen, color }) {
  const [base, setBase] = useState('EUR')
  const [quote, setQuote] = useState('USD')
  const pick = (which, v) => {
    // moedas iguais não fazem paridade: troca a outra ponta
    if (which === 'base') {
      if (v === quote) setQuote(base)
      setBase(v)
    } else {
      if (v === base) setBase(quote)
      setQuote(v)
    }
  }
  const w = useWindow(spark)
  const dia = !!spark.intraday
  const bh = useHistory(base, w.start, w.end, dia)
  const qh = useHistory(quote, w.start, w.end, dia)
  const bi = useIntraday(base, spark.day ? fromInput(spark.day) : fromInput(marketDate(Date.now())), !dia)
  const qi = useIntraday(quote, spark.day ? fromInput(spark.day) : fromInput(marketDate(Date.now())), !dia)
  const [a, b] = dia ? [qi, bi] : [qh, bh]
  const pts = a.status === 'ok' && b.status === 'ok' ? (dia ? mergeTicks : mergeDaily)(a.data.points, b.data.points, true) : []
  const change = periodChange(pts)
  const p = liveCross(quotes?.[base], quotes?.[quote])
  const hasDay = !!p && Number.isFinite(p.pct) && p.comparable !== false && !quotes[base].fallback && !quotes[quote].fallback
  const trend = toneOf(hasDay ? p.pct : change)
  const eurUsd = base === 'EUR' && quote === 'USD'
  const [big, setBig] = useState(false)
  return (
    <>
    <div style={{ '--series': color }} className="tile wide pair-tile">
      <span className="tile-head">
        <span className="flag" aria-hidden="true" dangerouslySetInnerHTML={{ __html: flagSvg(base, 'width="26" height="18"') }} />
        <PairSelect value={base} onChange={(v) => pick('base', v)} label="Moeda base" />
        <span className="pair-slash" aria-hidden="true">/</span>
        <PairSelect value={quote} onChange={(v) => pick('quote', v)} label="Moeda cotada" />
        <span className="flag" aria-hidden="true" dangerouslySetInnerHTML={{ __html: flagSvg(quote, 'width="26" height="18"') }} />
        <button type="button" className="more" onClick={() => (eurUsd ? onOpen('PAR') : pts.length > 1 && setBig(true))}>Detalhes ›</button>
      </span>
      <span className="tile-body">
        <span className="tile-num">
          <span className="tile-price">{p ? cross(p.main, quote) : '—'}</span>
          {hasDay ? (
            <span className={`pct ${trend}`}>
              <Arrow v={p.pct} /> {pct(p.pct)}
            </span>
          ) : (
            p && <small className="muted">{p.comparable === false ? 'var. do dia indisponível: cotações de horários distintos' : 'var. do dia indisponível'}</small>
          )}
          <small className="muted">{NAMES[quote]} por 1 {NAMES[base].toLowerCase()}{(a.stale || b.stale) && ' · última série disponível'}</small>
        </span>
        {pts.length > 0 && <span className="tile-spark expandable" role="button" tabIndex={0} title="Ampliar" onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && pts.length > 1) { e.preventDefault(); setBig(true) } }} onClick={() => pts.length > 1 && setBig(true)}>
          <Sparkline points={pts} tone={change != null ? toneOf(change) : trend} fmt={formatoComo('0,0000')} />
        </span>}
      </span>
          <small className="muted tile-period">
            {spark.label}
            {change != null ? <span className={`pct ${toneOf(change)}`}> {pct(change)}</span> : spark.intraday && (a.status === 'error' || b.status === 'error' ? ' · falha na consulta' : a.status === 'empty' || b.status === 'empty' ? ' · sem amostras em comum' : ' · variação indisponível')}
          </small>
    </div>
    {big && (
      <Expandable modal label="Detalhes da taxa cruzada" onClose={() => setBig(false)}>
        <div className="resumo-chart big">
          <h3>{base}/{quote} <small className="muted">· {spark.label}</small>{change != null && <span className={`pct ${toneOf(change)}`}> {pct(change)}</span>}</h3>
          {(a.stale || b.stale) && <p className="status stale" role="status">Não foi possível atualizar. Paridade calculada com a última série disponível.</p>}
          <Wide render={(wv) => <Plot points={pts} width={wv} color={color} code={`par-${base}-${quote}-${spark.id}`} intraday={dia} fmt={(v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} vfmt={(v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} labels label={`${base}/${quote}`} />} />
        </div>
      </Expandable>
    )}
    </>
  )
}

// Último valor (%) no fim de cada linha, afastado na vertical para os rótulos não se sobreporem.
function endLabels(norm, y) {
  const items = norm.map((s) => ({ code: s.code, color: s.color, y: y(s.pts.at(-1).v), text: pct(s.pts.at(-1).v) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < items.length; i++) if (items[i].y - items[i - 1].y < 13) items[i].y = items[i - 1].y + 13
  return items
}

// Pico e vale de cada linha (em % do período), sem encostar no rótulo final nem em outro rótulo já posto.
function picosEVales(norm, x, y, limite) {
  const out = []
  for (const s of norm) {
    const xs = s.pts.map((p) => x(p.t))
    for (const { i, vale } of picoEVale(s.pts.map((p) => p.v), xs, limite)) {
      const px = xs[i], py = y(s.pts[i].v) + (vale ? 16 : -8)
      if (px > limite || out.some((o) => Math.abs(o.x - px) < 56 && Math.abs(o.y - py) < 14)) continue
      out.push({ key: `${s.code}-${i}`, x: px, y: py, color: s.color, text: pct(s.pts[i].v) })
    }
  }
  return out
}

// Linhas sobrepostas em variação % desde o início do período (escalas diferentes ficam comparáveis).
function MultiPlot({ series, width, intraday, history = series }) {
  const H = 240
  const M = { t: 12, r: 64, b: 28, l: 52 }
  const [hover, setHover] = useState(null)
  const svgRef = useTocarFora(hover != null, setHover)
  const norm = series.map((s) => ({ ...s, pts: s.points.map((p) => ({ t: p.t, v: (p.bid / s.points[0].bid - 1) * 100, bid: p.bid })) }))
  const all = norm.flatMap((s) => s.pts)
  const t0 = Math.min(...all.map((p) => p.t))
  const t1 = Math.max(...all.map((p) => p.t))
  let lo = Math.min(0, ...all.map((p) => p.v))
  let hi = Math.max(0, ...all.map((p) => p.v))
  const pad = Math.max(hi - lo, 0.2) * 0.12
  lo -= pad
  hi += pad
  const iw = width - M.l - M.r
  const ih = H - M.t - M.b
  const x = (t) => M.l + (t1 === t0 ? iw / 2 : ((t - t0) / (t1 - t0)) * iw)
  const y = (v) => M.t + (1 - (v - lo) / (hi - lo)) * ih
  const yTicks = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4)
  const nx = width < 420 ? 3 : 5
  const xTicks = Array.from({ length: nx }, (_, i) => t0 + ((t1 - t0) * i) / (nx - 1))
  const fmtX = (t) => (intraday ? fmtTime(t) : new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }))
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * width
    setHover(t0 + ((px - M.l) / iw) * (t1 - t0))
  }
  const at = (s, t) => s.pts.reduce((b, p) => (Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b), s.pts[0])
  const times = [...new Set(all.map(p => p.t))].sort((a,b) => a-b)
  const onKey = e => {
    const current = hover == null ? 0 : times.reduce((best,t,i) => Math.abs(t-hover)<Math.abs(times[best]-hover) ? i : best,0)
    const next = nextChartIndex(e.key,current,times.length)
    if (next != null) { e.preventDefault(); setHover(times[next]) }
  }
  return (
    <><ChartComparison margin={M} series={series.map(s=>({key:s.code,name:s.code,points:s.points}))} history={history.map(s=>({key:s.code,points:s.points}))} unavailable={intraday ? 'A visão intradiária não contém histórico anual comparável.' : ''}><svg ref={svgRef} className="hist-svg" viewBox={`0 0 ${width} ${H}`} width="100%" role="img" tabIndex={0} onKeyDown={onKey} onFocus={(e) => { if (focoPorTeclado(e)) setHover(t0) }} aria-label="Variação percentual das moedas selecionadas no período; use setas, Home e End para consultar amostras" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={(e) => { if (!saidaDeToque(e)) setHover(null) }} style={{ touchAction: 'pan-y' }}>
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} stroke="var(--line)" />
          <text x={M.l - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--mut)">{pct(v)}</text>
        </g>
      ))}
      <line x1={M.l} x2={width - M.r} y1={y(0)} y2={y(0)} stroke="var(--mut)" strokeDasharray="4 3" />
      {xTicks.map((t, i) => (
        <text key={i} x={x(t)} y={H - 8} textAnchor={i === 0 ? 'start' : i === nx - 1 ? 'end' : 'middle'} fontSize="11" fill="var(--mut)">{fmtX(t)}</text>
      ))}
      {norm.map((s) => (
        <path key={s.code} d={s.pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('')} fill="none" stroke={s.color} strokeWidth="2" strokeLinejoin="round" />
      ))}
      {picosEVales(norm, x, y, width - M.r - 56).map((l) => (
        <text key={l.key} x={l.x} y={l.y} textAnchor="middle" className="vlabel" fill={l.color} pointerEvents="none">{l.text}</text>
      ))}
      {endLabels(norm, y).map((l) => (
        <text key={l.code} x={width - M.r + 6} y={l.y} dy="0.32em" fontSize="11" fontWeight="700" fill={l.color} pointerEvents="none">{l.text}</text>
      ))}
      {hover != null && (
        <g>
          <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={H - M.b} stroke="var(--mut)" />
          {norm.map((s) => {
            const p = at(s, hover)
            return <circle key={s.code} cx={x(p.t)} cy={y(p.v)} r="3.5" fill={s.color} />
          })}
          {(() => {
            const bw = 150, bh = 22 + norm.length * 18
            const hx = x(hover)
            const bx = hx + 10 + bw > width - 4 ? hx - 10 - bw : hx + 10
            const p0 = at(norm[0], hover)
            return (
              <g pointerEvents="none">
                <rect x={bx} y={M.t} width={bw} height={bh} rx="8" fill="var(--card, #161b22)" stroke="var(--line)" opacity="0.96" />
                <text className="comparison-tooltip-time" x={bx + 10} y={M.t + 16} fontSize="11" fill="var(--mut)">{intraday ? fmtTime(p0.t) : new Date(p0.t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</text>
                {norm.map((s, k) => {
                  const p = at(s, hover)
                  const d = s.code === 'JPY' ? 4 : 4
                  return (
                    <text key={s.code} x={bx + 10} y={M.t + 34 + k * 18} fontSize="12" fill="var(--fg)">
                      <tspan fill={s.color} fontWeight="700">{s.code}</tspan>
                      <tspan dx="6">{p.bid.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })}</tspan>
                      <tspan dx="6" fill={p.v > 0 ? 'var(--up)' : p.v < 0 ? 'var(--down)' : 'var(--mut)'}>{pct(p.v)}</tspan>
                    </text>
                  )
                })}
              </g>
            )
          })()}
        </g>
      )}
    </svg></ChartComparison><p className="chart-access-text" role="status" aria-live="polite">{hover != null && `${fmtX(hover)} · ${norm.map(s => s.code + ': ' + pct(at(s,hover).v)).join(' · ')}`}</p></>
  )
}

// Gráfico do Resumo: moedas escolhidas nos botões (várias ao mesmo tempo) e o período dos botões Dia/Semana/Mês/Ano.

// Tela ampliada (mesmo visual do detalhe das moedas).
function Overlay({ onClose, children }) {
  useEffect(() => {
    const onKey = (ev) => ev.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    document.body.classList.add('no-scroll')
    return () => { document.removeEventListener('keydown', onKey); document.body.classList.remove('no-scroll') }
  }, [onClose])
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(ev) => ev.stopPropagation()}>
        <button type="button" className="sheet-close" onClick={onClose} aria-label="Fechar">×</button>
        {children}
      </div>
    </div>
  )
}

// Mede a largura disponível e desenha o gráfico nela.
function Wide({ render }) {
  const [ref, width] = useWidth()
  return <div ref={ref}>{width > 0 ? render(width) : null}</div>
}

export function ResumoChart({ colors, spark, selection: sel, onSelection: setSel, onPrevious, comparison = false }) {
  const w = useWindow(spark)
  const dia = !!spark.intraday
  // hooks em número fixo (uma consulta por moeda; ficam em cache)
  const hs = CURRENCIES.map((c) => useHistory(c.code, w.start, w.end, dia)) // eslint-disable-line react-hooks/rules-of-hooks
  const is = CURRENCIES.map((c) => useIntraday(c.code, spark.day ? fromInput(spark.day) : fromInput(marketDate(Date.now())), !dia)) // eslint-disable-line react-hooks/rules-of-hooks
  const [ref, width] = useWidth()
  const central = useCentralDaily()
  const toggle = (code) => setSel((s) => (s.includes(code) ? (s.length > 1 ? s.filter((c) => c !== code) : s) : CURRENCIES.map((c) => c.code).filter((c) => c === code || s.includes(c))))
  const rows = CURRENCIES.map((c, k) => {
    const st = dia ? is[k] : hs[k]
    return { code: c.code, color: colors?.[c.code], st, points: st.status === 'ok' ? st.data.points : [], source: st.data?.source }
  }).filter((r) => sel.includes(r.code))
  const { available: ready, comparable, incomplete } = comparisonSeries(rows)
  const staleCodes = rows.filter((r) => r.st.stale).map((r) => r.code)
  const incompleteNote = incomplete.length > 0 && <Estado tipo="aviso">{incomplete.map((r) => `${r.code}: ${r.points.length === 1 ? `uma cotação no período (${brl(r.points[0].bid)}); aguardando outra para calcular variação` : r.st.status === 'empty' ? 'sem amostras na data selecionada' : r.st.error ? `histórico indisponível · ${mensagemErro(r.st.error)}` : 'aguardando cotações'}`).join(' · ')}</Estado>
  const staleNote = staleCodes.length > 0 && <Estado tipo="aviso">Não foi possível atualizar {staleCodes.join(', ')}. Mantida a última série disponível.</Estado>
  const qualityRows = rows.filter(r => r.st.warning)
  const qualityNote = qualityRows.length > 0 && <Estado tipo="aviso">{qualityRows.map(r => `${r.code}: ${r.st.warning}`).join(' · ')}</Estado>
  const failed = rows.every((r) => r.st.status === 'error')
  const one = rows.length === 1
  const r0 = rows[0]
  const chg = (r) => periodChange(r.points)
  const [big, setBig] = useState(false)
  const chart = (wv) => (
        ready.length > 0 && (one || comparable.length > 0) ? (
          one ? (
            <Plot points={r0.points} history={dia ? undefined : centralFull(central.data, r0.code, r0.source)} width={wv} color={r0.color} code={`rs-${r0.code}-${spark.id}`} intraday={dia} fmt={(v) => brl(v)} vfmt={(v) => v.toLocaleString('pt-BR', { minimumFractionDigits: v < 0.1 ? 5 : 4, maximumFractionDigits: v < 0.1 ? 5 : 4 })} labels label={`${r0.source ?? r0.code}/BRL`} />
          ) : (
            <MultiPlot series={comparable} history={comparable.map(s=>({...s,points:dia ? s.points : centralFull(central.data,s.code,s.source)}))} width={wv} intraday={dia} />
          )
        ) : (
          <div className="placeholder" style={{ height: 120 }}>
            {failed ? 'Histórico indisponível no momento.' : rows.some((r) => r.st.status === 'loading') ? 'Carregando…' : dia ? 'Sem amostras na data selecionada. Isso não confirma fechamento do mercado.' : 'Histórico indisponível no momento.'}
          </div>
        )
  )
  return (
    <>
    <div className="resumo-chart">
      <div className="sec-head">
        <h3 className={comparison ? '' : 'expandable'} tabIndex={comparison ? undefined : 0} onKeyDown={(e) => { if (!comparison && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setBig(true) } }} onClick={() => !comparison && setBig(true)} role={comparison ? undefined : 'button'} title={comparison ? undefined : 'Ampliar'}>
          {one ? <>{`${r0.source ?? r0.code}/BRL`} <small className="muted">· {spark.label}</small>{chg(r0) != null && <span className={`pct ${toneOf(chg(r0))}`}> {pct(chg(r0))}</span>}</> : <>Variação no período <small className="muted">· {spark.label}</small></>}
          {!comparison && <span className="muted" aria-hidden="true"> ›</span>}
        </h3>
        {comparison && <div className="chips" role="group" aria-label="Moedas do gráfico (escolha uma ou mais)">
          {CURRENCIES.map((c) => (
            <button key={c.code} type="button" aria-pressed={sel.includes(c.code)} style={sel.includes(c.code) ? { borderColor: colors?.[c.code] } : undefined} onClick={() => toggle(c.code)}>
              {sel.includes(c.code) && <i className="chip-dot" style={{ background: colors?.[c.code] }} aria-hidden="true" />}
              {c.code}
            </button>
          ))}
        </div>}
      </div>
      {!one && (
        <p className="chart-legend">
          {rows.map((r) => (
            <span key={r.code}><i className="chip-dot" style={{ background: r.color }} aria-hidden="true" />{r.code} {chg(r) != null && <b className={`pct ${toneOf(chg(r))}`}>{pct(chg(r))}</b>}</span>
          ))}
        </p>
      )}
      <p className="chart-basis">{one && r0.points.length ? `Desde a 1ª amostra: ${dataTimestamp(r0.points[0].t)} até ${dataTimestamp(r0.points.at(-1).t)}. ` : 'Comparação normalizada desde a primeira amostra disponível de cada série. '}A variação deste gráfico não é o Δ dia da fonte contra o fechamento anterior. Horários em Brasília; amostras podem ter lacunas.</p>
      {staleNote}
      {qualityNote}
      {incompleteNote}
      {dia && rows.some(r => r.st.previousDay) && <button type="button" className="btn" onClick={() => onPrevious(rows.map(r => r.st.previousDay).filter(Boolean).sort().at(-1))}>Ver último dia anterior com amostras disponíveis</button>}
      <div ref={ref}>
        {chart(width)}
      </div>
      <footer className="terminal-chart-source muted">{rows.filter(r => r.st.data).map(r => r.code + ': ' + (dia ? `${r.points.length} amostra${r.points.length === 1 ? '' : 's'} · última amostra em ${dataTimestamp(r.points.at(-1).t)} · ` : '') + (r.st.data.generatedAt ? 'arquivo gerado em ' + dataTimestamp(r.st.data.generatedAt) : 'data da geração não disponível')).join(' | ')}</footer>
    </div>
    {big && (
      <Overlay onClose={() => setBig(false)}>
        <div className="resumo-chart big">
      <div className="sec-head">
        <h3>
          {one ? <>{`${r0.source ?? r0.code}/BRL`} <small className="muted">· {spark.label}</small>{chg(r0) != null && <span className={`pct ${toneOf(chg(r0))}`}> {pct(chg(r0))}</span>}</> : <>Variação no período <small className="muted">· {spark.label}</small></>}
        </h3>
        {comparison && <div className="chips" role="group" aria-label="Moedas do gráfico (escolha uma ou mais)">
          {CURRENCIES.map((c) => (
            <button key={c.code} type="button" aria-pressed={sel.includes(c.code)} style={sel.includes(c.code) ? { borderColor: colors?.[c.code] } : undefined} onClick={() => toggle(c.code)}>
              {sel.includes(c.code) && <i className="chip-dot" style={{ background: colors?.[c.code] }} aria-hidden="true" />}
              {c.code}
            </button>
          ))}
        </div>}
      </div>
      {!one && (
        <p className="chart-legend">
          {rows.map((r) => (
            <span key={r.code}><i className="chip-dot" style={{ background: r.color }} aria-hidden="true" />{r.code} {chg(r) != null && <b className={`pct ${toneOf(chg(r))}`}>{pct(chg(r))}</b>}</span>
          ))}
        </p>
      )}
          {staleNote}
      {qualityNote}
      {incompleteNote}
          <p className="chart-basis">Variação desde a primeira amostra disponível na janela selecionada; não é o Δ dia da fonte. Horários em Brasília.</p>
          <Wide render={chart} />
        </div>
      </Overlay>
    )}
    </>
  )
}
