import { MODA } from './sectorStyleGuides.js'

export default function ModaSetorial({ navigate }) {
  return <article className="central-detail" aria-labelledby="moda-setorial-heading">
    <header><p className="central-kicker">GUIA SETORIAL</p><h3 id="moda-setorial-heading">Moda</h3><p className="central-note">Marcas, confecção, atacado e varejo</p></header>
    <p><strong>{MODA.headline}</strong></p>
    {MODA.sections.map(section => <section key={section.title}><h4>{section.title}</h4>{section.paragraphs.map(text => <p key={text}>{text}</p>)}</section>)}
    <h4>Fontes e limites</h4>
    <ul>{MODA.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a> · {source.note}</li>)}</ul>
    <p className="central-note">Roteiro de visita e análise. Não é recomendação automática de crédito.</p>
    <button type="button" className="central-action" onClick={() => navigate('topico/textil/2')}>Ver o estudo de Malharia</button>
  </article>
}
