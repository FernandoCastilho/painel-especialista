import Help from './Help.jsx'
import './Lampada.css'

// Lâmpada: marca a leitura executiva no aplicativo todo (pedido de Fernando, 24/12/2026).
// O "?" explica o que é o dado; a lâmpada diz o que os números mostram.

export function IconeLampada({ size = 20 }) {
  return (
    <svg className="lampada-icone" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path className="lampada-bulbo" d="M9 17.5c0-2-3-3.6-3-7.5a6 6 0 0 1 12 0c0 3.9-3 5.5-3 7.5z" /><path d="M9.5 20.5h5" />
    </svg>
  )
}

// Botão de lâmpada com a leitura dentro: abre por toque, clique, mouse ou teclado; Esc fecha.
// `pontos`: frases ou { rotulo, texto }. `nota`: fonte, data e limite da leitura.
// Só texto corrido: o balão não é lugar para campos nem botões.
export default function Lampada({ titulo, periodo, pontos = [], nota, align = 'left' }) {
  const itens = pontos.filter(Boolean)
  if (!itens.length) return null
  return (
    <Help label={`Leitura executiva: ${titulo}`} align={align} wide fixed className="lampada" icone={<IconeLampada />}>
      <span className="lampada-texto">
        <b className="ex-t">{titulo}</b>
        {periodo && <span className="ex lampada-apoio">{periodo}</span>}
        {itens.map((p, i) => typeof p === 'string' ? <span className="ex" key={i}>{p}</span> : <span className="ex" key={i}><b>{p.rotulo}:</b> {p.texto}</span>)}
        {nota && <span className="ex lampada-apoio lampada-nota">{nota}</span>}
      </span>
    </Help>
  )
}

// Quadro de leitura longa, com links ou filtros: começa fechado (escolha de Fernando, 24/12/2026) e abre no lugar,
// sob o título com a lâmpada. Na impressão sai aberto.
export function LampadaQuadro({ titulo, nivel: Titulo = 'h3', id, aberto = false, children }) {
  return (
    <details className="lampada-quadro" open={aberto || undefined}>
      <summary><IconeLampada /><Titulo id={id}>{titulo}</Titulo></summary>
      {children}
    </details>
  )
}
