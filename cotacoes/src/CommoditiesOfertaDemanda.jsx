import Estado from './Estado.jsx'
import { contextDate } from './marketContext.js'

const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export default function CommoditiesOfertaDemanda({ data, failed }) {
  return <section aria-labelledby="commodities-balancas-heading">
    <h3 id="commodities-balancas-heading">Estimativas de oferta e demanda de grãos</h3>
    <p>Estimativas mensais de safra, não cotações. O quadro é atualizado editorialmente. Confira o recorte e a data de cada boletim.</p>
    {failed && <Estado tipo={data ? 'aviso' : 'erro'}>{data ? 'Última edição preservada. A atualização não foi confirmada.' : 'Não foi possível carregar os boletins.'}</Estado>}
    {!data && !failed && <Estado>Carregando boletins oficiais…</Estado>}
    {data?.map(report => <details key={report.id}>
      <summary>{report.name} · {report.scope} · {contextDate(report.publishedAt)} · {report.rows[0].commodity}: {numero.format(report.rows[0].value)} milhões t ({report.rows[0].measure.toLowerCase()})</summary>
      <p>Safra {report.cropYear} · projeções em milhões de toneladas.</p>
      <dl>{report.rows.map(row => <div key={`${row.commodity}-${row.measure}`}>
        <dt>{row.commodity} · {row.measure}</dt><dd>{numero.format(row.value)}</dd>
      </div>)}</dl>
      <p>{report.note} <a href={report.sourceUrl} target="_blank" rel="noopener noreferrer">Ver boletim oficial de {report.name}</a></p>
    </details>)}
    <details>
      <summary>Como comparar com a cotação de Chicago</summary>
      <p>Um futuro da CBOT é cotado em centavos de dólar por bushel, para um mês de vencimento. Não equivale à média mensal da soja FOB Golfo dos EUA em US$/t, nem à estimativa em R$/saca ou ao preço físico de uma praça brasileira. Compare somente referências com praça, unidade, data e, em futuros, contrato identificados. O quadro acima não mostra cotação de Chicago. Consulte os acervos na Base de dados.</p>
    </details>
  </section>
}
