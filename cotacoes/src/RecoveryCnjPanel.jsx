import { useMemo, useState } from 'react'
import { useDataFile } from './useDataFile.js'
import { UF_NAMES } from './recoveryHistory.js'
import { CNJ_FOCUS, CNJ_KINDS, cnjAvailableUfs, cnjChange, cnjRanking, cnjSummary, validateCnj } from './recuperacaoCnj.js'

const integer = new Intl.NumberFormat('pt-BR')
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const short = m => `${MONTHS[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`
const longMonth = m => `${MONTH_NAMES[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`
const ALL = Object.keys(UF_NAMES)
const REGIONS = { BR: 'Brasil', FOCUS: 'SP + MG + PR' }
const regionUfs = region => region === 'BR' ? ALL : region === 'FOCUS' ? CNJ_FOCUS : [region]
const regionLabel = region => REGIONS[region] ?? `${UF_NAMES[region]} · ${region}`
const show = v => v == null ? '—' : integer.format(v)
export const CNJ_LOOKUPS = [
  { uf: 'SP', label: 'Tribunal de Justiça de SP', url: 'https://esaj.tjsp.jus.br/cpopg/open.do' },
  { uf: 'MG', label: 'Tribunal de Justiça de MG', url: 'https://pje-consulta-publica.tjmg.jus.br/' },
  { uf: 'PR', label: 'Tribunal de Justiça do PR', url: 'https://www.tjpr.jus.br/consulta-processual' },
]

function Change({ value, base }) {
  if (value == null) return <small>Sem base de comparação</small>
  const up = value > 0
  return <small className={value === 0 ? undefined : up ? 'rjc-up' : 'rjc-down'}>
    {value === 0 ? 'Igual' : `${up ? '↑' : '↓'} ${percent.format(Math.abs(value))}`} sobre {base}
  </small>
}

function MonthlyBars({ data, series, label }) {
  const current = series.slice(-12), previous = series.slice(-24, -12)
  const max = Math.max(1, ...series.filter(v => v != null))
  const months = data.months.slice(-12)
  return <article className="rj-card rjc-bars-card" aria-labelledby="rjc-bars-title">
    <div className="rj-card-head"><div><h4 id="rjc-bars-title">Novos pedidos por mês</h4><p>{label} · em cinza, o mesmo mês do ano anterior</p></div></div>
    <div className="rjc-bars" aria-hidden="true">
      {months.map((m, i) => <div className="rjc-bar-pair" key={m}>
        <span className="rjc-bar prev" style={{ height: `${(previous[i] ?? 0) / max * 100}%` }} />
        <span className={current[i] == null ? 'rjc-bar empty' : 'rjc-bar'} style={{ height: `${(current[i] ?? 0) / max * 100}%` }}>
          {current[i] != null && <em>{integer.format(current[i])}</em>}
        </span>
      </div>)}
    </div>
    <div className="rjc-bar-labels" aria-hidden="true">{months.map(m => <span key={m}>{short(m)}</span>)}</div>
    <table className="sr-only"><caption>Novos pedidos por mês, {label}</caption>
      <thead><tr><th scope="col">Mês</th><th scope="col">Pedidos</th><th scope="col">Mesmo mês do ano anterior</th></tr></thead>
      <tbody>{months.map((m, i) => <tr key={m}><th scope="row">{longMonth(m)}</th><td>{show(current[i])}</td><td>{show(previous[i])}</td></tr>)}</tbody>
    </table>
  </article>
}

