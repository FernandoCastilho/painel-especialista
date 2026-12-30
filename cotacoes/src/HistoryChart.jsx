import { dataTimestamp } from './dataTimestamp.js'
import { periodChange } from './stats.js'
import { useEffect, useMemo, useState } from 'react'
import { useMacro } from './useMacro.js'
import Explain from './Explain.jsx'
import { centralFull, toInput, useCentralDaily, useHistory, useIntraday } from './useHistory.js'
import { seriesName } from './useQuotes.js'
import { readStorage } from './storage.js'
import { flagSvg } from './flags.js'
import { useDataFile } from './useDataFile.js'
import { eventosDiarios, eventosDoDia, itensDoDia } from './fxNoticias.js'
import { arquivoComHorario, bandeirasPublicadas, janelaNoticiasPublicadas } from './fxPublicationEvidence.js'
import { marcosEntre } from './eventosMercado.js'
import { noticiasDoMovimento, noticiasPerto, useFxAgora } from './fxAgora.js'
import { marketDate } from './marketReturns.js'
import { extremos as acharExtremos, maiorMovimento, noPregao } from './pregao.js'
import { PREGAO_FIXADO_ARQUIVO, diaCurto, fixadoAtivo, juntarPontos, pontosFixados } from './pregaoFixado.js'
import { Plot, useWidth, fmtDate, fmtTime } from './HistoryPlot.jsx'

export { fmtDate, fmtTime, useWidth, Plot } from './HistoryPlot.jsx'

const H = 240
const brl = (v, d = 4) => !Number.isFinite(v) ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: d, maximumFractionDigits: d })
const signed = (v, d) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })

function useSeries(currency, start, end, day, fixado) {
  // hooks sempre chamados; só um deles usado por modo
  const daily = useHistory(currency.code, start, end, !!day)
  const intra = useIntraday(currency.code, day ?? start, !day)
  const dia = day ? toInput(day) : null
  // pregão fixado: as amostras guardadas daquele dia completam (ou substituem, depois que saem do intraday) as do arquivo ao vivo
  const comFixado = useMemo(() => {
    const pin = dia ? pontosFixados(fixado, currency.code, dia) : []
    if (!pin.length || intra.status === 'loading') return null
    if (intra.status === 'ok') return { ...intra, fixado: true, data: { ...intra.data, points: juntarPontos(intra.data.points, pin) } }
    return { key: intra.key, status: 'ok', fixado: true, data: { source: currency.code, points: pin, generatedAt: fixado.generatedAt, feed: fixado.fonte, resolution: fixado.resolution } }
  }, [intra, fixado, currency.code, dia])
  return day ? comFixado ?? intra : daily
}

// valor dos rótulos dentro do gráfico: 4 casas (5 para o iene, que vale centavos de real)
const quoteFmt = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: v < 0.1 ? 5 : 4, maximumFractionDigits: v < 0.1 ? 5 : 4 })

