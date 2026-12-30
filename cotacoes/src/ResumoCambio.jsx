import { accumulatedReturnsForDay, cnhPtaxCross, compatiblePtax, destaquesMes, marketDate, ptaxLabel } from './marketReturns.js'
import { offHoursReference as offHours, quoteAgeLabel, quoteAgeState, quoteTimestampShort } from './quoteFreshness.js'
import { dataTimestamp } from './dataTimestamp.js'
import { useMemo, useRef } from 'react'
import { CURRENCIES, seriesName } from './useQuotes.js'
import { fromInput, useCentralDaily, useIntraday } from './useHistory.js'
import Flag from './Flag.jsx'
import { VolDaLinha } from './VolDoDia.jsx'
import { volDoDia } from './volDoDia.js'
import { cdsView } from './cds.js'
import { brl, pct, toneOf } from './resumoFormat.jsx'

const DESTAQUE = {
  maior: { icone: '🔥', texto: 'Maior alta no mês entre as moedas da tabela' },
  menor: { icone: '🛡️', texto: 'Menor alta no mês entre as moedas da tabela' },
}
function VariationColumns({ period, absolute, day, month }) {
  return <>
    {!period && absolute}
    {(period ? [period] : ['day', 'month']).map(item => {
      const { value, tone, title } = item === 'day' ? day : month
      return <td key={period ? 'variation' : item} className={value == null ? 'muted' : 'pct ' + tone} title={title}>
        {value == null
          ? <span aria-label={item === 'day' ? 'Variação percentual do dia indisponível' : 'Acumulado do mês indisponível'}>—</span>
          : period ? <span className="market-variation-value">{value}</span> : value}
      </td>
    })}
    {period && absolute}
  </>
}

function QuoteRow({ code, quote, ptax, returns, selected, onOpen, color, destaque, variationPeriod, compact, historico }) {
  const linha = useRef(null)
  const vol = compact ? volDoDia(quote, historico?.series?.[code]) : null
  const cur = CURRENCIES.find(c => c.code === code)
  const hasDay = !!quote && !quote.fallback && Number.isFinite(quote.pct)
  const delta = hasDay && Number.isFinite(quote.delta) ? quote.delta : null
  const open = () => onOpen(code)
  const series = quote?.source || code
  const stamp = compact ? quoteTimestampShort(quote) : null
  const age = quoteAgeLabel(quote)
  const neutral = age.tone === 'neutral' || (quote?.stale && offHours(quote))
  // is-empty: sem cotação é ausência, não alerta; fica cinza só no escuro (Paleta.css), o claro não muda.
  const stateClass = 'market-state' + (neutral ? ' is-neutral' : '') + (quote ? '' : ' is-empty')
  const detailId = 'market-quote-detail-' + code
  return <tbody ref={linha} className={'market-record' + (selected ? ' is-selected' : '')} style={{ '--series': color }}>
    <tr className="market-values" onClick={open}>
      <th scope="row"><button type="button" className="market-open" aria-pressed={selected} aria-describedby={compact ? detailId : undefined} onClick={e => { e.stopPropagation(); open() }} aria-label={cur.name + ': abrir gráfico' + (quote?.stale ? '. Última cotação válida de ' + dataTimestamp(quote.timestamp) : '')}>
        {compact ? <>
          <b><Flag code={series} width={20} height={14} /> {series}/BRL</b>
          <span id={detailId} className="market-quote-detail">
            {stamp && <small className={age.tone === 'neutral' ? stateClass : undefined}><time dateTime={quote.fallback ? new Date(quote.timestamp).toISOString().slice(0, 10) : new Date(quote.timestamp).toISOString()} title={quote.fallback ? 'A fonte informa apenas a data' : 'Horário de Brasília'}>{stamp}</time></small>}
            {age.state && age.tone !== 'neutral' && <small className={stateClass} title={quote?.stale ? quote.error : undefined}>{quote?.stale ? 'Última válida' : age.state}{quote?.fallback && series !== code ? ' · ' + series + '/BRL' : ''}</small>}
          </span>
        </> : <>
        <b><Flag code={series} width={20} height={14} /> {series}/BRL <span aria-hidden="true">›</span>{destaque && <span className="market-destaque" role="img" aria-label={DESTAQUE[destaque].texto} title={DESTAQUE[destaque].texto}> {DESTAQUE[destaque].icone}</span>}</b><small>{seriesName(cur, series)}</small>
        {quoteAgeState(quote) && <small className={stateClass} title={quote?.stale ? quote.error : undefined}>{quote?.stale ? 'Última válida · ' + dataTimestamp(quote.timestamp) : quoteAgeLabel(quote).text}</small>}
        </>}
      </button>{vol && <VolDaLinha code={code} vol={vol} quote={quote} linha={linha} />}</th>
      <td className="market-price">{quote ? brl(quote.bid, code === 'JPY' ? 5 : 4).replace('R$ ', '') : <span className="muted">—</span>}</td>
      <VariationColumns period={variationPeriod}
        absolute={<td className={delta == null ? 'muted' : 'pct ' + toneOf(delta)}>{delta == null ? <span aria-label={quote?.cross ? 'Variação absoluta indisponível para o cruzamento' : 'Variação absoluta indisponível'} title={quote?.cross ? 'A fonte não fornece variação absoluta deste cruzamento' : 'Variação absoluta não fornecida'}>—</span> : (delta > 0 ? '+' : delta < 0 ? '−' : '') + Math.abs(delta).toLocaleString('pt-BR', { minimumFractionDigits: code === 'JPY' ? 5 : 4, maximumFractionDigits: code === 'JPY' ? 5 : 4 })}</td>}
        day={{ value: hasDay ? pct(quote.pct) : null, tone: toneOf(quote?.pct) }}
        month={{ value: returns?.month ? pct(returns.month.value) : null, tone: toneOf(returns?.month?.value) }}
      />
      <td className={returns?.year ? 'pct ' + toneOf(returns.year.value) : 'muted'}>{returns?.year ? pct(returns.year.value) : <span aria-label="Acumulado do ano indisponível">—</span>}</td>
      <td className="market-ptax" title={ptax?.cross ? 'Referência cruzada, não oficial: PTAX do dólar ÷ USD/CNH no horário do boletim' : undefined}>{ptax ? <>{brl(ptax.sell, code === 'JPY' ? 5 : 4).replace('R$ ', '')}<small className="ptax-kind">{ptaxLabel(ptax)}</small></> : <span aria-label="PTAX compatível indisponível">sem PTAX</span>}</td>
    </tr>
  </tbody>
}

