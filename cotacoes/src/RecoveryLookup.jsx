// Consulta de uma empresa nos tribunais de SP, MG e PR: só abre a página oficial de cada tribunal.
// O Painel não recebe nem guarda o CNPJ; a pessoa digita lá. Endereços conferidos em 29/11/2026.
export const RECOVERY_LOOKUPS = [
  { uf: 'SP', label: 'Tribunal de Justiça de SP', url: 'https://esaj.tjsp.jus.br/cpopg/open.do' },
  { uf: 'MG', label: 'Tribunal de Justiça de MG', url: 'https://pje-consulta-publica.tjmg.jus.br/' },
  { uf: 'PR', label: 'Tribunal de Justiça do PR', url: 'https://www.tjpr.jus.br/consulta-processual' },
]

export default function RecoveryLookup() {
  return <article className="rj-card rj-lookup" aria-labelledby="rj-lookup-title">
    <div className="rj-card-head"><div>
      <h3 id="rj-lookup-title">Consultar uma empresa no tribunal</h3>
      <p>Abre a consulta oficial em outra aba. Lá, pesquise pelo documento da parte e digite o CNPJ. O Painel não guarda nada.</p>
    </div></div>
    <ul className="rj-lookup-links">
      {RECOVERY_LOOKUPS.map(({ uf, label, url }) => <li key={uf}>
        <a href={url} target="_blank" rel="noreferrer">{label}<span aria-hidden="true"> ↗</span><span className="rj-sr-only"> (abre em outra aba)</span></a>
      </li>)}
    </ul>
  </article>
}