function StateRanking({ data, kind, region, onSelect }) {
  const [all, setAll] = useState(false)
  const { rows, missing } = cnjRanking(data, kind, data.months.slice(-12))
  const max = rows[0]?.count || 1
  const visible = all ? rows : rows.slice(0, 10)
  return <article className="rj-card" aria-labelledby="rjc-states-title">
    <div className="rj-card-head"><div><h4 id="rjc-states-title">Por estado, últimos 12 meses</h4><p>Estado do tribunal onde o pedido entrou. Toque para ver o estado.</p></div></div>
    {rows.length ? <ol className="rjc-states" id="rjc-states">
      {visible.map(({ uf, count }) => <li key={uf}>
        <button type="button" className={CNJ_FOCUS.includes(uf) ? 'rjc-state focus' : 'rjc-state'} aria-pressed={region === uf}
          onClick={() => onSelect(region === uf ? 'BR' : uf)} aria-label={`${UF_NAMES[uf]}: ${integer.format(count)} pedidos`}>
          <span>{uf}</span><span className="rjc-track"><i style={{ width: `${count / max * 100}%` }} /></span><strong>{integer.format(count)}</strong>
        </button>
      </li>)}
    </ol> : <p className="rj-empty">Nenhum estado lido até agora.</p>}
    {rows.length > 10 && <button type="button" className="btn" aria-expanded={all} aria-controls="rjc-states" onClick={() => setAll(!all)}>{all ? 'Ver só os 10 primeiros' : `Ver os ${rows.length} estados`}</button>}
    {missing.length > 0 && <p className="rj-card-note">Ainda sem leitura completa: {missing.join(', ')}.</p>}
  </article>
}

function TopCourts({ data }) {
  const rows = CNJ_FOCUS.flatMap(uf => (data.varas[uf] ?? []).map(v => ({ ...v, uf }))).sort((a, b) => b.count - a.count).slice(0, 8)
  return <article className="rj-card" aria-labelledby="rjc-courts-title">
    <div className="rj-card-head"><div><h4 id="rjc-courts-title">Varas que mais receberam pedidos</h4><p>Recuperação judicial · últimos 12 meses · SP, MG e PR</p></div></div>
    {rows.length ? <div className="rj-table"><table>
      <thead><tr><th scope="col">Vara</th><th scope="col">Cidade</th><th scope="col">Pedidos</th></tr></thead>
      <tbody>{rows.map(v => <tr key={v.uf + v.name}><td>{v.name}</td><td>{v.city ? `${v.city} · ${v.uf}` : v.uf}</td><td>{integer.format(v.count)}</td></tr>)}</tbody>
    </table></div> : <p className="rj-empty">As varas aparecem quando SP, MG e PR forem lidos.</p>}
  </article>
}

function Lookup() {
  return <article className="rj-card" aria-labelledby="rjc-lookup-title">
    <div className="rj-card-head"><div><h4 id="rjc-lookup-title">Consultar uma empresa</h4><p>Abre a consulta oficial do tribunal. Lá, pesquise pelo documento da parte e informe o CNPJ. O Painel não guarda nada.</p></div></div>
    <ul className="rjc-links">{CNJ_LOOKUPS.map(l => <li key={l.uf}><a href={l.url} target="_blank" rel="noreferrer">{l.label} <span aria-hidden="true">↗</span><span className="sr-only"> (abre em nova aba)</span></a></li>)}</ul>
  </article>
}