// Acumulados do mês e do ano e PTAX compatível de cada moeda: a mesma conta para o quadro do Mercado e para a aba Apresentar.
export function useCambio(quotes, ptax) {
  const daily = useCentralDaily()
  const today = marketDate(Date.now())
  const history = daily.data
  const historicalReturns = useMemo(() => Object.fromEntries(
    CURRENCIES.map(({ code }) => [code, accumulatedReturnsForDay(history, code, today)])
  ), [history, today])
  const returns = Object.fromEntries(CURRENCIES.map(({ code }) => {
    const source = quotes?.[code]?.source
    return [code, source && source !== code ? { month: null, year: null } : historicalReturns[code]]
  }))
  const ptaxes = Object.fromEntries(CURRENCIES.map(c => [c.code, compatiblePtax(c.code, quotes?.[c.code], ptax?.[c.code])]))
  // Yuan: sem PTAX oficial; referência cruzada com o intraday do dia do boletim do dólar.
  const ptaxDay = fromInput(ptaxes.USD?.date ?? today)
  const usdTicks = useIntraday('USD', ptaxDay, !ptaxes.USD), cnhTicks = useIntraday('CNH', ptaxDay, !ptaxes.USD)
  if (ptaxes.USD && quotes?.CNH && !quotes.CNH.fallback && usdTicks.status === 'ok' && cnhTicks.status === 'ok') ptaxes.CNH = cnhPtaxCross(ptaxes.USD, usdTicks.data.points, cnhTicks.data.points)
  return { daily, returns, ptaxes }
}

