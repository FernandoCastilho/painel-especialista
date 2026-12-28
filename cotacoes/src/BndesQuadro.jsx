// Quadro do BNDES no visual do Capital de Giro (27/12/2026): título com ícone, abre e fecha, e o resumo do que
// está valendo ao lado do título enquanto está fechado. No slide não fecha: a apresentação esconde o que é recolhível.
// Ícones de Dados, Encargos, Resultado, Comparação e Parcelas: os mesmos do Capital de Giro (28/12/2026).
const ICONES = {
  dados: <><path d="M4 7h9m5 0h2M4 17h3m5 0h8" /><circle cx="15.5" cy="7" r="2.5" /><circle cx="9.5" cy="17" r="2.5" /></>,
  encargos: <path d="M5 3h14v18l-2.5-2-2.25 2L12 19l-2.25 2-2.25-2L5 21zM9 8h6m-6 5h6" />,
  resultado: <path d="M4 20h16M7 16v-4m5 4V5m5 11V9" />,
  comparacao: <path d="M3 5h6v14H3zm12 0h6v14h-6zM12 3v18" />,
  fluxo: <path d="M4 4v16h16M8 16v-5m4 5V7m4 9v-3" />,
  parcelas: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M3 14h18M9 9v11" /></>,
  regras: <path d="M5 4h9l5 5v11H5zM14 4v5h5M8 13h8m-8 4h5" />,
}

export default function BndesQuadro({ id, icone, titulo, resumo, erro = false, aberto = false, slide = false, className = '', children }) {
  const cabeca = <><svg className="bq-icone" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[icone]}</svg><h3 id={`${id}-h`}>{titulo}</h3></>
  const corpo = <div className="bq-corpo">{children}</div>
  if (slide) return <section id={id} className={`bq-quadro ${className}`} aria-labelledby={`${id}-h`}><div className="bq-cabeca">{cabeca}</div>{corpo}</section>
  return <details id={id} className={`bq-quadro ${className}`} data-painel={titulo} open={aberto}>
    <summary className="bq-cabeca">{cabeca}{resumo && <span className={`bq-resumo${erro ? ' is-erro' : ''}`}>{resumo}</span>}<span className="bq-dobra" aria-hidden="true" /></summary>
    {corpo}
  </details>
}
