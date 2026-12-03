import { useEffect, useState } from 'react'
import { DATA_BASE } from './useQuotes.js'
import { DATA_POLL_MS, startVisiblePolling } from './visiblePolling.js'

import { leiloesDoMes } from './swapMes.js'

const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
const comunicado = id => `https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Comunicado&numero=${id}`

// O X fecha o aviso só até recarregar a página, como o Conceito do dia (pedido de Fernando, 29/11/2026).
export default function AlertaSwap({ onClose }) {
  const [snapshot, setSnapshot] = useState(null)
  const [falhou, setFalhou] = useState(false)
  const [agora, setAgora] = useState(Date.now)
  useEffect(() => {
    if (!DATA_BASE) return
    const fonte = DATA_BASE.replace(/\/data$/, '/swap-data').replace(/\/$/, '') + '/swap-bcb.json'
    const ctl = new AbortController()
    const stop = startVisiblePolling(async () => {
      setAgora(Date.now())
      try {
        const r = await fetch(fonte, { cache: 'no-cache', signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(15000)]) })
        if (!r.ok) throw new Error('Não foi possível carregar os avisos')
        const data = await r.json()
        if (data?.schemaVersion !== 1 || !Array.isArray(data.eventos) || !Number.isFinite(Date.parse(data.generatedAt))) throw new Error('Formato inválido')
        if (!ctl.signal.aborted) {
          setSnapshot(anterior => Date.parse(anterior?.generatedAt) > Date.parse(data.generatedAt) ? anterior : data)
          setFalhou(false)
        }
      } catch {
        if (!ctl.signal.aborted) setFalhou(true)
      }
    }, DATA_POLL_MS)
    return () => { ctl.abort(); stop() }
  }, [])

  const eventos = leiloesDoMes(snapshot?.leiloesRealizadosMes, agora)
  if (!eventos.length) return null
  const desatualizado = agora - Date.parse(snapshot.generatedAt) >= 75 * 60000
  return (
    <section className={`swap-aviso${onClose ? ' swap-aviso--fechavel' : ''}`} aria-label="Atuação cambial do Banco Central">
      {onClose && <button type="button" className="swap-aviso-fechar" aria-label="Fechar aviso de leilões de swap" onClick={onClose}><span aria-hidden="true">×</span></button>}
      <div role="status"><strong>BCB · Leilões de swap cambial</strong>{' '}
        <span>{eventos.length === 1 ? '1 leilão confirmado neste mês' : `${eventos.length} leilões confirmados neste mês`}</span>
      </div>
      {(falhou || desatualizado) && <small>{falhou ? 'Consulta indisponível.' : 'Consulta desatualizada.'} Última coleta: {fmt.format(new Date(snapshot.generatedAt))} (Brasília).</small>}
      {snapshot.janelaNaoConciliadaEm && <small>O feed oficial tem cobertura limitada. Pode haver comunicados não capturados entre consultas.</small>}
      <details>
        <summary>Ver resultados oficiais</summary>
        <ul>{eventos.map(e => (
          <li key={e.leilao}>
            <strong>Leilão {e.leilao}</strong> · Realizado em <time dateTime={e.dataLeilao}>{e.dataLeilao.split('-').reverse().join('/')}</time> (Brasília) ·{' '}
            <a href={comunicado(e.comunicadoAbertura)}>Abertura</a>{' · '}
            <a href={comunicado(e.comunicadoResultado)}>Resultado</a>
          </li>
        ))}</ul>
      </details>
      <details className="swap-aviso-porque">
        <summary>Por que isso mexe no mercado?</summary>
        <p>No leilão de swap cambial, o Banco Central vende proteção contra a alta do dólar. Na prática, é como vender dólar no mercado futuro, sem gastar as reservas. Mais proteção à venda costuma aliviar a procura por dólar e segurar a cotação, com reflexo nos juros futuros e na Bolsa. A rolagem programada só renova contratos que vencem e costuma mexer menos; oferta nova ou extra é o que mais pesa.</p>
        <ul>
          <li><strong>07/06/2018:</strong> o BC anunciou US$ 20 bilhões extras em swaps. No dia seguinte, o dólar caiu 5,59%, de R$ 3,926 para R$ 3,706 (Agência Brasil).</li>
          <li><strong>22/08/2013:</strong> o BC lançou leilões diários de US$ 500 milhões em swaps. O dólar, que tinha passado de R$ 2,45 na véspera, fechou a R$ 2,432, queda de 0,78% (Jornal do Brasil).</li>
        </ul>
        <small>Efeito passado não garante o mesmo efeito agora. Material informativo, não é recomendação.</small>
      </details>
    </section>
  )
}
