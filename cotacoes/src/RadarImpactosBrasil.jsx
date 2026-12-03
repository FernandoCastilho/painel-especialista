import { useDataFile } from './useDataFile.js'
import { radarView, RADAR_SOURCES } from './radarImpactos.js'
import './RadarImpactosBrasil.css'

const dateOnly = date => date.split('-').reverse().join('/')

export default function RadarImpactosBrasil() {
  const file = useDataFile('radar-impactos-brasil.json')
  const { items, status } = radarView(file.data)
  const summarized = items.filter(item => item.editorial)
  const hasError = file.status === 'error' || file.stale || status === 'erro'
  return <section className="radar-impactos" aria-labelledby="radar-impactos-title">
    <h2 id="radar-impactos-title">Radar | Possíveis impactos no Brasil</h2>
    {hasError ? <p role="status">Não foi possível atualizar o Radar. {summarized.length > 0 ? 'Veja abaixo o último resumo disponível.' : 'Nenhum resumo disponível.'}</p>
      : file.status === 'loading' ? <p role="status">Carregando Radar.</p>
      : items.length === 0 ? <p role="status">Nenhuma notícia verificada nos últimos 35 dias.</p> : null}
    {summarized.length > 0 && <ul>{summarized.map(({ id, date, url, editorial }) => <li key={id}>
      <h3>{editorial.title}</h3>
      <p>{editorial.summary}</p>
      <p><strong>Possível impacto no Brasil:</strong> {editorial.impact}</p>
      <p><small><time dateTime={date}>{dateOnly(date)}</time> · <a href={url}>Relatório oficial USDA</a></small></p>
    </li>)}</ul>}
    {!hasError && items.some(item => !item.editorial) && <p><small>Há uma edição sem resumo verificado. <a href={RADAR_SOURCES.usda}>Consultar o arquivo do USDA</a>.</small></p>}
  </section>
}
