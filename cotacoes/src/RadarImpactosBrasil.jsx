import { useDataFile } from './useDataFile.js'
import { radarView, RADAR_SOURCES } from './radarImpactos.js'
import './RadarImpactosBrasil.css'

const confirmFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const dateOnly = date => date.split('-').reverse().join('/')

export default function RadarImpactosBrasil() {
  const file = useDataFile('radar-impactos-brasil.json')
  const { items, confirmedAt, status } = radarView(file.data)
  const hasError = file.status === 'error' || file.stale || status === 'erro'
  return <section className="radar-impactos" aria-labelledby="radar-impactos-title">
    <h2 id="radar-impactos-title">Radar | Possíveis impactos no Brasil</h2>
    {hasError ? <p role="status">Não foi possível atualizar o USDA. {items.length > 0 ? 'Mostrando a última publicação confirmada.' : 'Nenhum registro válido para exibir.'}</p>
      : file.status === 'loading' ? <p role="status">Carregando radar.</p>
      : items.length === 0 ? <p role="status">Nenhuma publicação confirmada nos últimos 35 dias.</p> : null}
    {items.length > 0 && <ul>{items.map(item => <li key={item.id}>
      <p><strong>O que aconteceu:</strong> o USDA publicou uma edição do WASDE, seu relatório de estimativas agrícolas.</p>
      <p><strong>O que acompanhar:</strong> revisões de oferta e demanda de milho e soja, que podem mudar as referências de preço para o Brasil. O relatório, sozinho, não explica variações do mercado.</p>
      <p><time dateTime={item.date}>{dateOnly(item.date)}</time> (data da publicação) · <a href={item.url}>Relatório oficial USDA</a></p>
    </li>)}</ul>}
    {confirmedAt && <p><small>Última confirmação no USDA: <time dateTime={confirmedAt}>{confirmFmt.format(new Date(confirmedAt))}</time> (Brasília).</small></p>}
    <p><small>Consulte <a href={RADAR_SOURCES.usda}>Arquivo USDA</a> · <a href={RADAR_SOURCES.portwatch}>PortWatch (FMI)</a>. PortWatch: consulta direta à fonte, sem coleta automática.</small></p>
  </section>
}
