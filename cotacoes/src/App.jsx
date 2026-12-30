import EconomiaContexto from './EconomiaContexto.jsx'
import GlobalSearch, { SearchDestination } from './GlobalSearch.jsx'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { dataTimestamp } from './dataTimestamp.js'
import ThemeControl from './ThemeControl.jsx'
import FocusModeToggle from './FocusModeToggle.jsx'
import FeedbackMascot from './FeedbackMascot.jsx'
import { connectSystemTheme } from './systemTheme.js'
import { AvisosButton, AvisosProvider } from './Avisos.jsx'
import { marketDate } from './marketReturns.js'
import { quoteHealth } from './dataHealth.js'
const MarketContext = lazy(() => import('./MarketContext.jsx'))
const Outros = lazy(() => import('./Outros.jsx'))
// Gráfico do CDS aberto pela tabela do Mercado: mesmo quadro e filtros do dólar, sem o modo intradiário.
const CdsChart = lazy(() => import('./CdsChart.jsx'))
const Calculadora = lazy(() => import('./Calculadora.jsx'))
const RecuperacaoJudicial = lazy(() => import('./RecuperacaoJudicial.jsx'))
const Inadimplencia = lazy(() => import('./Inadimplencia.jsx'))
const Calendario = lazy(() => import('./Calendario.jsx'))
const ComercioExterior = lazy(() => import('./ComercioExterior.jsx'))
import Expandable from './Expandable.jsx'
import ChartFilters from './ChartFilters.jsx'
import DateRangePicker from './DateRangePicker.jsx'
import { fadeIn, placeMark } from './motion.js'
import Esqueleto from './Esqueleto.jsx'
import RpnDock from './RpnDock.jsx'
import TvDock from './TvDock.jsx'
import { CURRENCIES, REFRESH_DAILY_MAX, useQuotes } from './useQuotes.js'
import HistoryChart from './HistoryChart.jsx'
const Juros = lazy(() => import('./Juros.jsx'))
import HolidayNotice from './HolidayNotice.jsx'
import MarketPopup from './MarketPopup.jsx'
import { usePanorama } from './usePanorama.js'
import Recado from './Recado.jsx'
import AlertaVariacao from './AlertaVariacao.jsx'
import Laser from './Laser.jsx'
import MascotSlot from './MascotSlot.jsx'
const Feriados = lazy(() => import('./Feriados.jsx'))
import { useHolidays } from './useHolidays.js'
const Config = lazy(() => import('./Config.jsx'))
const Novidades = lazy(() => import('./Novidades.jsx'))
const Podcast = lazy(() => import('./Podcast.jsx'))
const Historias = lazy(() => import('./Historias.jsx'))
const Aprender = lazy(() => import('./Aprender.jsx'))
const Indexadores = lazy(() => import('./Indexadores.jsx'))
const Bndes = lazy(() => import('./Bndes.jsx'))
const Bancos = lazy(() => import('./Bancos.jsx'))
const Setores = lazy(() => import('./Setores.jsx'))
const Ma = lazy(() => import('./Ma.jsx'))
const Apresentar = lazy(() => import('./Apresentar.jsx'))
const SiteMap = lazy(() => import('./SiteMap.jsx'))
const Lousa = lazy(() => import('./Lousa.jsx'))
const LousaCartao = lazy(() => import('./LousaCartao.jsx'))
import { useDataFile } from './useDataFile.js'
import { PREGAO_FIXADO_ARQUIVO, diaCurto, fixadoAtivo } from './pregaoFixado.js'
import Nav, { TABS } from './Nav.jsx'
import { useModoCliente } from './modoCliente.js'
import Resumo from './Resumo.jsx'
import TopBar from './TopBar.jsx'
import { Tape } from './TerminalDesk.jsx'
import { rateTiles } from './snapshot.js'
import Clock from './Clock.jsx'
const News = lazy(() => import('./News.jsx'))
import { useMacro } from './useMacro.js'
import { useCurves } from './useCurves.js'
import ParityChart from './ParityChart.jsx'
const Projecoes = lazy(() => import('./Projecoes.jsx'))
const JurosBancarios = lazy(() => import('./JurosBancarios.jsx'))
import { DISCLAIMER } from './whatsapp.js'
import { CEN_SECTIONS, CEN_VIEWS } from './cenariosViews.js'
import { MAX_DAYS, fromInput, fullWindow, historyRangeError, toInput } from './useHistory.js'