function Dashboard({ data }) {
  const [kind, setKind] = useState('rj')
  const [region, setRegion] = useState('BR')
  const ufs = regionUfs(region)
  const s = cnjSummary(data, kind, ufs)
  const focus = cnjSummary(data, kind, CNJ_FOCUS)
  const br = cnjSummary(data, kind, ALL)
  const top = cnjRanking(data, kind, data.months.slice(-12)).rows[0]
  const complete = cnjAvailableUfs(data)
  const missingBr = ALL.length - complete.length
  const stale = Object.entries(data.states).filter(([, st]) => st.stale).map(([uf]) => uf)
  const lastMonth = longMonth(data.months.at(-1))
  const kindLabel = CNJ_KINDS[kind].label.toLowerCase()

  return <>
    <div className="rj-filters rjc-filters">
      <div className="rjc-segment" role="group" aria-label="Tipo de pedido">
        {Object.entries(CNJ_KINDS).map(([id, k]) => <button type="button" key={id} aria-pressed={kind === id} onClick={() => setKind(id)}>{k.label}</button>)}
      </div>
      <label className="rj-control">Região
        <select value={region} onChange={e => setRegion(e.target.value)}>
          {Object.entries(REGIONS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          {ALL.map(uf => <option key={uf} value={uf}>{UF_NAMES[uf]} · {uf}</option>)}
        </select>
      </label>
    </div>
    <div className="rj-kpis rjc-kpis" aria-live="polite">
      <div><span>Pedidos em {lastMonth}</span><strong>{show(s.last)}</strong><Change value={cnjChange(s.last, s.sameLastYear)} base={short(data.months.at(-13))} /></div>
      <div><span>Últimos 12 meses</span><strong>{show(s.last12)}</strong><Change value={cnjChange(s.last12, s.prev12)} base="os 12 anteriores" /></div>
      <div><span>SP + MG + PR em {MONTH_NAMES[Number(data.months.at(-1).slice(5)) - 1]}</span><strong>{show(focus.last)}</strong>
        <small>{focus.last != null && br.last ? `${percent.format(focus.last / br.last)} do Brasil` : missingBr ? `Brasil completo quando os 27 tribunais forem lidos` : 'Sem pedidos no Brasil no mês'}</small></div>
      <div><span>Estado com mais pedidos</span><strong>{top ? top.uf : '—'}</strong><small>{top ? `${integer.format(top.count)} nos últimos 12 meses` : 'Sem leitura ainda'}</small></div>
    </div>
    {s.last12 == null && <p className="rj-card-note" role="status">{regionLabel(region)}: ainda faltam meses ou estados na leitura do CNJ, por isso alguns totais aparecem como —.</p>}
    <div className="rjc-grid">
      <MonthlyBars data={data} series={s.series} label={`${regionLabel(region)} · ${kindLabel}`} />
      <StateRanking data={data} kind={kind} region={region} onSelect={setRegion} />
    </div>
    <div className="rjc-grid rjc-grid-even">
      <TopCourts data={data} />
      <Lookup />
    </div>
    {stale.length > 0 && <p className="rj-card-note">Mostrando a última leitura disponível para {stale.join(', ')}: o CNJ não respondeu na última tentativa.</p>}
  </>
}

export default function RecoveryCnjPanel() {
  const resource = useDataFile('recuperacao-cnj.json')
  const data = useMemo(() => { try { return validateCnj(resource.data) } catch { return null } }, [resource.data])
  return <section className="rjc" aria-labelledby="rjc-heading">
    <h3 id="rjc-heading" className="rjc-heading">Números oficiais do CNJ</h3>
    <p className="rj-intro">Novos pedidos que entraram na Justiça, contados pela base oficial do CNJ.{data && ` Dados até ${longMonth(data.months.at(-1))}; o mês corrente não aparece porque os tribunais enviam com atraso.`}</p>
    {resource.status === 'loading' && !data && <p role="status">Carregando os números do CNJ.</p>}
    {resource.status !== 'loading' && !data && <p role="status" className="rj-card-note">Números do CNJ indisponíveis no momento. Use Atualizar para tentar de novo.</p>}
    {data && <Dashboard data={data} />}
    <details className="rj-read">
      <summary>De onde vêm estes números</summary>
      <p>Os números vêm da base nacional de processos do CNJ (DataJud), classes Recuperação Judicial e Falência, 1º grau dos 27 tribunais de justiça. Cada processo conta uma vez, no mês em que entrou. O endereço da base está em Configurações › Base de dados.</p>
      <p>A base não traz nome, CNPJ nem setor da empresa, e os processos em segredo de justiça ficam de fora. Um pedido pode reunir várias empresas do mesmo grupo. O estado é o do tribunal, não o da sede da empresa. Pedidos de superendividamento de pessoa física cadastrados como recuperação judicial são excluídos.</p>
      <p>O CNJ atualiza a base com atraso e às vezes fica fora do ar; o Painel lê cada tribunal no máximo uma vez por dia e, se a leitura falhar, mantém a anterior.</p>
    </details>
  </section>
}
