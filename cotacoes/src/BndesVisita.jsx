import { useEffect, useRef } from 'react'
import './BndesVisita.css'

const dmy = iso => iso.split('-').reverse().join('/')

// Faixa de memória do BNDES (27/12/2026): de que dia é a simulação, o que mudou na data, onde ela
// está salva e como apagar. Mesmos textos do Capital de Giro.
export default function BndesVisita({ lembrado, mudou, passou, onde, nova, onUsarHoje, onNovaVisita }) {
  const dialogo = useRef(null), botao = useRef(null)
  // A tela recomeça do zero na nova visita: o foco volta para onde a pessoa estava.
  useEffect(() => { if (nova) botao.current?.focus({ preventScroll: true }) }, [nova])
  const texto = nova ? 'Nova visita iniciada.' : [lembrado && `Simulação de ${dmy(lembrado)}.`, mudou ? 'Liberação atualizada para hoje.' : passou ? 'A data da liberação já passou.' : ''].filter(Boolean).join(' ')
  return <div className="bndes-visita">
    <p role="status">{texto}</p>
    {passou && <button type="button" className="bndes-visita-hoje" title="Trocar a data da liberação para hoje"
      onClick={() => { onUsarHoje(); botao.current?.focus({ preventScroll: true }) }}>Usar hoje</button>}
    {onde !== null && (!texto || !onde || onde === 'aba') && <span className={onde ? undefined : 'bndes-visita-alerta'}>{onde === 'aparelho' ? 'Salvo neste aparelho.' : onde ? 'Salvo até fechar a aba.' : 'Só na memória. Não recarregue.'}</span>}
    <button type="button" ref={botao} className="bndes-visita-nova" onClick={() => dialogo.current?.showModal()}>Nova visita</button>
    <dialog ref={dialogo} className="fi-help-dialog bndes-visita-dialogo" aria-labelledby="bndes-visita-titulo" aria-describedby="bndes-visita-texto">
      <h3 id="bndes-visita-titulo">Iniciar nova visita?</h3>
      <p id="bndes-visita-texto">As simulações de todas as linhas do BNDES serão apagadas, inclusive a cópia salva neste aparelho. Não dá para desfazer. A tela volta aos valores iniciais.</p>
      <div>
        <button type="button" onClick={() => dialogo.current?.close()}>Cancelar</button>
        <button type="button" className="bndes-visita-confirma" onClick={() => { dialogo.current?.close(); onNovaVisita?.() }}>Iniciar nova visita</button>
      </div>
    </dialog>
  </div>
}
