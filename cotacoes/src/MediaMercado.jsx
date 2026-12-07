import { MARKET_GROUPS, MARKET_INDICATORS, MARKET_SOURCE_PAGE, fmtMonths, fmtPoints, fmtPp, marketStat, monthName } from './mediaMercado.js'
import { pct } from './taxasJuros.js'
import { monthlyRate } from './emprestimo.js'

// Cenários › Juros bancários › Média do mercado: taxa média de todos os bancos por linha de crédito (Banco Central, SGS).
// Taxa, spread e inadimplência maiores pesam contra quem toma crédito: alta em vermelho, queda em verde. Prazo vai sem cor.
const Delta = ({ value, months }) => months ? <span>{fmtMonths(value, true)}</span>
  : <span className={value > 0 ? 'jb-up' : value < 0 ? 'jb-down' : undefined}>{fmtPp(value)}</span>

export default function MediaMercado({ market, segId, label }) {
  const series = market?.series || {}
  const groups = MARKET_GROUPS[segId] || []
  const ind = MARKET_INDICATORS[segId]
  const [, totalCode, termCode] = groups[0]?.[1][0] || []
  const total = marketStat(series[totalCode]), term = marketStat(series[termCode])
  const spread = marketStat(series[ind?.spread]), npl = marketStat(series[ind?.npl])
  if (!total.period) return <p role="status">A média do mercado ainda não está disponível. Use o botão de atualizar para tentar de novo.</p>
  const cards = [
    ['Taxa média', `${pct(total.value)} a.a.`, total.year, 'todas as linhas'],
    ['Spread', fmtPoints(spread.value), spread.year, 'taxa menos o custo de captação'],
    ['Inadimplência', pct(npl.value), npl.year, 'carteira com atraso acima de 90 dias'],
    ['Prazo médio', fmtMonths(term.value), term.year, 'das novas operações', true],
  ]
  return <>
    <p className="jb-sub">Taxa média de todos os bancos por linha de crédito · Banco Central · {monthName(total.period)}</p>
    {market.stale && <p role="alert" className="jb-alert">Parte da última consulta ao Banco Central falhou. As linhas sem atualização mostram o último mês disponível.</p>}
    <dl className="jb-summary jb-summary-4">
      {cards.map(([title, value, year, note, months]) => <div key={title}><dt>{title}</dt><dd><strong>{value}</strong>
        <small>{note} · <Delta value={year} months={months} /> em 12 meses</small></dd></div>)}
    </dl>
    <div className="jb-scroll" role="region" aria-label={`Taxa média do mercado por linha de crédito · ${label}`} tabIndex={0}>
      <table className="jb-table jb-market"><caption>{label} · {monthName(total.period)} · taxa média das novas operações, por linha</caption>
        <thead><tr><th scope="col">Linha de crédito</th><th scope="col">% a.a.</th><th scope="col">% a.m.</th><th scope="col">Em 12 meses</th><th scope="col">Prazo médio</th></tr></thead>
        {groups.map(([group, rows]) => <tbody key={group}>
          <tr className="jb-group"><th scope="colgroup" colSpan={5}>{group}</th></tr>
          {rows.map(([name, rate, termOf]) => {
            const r = marketStat(series[rate]), t = marketStat(series[termOf])
            const old = r.period && r.period !== total.period
            return <tr key={rate}>
              <th scope="row">{name}{old && <small> · dado de {monthName(r.period)}</small>}</th>
              <td>{pct(r.value)}</td><td>{Number.isFinite(r.value) ? pct(monthlyRate(r.value, 'aa') * 100) : '—'}</td><td><Delta value={r.year} /></td><td>{termOf ? fmtMonths(t.value) : '—'}</td>
            </tr>
          })}
        </tbody>)}
      </table></div>
    <details className="jb-method"><summary>Como ler a média do mercado</summary>
      <ul>
        <li>É a taxa média das operações novas do mês em todo o sistema financeiro, ponderada pelo valor contratado. Inclui juros e encargos; não é a taxa de um banco nem a de um cliente específico.</li>
        <li>A taxa ao mês é o equivalente da taxa anual por juros compostos.</li>
        <li>"Em 12 meses" compara com o mesmo mês do ano anterior, em pontos percentuais. Alta da taxa em vermelho, queda em verde. Prazo médio em meses, quando o Banco Central divulga.</li>
        <li>Recursos livres: o banco define a taxa. Direcionados: linhas com regra própria, como BNDES, crédito rural e imobiliário. Na ACC, a taxa é em moeda estrangeira e não inclui a variação do câmbio.</li>
        <li>Spread: diferença entre a taxa cobrada e o custo de captação do banco. Inadimplência: parte da carteira com atraso acima de 90 dias.</li>
        <li>O Banco Central divulga no fim do mês seguinte. Para comparar bancos, use a aba Por banco.</li>
      </ul>
      <p><a href={MARKET_SOURCE_PAGE} target="_blank" rel="noreferrer">Estatísticas monetárias e de crédito · Banco Central</a></p>
    </details>
  </>
}
