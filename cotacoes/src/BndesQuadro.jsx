// Quadro do BNDES no visual do Capital de Giro (27/12/2026): título com número, abre e fecha, e o resumo do que
// está valendo na própria linha enquanto está fechado. No slide não fecha: a apresentação esconde o que é recolhível.
export default function BndesQuadro({ id, numero, titulo, resumo, erro = false, aberto = false, slide = false, className = '', children }) {
  const cabeca = <>{numero && <span className="bq-num" aria-hidden="true">{numero}</span>}<h3 id={`${id}-h`}>{titulo}</h3></>
  const corpo = <div className="bq-corpo">{children}</div>
  if (slide) return <section id={id} className={`bq-quadro ${className}`} aria-labelledby={`${id}-h`}><div className="bq-cabeca">{cabeca}</div>{corpo}</section>
  return <details id={id} className={`bq-quadro ${className}`} data-painel={titulo} open={aberto}>
    <summary className="bq-cabeca">{cabeca}{resumo && <span className={`bq-resumo${erro ? ' is-erro' : ''}`}>{resumo}</span>}<span className="bq-dobra" aria-hidden="true" /></summary>
    {corpo}
  </details>
}
