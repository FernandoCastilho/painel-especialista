import RefreshButton from './RefreshButton.jsx'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { fromInput, useCentralDaily, useIntraday } from './useHistory.js'
import { volDoDia } from './volDoDia.js'
import VolDoDia from './VolDoDia.jsx'
import { marketDate } from './marketReturns.js'
import { marketPreviews } from './marketPreviews.js'
import { linhaDoCartao } from './linhaDoDia.js'
import { upcoming } from './agenda.js'
import Sparkline from './Sparkline.jsx'
import { FINIMP_MARGEM, FINIMP_MODOS, finimpConverte, finimpParidade, ibovSpark, kpiItems, kpiSparks, moedasCabecalho, paridadeSufixoAria, paridadeSufixoVisivel, rangeText, tapeItems, timeWeightedMean } from './terminal.js'
import HelpDialog from './HelpDialog.jsx'
import MoneyInput from './MoneyInput.jsx'
import { parseMoneyInput } from './moneyInput.js'
import Flag from './Flag.jsx'
import RollingNumber from './RollingNumber.jsx'
import { quoteAgeLabel, quoteTimestampShort } from './quoteFreshness.js'

const KPI_CURRENCY_PAIRS = { USD: ['USD', 'BRL'], EUR: ['EUR', 'BRL'], PAR: ['EUR', 'USD'] }
const MARK = { up: '▲', down: '▼', flat: '■' }

