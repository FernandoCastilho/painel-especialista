import { variationTone } from './variationTone.js'
import { observeMarketNewsHeight } from './marketNewsHeight.js'
import { useNewsClock } from './useNewsClock.js'
import { NEWS_WINDOW_DAYS, manchetesIncompletas } from './newsWindow.js'
import { Aviso } from './Avisos.jsx'
import { buildFeed } from './feed.js'
import './MarketTable.css'
import './MarketTerminal.css'
import { quoteAgeLabel, quoteAgeState } from './quoteFreshness.js'
import { dataTimestamp } from './dataTimestamp.js'
import Expandable from './Expandable.jsx'
import ChartFilters from './ChartFilters.jsx'
import DateRangePicker from './DateRangePicker.jsx'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Explain from './Explain.jsx'
import NoticiasPorDia from './NoticiasPorDia.jsx'
import { MoedasNoticias } from './ReformaTributaria.jsx'
import { moedasDaManchete, nomeDaMoeda } from './moedasNoTexto.js'
import { CURRENCIES } from './useQuotes.js'
import { fullWindow, fromInput, toInput } from './useHistory.js'
import { marketDate } from './marketReturns.js'
import Flag from './Flag.jsx'
import { shareQuotesImage } from './shareImage.js'
import { rateTiles } from './snapshot.js'
import { useNews } from './useNews.js'
import { useCambio, CambioTabela } from './ResumoCambio.jsx'
import { ResumoChart, ParityTile } from './ResumoGrafico.jsx'
import { Panel } from './TerminalDesk.jsx'
import { useCds } from './useCds.js'
import { reduceMotion } from './motion.js'
import RadarImpactosBrasil from './RadarImpactosBrasil.jsx'
import { SPARK, p2, bps } from './resumoFormat.jsx'
import { Arrow } from './resumoFormat.jsx'

const CuradoriaNoticias = lazy(() => import('./CuradoriaNoticias.jsx'))