// Mesma identidade por moeda; os tons acompanham o contraste do tema do sistema.
const POLL_MS = 60000 // relê a coleta central a cada 1 min (o arquivo é renovado a cada 5 min; não gasta a cota da API)
const COLORS = { USD: 'var(--currency-usd)', EUR: 'var(--currency-eur)', JPY: 'var(--currency-jpy)', CNH: 'var(--currency-cnh)', PAR: 'var(--currency-par)' }
// Endereços antigos continuam valendo e viram o novo sem nova entrada no histórico.
const CEN_OLD = { outros: 'inflacao', fiscal: 'inflacao/fiscal', frete: 'commodities/frete' }
const PRESETS = [
  { id: 'day', label: 'Dia (intraday)', days: 0 },
  { id: '7', label: '7 dias', days: 7 },
  { id: '30', label: '30 dias', days: 30 },
  { id: '90', label: '90 dias', days: 90 },
  { id: '180', label: '6 meses', days: 180 },
  { id: '360', label: '1 ano', days: 360 },
]
const rangeFor = (days) => {
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  const start = new Date(end)
  start.setDate(start.getDate() - days)
  return { start, end }
}

// `semDia`: séries só com fechamentos diários (CDS) não oferecem o dia intradiário nem o pregão fixado.
function Period({ range, preset, onPreset, onDates, day, onDay, fixado, onFixado, semDia = false }) {
  const today = toInput(new Date())
  return (
    <div className="period">
      <div className="seg" role="group" aria-label="Período">
        {(semDia ? PRESETS.filter((p) => p.id !== 'day') : PRESETS).map((p) => (
          <button key={p.id} type="button" aria-pressed={preset === p.id} onClick={() => onPreset(p)}>
            {p.label}
          </button>
        ))}
      </div>
      {fixado && !semDia && (
        <button type="button" className="btn pregao-fixado-btn" aria-pressed={preset === 'day' && toInput(day) === fixado.dia} title={`Dia marcante guardado no painel até ${diaCurto(fixado.ate)}`} onClick={onFixado}>
          Pregão fixado: {diaCurto(fixado.dia)}
        </button>
      )}
      <div className="period-dates">
      {preset === 'day' ? (
        <label>
          Dia
          <input type="date" id="dia" max={today} value={toInput(day)} onChange={(e) => e.target.value && onDay(e.target.value)} />
        </label>
      ) : (
      <DateRangePicker label="Período do gráfico" start={toInput(range.start)} end={toInput(range.end)} max={today} min={toInput(fullWindow().start)} onChange={onDates} />
      )}
      </div>
    </div>
  )
}

// Efeitos visuais opcionais (brilho discreto nas linhas): desligados por padrão; a escolha fica só neste navegador.
const FX_KEY = 'cotacoes-fx'
function useFx() {
  const [fx, setFx] = useState(() => {
    try {
      return localStorage.getItem(FX_KEY) === 'neon' ? 'neon' : 'off'
    } catch {
      return 'off'
    }
  })
  useEffect(() => {
    if (fx === 'neon') document.documentElement.dataset.fx = 'neon'
    else delete document.documentElement.dataset.fx
    try {
      localStorage.setItem(FX_KEY, fx)
    } catch {
      /* sem armazenamento: vale só nesta sessão */
    }
  }, [fx])
  return [fx, setFx]
}

// Detalhes de uma moeda (toque no quadro do resumo): o card completo, com compra/venda, máx./mín., PTAX e variações.
function Sheet({ onClose, children }) {
  return <Expandable modal label="detalhes da moeda" onClose={onClose}>{children}</Expandable>
}