// Faixa corrida sob a barra superior (só no computador). Se os itens não cabem, ela rola devagar e pausa sob o mouse.
export function Tape({ quotes, rates, oil, showFxFlags = false }) {
  const items = tapeItems(quotes, rates, oil)
  const box = useRef(null)
  const set = useRef(null)
  const [run, setRun] = useState(false)
  const [secs, setSecs] = useState(60)
  const sig = items.map((i) => `${i.key}${i.value}${i.text ?? ''}`).join('|')
  useLayoutEffect(() => {
    const check = () => {
      if (!box.current || !set.current) return
      const w = set.current.scrollWidth
      setRun(w > box.current.clientWidth + 2)
      setSecs(Math.max(30, Math.round(w / 40)))
    }
    check()
    const ro = new ResizeObserver(check)
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [sig, showFxFlags])
  if (!items.length) return <div className="tape" aria-hidden="true" />
  const list = (hidden) => (
    <div className="tape-set" ref={hidden ? undefined : set} aria-hidden={hidden || undefined}>
      {items.map((i) => (
        <span key={i.key} className="tape-item">
          <b className={showFxFlags && (i.code === 'USD' || i.code === 'EUR') ? 'tape-fx-label' : undefined}>
            {showFxFlags && (i.code === 'USD' || i.code === 'EUR') && <Flag code={i.code} width={16} height={11} />}
            {i.label}
          </b>
          {i.value}
          {i.text && <em className={i.tone}>{i.text}</em>}
          {i.note && (/dado antigo/i.test(i.note)
            ? <em className={`tape-status${/há \d+ min/.test(i.note) ? '' : ' is-relevante'}`} title={i.note}><span className="tape-status-dot" aria-hidden="true" /><span className="sr-only">{i.note}</span></em>
            : <em className="flat">{i.note}</em>)}
        </span>
      ))}
    </div>
  )
  return (
    <div className="tape" ref={box} role="region" aria-label="Cotações e juros de referência" tabIndex={run ? 0 : undefined}>
      <div className={`tape-track${run ? ' run' : ''}`} style={{ '--tape-secs': `${secs}s` }}>
        {list(false)}
        {run && list(true)}
      </div>
    </div>
  )
}

// Minigráficos dos indicadores: o dia atual em cada moeda (arquivo intraday já usado pelo quadro de câmbio). Sem amostras de hoje
// (madrugada, fim de semana), usa o último pregão com amostras, que o arquivo indica em `previousDay`.
function useDaySeries() {
  const today = fromInput(marketDate(Date.now()))
  const usd = useIntraday('USD', today)
  const eur = useIntraday('EUR', today)
  const eurusd = useIntraday('EURUSD', today)
  return {
    series: marketPreviews(usd.retainedPoints, eur.retainedPoints, marketDate(Date.now()), eurusd.retainedPoints),
    amostras: { USD: usd.retainedPoints, EUR: eur.retainedPoints, EURUSD: eurusd.retainedPoints },
  }
}

// Indicadores do topo do Mercado: a linha "Aprender" (com o Conceito do dia), os avisos (`aviso`: feriados)
// e os quadros com o título "Mapa de variação – dia". A linha da última consulta (`status`)
// fica abaixo da tabela do Mercado hoje; aqui só aparece se for passada. Clique num quadro abre o gráfico da moeda ou a aba de juros.
// Enquanto as cotações não chegam (`loading`), os quadros aparecem como formas vazias no lugar de um texto de espera.
export function KpiRow({ quotes, rates, ipca, ibov, macro, colors, onOpen, onRate, goto, status, aviso, loading }) {
  const { series, amostras } = useDaySeries()
  const { data: historico } = useCentralDaily()
  const titulo = useRef(null)
  const referenceId = useId()
  const items = kpiItems(quotes, rates, ipca, ibov)
  const sparks = { ...kpiSparks({ macro, ipca }), IBOV: ibovSpark(ibov) }
  if (!items.length) {
    if (!loading) return <>{status ?? null}{aviso}</>
    return (
      <section className="kpi-block" aria-busy="true">
        <p className="sr-only" role="status">Carregando cotações…</p>
        {aviso}
        <div className="kpis kpis-espera" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((n) => <span key={n} className="kpi kpi-espera" />)}</div>
        {status}
      </section>
    )
  }
  return (
    <section className="kpi-block" aria-labelledby="kpi-title">
      {/* Feriados acima do Mapa de variação (pedido de Fernando, 30/11/2026). */}
      {aviso}
      <div className="kpi-head">
        <h2 ref={titulo} id="kpi-title" className="kpi-title" tabIndex={-1}>Moedas · hoje</h2>
        {moedasCabecalho(quotes) && <span className="kpi-updated">{moedasCabecalho(quotes)}</span>}
      </div>
    <div className="kpis" role="group" aria-label="Indicadores principais">
      {items.map((i, ordem) => {
        const pair = KPI_CURRENCY_PAIRS[i.code]
        const preview = series[i.code]
        const linha = linhaDoCartao(i, { quotes, ibov, amostras, preview, spark: sparks[i.key] })
        const quote = i.code === 'USD' || i.code === 'EUR' ? quotes?.[i.code] : i.direct ? quotes?.EURUSD : null
        const stamp = quoteTimestampShort(quote)
        const age = quote ? quoteAgeLabel(quote) : null
        const stale = age?.state === 'Dado antigo' && age?.tone !== '' && !String(age?.text || '').startsWith('Referência de')
        const staleRelevant = stale && age?.level === 'relevante'
        const staleText = stale ? age.text.replace(/^Dado antigo · /, 'antigo · ') : null
        const freshTime = quote && !stale && Number.isFinite(quote.timestamp) ? new Date(quote.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }) : null
        const quoteDay = quote && Number.isFinite(quote.timestamp) ? new Date(quote.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' }) : null
        const todayDay = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
        const otherDay = quoteDay && quoteDay !== todayDay ? quoteDay : null
        const freshLabel = freshTime ? `${otherDay ? `${otherDay} ` : ''}${freshTime}` : null
        const staleLabel = staleText ? `${staleText}${otherDay ? ` · ${otherDay}` : ''}` : null
        const referenceLabel = quote?.stale ? 'Última válida' : stale ? age.text : 'Cotação'
        const id = quote ? `${referenceId}-${i.code}` : undefined
        // Máxima e mínima do dia, só quando a fonte do card as informa (câmbio, paridade direta e Ibovespa).
        const faixa = rangeText(i.range)
        const posicaoFaixa = i.range && Number.isFinite(i.raw) && i.range.highValue > i.range.lowValue
          ? Math.min(100, Math.max(0, (i.raw - i.range.lowValue) / (i.range.highValue - i.range.lowValue) * 100))
          : null
        const meanInfo = i.key === 'IPCA' && Number.isFinite(i.range?.meanValue) ? { value: i.range.meanValue, label: 'média das leituras 12m' }
          : i.key === 'IBOV' ? (() => { const m = timeWeightedMean(ibov?.series?.ibov?.intraday, i.range?.at ? marketDate(i.range.at) : marketDate(Date.now()), { barMinutes: 5 }); return m ? { ...m, label: `média dos fechamentos de 5 min até ${new Date(m.to).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' })} · atrasado${m.partial ? ' · parcial' : ''}` } : null })()
          : preview && i.range?.at && preview.day === marketDate(i.range.at) && (i.code !== 'PAR' || i.direct) && preview.source !== 'EUR/BRL ÷ USD/BRL' ? (() => { const m = timeWeightedMean(preview.points, preview.day); return m ? { ...m, label: `média das coletas ${new Date(m.from).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' })}–${new Date(m.to).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' })}${m.partial ? ' · parcial' : ''}` } : null })()
          : null
        const meanPos = meanInfo && i.range && i.range.highValue > i.range.lowValue && meanInfo.value >= i.range.lowValue && meanInfo.value <= i.range.highValue
          ? (meanInfo.value - i.range.lowValue) / (i.range.highValue - i.range.lowValue) * 100 : null
        const meanText = meanInfo && meanPos !== null ? (i.key === 'IPCA' ? `${meanInfo.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : i.key === 'IBOV' ? Math.round(meanInfo.value).toLocaleString('pt-BR') : meanInfo.value.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })) : null
        const amplitudePct = i.range?.amplitude?.match(/\(([^)]+)\)/)?.[1]
        const chartLabel = linha?.note ? `${linha.note}${paridadeSufixoAria(i)}` : null
        const card = (
          <button key={i.key} type="button" className={`kpi${i.rate ? ' kpi-taxa' : ''}${stale ? ' kpi-stale' : ''}${staleRelevant ? ' kpi-stale-relevante' : stale ? ' kpi-stale-leve' : ''}${i.rate ? ' kpi-compact' : ''}`} style={{ '--i': ordem, '--series': i.rate || i.key === 'IPCA' || i.key === 'IBOV' ? 'var(--amber)' : colors?.[i.code] || 'var(--amber)' }} onClick={() => (i.rate ? onRate(i.key) : i.key === 'IPCA' ? goto('cenarios', 'inflacao') : i.key === 'IBOV' ? goto('noticias') : onOpen(i.code))} aria-label={`${i.label}${paridadeSufixoAria(i)} ${i.value}${i.text ? `, ${i.text}` : ''}${stale ? `, ${age.text}` : freshTime ? `, atualizado às ${freshLabel}` : ''}${faixa ? `, ${faixa}, ${i.range.amplitude}` : ''}${meanText ? `, ${meanInfo.label} ${meanText}` : ''}${chartLabel ? `, ${chartLabel}` : ''}: ${i.key === 'IBOV' ? 'abrir notícias' : 'abrir gráfico'}`} aria-describedby={id}>
            <span className="kpi-label"><span className="kpi-name" title={pair ? i.label : undefined}>{pair ? <>{pair.map(code => <Flag key={code} code={code} width={16} height={11} />)}<span>{pair.join('/')}{paridadeSufixoVisivel(i)}</span></> : <><Flag code="BRL" width={16} height={11} />{i.label}</>}</span>{staleText ? <span className={`kpi-stale-badge${staleRelevant ? ' is-relevante' : ' is-leve'}`} title={age.text}><span aria-hidden="true">◷</span> {staleLabel}</span> : <>{freshTime && <span className="kpi-clock" aria-hidden="true"><span className="kpi-clock-icon">◷</span><time dateTime={new Date(quote.timestamp).toISOString()}>{freshLabel}</time></span>}{i.rate && <small>{i.key === 'di1' ? 'B3' : i.key === 'selic' ? 'meta a.a.' : 'a.a.'}</small>}{i.key === 'IPCA' && <small>IBGE{i.note ? ` · ${i.note}` : ''}</small>}{i.key === 'IBOV' && <small>pontos · fech.{i.note ? ` ${i.note}` : ''}{i.stale ? ' · sem atualização' : ''}</small>}</>}</span>
            <RollingNumber className="kpi-value" value={i.value} />
            <span className={`kpi-change ${i.tone}`} title={i.key === 'IPCA' ? 'Variação em pontos percentuais contra o mês anterior' : i.rate ? 'Variação contra o valor anterior da taxa' : 'Variação da última cotação contra o fechamento anterior'}>
              <span>{i.text ? <><span aria-hidden="true">{MARK[i.tone]}</span> {i.text}</> : <span className="muted" title={i.reason || undefined}>var. indisponível</span>}</span>
            </span>
            {linha && <span className="kpi-spark" {...(pair || !linha.note ? { 'aria-hidden': true } : { role: 'img', 'aria-label': linha.note, title: linha.note })}><Sparkline points={linha.points} base={linha.base} label={i.label} rate={!!i.rate || i.key==='IPCA'} tone={linha.tone} height={44} /></span>}
            {faixa && posicaoFaixa !== null && (
              <span className="kpi-range" title={i.key === 'IPCA' ? 'Mínima e máxima do IPCA acumulado em 12 meses nos últimos 12 meses divulgados; amplitude em pontos percentuais' : 'Máxima e mínima do dia informadas pela fonte; amplitude é a máxima menos a mínima, em % sobre a mínima'}>
                <span className="kpi-range-track" aria-hidden="true"><span className="kpi-range-fill" style={{ width: `${posicaoFaixa}%` }} /><span className="kpi-range-dot" style={{ left: `${posicaoFaixa}%` }} />{meanPos !== null && <span className="kpi-range-mean" style={{ left: `${meanPos}%` }} />}</span>
                <span className="kpi-range-labels"><span>{i.key === 'IPCA' ? `mín ${i.range.low}` : i.range.low}</span><span>{i.key === 'IPCA' ? `máx ${i.range.high}` : i.range.high}</span></span>
                <span className="kpi-range-foot">{i.range.foot || 'mín/máx do dia'}{meanText && i.key !== 'IPCA' ? <> · <span className="kpi-mean-text" title={meanInfo.label}>│ média <b>{meanText}</b></span></> : null}{amplitudePct ? <> · amplitude <b>{amplitudePct}</b></> : null}</span>{i.range.stats && <span className="kpi-range-foot">{i.range.stats}</span>}
              </span>
            )}
            {quote && <span className="sr-only" id={id}>{referenceLabel}{stamp && <> · <time dateTime={new Date(quote.timestamp).toISOString().slice(0, quote.fallback ? 10 : undefined)}>{stamp}</time></>}</span>}
          </button>
        )
        const vol = i.code === 'USD' || i.code === 'EUR' ? volDoDia(quote, historico?.series?.[i.code]) : null
        if (vol) return <VolDoDia key={i.key} code={i.code} vol={vol} dia={otherDay} ordem={ordem}>{card}</VolDoDia>
        const fin = i.key === 'EURUSD' ? finimpParidade(i.raw) : null
        if (!fin) return card
        // "?" fora do botão do quadro e fora do canto do reloginho (botão dentro de botão não é válido)
        return (
          <div key={i.key} className="kpi-cell" style={{ '--i': ordem }}>
            {card}
            <span className="kpi-help"><FinimpHelp fin={fin} at={i.at} comparable={i.comparable} direct={i.direct} /></span>
          </div>
        )
      })}
    </div>
      {status}
    </section>
  )
}

const n4 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
const n2 = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const hm = (t) => (Number.isFinite(t) && t > 0 ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '—')
const SIMBOLO = { EUR: '€', USD: 'US$' }
// Paridade para a Finimp: as duas paridades, o horário da cotação e uma calculadora (valor do pagamento → valor a financiar).
function FinimpHelp({ fin, at, comparable, direct }) {
  const groupId = useId(), selectedMode = useRef(null)
  const [modo, setModo] = useState('eur-usd')
  const [texto, setTexto] = useState('')
  const lido = parseMoneyInput(texto)
  const conta = lido.ok ? finimpConverte(lido.value, modo, fin) : null
  const quando = direct ? at?.PAR : Math.min(at?.EUR ?? Infinity, at?.USD ?? Infinity)
  const m = FINIMP_MODOS[modo]
  return (
    <HelpDialog title="Paridade para a Finimp" initialFocusRef={selectedMode}>
      <span className="ex">Paridade EUR/USD: <b className="fin-num">{n4(fin.base)}</b> <span className="fin-hora">· cotação de {hm(quando)}</span></span>
      <span className="ex fin-linha"><i>Pagamento em EUR e financiamento em USD (+{n2(FINIMP_MARGEM)}):</i> <b className="fin-num">{n4(fin.eurUsd)}</b></span>
      <span className="ex fin-linha"><i>Pagamento em USD e financiamento em EUR (−{n2(FINIMP_MARGEM)}):</i> <b className="fin-num">{n4(fin.usdEur)}</b></span>
      {!comparable && <span className="ex fin-alerta" role="note">⚠ Cotações de horários diferentes; confirme na mesa.</span>}
      <div className="fin-calc" role="group" aria-label="Calcular o valor a financiar">
        <fieldset className="fin-modos">
          <legend className="sr-only">Combinação de pagamento e financiamento</legend>
          {Object.entries(FINIMP_MODOS).map(([id, o]) => (
            <label key={id} className={modo === id ? 'on' : ''}>
              <input ref={modo === id ? selectedMode : undefined} type="radio" name={groupId} value={id} checked={modo === id} onChange={() => setModo(id)} />
              <span>{o.label}</span>
            </label>
          ))}
        </fieldset>
        <label className="fin-campo">Valor do pagamento ({m.paga})
          <MoneyInput prefix={SIMBOLO[m.paga]} value={texto} onChange={setTexto} placeholder="100.000,00" aria-invalid={!!texto && !lido.ok} />
        </label>
        <span className="fin-result" aria-live="polite">{conta ? <>Valor a financiar: <b className="fin-num">{SIMBOLO[conta.moeda]} {n2(conta.valor)}</b></> : texto && !lido.ok ? 'Use o formato 100.000,00 ou 100000.' : 'Digite o valor para ver o valor a financiar.'}</span>
      </div>
    </HelpDialog>
  )
}

// `tabs` ([{ id, label, note, refresh }], com `tab` e `onTab`): vários assuntos no mesmo quadro, lado a lado no cabeçalho.
export function Panel({ title, note, className = '', refresh, tabs, tab, onTab, semAtualizar = false, children }) {
  const id = useId()
  const tabRefs = useRef([])
  const active = tabs?.find((t) => t.id === tab) ?? tabs?.[0]
  const selectTab = (e, index) => {
    let next
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    else return
    e.preventDefault()
    onTab(tabs[next].id)
    tabRefs.current[next]?.focus()
    const nextTab = tabRefs.current[next]
    const row = nextTab?.parentElement
    if (row?.closest('.terminal-news') && row.scrollWidth > row.clientWidth) {
      const bounds = row.getBoundingClientRect()
      const button = nextTab.getBoundingClientRect()
      const right = bounds.left + row.clientWidth
      const dx = button.left < bounds.left ? button.left - bounds.left : Math.max(0, button.right - right)
      if (dx) row.scrollBy({ left: dx, behavior: 'instant' })
    }
  }
  return (
    <section className={`desk-panel ${className}`}>
      <header>
        {tabs ? (
          <>
            <h2 className="sr-only">{active.label}</h2>
            <div className="desk-tabs" role="tablist" aria-label={title}>
              {tabs.map((t, i) => [
                t.grupo && t.grupo !== tabs[i - 1]?.grupo ? <span key={`g-${t.grupo}`} className="desk-tabs-grupo" aria-hidden="true">{t.icone && <span className="desk-tabs-icone">{t.icone}</span>}{t.grupo}</span> : null,
                <button key={t.id} ref={el => { tabRefs.current[i] = el }} id={`${id}-tab-${t.id}`} type="button" role="tab" aria-selected={t.id === active.id} aria-controls={`${id}-panel`} tabIndex={t.id === active.id ? 0 : -1} title={t.grupo ? `${t.grupo}: ${t.label}` : undefined} onKeyDown={e => selectTab(e, i)} onClick={() => onTab(t.id)}>{t.label}</button>,
              ])}
            </div>
            {(active.note ?? note) && <small>{active.note ?? note}</small>}
            {(active.refresh ?? refresh) && <RefreshButton files={active.refresh ?? refresh} label={active.label} somenteData={semAtualizar} />}
          </>
        ) : (
          <>
            <h2>{title}</h2>
            {note && <small>{note}</small>}
            {refresh && <RefreshButton files={refresh} label={title} somenteData={semAtualizar} />}
          </>
        )}
      </header>
      <div className="desk-panel-body" {...(tabs ? { id: `${id}-panel`, role: 'tabpanel', 'aria-labelledby': `${id}-tab-${active.id}`, tabIndex: 0 } : {})}>{children}</div>
    </section>
  )
}

const day = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })
const hour = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })

export function AgendaList({ goto, limit = 5 }) {
  const events = upcoming(new Date(), 21).slice(0, limit)
  if (!events.length) return <p className="status">Sem eventos nos próximos dias.</p>
  return (
    <ul className="desk-agenda">
      {events.map((e) => (
        <li key={e.kind + e.t}>
          <button type="button" onClick={() => goto('cenarios', 'calendario')}>
            <time dateTime={new Date(e.t).toISOString()}>{day(e.t)} <b>{hour(e.t)}</b></time>
            <span className="tag">{e.kind}</span>
            <span>{e.label}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
