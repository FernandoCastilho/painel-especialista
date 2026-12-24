import { useId, useState } from 'react'
import { useDataFile } from './useDataFile.js'
import { focusExecutive } from './focusExecutivo.js'
import { IconeLampada } from './Lampada.jsx'
import { FOCUS_NOTA as nota } from './focusNotaEditorial.js'

const br = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const date = (d) => d?.split('-').reverse().join('/')
const NAMES = { pib: 'PIB', ipca: 'Inflação (IPCA)', selic: 'Selic', usd: 'Dólar' }
const value = (n, id) => n === null ? '—' : id === 'usd' ? `R$ ${br.format(n)}` : `${br.format(n)}%${id === 'selic' ? ' a.a.' : ''}`
const move = (n, level) => n > 0 ? `subiu para ${level}` : n < 0 ? `caiu para ${level}` : `ficou estável em ${level}`
const change = (n, id) => n === null ? '—' : n === 0 ? 'Estável' : `${n > 0 ? '+' : '−'}${id === 'usd' ? 'R$ ' : ''}${br.format(Math.abs(n))}${id === 'usd' ? '' : ' p.p.'}`
const FOCUS_DEFAULT_YEAR = '2026'
const sign = (n) => n > 0 ? 'positive' : n < 0 ? 'negative' : undefined

export default function FocusExecutivo({ focus, backup }) {
  const title = useId()
  const historyTitle = useId()
  const file = useDataFile('focus-history.json')
  const reportedYears = [...new Set((focus?.rows ?? []).flatMap(row => Object.keys(row.values || {})))].filter(y => /^\d{4}$/.test(y) && (y === FOCUS_DEFAULT_YEAR || Number(y) >= Number(focus?.date?.slice(0,4)))).sort().slice(0,2)
  const years = reportedYears.length ? [...new Set([FOCUS_DEFAULT_YEAR, ...reportedYears])] : []
  const [selected, setSelected] = useState(FOCUS_DEFAULT_YEAR)
  const [expanded, setExpanded] = useState(false)
  const year = years.includes(selected) ? selected : years[0]
  const yearAvailable = reportedYears.includes(year)
  const rows = focusExecutive(focus, file.data, year)
  const byId = Object.fromEntries(rows.map(row => [row.id, row]))
  const current = (id) => value(byId[id].current, id)
  const ipca = byId.ipca
  const pib = byId.pib
  const selic = byId.selic
  const hasH = rows.every(r => r.history && r.history.start.d === rows[0].history?.start.d)
  const hasRead = (r) => r.current !== null && r.week !== null
  const release = focus?.release && focus?.link?.startsWith('https://www.bcb.gov.br/publicacoes/focus/')
  return (
    <section className="chart focus-exec" aria-labelledby={title}>
      <details className="focus-exec-callout lampada-quadro" open={expanded} onToggle={event => { if (event.target === event.currentTarget) setExpanded(event.currentTarget.open) }}>
        <summary><h3 id={title}><IconeLampada /> Focus · leitura executiva</h3></summary>
        <header className="focus-exec-head">
          <div>
            <div className="muted">
              {release ? <a href={focus.link} target="_blank" rel="noopener noreferrer">Divulgado em {date(focus.release)}</a> : focus?.date ? `Coleta até ${date(focus.date)}` : 'Boletim indisponível'}
              {backup && ' · Último dado disponível'}
            </div>
          </div>
          {years.length > 1 && <div className="seg focus-exec-years" role="group" aria-label="Ano de referência do resumo Focus">
            {years.map(y => <button key={y} type="button" aria-pressed={y === year} onClick={() => setSelected(y)}>{y}</button>)}
          </div>}
        </header>
        {year && !yearAvailable && <p className="focus-exec-summary" role="status">O boletim atual não traz projeções para {year}. Escolha outro ano para consultar os dados disponíveis.</p>}
        {yearAvailable && <>
          <p className="focus-exec-summary">
            <strong>Semana · {year}.</strong>{' '}
            {hasRead(ipca) && hasRead(pib) && hasRead(selic)
              ? `A projeção de inflação ${move(ipca.week, current('ipca'))}, a de crescimento ${move(pib.week, current('pib'))} e a Selic ${move(selic.week, current('selic'))}.`
              : 'As medianas disponíveis estão abaixo. A comparação semanal aparece quando os dados do boletim e do histórico coincidem.'}
          </p>
          <ul className="focus-exec-metrics" aria-label={`Projeções para ${year}`}>
            {['ipca', 'pib', 'selic', 'usd'].map(id => {
              const r = byId[id]
              return <li key={id}>
                <span className="muted">{NAMES[id]}</span>
                <strong>{value(r.current, id)}</strong>
                <span className="focus-exec-delta">Semana: <b data-sign={sign(r.week)}>{change(r.week, id)}</b></span>
                <span className="focus-exec-delta">52 semanas: <b data-sign={sign(r.history?.delta)}>{change(r.history?.delta ?? null, id)}</b></span>
              </li>
            })}
          </ul>
          <h4 id={historyTitle}>O que mudou em 52 semanas</h4>
          {hasH ? <>
            <p className="focus-exec-history">
              De {date(ipca.history.start.d)} a {date(ipca.history.end.d)}, a projeção de IPCA para {year} passou de {value(ipca.history.start.v, 'ipca')} para {current('ipca')}, a de Selic de {value(selic.history.start.v, 'selic')} para {current('selic')} e a de PIB de {value(pib.history.start.v, 'pib')} para {current('pib')}. O dólar foi de {value(byId.usd.history.start.v, 'usd')} para {current('usd')} e variou entre {value(byId.usd.history.min, 'usd')} e {value(byId.usd.history.max, 'usd')}.
            </p>
            <span className="muted">52 observações semanais. O ano projetado é o mesmo em toda a comparação.</span>
          </> : <p className="focus-exec-history muted">A leitura de cerca de 12 meses aparece quando as quatro séries têm 52 semanas alinhadas ao boletim. — indica comparação indisponível.</p>}
        </>}
        {focus?.date === nota.referencia && <p className="focus-exec-insight"><strong>Leitura cruzada:</strong> {nota.titulo}.</p>}
      {focus?.date && <details className="focus-exec-editorial" key={focus.date}>
          <summary>Leitura cruzada · {nota.data}</summary>
          <h4>{nota.titulo}</h4>
          <p className="muted">Análise datada: Focus de 30/11/2026, com informações disponíveis em {nota.data}.</p>
          <div className="focus-exec-cross">
            {nota.pontos.map(p => <div key={p.titulo}>
              <h5>{p.titulo}</h5>
              <p>{p.fato}</p>
              <p><strong>Leitura:</strong> {p.leitura}</p>
              <p className="muted focus-exec-links">{p.fontes.map(([nome, url]) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{nome}</a>)}</p>
            </div>)}
          </div>
          <p><strong>Na mesa:</strong> {nota.aplicacao}</p>
          <p><strong>O que observar:</strong> {nota.observar}</p>
        </details>}
        <p className="focus-exec-source muted">Expectativas de mercado, não previsões do Banco Central nem dados realizados. Dólar: média de dezembro.</p>
      </details>
    </section>
  )
}
