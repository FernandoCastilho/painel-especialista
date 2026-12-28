import { useEffect, useRef, useState } from 'react'

const ICONES = {
  email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  whatsapp: <><path d="M3.5 20.5 4.8 16.4A8.5 8.5 0 1 1 8 19.3Z" /><path d="M9 8.6c0 3.3 3 6.4 6.4 6.4l1.1-1.4-2-1-1 .9a5 5 0 0 1-2.9-2.9l.9-1-1-2Z" /></>,
}

// Ícone do cabeçalho que abre os dois envios de um canal (28/12/2026). A lista fica aberta depois do clique, para o visto de
// "copiado" e o aviso de erro aparecerem; fecha com Escape, clique fora ou no próprio ícone.
export default function BndesEnvios({ canal, nome, disabled = false, children }) {
  const [aberto, setAberto] = useState(false)
  const raiz = useRef(null), botao = useRef(null)
  const visivel = aberto && !disabled
  useEffect(() => {
    if (!visivel) return undefined
    const fora = event => { if (!(event.target instanceof Node && raiz.current?.contains(event.target))) setAberto(false) }
    const tecla = event => { if (event.key === 'Escape') { setAberto(false); botao.current?.focus() } }
    document.addEventListener('pointerdown', fora)
    document.addEventListener('focusin', fora)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('focusin', fora); document.removeEventListener('keydown', tecla) }
  }, [visivel])
  return <div className="bw-envio" ref={raiz}>
    <button type="button" ref={botao} className="bw-envio-botao" aria-expanded={visivel} aria-controls={`bw-envio-${canal}`} aria-label={`Enviar por ${nome}`} title={disabled ? 'Preencha os dados para enviar' : `Enviar por ${nome}`} disabled={disabled} onClick={() => setAberto(!visivel)}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[canal]}</svg>
    </button>
    <div id={`bw-envio-${canal}`} className="bw-envio-lista" role="group" aria-label={`Enviar por ${nome}`} hidden={!visivel}>{children}</div>
  </div>
}