// Quadros das moedas com minigráfico e seletor de período (o seletor vale só para o câmbio).
export function MoedasPanel({ quotes, ptax, onOpen, colors, searchTarget, panorama, status, radarRoute }) {
  const newsHeightRef = useRef(null)
  useEffect(() => observeMarketNewsHeight(newsHeightRef.current), [])
  const [newsTab, setNewsTab] = useState(radarRoute ? 'radar' : 'moedas')
  useEffect(() => { if (radarRoute) setNewsTab('radar') }, [radarRoute])
  useEffect(()=>{const desired=searchTarget?.context?.newsTab;if(NEWS_TABS.some(t=>t.id===desired))setNewsTab(desired)},[searchTarget])
  const { daily, returns, ptaxes } = useCambio(quotes, ptax)
  const cds = useCds()
  const [variationPeriod, setVariationPeriod] = useState(null)
  const period = variationPeriod ?? 'day'
  const quotesTable = useRef(null)
  useLayoutEffect(() => {
    if (!variationPeriod || reduceMotion() || typeof Element.prototype.animate !== 'function') return undefined
    const values = quotesTable.current?.querySelectorAll('.market-variation-value') ?? []
    const animations = Array.from(values, (value, i) => value.animate(
      [{ opacity: .65, translate: '0 4px' }, { opacity: 1, translate: '0 0' }],
      { duration: 300, delay: i * 40, fill: 'backwards', easing: 'cubic-bezier(.2,.65,.25,1)' },
    ))
    return () => animations.forEach(animation => animation.cancel())
  }, [variationPeriod])
  const [selection, setSelection] = useState(['USD'])
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareSelection, setCompareSelection] = useState(['USD', 'EUR'])
  const [compareSpark, setCompareSpark] = useState(SPARK[0])
  const compareTrigger = useRef(null)
  const closeCompare = () => { setCompareOpen(false); requestAnimationFrame(() => compareTrigger.current?.focus()) }

  const spark = SPARK.find((s) => s.id === 'day')
  const limits = fullWindow(fromInput(marketDate(Date.now())))
  const openSelected = code => { if (CURRENCIES.some(c => c.code === code)) setSelection([code]); onOpen(code, spark) }
  return (
      <Expandable label="Mercado hoje">
      <section className="market-terminal" aria-labelledby="r-moedas">
        <div className="sec-head terminal-titlebar">
          <h2 id="r-moedas">Mercado hoje <Explain id="mercadoHoje" /> <button type="button" className="img-share" aria-label="Enviar imagem das últimas cotações de câmbio" title="Compartilha as últimas cotações de câmbio, sem gráficos ou petróleo" onClick={() => shareQuotesImage(quotes)}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></button></h2>
          {/* atualizar o câmbio: um botão só, na linha de estado logo acima do quadro */}
          {panorama && <button type="button" className="compare-trigger panorama-trigger sinal-novo-host" aria-label={panorama.nova ? 'Panorama do dia (edição nova)' : 'Panorama do dia'} aria-haspopup="dialog" title={panorama.nova ? 'Há uma edição nova do Panorama do dia. Abre só quando você pede.' : 'Abrir o Panorama do dia: câmbio, juros futuros e CDS em uma tela'} onClick={panorama.abrir}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M5 20v-6M12 20V5M19 20v-9" /></svg><span>Panorama do dia</span>{panorama.nova && <i className="sinal-novo" aria-hidden="true" />}</button>}
          <button type="button" ref={compareTrigger} className="compare-trigger" aria-label="Comparar moedas" aria-haspopup="dialog" aria-expanded={compareOpen} title="Montar comparação de moedas" onClick={() => setCompareOpen(true)}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 3v18h18M5 16l5-7 4 4 6-9M5 10l5 4 5-7 5 9" /></svg><span>Comparar</span></button>
        </div>
        <div className="terminal-main">
        <div className="terminal-quotes">
        <div className="market-variation-controls">
          <span>Variação no</span>
          <div className="seg" role="group" aria-label="Variação percentual do câmbio">
            <button type="button" aria-pressed={period === 'day'} onClick={() => { if (period !== 'day') setVariationPeriod('day') }}>Dia</button>
            <button type="button" aria-pressed={period === 'month'} onClick={() => setVariationPeriod('month')}>Mês</button>
          </div>
        </div>
        <p className="market-scroll-hint">Deslize para ver todas as colunas →</p>
        <div ref={quotesTable} className="market-table-wrap" role="region" aria-label="Tabela de câmbio; role horizontalmente para ver todas as colunas" tabIndex={0}>
          <CambioTabela quotes={quotes} returns={returns} ptaxes={ptaxes} selection={selection} onOpen={openSelected} colors={colors} cds={cds} variationPeriod={period} compact historico={daily.data} />
        </div>
        {/* Linha de situação do câmbio logo abaixo da tabela, depois do CDS (pedido de Fernando, 28/11/2026). */}
        {status}
        </div>
        <div ref={newsHeightRef} className="terminal-chart terminal-news market-news-adaptive">
        <Panel title="Notícias" tabs={NEWS_TABS} tab={newsTab} onTab={setNewsTab} semAtualizar>
          <Suspense fallback={<p className="status" role="status">Carregando notícias…</p>}>
            {newsTab === 'moedas' ? <MoedasNoticias /> : newsTab === 'radar' ? <RadarImpactosBrasil /> : ['imposto', 'split-payment', 'reforma', 'escala-6x1'].includes(newsTab) ? <CuradoriaNoticias id={newsTab} /> : <MarketNews bare />}
          </Suspense>
        </Panel>
        </div>
        </div>


        <Aviso title="Câmbio · datas e metodologia">
          <p id="market-help">Toque na linha para selecionar e abrir o gráfico. 🔥 marca a moeda que mais subiu no mês e 🛡️ a que menos subiu, entre as da tabela; só indicam a variação, não dizem se é bom ou ruim. Use Dia e Mês para trocar o período da coluna Variação. Cotação e Δ dia: última referência da fonte; mês/ano: observações diárias de dias encerrados, não a cotação intradiária.</p>
          <p>O traço indica dado indisponível. A cotação do CNH usa a compra de USD/BRL dividida pela venda de USD/CNH. As duas variações usam a mesma cotação anterior estimada, mantendo a diferença proporcional atual entre compra e venda do USD/CNH. Sem dados para estimar a base anterior, as duas variações ficam indisponíveis.</p>
          <p>CDS 5 anos: risco-país do Brasil em pontos-base (100 pb = 1% ao ano), de fonte gratuita e não oficial (World Government Bonds), lida a cada 2 horas em dias úteis; não é tempo real. A fonte publica o fechamento no dia útil seguinte, por isso a linha mostra a data do fechamento. A variação do dia compara esse fechamento com o do dia útil anterior; mês e ano comparam com o último fechamento antes do início do mês e do ano. Toque na linha para ver o gráfico de 12 meses. A linha some se o dado faltar, passar de 4 dias ou sair da faixa de 50 a 1.000 pb.</p>
          <p>Não há PTAX oficial do yuan. A coluna mostra uma referência cruzada (PTAX do dólar ÷ USD/CNH no horário do boletim), só com cotações das duas pontas a até 15 min dele. CNY e CNH são referências distintas.</p>
          <ul>{CURRENCIES.map(c => { const q = quotes?.[c.code], p = ptaxes[c.code], r = returns[c.code]; return <li key={c.code}>
            <b>{q?.source || c.code}/BRL:</b> <span className={quoteAgeState(q) && quoteAgeLabel(q).tone !== 'neutral' ? 'status stale' : ''}>{!q ? quotes ? 'Cotação indisponível' : 'Carregando cotação' : (q.stale ? 'Atualização pendente · ' : q.fallback ? 'Referência diária de reserva · ' : quoteAgeLabel(q).tone === 'neutral' ? 'Fora do horário de coleta · ' : quoteAgeState(q) ? quoteAgeState(q) + ' · ' : '') + dataTimestamp(q.timestamp)}</span>
            {' · '}{q ? q.cross ? 'CNH offshore por cruzamento' : q.fallback ? 'referência diária' : '' : 'Aguardando cotação válida'}
            {p && <> · PTAX venda, boletim {p.kind}, {p.date.split('-').reverse().join('/')}, R$ por 1 {c.code}</>}
            {['month', 'year'].map(k => <span key={k}> · {k === 'month' ? 'Mês' : 'Ano'}: {r[k] ? `base ${r[k].baseDate.split('-').reverse().join('/')} → ${r[k].endDate.split('-').reverse().join('/')}` : 'sem base/cobertura compatível'}</span>)}
          </li> })}</ul>
          <p>Acumulados: (última observação diária ÷ última observação diária anterior ao início do mês/ano − 1) × 100, mesma série diária. Dias civis em America/Sao_Paulo. Barras do dia atual excluídas; lacunas superiores a 7 dias junto à base ou ao fim impedem o cálculo. {daily.status === 'error' ? 'Falha ao consultar o histórico dos acumulados.' : daily.status === 'loading' ? 'Carregando histórico dos acumulados.' : 'Arquivo histórico: ' + dataTimestamp(daily.data?.generatedAt)}</p>
          <p>PTAX é referência oficial independente, não spot. Gráficos: {spark.label}; histórico desde {toInput(limits.start).split('-').reverse().join('/')}, sujeito a lacunas.</p>
          <p>Cotação do dia: última referência recebida, não um feed em tempo real. “Dado antigo” sinaliza horário há mais de 10 min dentro da janela de coleta do painel (dias úteis, 9h05 às 18h); esse limite não é garantia de latência. Fora dessa janela, a linha mostra a data e a hora da última referência, sem alerta. O horário original permanece indicado acima. Ausência de novo preço não é tratada como mercado fechado.</p>
          </Aviso>
      </section>
      {compareOpen && <Expandable modal label="Comparar moedas" onClose={closeCompare}>
        <section className="currency-comparison" aria-labelledby="comparison-title"><h2 id="comparison-title">Comparar moedas</h2>
          <h3>Taxa entre duas moedas</h3><ParityTile quotes={quotes} spark={spark} onOpen={code => { closeCompare(); openSelected(code) }} color={colors?.PAR} />
          <h3>Evolução comparada em percentual</h3>
          <ChartFilters><div className="seg" role="group" aria-label="Período do comparador">{SPARK.map(p => <button type="button" key={p.id} aria-pressed={compareSpark.id === p.id} onClick={() => setCompareSpark(p)}>{p.label}</button>)}</div>
            <DateRangePicker label="Período personalizado" start={compareSpark.range ? toInput(compareSpark.range.start) : compareSpark.day ?? toInput(new Date(Date.now() - (compareSpark.days ?? 1) * 864e5))} end={compareSpark.range ? toInput(compareSpark.range.end) : compareSpark.day ?? toInput(limits.end)} min={toInput(limits.start)} max={toInput(limits.end)} onChange={(a, b) => setCompareSpark(a === b ? { id: 'custom-day', label: `Dia ${a.split('-').reverse().join('/')}`, intraday: true, day: a } : { id: 'custom', label: `${a.split('-').reverse().join('/')} → ${b.split('-').reverse().join('/')}`, range: { start: fromInput(a), end: fromInput(b) } })} />
          </ChartFilters>
          <ResumoChart comparison colors={colors} spark={compareSpark} selection={compareSelection} onSelection={setCompareSelection} onPrevious={day => setCompareSpark({ id:'previous', label:`Amostras de ${day.split('-').reverse().join('/')}`, intraday:true, day })} />
        </section>
      </Expandable>}
      </Expandable>
  )
}

