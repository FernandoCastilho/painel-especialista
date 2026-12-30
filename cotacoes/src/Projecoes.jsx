import './Projecoes.css'
import RefreshButton from './RefreshButton.jsx'
import { onRefresh } from './refreshBus.js'
import { Aviso } from './Avisos.jsx'
import { useEffect, useState } from 'react'
import { FOCUS_MARK, INDICATORS, INSTITUTIONS, compareToFocus, idadeProjecao, scenarioValue } from './scenarios.js'
import FocusHistorico from './FocusHistorico.jsx'
import ChartFullscreen from './ChartFullscreen.jsx'
import FocusExecutivo from './FocusExecutivo.jsx'
import { AtaCopomLinha } from './AtaCopom.jsx'
import Flag from './Flag.jsx'

// Marca de cada linha: bandeira do Brasil no Focus (boletim do Banco Central) e o logotipo oficial de cada banco,
// das cópias locais em public/bank-logos (origem no README da pasta). Banco é só a logo, sem nome escrito (pedido de 22/12/2026); o nome fica só para leitor de tela.
const LOGOS = { 'Instituição A': 'itau', Bradesco: 'bradesco', Santander: 'santander', BB: 'bb', BTG: 'btg' }
const Marca = ({ name }) => name === 'FOCUS'
  ? <Flag code="BRL" width={34} height={24} className="sc-logo sc-flag" />
  : LOGOS[name] ? <img className="sc-logo" src={`bank-logos/${LOGOS[name]}.png`} alt="" width={34} height={34} loading="lazy" decoding="async" /> : null