// CDS Brasil 5 anos (risco-país) logo abaixo do yuan, na mesma tabela (pedido de Fernando, 27/11/2026).
// `cdsView` devolve null para dado ausente, velho ou fora da faixa, e aí a linha não aparece. Desde 28/11/2026: tocar na linha
// abre o gráfico de 12 meses, como nas moedas; desde 28/11/2026 (tarde) é o mesmo quadro do dólar, com período e escala; mês e ano acumulados em %; sem a fonte na linha (ela fica no "?" do Mercado hoje).
function CdsRow({ data, onOpen, variationPeriod }) {
  const v = cdsView(data)
  if (!v) return null
  const sobre = v.refDate ? ` do fechamento de ${v.refDate} para o de ${v.close}` : ''
  const abrir = () => onOpen('CDS')
  return <tbody className="market-record market-cds">
    <tr className="market-values" onClick={abrir}>
      <th scope="row"><button type="button" className="market-open" aria-haspopup="dialog" aria-label="CDS Brasil 5 anos: abrir gráfico" onClick={(e) => { e.stopPropagation(); abrir() }}>
        <b><Flag code="BRL" width={20} height={14} /> CDS 5 anos <span aria-hidden="true">›</span></b><small>Risco-país · pontos-base</small><small className="market-state is-neutral">Fechamento de {v.close}{Date.now() - Date.parse(v.close.split('/').reverse().join('-') + 'T12:00:00Z') > 4 * 864e5 ? ' · dado antigo' : ''}</small>
      </button></th>
      <td className="market-price" aria-label={`CDS de 5 anos do Brasil: ${v.value} pontos-base, fechamento de ${v.close}`}>{v.value}<small className="market-unit"> pb</small></td>
      <VariationColumns period={variationPeriod}
        absolute={<td className={v.change ? 'pct ' + v.tone : 'muted'} title={v.change ? `Variação em pontos-base${sobre}` : 'Variação do dia indisponível: falta o fechamento do dia anterior'}>{v.change ? <>{v.change}<small className="market-unit"> pb</small></> : '—'}</td>}
        day={{ value: v.pct, tone: v.tone, title: v.pct ? `Variação percentual${sobre}` : undefined }}
        month={{ value: v.month, tone: v.monthTone }}
      />
      <td className={v.year ? 'pct ' + v.yearTone : 'muted'}>{v.year ?? <span aria-label="Acumulado do ano indisponível">—</span>}</td>
      <td className="market-ptax"><span aria-label="CDS não tem PTAX">sem PTAX</span></td>
    </tr>
  </tbody>
}

// `historico` (com `compact`): passar o mouse na linha mostra a vol do dia da moeda, como no cartão do dólar.
// Tabela de câmbio em reais. `onOpen` (opcional) abre o gráfico da moeda ao tocar na linha.
export function CambioTabela({ quotes, returns, ptaxes, selection = [], onOpen = () => {}, colors, cds, variationPeriod, compact = false, historico }) {
  const destaques = destaquesMes(returns)
  const absolute = <th scope="col" aria-label="Variação absoluta do dia na unidade da linha">Δ dia <small>(unidade da linha)</small></th>
  return (<>
    <table className={variationPeriod ? 'market-table market-table-period' : 'market-table'} aria-busy={!quotes}>
            <caption className="market-caption">Câmbio em reais · últimas referências disponíveis</caption>
            <thead><tr><th scope="col">Par</th><th scope="col">Cotação <small>(R$; CDS em pb)</small></th>
              {variationPeriod
                ? <><th scope="col" aria-label={variationPeriod === 'day' ? 'Variação percentual do dia' : 'Variação percentual acumulada no mês'}>Variação <small>(%)</small></th>{absolute}</>
                : <>{absolute}<th scope="col" aria-label="Variação percentual do dia">Δ dia %</th><th scope="col" aria-label="Acumulado no mês em percentual">Mês %</th></>}
              <th scope="col" aria-label="Acumulado no ano em percentual">Ano %</th><th scope="col" aria-label="PTAX de venda em reais por unidade">PTAX <small>venda</small></th>
            </tr></thead>
            {CURRENCIES.map(c => <QuoteRow key={c.code} code={c.code} quote={quotes?.[c.code]} returns={returns[c.code]} selected={selection.includes(c.code)} ptax={ptaxes[c.code]} onOpen={onOpen} color={colors?.[c.code]} destaque={destaques.maior === c.code ? 'maior' : destaques.menor === c.code ? 'menor' : undefined} variationPeriod={variationPeriod} compact={compact} historico={historico} />)}
            {cds !== undefined && <CdsRow data={cds} onOpen={onOpen} variationPeriod={variationPeriod} />}
          </table>
          <p className="market-legend muted">PTAX: referência oficial do Banco Central (abertura, intermediário ou fechamento do boletim). Referência cruzada: calculada, não oficial. CDS em pontos-base (pb; 100 pb = 1% ao ano), sem PTAX. Selo “dado antigo” indica a idade da última referência.</p>
  </>)
}