// Faixa de assuntos de Cenários. No celular ela desliza para o lado e o assunto aberto fica sempre à vista.
// O marcador desliza até o assunto aberto. O efeito mora aqui, junto da faixa, para rodar sempre que ela aparece:
// a faixa fica dentro do carregamento das seções e pode surgir depois que a tela já mudou.
function CenNav({ view, onPick }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const nav = ref.current, on = nav?.querySelector('[aria-current="true"]')
    if (!nav) return undefined
    if (on && nav.scrollWidth > nav.clientWidth) {
      const left = on.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft
      nav.scrollLeft = Math.max(0, left - (nav.clientWidth - on.offsetWidth) / 2)
    }
    const place = () => placeMark(nav)
    place()
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
    ro?.observe(nav); if (on) ro?.observe(on)
    let vivo = true
    document.fonts?.ready?.then(() => { if (vivo) place() })
    return () => { vivo = false; ro?.disconnect() }
  }, [view])
  return (
    <nav className="learn-nav cen-nav has-mark" aria-label="Assuntos de Cenários" ref={ref}>
      <span className="aba-mark" aria-hidden="true" />
      {CEN_VIEWS.map((v) => (
        <button key={v.id} type="button" className={view === v.id ? 'on' : ''} aria-current={view === v.id ? 'true' : undefined} onClick={() => onPick(v.id)}>{v.label}</button>
      ))}
    </nav>
  )
}

const telaDesktop = () => window.matchMedia('(min-width: 1000px)').matches
const rpnSolta = () => /^#rpn(\/|$)/.test(window.location.hash) && telaDesktop()