// Faixa de juros no topo do app (todas as abas): rótulo com "?" e os indicadores parados, todos visíveis na tela (quebram de linha se faltar espaço).
export function RatesTop({ macro, curves, onOpen }) {
  const rates = rateTiles(macro.data, curves.data)
  return (
    <div className="rates-top">
      <span className="rates-label">Juros <Explain id="faixaJuros" /></span>
      {rates.length ? (
        <div className="rates-grid" role="region" aria-label={`Juros: ${rates.map((r) => `${r.label} ${p2(r.value)}%`).join('; ')}`}>
          {rates.map((r) => (
            <button type="button" key={r.key} className="qb" onClick={onOpen} title={`${r.sub}${r.delta != null && r.prevAt ? ` · variação sobre a publicação anterior (${new Date(r.prevAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })})` : ''}`}>
              <b className="tk">{r.label}</b> {p2(r.value)}%
              {r.delta != null && (
                <span className={'qb-delta pct ' + variationTone(Math.round(r.delta * 100))}>
                  {' '}{Math.round(r.delta * 100) === 0 ? <span title="sem variação">=</span> : <><Arrow v={r.delta} /> {bps(r.delta)}</>}
                </span>
              )}
              <small className="muted"> {r.short ?? r.sub}</small>
              {Date.now() - r.at > 4 * 864e5 && <small className="qb-old"> · {new Date(r.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })}</small>}
            </button>
          ))}
        </div>
      ) : (
        <p className="status">Juros indisponíveis no momento.</p>
      )}
    </div>
  )
}