export default function HistoryChart({ currency, color, start, end, day, onDay, dolarNaPrincipal = false, frequencia }) {
  const intraday = !!day
  const compacto = dolarNaPrincipal && intraday
  const fixadoArq = useDataFile(PREGAO_FIXADO_ARQUIVO)
  const fixado = fixadoArq.status === 'ok' ? fixadoAtivo(fixadoArq.data) : null
  const h = useSeries(currency, start, end, day, fixado)
  const central = useCentralDaily()
  const full = useMemo(() => (intraday ? undefined : centralFull(central.data, currency.code, h.data?.source)), [central.data, currency.code, h.data?.source, intraday])
  const [ref, width] = useWidth()
  const pts = h.status === 'ok' ? h.data.points : null
  const [tableOpen, setTableOpen] = useState(() => readStorage('tabelaAberta') === '1')
  useEffect(() => { if (!compacto) { try { localStorage.setItem('tabelaAberta', tableOpen ? '1' : '0') } catch { /* sem armazenamento */ } } }, [tableOpen, compacto])
  const macroH = useMacro()
  const ptaxH = macroH.data?.ptaxHist?.[currency.code]
  const fx = useDataFile('fx-noticias.json')
  const usd = currency.code === 'USD'
  const agora = useFxAgora(usd && intraday)
  const diaSelecionado = intraday ? toInput(day) : null
  const coberturaNoticias = useMemo(() => usd && !intraday && pts?.length
    ? janelaNoticiasPublicadas(fx.data, marketDate(pts[0].t), marketDate(pts.at(-1).t))
    : [], [usd, intraday, pts, fx.data])
  const eventos = useMemo(() => {
    if (usd && intraday) return bandeirasPublicadas(pts, [
      agora?.dia === diaSelecionado ? agora.itens : [],
      itensDoDia(fx.data, 'USD', diaSelecionado, Infinity),
      fixado?.noticias?.dia === diaSelecionado ? fixado.noticias.itens : [],
    ], diaSelecionado)
    if (!pts || fx.status !== 'ok') return undefined
    if (!intraday) return eventosDiarios(pts, usd ? arquivoComHorario(fx.data, coberturaNoticias) : fx.data, currency.code)
    return eventosDoDia(pts, fx.data, currency.code, diaSelecionado)
  }, [pts, fx.status, fx.data, currency.code, intraday, fixado, usd, agora, diaSelecionado, coberturaNoticias])
  const marcos = useMemo(() => (pts?.length ? marcosEntre(pts[0].t, pts.at(-1).t, { intradiario: intraday }) : undefined), [pts, intraday])
  // notícias publicadas perto da máxima do dia: manchetes de 15 em 15 minutos (fx-agora.json) e as de hora em hora (fx-noticias.json)
  const diaVisto = intraday && pts?.length ? marketDate(pts.at(-1).t) : null
  const maxima = useMemo(() => {
    // máxima do pregão (9h às 18h): a amostra da madrugada costuma ser o fechamento da véspera
    const e = !compacto && intraday && pts?.length > 1 ? acharExtremos(pts, true) : null
    return e ? pts[e.hi] : null
  }, [pts, intraday, compacto])
  const perto = useMemo(() => {
    if (!maxima || !diaVisto) return []
    const doDia = fx.status === 'ok' ? itensDoDia(fx.data, currency.code, diaVisto, Infinity) : []
    const guardadas = fixado?.noticias?.dia === diaVisto && currency.code === 'USD' ? fixado.noticias.itens : []
    const e = acharExtremos(pts, true)
    const faixa = e ? [pts[e.lo].bid, pts[e.hi].bid] : undefined
    return noticiasPerto([agora?.dia === diaVisto ? agora.itens : [], guardadas, doDia], maxima.t, { faixa })
  }, [maxima, diaVisto, agora, fixado, pts, fx.status, fx.data, currency.code])
  // maior movimento do dia na linha (a maior queda ou a maior alta, da cotação mais alta à mais baixa ou o contrário)
  // e as manchetes do dia que tratam dele, de qualquer horário: a bandeirinha fica no fim do movimento
  const movimento = useMemo(() => {
    if (usd || !diaVisto || !pts?.length) return null
    const m = maiorMovimento(pts)
    if (!m) return null
    const a = pts[m.de], b = pts[m.ate], dir = m.dir
    const e = acharExtremos(pts, false)
    const doDia = fx.status === 'ok' ? itensDoDia(fx.data, currency.code, diaVisto, Infinity) : []
    const guardadas = fixado?.noticias?.dia === diaVisto && currency.code === 'USD' ? fixado.noticias.itens : []
    const itens = noticiasDoMovimento([agora?.dia === diaVisto ? agora.itens : [], guardadas, doDia], { dir, faixa: e ? [pts[e.lo].bid, pts[e.hi].bid] : undefined })
    if (!itens.length) return null
    return { mov: true, t: b.t, bid: b.bid, t0: a.t, v0: a.bid, dir, tom: dir === 'alta' ? 'up' : 'down', pct: m.pct, itens }
  }, [diaVisto, pts, agora, fixado, fx.status, fx.data, currency.code, usd])
  const td = currency.code === 'JPY' ? 4 : 2 // iene vale centavos: precisa de mais casas
  const pct = periodChange(pts)
  const trend = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'

  return (
    <article className="chart" style={{ '--series': color }}>
      <header>
        <h3>
          <span className="flag" aria-hidden="true" dangerouslySetInnerHTML={{ __html: flagSvg(currency.code, 'width="24" height="16"') }} /> {h.data?.source ?? currency.code}/BRL
          <small>{seriesName(currency, h.data?.source)}</small>
          <Explain id="historico" />
        </h3>
        {pct != null && (
          <div className={`pct ${trend}`}>
            {trend === 'up' ? '▲' : trend === 'down' ? '▼' : '■'} {pct.toFixed(2).replace('.', ',')}%
            <small>{intraday ? 'desde a 1ª amostra' : 'no período'}</small>
          </div>
        )}
      </header>
      {compacto && pts && <div className="fx-compact-alerts">
        {h.warning && <p className="status stale" role="status">{h.warning}</p>}
        {h.stale && <p className="status stale" role="status">Não foi possível atualizar. Mantida a última série disponível. {h.error}</p>}
        {pts.length === 1 && <p className="status stale" role="status">Uma única amostra disponível; aguardando outra para calcular a variação.</p>}
        {h.fixado && <p className="status pregao-fixado-nota">Pregão de {diaCurto(fixado.dia)} fixado no painel.</p>}
      </div>}
      <div ref={ref}>
        {h.status === 'loading' && <div className="placeholder" style={{ height: H }}>Carregando…</div>}
        {h.status === 'empty' && <div className="placeholder" role="status">Sem amostras na data selecionada. Isso não confirma fechamento do mercado.
          <small>Arquivo intraday consultado: {dataTimestamp(h.generatedAt)}.</small>
          {h.previousDay && onDay && <button type="button" className="btn" onClick={() => onDay(h.previousDay)}>Ver último dia anterior com amostras ({h.previousDay.split('-').reverse().join('/')})</button>}
        </div>}
        {h.status === 'error' && (
          <div className="placeholder err" style={{ height: 120 }}>
            Não foi possível carregar o histórico.<br />
            <small>{h.error}</small>
          </div>
        )}
        {pts && <Plot points={pts} history={full} width={width} color={color} code={currency.code} intraday={intraday} fmt={intraday ? brl : undefined} vfmt={quoteFmt} labels label={intraday ? 'Cotação' : undefined} eventos={eventos} movimento={movimento} extremos marcos={marcos} simular={compacto && !dolarNaPrincipal ? undefined : currency.code} cambio somenteGrafico={compacto} cotacaoNoTopo={dolarNaPrincipal} escalaInicial={frequencia === 'mensal' ? 'mes' : frequencia === 'semanal' ? 'semana' : frequencia === 'diário' ? 'dia' : undefined} />}
        {usd && intraday && pts?.length > 0 && <p className="fx-news-note fx-coverage-note" role="status">
          {eventos?.length ? 'Bandeiras: publicações com horário no feed, em Brasília. Toque para ler; a coincidência não indica causa.' : fx.status === 'loading' ? 'Consultando manchetes com horário de Brasília.' : 'Sem manchetes com horário confirmado entre as amostras disponíveis. Isso não significa que não houve notícias.'}
          {(fx.stale || fx.status === 'error' || fx.data?.errors?.length > 0 || (agora?.dia === diaSelecionado && agora.errors?.length > 0)) && ' A consulta de notícias está parcial ou indisponível.'}
        </p>}
        {usd && !intraday && pts?.length > 0 && fx.status !== 'loading' && <p className="fx-news-note fx-coverage-note">
          {coberturaNoticias.length > 0
            ? `Arquivo parcial de notícias com horário: ${coberturaNoticias.length} dias entre ${diaCurto(coberturaNoticias[0])} e ${diaCurto(coberturaNoticias.at(-1))} neste período.`
            : 'Sem arquivo de notícias com horário confirmado neste período.'} A série de cotações não é um histórico completo de notícias.
        </p>}
        {!compacto && perto.length > 0 && (
          <section className="fx-perto" aria-label="Notícias perto da máxima do dia">
            <p className="fx-perto-head"><b>Notícias perto da máxima</b> ({brl(maxima.bid)} às {fmtTime(maxima.t)})</p>
            <ul>
              {perto.map((n) => (
                <li key={n.link}>
                  <time dateTime={new Date(n.t).toISOString()}>{fmtTime(n.t)}</time>{' '}
                  <a href={n.link} target="_blank" rel="noopener noreferrer">{n.title}</a> <small>{n.source}</small>
                </li>
              ))}
            </ul>
            <p className="muted fx-news-note">Manchetes publicadas de 1 hora antes a 30 minutos depois da máxima, buscadas de 15 em 15 minutos. Mostram o que saiu na imprensa naquele momento, não comprovam a causa do movimento.</p>
          </section>
        )}
        {!compacto && intraday && pts?.some((p) => !noPregao(p.t)) && <p className="fx-legend">Máx. e mín. do dia contam só o pregão (9h às 18h de Brasília). Amostras fora desse horário aparecem na linha, mas não entram na conta.</p>}
        {!compacto && marcos?.length > 0 && <p className="fx-legend"><span className="marco-chave" aria-hidden="true">↑</span> eventos de mercado com data oficial, da agenda do painel e de uma lista conferida. Nome sublinhado abre a fonte; no computador, passe o mouse sobre o nome para ver a origem.</p>}
        {!compacto && eventos?.length > 0 && (intraday
          ? <p className="fx-legend"><span className="fx-dot news" aria-hidden="true" /> Manchetes sobre a moeda e o mercado publicadas neste dia, no horário em que saíram. Toque numa bandeirinha para ler.</p>
          : <p className="fx-legend"><span className="fx-dot up" aria-hidden="true" /> maiores altas <span className="fx-dot down" aria-hidden="true" /> maiores baixas da moeda no período (variação de 0,5% ou mais, só dias com manchetes guardadas). Toque numa bandeirinha para ver as manchetes.</p>)}
        {!compacto && movimento && <p className="fx-legend"><span className={`fx-dot ${movimento.tom}`} aria-hidden="true" /> Maior {movimento.dir} do dia na linha ({brl(movimento.v0)} às {fmtTime(movimento.t0)} → {brl(movimento.bid)} às {fmtTime(movimento.t)}, {signed(movimento.pct, 2)}%): toque na bandeirinha mais alta para ver as manchetes que tratam desse movimento, de qualquer horário.</p>}
      </div>
      {!compacto && pts && h.fixado && <p className="status pregao-fixado-nota">Pregão de {diaCurto(fixado.dia)} fixado no painel até {diaCurto(fixado.ate)}, com as amostras e as manchetes guardadas daquele dia.</p>}
      {!compacto && pts && h.warning && <p className="status stale" role="status">{h.warning}</p>}
      {!compacto && pts?.length === 1 && <p className="status stale" role="status">Uma única amostra disponível; aguardando outra para calcular a variação.</p>}
      {!compacto && pts && <p className="status">{intraday ? `Da primeira amostra: ${dataTimestamp(pts[0].t)} até ${dataTimestamp(pts.at(-1).t)}. Horários em Brasília. Esta variação não é o Δ dia da fonte contra o fechamento anterior.` : `Cobertura exibida: ${fmtDate(pts[0].t, true)} a ${fmtDate(pts.at(-1).t, true)}.`}</p>}
      {!compacto && pts && h.stale && <p className="status stale" role="status">Não foi possível atualizar. Mantida a última série disponível. {h.error}</p>}
      {!compacto && pts && intraday && (
        <p className="status">
          Amostras observadas da fonte, com possíveis lacunas. Arquivo gerado em {dataTimestamp(h.data.generatedAt)}; esse horário não é o da última cotação.
        </p>
      )}
      {pts && !intraday && h.data?.feed && (
        <p className="status stale">Série intradiária indisponível: mostrando a referência diária, sem máxima e mínima do dia.</p>
      )}
      {!compacto && pts && (
        <details className="table" open={tableOpen} onToggle={(e) => setTableOpen(e.currentTarget.open)}>
          <summary>Ver tabela ({pts.length} {intraday ? (pts.length === 1 ? 'amostra' : 'amostras') : 'dias'})</summary>
          <div className="scroll">
            <table>
              <thead>
                {intraday ? <tr><th>Hora</th><th>Cotação</th></tr> : <tr><th>Data</th><th>Fech.</th><th>Máx.</th><th>Mín.</th><th>PTAX</th></tr>}
              </thead>
              <tbody>
                {pts.map((p, i) => ({ ...p, prevBid: i > 0 ? pts[i - 1].bid : null })).reverse().map((p) => (
                  <tr key={p.t}>
                    {intraday ? (
                      <><td>{fmtTime(p.t, true)}</td><td>{brl(p.bid, td)}</td></>
                    ) : (
                      <><td>{new Date(p.t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</td><td>{brl(p.bid, td)}{p.prevBid != null && p.bid !== p.prevBid && <span className={p.bid > p.prevBid ? 'pct up' : 'pct down'} style={{ fontSize: '.7em', marginLeft: 3 }}>{p.bid > p.prevBid ? '▲' : '▼'}</span>}</td><td>{brl(p.high, td)}</td><td>{brl(p.low, td)}</td><td>{ptaxH?.[new Date(p.t).toISOString().slice(0, 10)] ? brl(ptaxH[new Date(p.t).toISOString().slice(0, 10)], td) : '—'}</td></>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </article>
  )
}