export default function App() {
  const [modoCliente] = useModoCliente()
  useEffect(() => connectSystemTheme(), [])
  const { quotes, error, updatedAt, checkedAt, lastSuccessAt, via, refresh, refreshing, limits } = useQuotes(POLL_MS)
  const health = quoteHealth(quotes, { error, checkedAt, lastSuccessAt, collectedAt: updatedAt })
  const macro = useMacro()
  const curves = useCurves()
  const hol = useHolidays()
  const [fx, setFx] = useFx()
  const [update, setUpdate] = useState(false)
  // Ocultação só enquanto esta página está aberta, inclusive ao navegar entre abas do Painel.
  useEffect(() => {
    const on = () => setUpdate(true)
    window.addEventListener('app-update', on)
    return () => window.removeEventListener('app-update', on)
  }, [])
  const [preset, setPreset] = useState('day')
  const [range, setRange] = useState(() => rangeFor(30))
  const [notice, setNotice] = useState('')
  const [day, setDay] = useState(() => fromInput(marketDate(Date.now())))

  const onPreset = (p) => {
    setPreset(p.id)
    if (p.id !== 'day') setRange(rangeFor(p.days))
    setNotice('')
  }
  const onDay = (v) => setDay(fromInput(v))
  const fixadoArq = useDataFile(PREGAO_FIXADO_ARQUIVO)
  const fixado = fixadoArq.status === 'ok' ? fixadoAtivo(fixadoArq.data) : null
  const onFixado = () => { if (!fixado) return; setPreset('day'); setDay(fromInput(fixado.dia)); setNotice('') }
  const onDates = (a, b) => {
    let start = fromInput(a)
    let end = fromInput(b)
    const error = historyRangeError(start, end)
    if (error) { setNotice(error); return }
    const min = new Date(end)
    min.setDate(min.getDate() - MAX_DAYS)
    if (start < min) {
      start = min
      setNotice(`Período limitado a ${MAX_DAYS} dias.`)
    } else setNotice('')
    setPreset('custom')
    setRange({ start, end })
  }
  // Endereço da tela: #aba ou #aba/assunto (ex.: #cenarios/calendario), que dá para favoritar e enviar.
  const readHash = () => {
    const raw = rpnSolta() ? '' : window.location.hash.replace('#', '')
    const i = raw.indexOf('/')
    const h = i < 0 ? raw : raw.slice(0, i), sub = i < 0 ? '' : raw.slice(i + 1) // o BNDES guarda série e período depois da primeira barra
    return { tab: TABS.some((t) => t.id === h) ? h : 'resumo', sub }
  }
  const [mascotSearch, setMascotSearch] = useState(null)
  const [searchSelection, setSearchSelection] = useState(null)
  const [tab, setTab] = useState(() => readHash().tab)
  const [sub, setSub] = useState(() => readHash().sub)
  const endereco = useRef('')
  useEffect(() => { endereco.current = `#${tab}${sub ? `/${sub}` : ''}` }, [tab, sub])
  useEffect(() => {
    // No computador, #rpn abre a calculadora solta por cima da tela em que a pessoa está.
    const soltar = () => {
      if (!rpnSolta()) return false
      window.history.replaceState(null, '', endereco.current || '#resumo')
      window.dispatchEvent(new CustomEvent('painel:rpn'))
      return true
    }
    soltar()
    const onHash = () => {
      if (soltar()) return
      const h = readHash()
      setTab(h.tab)
      setSub(h.sub)
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('popstate', onHash)
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('popstate', onHash)
    }
  }, [])
  const [open, setOpen] = useState(null) // código da moeda (ou 'PAR') com o detalhe aberto
  const sairDoPodcast = modoCliente && tab === 'podcast'
  useEffect(() => { if (sairDoPodcast) goto('resumo') }, [sairDoPodcast]) // eslint-disable-line react-hooks/exhaustive-deps -- goto muda a cada render; o gatilho é sairDoPodcast // modo cliente esconde o Podcast, inclusive pelo endereço
  const panorama = usePanorama()
  const cenSub = CEN_OLD[sub] ?? sub
  const cenView = CEN_VIEWS.some((v) => v.id === cenSub.split('/')[0]) ? cenSub.split('/')[0] : 'projecoes'
  const cenAnchor = tab === 'cenarios' ? CEN_SECTIONS[cenSub] : tab === 'resumo' && sub === 'radar' ? 'radar-impactos-title' : undefined
  const goto = (id, to = '', replace = false) => {
    if (id === 'rpn' && telaDesktop()) { window.dispatchEvent(new CustomEvent('painel:rpn', { detail: { alternar: true } })); return }
    setTab(id)
    setSub(to)
    try {
      const hash = `#${id}${to ? `/${to}` : ''}`
      if (window.location.hash !== hash) window.history[replace ? 'replaceState' : 'pushState'](null, '', hash)
    } catch {
      /* sem histórico (ex.: arquivo local) */
    }
    if (!((id === 'bndes' && tab === 'bndes') || (id === 'ma' && tab === 'ma') || (id === 'historias' && tab === 'historias'))) window.scrollTo({ top: 0 }) // preservar posição durante filtros e busca
  }
  useEffect(() => { // endereço antigo (#cenarios/outros, /fiscal, /frete) vira o novo, sem nova entrada no histórico
    if (tab !== 'cenarios' || !CEN_OLD[sub]) return
    setSub(CEN_OLD[sub])
    try { window.history.replaceState(null, '', `#cenarios/${CEN_OLD[sub]}`) } catch { /* sem histórico */ }
  }, [tab, sub])
  useEffect(() => { // seção dentro do assunto: rola até ela; repete uma vez se os quadros de cima terminarem de carregar e a empurrarem
    if (!cenAnchor) return
    let feito = null
    const ir = () => { const el = document.getElementById(cenAnchor); if (!el) return false; el.scrollIntoView({ block: 'start' }); feito = window.scrollY; return true }
    const t1 = setTimeout(() => { if (!ir()) setTimeout(ir, 300) }, 0)
    const t2 = setTimeout(() => { if (feito !== null && Math.abs(window.scrollY - feito) < 2) ir() }, 1200) // só se a pessoa não rolou
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [cenAnchor])
  // Estas seções têm título próprio ou intencionalmente não exibem título na faixa de controles.
  const compactHeader = ['rpn', 'noticias', 'feriados', 'lousa'].includes(tab)
  // Troca de tela preservada da atualização publicada em paralelo.
  const viewKey = ['cenarios', 'setores', 'calculadora', 'aprender'].includes(tab) ? `${tab}/${tab !== 'cenarios' ? sub.split('/')[0] : cenView}` : tab
  const mainRef = useRef(null)
  const viewAnim = useRef(null)
  useLayoutEffect(() => { viewAnim.current = fadeIn(mainRef.current, viewAnim.current) }, [viewKey])
  const openCurrency = CURRENCIES.find((c) => c.code === open)
  const wait = limits.wait > 0 ? ` (${limits.wait}s)` : ''
  const quoteRefresh = { run: refresh, busy: refreshing, disabled: refreshing || limits.wait > 0 || limits.left <= 0, title: limits.left <= 0 ? 'Limite diário de atualizações manuais atingido neste navegador' : `Consulta a cotação agora, direto na fonte. Limite: 1 por minuto e ${REFRESH_DAILY_MAX} por dia (restam ${limits.left}).${wait}` }
  const rates = rateTiles(macro.data, curves.data)
  const oil = useDataFile('oil.json')
  const feed = health.feed
  const feedAt = health.observedAt ? new Date(health.observedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : null
  const quoteStatus = (
    <p className="status src">
          <span className={`dot ${feed}`} role="img" aria-label={health.detail} />
          {error
            ? `Falha ao atualizar as cotações de câmbio (${error}). Tentando novamente…`
            : `Câmbio — ${health.label}`}
          {health.observedAt && <> · Referência mais antiga: {dataTimestamp(health.observedAt)}</>}
          {health.checkedAt && <> · Conferido no painel: {dataTimestamp(health.checkedAt)}</>}
            <button
              type="button"
              className="refresh-mini"
              style={{ background: "none", border: "none", padding: 10, minWidth: 44, minHeight: 44, marginLeft: 6, verticalAlign: "middle", cursor: "pointer", color: "inherit" }}
              onClick={refresh}
              disabled={refreshing || limits.wait > 0 || limits.left <= 0}
              aria-label={`Atualizar cotações agora${wait}`}
              title={limits.left <= 0 ? 'Limite diário de atualizações manuais atingido neste navegador' : `Atualizar agora. Limite: 1 por minuto e ${REFRESH_DAILY_MAX} por dia (restam ${limits.left}).`}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={refreshing ? 'spin' : ''} aria-hidden="true">
                <path d="M20 11a8 8 0 00-14.5-4.6M4 4v4h4" />
                <path d="M4 13a8 8 0 0014.5 4.6M20 20v-4h-4" />
              </svg>
            </button>
        </p>
  )
  // Cartão vivo da Lousa (item 56): ?cartao=<comando> mostra só a peça, para o quadro e a apresentação.
  const comandoCartao = new URLSearchParams(window.location.search).get('cartao')
  if (comandoCartao) return <Suspense fallback={<Esqueleto />}><LousaCartao comando={comandoCartao} quotes={quotes} macro={macro} curves={curves} hol={hol} colors={COLORS} erro={error} /></Suspense>
  return (
    <AvisosProvider general={<>
        <p><strong>Aviso:</strong> Conteúdo meramente informativo e ilustrativo, baseado em fontes públicas. As simulações são hipotéticas e não constituem recomendação, oferta ou garantia de resultado. Os dados podem apresentar defasagens ou imprecisões e devem ser conferidos nas fontes oficiais antes de qualquer decisão. O uso é de responsabilidade do usuário, observadas as responsabilidades previstas na legislação aplicável.</p>
        <p><strong>Atualização dos dados:</strong> câmbio, a cada poucos minutos em dias úteis (9h05 às 18h), sem garantia de tempo real; curvas de juros da B3, uma referência por dia útil; Focus, às segundas; projeções dos bancos, conferidas à mão, cada uma com a sua data.</p>
        <p>Yuan: CNH (offshore), por cruzamento USD/BRL ÷ USD/CNH. Origem, API e frequência de cada dado: Configurações › Base de dados.</p>
        <p><i>{DISCLAIMER}</i></p>
      </>}>
    <a className="skip-link" href="#conteudo" onClick={(e) => { e.preventDefault(); mainRef.current?.focus() }}>Pular para o conteúdo</a>
    <MarketPopup open={panorama.aberto} slot={panorama.momento} onClose={panorama.fechar} quotes={quotes} curves={curves.data} />
    <Recado />
    <Laser />
    <GlobalSearch request={mascotSearch} onNavigate={(doc, query) => { const [id,...rest]=doc.route.split('/'); goto(id,rest.join('/')); setSearchSelection({doc,query}) }} />
    <div className="panel-header">
      <header className="term-head">
        <TopBar tab={tab} onTab={(id) => goto(id)} feed={feed} feedAt={feedAt} feedLabel={health.label} feedTitle={health.observedAt ? health.label + ' · Referência mais antiga: ' + dataTimestamp(health.observedAt) : health.detail} />
        {!modoCliente && <Tape quotes={quotes} rates={rates} oil={oil.data} showFxFlags={tab === 'resumo'} />}
      </header>
      <div className="nav-top"><Nav tab={tab} onTab={(id) => goto(id)} /></div>
    </div>
    {tab === 'resumo' && (
      <div className="clocks-top">
        <Clock codes={['BRL', 'USD', 'GBP']} extraCodes={['JPY', 'CNH']} />
        <span className="laser-slot laser-slot-m" />
        <details className="clocks-tools">
          <summary aria-label="Ferramentas: informações e tema" title="Informações e tema"><span aria-hidden="true">•••</span></summary>
          <div className="clocks-tools-panel">
            <span className="clocks-tool"><AvisosButton className="clocks-info" /> Informações</span>
            <span className="clocks-tool"><ThemeControl className="theme-mobile" /> Tema</span>
          </div>
        </details>
        <FocusModeToggle />
        <MascotSlot className="mascot-slot-m" />
      </div>
    )}
    <FeedbackMascot onSearch={setMascotSearch} section={tab} />
    <main id="conteudo" tabIndex={-1} className={`app${tab === 'calculadora' ? ' app-calculators' : ''}`} data-tab={tab} ref={mainRef}>
      {['resumo', 'calculadora', 'noticias', 'lousa'].includes(tab) && <h1 className="sr-only">{TABS.find((t) => t.id === tab)?.label}</h1>}

      <Suspense fallback={<Esqueleto />}>
      {update && (
        <div className="update-notice" role="status">
          Nova versão disponível.{' '}
          <button type="button" onClick={() => window.location.reload()}>Recarregar</button>
        </div>
      )}
      <AlertaVariacao quotes={quotes} hideBanner={tab === 'calculadora'} showPermission={tab === 'resumo'} />
      <SearchDestination selection={searchSelection?.doc.route === `${tab}${sub ? '/' + sub : ''}` ? searchSelection : null} onClose={() => setSearchSelection(null)} />
      {tab !== 'resumo' && tab !== 'calculadora' && (
        <header className={`top${compactHeader ? ' top-min' : ''}`}>
          {!compactHeader && <h1>{tab === 'setores' ? 'Central de setores' : TABS.find((t) => t.id === tab).label}</h1>}
          <AvisosButton className="clocks-info" /><span className="laser-slot laser-slot-m" /><ThemeControl className="theme-mobile" /><FocusModeToggle /><MascotSlot className="mascot-slot-m" />
        </header>
      )}

      {tab === 'resumo' && (
        <>
          <Resumo radarRoute={sub === 'radar'} aviso={<HolidayNotice hol={hol} pracas={['BR', 'NY', 'CN', 'JP']} />} loading={feed === 'loading'} searchTarget={searchSelection?.doc} quotes={quotes} macro={macro} curves={curves} ptax={macro.data?.ptax} onOpen={(code, selection) => { if (code === 'CDS' && (!selection || selection.intraday)) selection = { id: '360', days: 360 }; if (selection) { setPreset(selection.intraday ? 'day' : ({ week: '7', month: '30', year: 'custom' })[selection.id] || selection.id); if (selection.range) setRange(selection.range); else if (!selection.intraday) setRange(rangeFor(selection.days)); else setDay(selection.day ? fromInput(selection.day) : fromInput(marketDate(Date.now()))); setNotice('') } setOpen(code) }} goto={goto} colors={COLORS} status={quoteStatus} quoteRefresh={quoteRefresh} panorama={panorama} />

        </>
      )}

      {tab === 'juros' && (
        <Juros macro={macro} curves={curves} hol={hol} />
      )}

      {tab === 'cenarios' && (
        <>
          <CenNav view={cenView} onPick={(id) => goto('cenarios', id)} />
          {cenView === 'projecoes' ? <Projecoes macro={macro} searchTarget={searchSelection?.doc} /> : cenView === 'juros-bancarios' ? <JurosBancarios searchTarget={searchSelection?.doc} /> : cenView === 'inflacao' ? <Outros macro={macro} /> : cenView === 'indexadores' ? <Indexadores onBndes={() => goto('bndes', 'tlp/TLP')} /> : cenView === 'calendario' ? <Calendario /> : cenView === 'inadimplencia' ? <Inadimplencia searchTarget={searchSelection?.doc} /> : cenView === 'recuperacao' ? <RecuperacaoJudicial /> : cenView === 'comercio-exterior' ? <ComercioExterior /> : <MarketContext part={cenView} />}
        </>
      )}

      {tab === 'bndes' && <Bndes view={sub} onView={(v, replace) => goto('bndes', v, replace)} />}

      {tab === 'bancos' && <Bancos />}
      {tab === 'ma' && <Ma goto={goto} view={sub} onView={(v, replace) => goto('ma', v, replace)} />}
      {tab === 'setores' && <Setores goto={goto} view={sub} onView={(v) => goto('setores', v)} quotes={quotes} />}

      {tab === 'calculadora' && <Calculadora view={sub} onView={(v) => goto('calculadora', v)} quotes={quotes} />}

      {tab === 'feriados' && <Feriados hol={hol} />}

      {tab === 'noticias' && (
        <>
          <News colors={COLORS} />
          <EconomiaContexto />
          <p className="noticias-agenda">Agenda da semana (Copom, IPCA, payroll…) em <button type="button" className="linklike" onClick={() => goto('cenarios', 'calendario')}>Cenários › Calendário econômico</button>.</p>
        </>
      )}

      {tab === 'podcast' && !modoCliente && <Podcast />}
      {tab === 'novidades' && <Novidades />}
      {tab === 'historias' && <Historias view={sub} onView={v => goto('historias', v)} />}
      {tab === 'aprender' && <Aprender view={sub} goto={goto} />}
      {tab === 'mapa' && <SiteMap goto={goto} />}
      {tab === 'lousa' && <Lousa />}

      {tab === 'apresentar' && <Apresentar quotes={quotes} macro={macro} curves={curves} hol={hol} colors={COLORS} />}

      {tab === 'config' && <Config quotesAt={updatedAt} quotesVia={via} quotes={quotes} quotesHealth={health} fx={fx} setFx={setFx} />}

      {open && (
        <Sheet onClose={() => setOpen(null)}>
          <ChartFilters><Period range={range} preset={preset} onPreset={onPreset} onDates={onDates} day={day} onDay={onDay} fixado={fixado} onFixado={onFixado} semDia={open === 'CDS'} /></ChartFilters>
          {notice && <p role="status">{notice}</p>}
          {open === 'CDS' ? (
            <CdsChart start={range.start} end={range.end} />
          ) : open === 'PAR' ? (
            <ParityChart color={COLORS.PAR} start={range.start} end={range.end} day={preset === 'day' ? day : null} />
          ) : (
            openCurrency && (
              <HistoryChart onDay={onDay} dolarNaPrincipal={tab === 'resumo' && openCurrency.code === 'USD'} key={openCurrency.code} currency={openCurrency} color={COLORS[openCurrency.code]} start={range.start} end={range.end} day={preset === 'day' ? day : null} />
            )
          )}
        </Sheet>
      )}
      </Suspense>
      <RpnDock active={tab === 'rpn'} />
      {!modoCliente && <TvDock />}
    </main>
    </AvisosProvider>
  )
}
