import { useEffect, useRef } from 'react'
import { fromInput, useIntraday } from './useHistory.js'
import { marketFx, marketDi, marketCds, marketSummary, signedMarketChange, marketTone, panoramaCardItems } from './marketPopup.js'
import { useCds } from './useCds.js'
import RotulosMini from './RotulosMini.jsx'
import { formatoComo } from './chartMarcas.js'
import PanoramaCapture from './PanoramaCapture.jsx'
import { IconeLampada } from './Lampada.jsx'
import './MarketPopup.css'

// Com `fmt`, mostra o valor do pico e do vale; a linha deixa folga em cima e embaixo para o texto. Sem botão de ampliar.
function MiniLine({ points, color, label, fmt }) {
  const id = useRef('market-spark-' + Math.random().toString(36).slice(2)).current
  if (points.length < 2) return <p className="mp-no-chart">Série indisponível</p>
  const min=Math.min(...points.map(p=>p.bid)), max=Math.max(...points.map(p=>p.bid)), start=points[0].t, span=points.at(-1).t-start
  const [top, bottom] = fmt ? [20, 62] : [12, 68]
  const X=(p,i)=>span?8+(p.t-start)/span*384:8+i/(points.length-1)*384, Y=(p)=>max===min?38:bottom-(p.bid-min)/(max-min)*(bottom-top)
  const line=points.map((p,i)=>`${i?'L':'M'}${X(p,i)},${Y(p)}`).join(' ')
  return <div className="mp-chart"><span className="mini-box"><svg viewBox="0 0 400 76" preserveAspectRatio="none" role="img" aria-label={label}>
    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18"/><stop offset="1" stopColor={color} stopOpacity=".02"/></linearGradient></defs>
    <path d={line+' L392,76 L8,76 Z'} fill={`url(#${id})`} /><path d={line} stroke={color} strokeWidth="2.5" fill="none" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
  </svg><RotulosMini points={points} fmt={fmt} x={(i)=>X(points[i],i)/4} y={(i)=>Y(points[i])/76*100}/></span></div>
}
function Change({ value, unit='%', rate=false }) {
  return <span className={'mp-change '+marketTone(value)+(rate?' mp-rate-change':'')}>{signedMarketChange(value,unit)}{Number.isFinite(value)&&Math.abs(value)>=.005&&<span aria-hidden="true"> {value>0?'▲':'▼'}</span>}</span>
}
function QuoteCard({ item, daily=false }) {
  return <article className={'mp-card mp-'+item.key.toLowerCase()}>
    <div className="mp-card-head"><span className="mp-symbol" aria-hidden="true">{item.symbol}</span><h3>{item.title}</h3></div>
    <p className="mp-data-stamp">{item.stamp} · {item.note}</p>
    <div className="mp-values"><strong>{item.value}</strong><Change value={item.change} unit={item.changeUnit||'%'}/></div>
    <p className="mp-detail">{item.detail}</p>
    {!daily&&<p className="mp-hour">Última hora: {signedMarketChange(item.hour)}</p>}
    {daily&&<p className="mp-hour">{item.dailyNote||'Referência diária, não intradiária'}</p>}
    <MiniLine points={item.points} color={item.color} fmt={formatoComo(item.value)} label={daily?item.chartLabel:'Amostras intradiárias '+item.key+'/BRL'}/>
  </article>
}
function MarketHeading({ slot }) {
  return <div className="mp-title-row"><span className="mp-chart-icon" aria-hidden="true"><i/><i/><i/></span><div><h2 id="market-popup-title">Panorama do dia</h2><p>Leitura rápida para decisões de crédito e câmbio</p></div><p className="mp-edition">{slot && <>{new Date(slot.day+'T12:00:00Z').toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'})}<br/>{slot.hour!=null?<>Edição das {slot.hour}h · Brasília</>:'Fora do horário das edições · últimos dados'}</>}</p></div>
}
// Exportado para a aba Apresentar, que mostra o mesmo quadro dentro de um slide.
function usePanoramaData(slot, quotes, curves) {
  const day=slot ? fromInput(slot.day) : null
  const usd=useIntraday('USD',day), eur=useIntraday('EUR',day), cnh=useIntraday('CNH',day)
  const now=Date.now()
  const fx=[marketFx('USD',quotes?.USD,usd.data?.points,now),marketFx('EUR',quotes?.EUR,eur.data?.points,now),marketFx('CNH',quotes?.CNH,cnh.data?.points,now)]
  const cdsFile=useCds()
  return { fx, di: marketDi(curves,now), cds: marketCds(cdsFile,now) }
}

export function Panorama({ slot, quotes, curves }) {
  const data=usePanoramaData(slot, quotes, curves)
  return <PanoramaView data={data}/>
}

function PanoramaView({ data: { fx, di, cds } }) {
  return <>

    <div className="mp-grid">
      <QuoteCard item={fx[0]}/>
      <article className="mp-card mp-di"><div className="mp-card-head"><span className="mp-symbol" aria-hidden="true">%</span><h3>JUROS FUTUROS</h3></div><p className="mp-data-stamp">B3 · curva diária · {di.date||'Sem data válida'}</p>
        {di.rows.map(row=><div className="mp-di-row" key={row.years}><span>DI ≈ {row.years} anos</span><strong>{row.value}</strong><Change value={row.change} unit=" p.p." rate/></div>)}
        <p className="mp-detail">Taxas a.a. · variação contra curva anterior</p><p className="mp-hour">Curva por prazo, não movimento intradiário</p>
        <MiniLine points={di.points} color="#ff6900" fmt={formatoComo(di.rows[0]?.value)} label="Curva DI diária: taxa por prazo em dias úteis"/>
      </article>
      <QuoteCard item={fx[1]}/>
      <QuoteCard item={cds} daily/>
      <QuoteCard item={fx[2]}/>
    </div>
    <div className="mp-summary"><h3><IconeLampada size={26} /> O que mudou</h3><p>{marketSummary(fx,cds)}</p></div>

  </>
}
// O Tab circula entre os controles do Panorama em vez de sair para o navegador.
const prenderFoco=e=>{
  if(e.key!=='Tab')return
  const f=[...e.currentTarget.querySelectorAll('button,[href],[tabindex]:not([tabindex="-1"])')]
  if(!f.length)return
  const i=f.indexOf(document.activeElement)
  e.preventDefault()
  f[e.shiftKey?(i<=0?f.length-1:i-1):(i<0||i===f.length-1?0:i+1)].focus()
}
// O Panorama nunca abre sozinho: quem abre é o botão "Panorama do dia" do Mercado (usePanorama.js guarda o estado no App).
export default function MarketPopup({ open, slot, onClose, quotes, curves }) {
  const dialog=useRef(null)
  const capture=useRef(null)
  useEffect(()=>{
    const el=dialog.current
    if(!open||!el)return undefined
    const origem=document.activeElement, overflow=document.body.style.overflow
    el.showModal()
    document.body.style.overflow='hidden'
    el.querySelector('.mp-close')?.focus({preventScroll:true})
    return ()=>{
      if(el.open)el.close()
      document.body.style.overflow=overflow
      if(origem?.isConnected&&origem!==document.body&&origem.getClientRects().length)origem.focus({preventScroll:true})
    }
  },[open])
  const close=onClose
  return <dialog ref={dialog} className="market-popup" onKeyDown={prenderFoco} aria-labelledby="market-popup-title" aria-describedby="market-popup-note" onCancel={e=>{e.preventDefault();close()}}>
    {open&&slot
      ? <OpenPanorama slot={slot} quotes={quotes} curves={curves} onClose={close} content={capture}/>
      : <PanoramaDetails slot={slot}/>}

  </dialog>
}

function PanoramaDetails({ slot, data }) {
  return <div className="mp-content"><MarketHeading slot={slot}/>{data&&<PanoramaView data={data}/>}<p id="market-popup-note" className="mp-footnote">Cada cartão mantém a data e a natureza da fonte. Valores indicativos; fontes diárias não são cotações em tempo real. Edições de hora em hora em dias úteis nacionais, das 9h às 18h. O Panorama só abre quando você pede, pelo botão no Mercado.</p></div>
}

function OpenPanorama({ slot, quotes, curves, onClose, content }) {
  const data=usePanoramaData(slot, quotes, curves)
  return <div ref={content} className="mp-capture">
    <div className="mp-ribbon">
      <span>PME · Panorama de mercado</span>
      <div className="mp-ribbon-actions">
        <PanoramaCapture content={content} slot={slot} items={panoramaCardItems(data.fx,data.di,data.cds)}/>
        <button className="mp-close" type="button" aria-label="Fechar panorama" autoFocus onClick={onClose}>×</button>
      </div>
    </div>
    <PanoramaDetails slot={slot} data={data}/>
  </div>
}