const NEWS_TABS = [
  { id: 'moedas', label: 'Moedas', refresh: ['temas.json'] },
  { id: 'radar', label: 'Radar', refresh: ['radar-impactos-brasil.json'] },
  { id: 'manchetes', label: 'Manchetes', refresh: ['news.json'] },
  { id: 'imposto', label: 'Imposto', refresh: ['curadoria-noticias.json'] },
  { id: 'split-payment', label: 'Split payment', refresh: ['curadoria-noticias.json'] },
  { id: 'reforma', label: 'Reforma tributária', refresh: ['curadoria-noticias.json'] },
  { id: 'escala-6x1', label: 'Escala 6x1', refresh: ['curadoria-noticias.json'] },
]
// Bandeira das moedas de que a manchete provavelmente fala (as da busca e as citadas no título).
function MoedasCitadas({ item }) {
  const codes = moedasDaManchete(item)
  if (!codes.length) return null
  return <span className="news-flags" role="img" aria-label={`Moedas citadas: ${codes.map(nomeDaMoeda).join(', ')}`} title={`Moedas citadas: ${codes.map(nomeDaMoeda).join(', ')}`}>{codes.map(c => <Flag key={c} code={c} width={18} height={12} />)}</span>
}
// Manchetes: a semana de hoje para trás, com a quebra por dia na própria lista e a bandeira das moedas citadas.
function MarketNews({ bare = false }) {
  const news = useNews()
  const now = useNewsClock()
  const coleta = news.data?.news
  const usd = Array.isArray(coleta?.USD) ? coleta.USD : []
  const headlines = buildFeed({ ...coleta, USD: usd }, 'ALL', 200, now)
  const stale = news.error || news.stale || manchetesIncompletas(news.data, now)
  return <aside className="market-news" aria-labelledby="market-news-title"><h2 id="market-news-title" className={bare ? 'sr-only' : undefined}>Notícia</h2>
    {news.error && <p role="status">Não foi possível atualizar as notícias. {headlines.length ? 'Só são mantidas publicações ainda dentro das últimas 120 horas.' : ''}</p>}
    {news.data && Object.keys(news.data.stale || {}).length > 0 && <p role="status">Sem manchete nova sobre {Object.keys(news.data.stale).map((k) => k === 'MERCADO' ? 'o mercado do dia' : nomeDaMoeda(k)).join(', ')}; ficam as publicadas nas últimas 120 horas.</p>}
    {!news.data && news.status === 'loading' ? <p>Carregando notícias.</p> : <NoticiasPorDia data={{ items: headlines, generatedAt: news.data?.generatedAt, stale, windowDays: NEWS_WINDOW_DAYS }} simples ariaLabel="Manchetes dos últimos cinco dias" prefixo={(n) => <MoedasCitadas item={n} />} />}
  </aside>
}
