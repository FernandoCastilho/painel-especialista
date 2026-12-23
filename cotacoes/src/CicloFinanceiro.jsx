import { useState } from 'react'
import '../giro/dist/ciclo.css'

// Ciclo financeiro como função própria (fora do Capital de Giro):
// gráfico de barras proporcionais aos dias, edição com dois cliques.
// Padrão da foto: estoque 35 + recebimento 90 = operacional 125;
// fornecedores 60; descasamento 65 dias.
const PADRAO = { estoque: 35, recebimento: 90, fornecedores: 60 }
const ROTULOS = { estoque: 'Estoque', recebimento: 'Recebimento', fornecedores: 'Fornecedores' }

function lerDias() {
  const dias = { ...PADRAO }
  try {
    for (const chave of Object.keys(PADRAO)) {
      const salvo = Number(localStorage.getItem(`ciclo-${chave}`))
      if (Number.isFinite(salvo) && salvo > 0) dias[chave] = salvo
    }
  } catch { /* sem armazenamento: usa o padrão */ }
  return dias
}

export default function CicloFinanceiro() {
  const [dias, setDias] = useState(lerDias)
  const [editando, setEditando] = useState(null)
  const [rascunho, setRascunho] = useState('')
  const operacional = dias.estoque + dias.recebimento
  const descasamento = operacional - dias.fornecedores
  const total = Math.max(operacional, dias.fornecedores, 1)
  const pct = (valor) => `${(Math.abs(valor) / total) * 100}%`

  const confirmar = () => {
    const valor = Math.round(Number(rascunho))
    if (editando && Number.isFinite(valor) && valor > 0 && valor <= 3650) {
      setDias((atual) => ({ ...atual, [editando]: valor }))
      try { localStorage.setItem(`ciclo-${editando}`, String(valor)) } catch { /* ignora */ }
    }
    setEditando(null)
  }

  const item = (chave) => (
    <div
      key={chave}
      className="cicloItem"
      data-ciclo={chave}
      style={{ flexBasis: pct(dias[chave]) }}
      tabIndex={0}
      title="Dois cliques para editar os dias"
      onDoubleClick={() => { setEditando(chave); setRascunho(String(dias[chave])) }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'F2') { setEditando(chave); setRascunho(String(dias[chave])) } }}
    >
      {editando === chave ? (
        <input
          autoFocus
          type="number"
          min="1"
          max="3650"
          value={rascunho}
          aria-label={`${ROTULOS[chave]} em dias`}
          onChange={(e) => setRascunho(e.target.value)}
          onBlur={confirmar}
          onKeyDown={(e) => { if (e.key === 'Enter') confirmar(); if (e.key === 'Escape') setEditando(null) }}
        />
      ) : `${ROTULOS[chave]} ${dias[chave]}d`}
    </div>
  )

  return (
    <section id="cicloFinanceiro" aria-label="Ciclo financeiro" style={{ maxWidth: 980, margin: '0 auto', background: 'var(--surface, #fff)', color: 'var(--ink, #141005)', borderRadius: 16 }}>
      <div className="cicloBody">
        <h3>Ciclo financeiro (dias)</h3>
        <div className="cicloLinha">
          <div className="cicloNome">Ciclo operacional<small>{operacional}d</small></div>
          <div className="cicloBarra">{item('estoque')}{item('recebimento')}</div>
        </div>
        <div className="cicloLinha">
          <div className="cicloNome">Pagamento<small>{dias.fornecedores}d</small></div>
          <div className="cicloBarra">
            {item('fornecedores')}
            <div className={`cicloItem${descasamento < 0 ? ' folga' : ''}`} data-ciclo="descasamento" style={{ flexBasis: pct(descasamento) }}>
              {descasamento >= 0 ? `Descasamento ≈ ${descasamento}d` : `Folga ≈ ${Math.abs(descasamento)}d`}
            </div>
          </div>
        </div>
        <p className="cicloDica">Dois cliques dentro do item editam os dias. O descasamento é o tempo que a empresa financia a operação depois de pagar os fornecedores.</p>
      </div>
    </section>
  )
}