const date = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') ? value.split('-').reverse().join('/') : 'data não informada'
const YEARS = ['2026', '2027']
// Coluna final da tabela: dd/mm/aaaa; no celular o ano some por estilo para as quatro projeções caberem sem deslizar.
const Dia = ({ iso }) => <time dateTime={iso}>{date(iso).slice(0, 5)}<span className="sc-wide">{date(iso).slice(5)}</span></time>
// Unidade no cabeçalho da coluna: só a primeira parte; no celular "% no ano" encolhe para "% ano" (a palavra "no" some por estilo).
const unidadeCurta = (unit) => { const [a, b] = unit.split(' · ')[0].split(' no '); return b ? <>{a}<span className="sc-wide"> no</span> {b}</> : a }
const format = (value) => value === null ? '—' : value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// `semHistorico` (aba Apresentar): só a tabela; o histórico do Focus vira um slide próprio.
export default function Projecoes({ macro, searchTarget, semHistorico = false }) {
  const [year, setYear] = useState('2026')
  useEffect(()=>{const target=searchTarget?.context?.year;if(YEARS.includes(target))setYear(target)},[searchTarget])
  const [banks, setBanks] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    const load = (force = false) => fetch(`./cenarios.json?t=${force ? Date.now() : Math.floor(Date.now() / 600000)}`, { signal: ctrl.signal, ...(force ? { cache: 'no-store' } : {}) })
      .then((response) => { if (!response.ok) throw new Error('Dados indisponíveis'); return response.json() })
      .then((data) => { setBanks(data); setFailed(false) })
      .catch((error) => { if (error.name !== 'AbortError') setFailed(true); if (force) throw error })
    load().catch(() => {})
    const off = onRefresh((files) => files.includes('cenarios.json') ? load(true) : undefined)
    return () => { off(); ctrl.abort() }
  }, [])
  const focus = macro?.data?.focus
  const bancoPorNome = Object.fromEntries((banks?.institutions ?? []).map((bank) => [bank.name, bank]))
  // Referência do Focus: data de publicação do boletim (lida na página do Banco Central). Sem ela, vale a data da coleta ("até").
  const publicado = Boolean(focus?.link && idadeProjecao(focus?.release))
  const dataFocus = publicado ? focus.release : idadeProjecao(focus?.date) && focus.date // sem data válida, a linha do Focus mostra —

  return (
    <section className="scenarios" aria-labelledby="scenarios-heading">
      <div className="history-head">
        <h2 id="scenarios-heading">Cenário econômico</h2>
        <RefreshButton files={['cenarios.json', 'macro.json', 'focus-history.json']} label="Cenário econômico" />

      </div>
      {!semHistorico && <FocusExecutivo focus={focus} backup={macro?.data?.stale?.focus} />}
      {!semHistorico && <AtaCopomLinha />}
      <article className="chart">
        <div className="seg scenario-year" role="group" aria-label="Ano das projeções">
          {YEARS.map((y) => <button key={y} type="button" aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
        </div>
        <div className="scroll scenario-scroll" tabIndex={0} role="region" aria-label="Comparação das projeções por instituição">
          <table className="focus-table scenario-table" data-year={year}>
            <caption>Projeções por instituição, comparadas com o Focus da mesma coluna: <b className="fm up">▲</b> acima · <b className="fm down">▼</b> abaixo · <b className="fm same">=</b> igual (2 casas) · — sem projeção.</caption>
            <thead>
              <tr><th scope="col" rowSpan={2}>Instituição</th>{YEARS.map((y) => <th scope="colgroup" colSpan={INDICATORS.length} key={y} data-y={y} className="sc-year">{y}</th>)}<th scope="col" rowSpan={2} className="sc-data" title="Data da projeção em cada fonte"><span className="sc-wide">Atualização</span><span className="sc-estreito">Data</span></th></tr>
              <tr>{YEARS.map((y) => INDICATORS.map((indicator, i) => <th scope="col" key={`${y}-${indicator.id}`} data-y={y} className={i === 0 ? 'sc-first' : undefined} title={indicator.unit}>{indicator.label}<small>{unidadeCurta(indicator.unit)}</small></th>))}</tr>
            </thead>
            <tbody>{INSTITUTIONS.map((name) => {
              const ref = name === 'FOCUS'
              const dia = ref ? dataFocus : idadeProjecao(bancoPorNome[name]?.date) && bancoPorNome[name].date
              const fonte = !ref && !semHistorico && bancoPorNome[name]?.url?.startsWith('https://') ? bancoPorNome[name].url : null
              return <tr key={name} className={ref ? 'sc-ref' : undefined}>
                <th scope="row"><span className="sc-inst">{fonte ? <a className="sc-logo-link" href={fonte} target="_blank" rel="noopener noreferrer" title="Abrir a fonte"><Marca name={name} /><svg className="sc-logo-seta" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 8.5l5-5M4.5 3.5h4v4" /></svg><span className="sc-sr">{name}: abrir a fonte das projeções em nova aba</span></a> : <><Marca name={name} />{ref ? 'Focus' : <span className="sc-sr">{name}</span>}</>}</span></th>
                {YEARS.map((y) => INDICATORS.map((indicator, i) => {
                  const value = scenarioValue(name, indicator, y, focus, banks)
                  const cmp = ref ? null : compareToFocus(value, scenarioValue('FOCUS', indicator, y, focus, banks))
                  const mark = cmp && FOCUS_MARK[cmp]
                  return <td key={`${y}-${indicator.id}`} data-y={y} className={[i === 0 && 'sc-first', value === null && 'sc-nil'].filter(Boolean).join(' ') || undefined}>{format(value)}{mark && <span className={`fm ${cmp}`} role="img" aria-label={mark.text} title={mark.text}>{mark.symbol}</span>}</td>
                }))}
                <td className="sc-data">{ref && dataFocus && !publicado && 'até '}{dia ? <Dia iso={dia} /> : '—'}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
        <Aviso title="Cenário econômico · método">
        <p className="status">USD: Focus = média de dezembro; <span className="sc-inst"><Marca name="Instituição A" /><span className="sc-sr">Instituição A</span></span> = dezembro; demais bancos = fim do período. Selic: <span className="sc-inst"><Marca name="Instituição A" /><span className="sc-sr">Instituição A</span></span> = dezembro; demais fontes = fim do ano. As medidas não são idênticas. — = projeção não verificada ou indisponível, nunca zero.</p>
        <div className="scenario-sources">
          <p>Focus: {!focus ? 'indisponível' : publicado ? <><a href={focus.link} target="_blank" rel="noopener noreferrer">boletim publicado em {date(focus.release)}</a> · coleta até {date(focus.date)}</> : `coleta até ${date(focus.date)}`}{macro?.data?.stale?.focus ? ' · dado de reserva' : ''}.</p>
          {INSTITUTIONS.slice(1).map((name) => {
            const bank = bancoPorNome[name]
            return <p key={name}><span className="sc-inst"><Marca name={name} /><span className="sc-sr">{name}</span></span>: {bank?.date ? date(bank.date) : bank?.checkedAt ? 'data-base não informada' : 'fonte pendente'}{bank?.checkedAt && ` · conferido em ${date(bank.checkedAt)}`}{bank?.note ? ` · ${bank.note}` : ''}{bank?.url?.startsWith('https://') && <> · <a href={bank.url} target="_blank" rel="noopener noreferrer">Fonte dos números</a></>}{bank?.portalUrl?.startsWith('https://') && <> · <a href={bank.portalUrl} target="_blank" rel="noopener noreferrer">Portal</a></>}.</p>
          })}
          <p>Projeções dos bancos são conferidas nas fontes oficiais de cada banco a cada 30 dias; datas e metodologias podem diferir.{banks?.reviewedAt ? ` Conferidas em ${date(banks.reviewedAt)}` : ''}{banks?.nextReviewAt ? `; próxima revisão até ${date(banks.nextReviewAt)}.` : '.'} Sujeitas a revisão, não constituem recomendação.</p>
        </div>
        </Aviso>
          {failed && <p role="status">Não foi possível carregar as projeções dos bancos.</p>}
      </article>
      {!semHistorico && <article className="chart focus-hist-card"><ChartFullscreen><FocusHistorico /></ChartFullscreen></article>}
    </section>
  )
}
