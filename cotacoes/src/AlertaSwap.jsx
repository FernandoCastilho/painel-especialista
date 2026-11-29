import { useEffect, useState } from 'react'
import { DATA_BASE } from './useQuotes.js'
import { DATA_POLL_MS, startVisiblePolling } from './visiblePolling.js'

const fases = { anuncio: 'Anúncio', abertura: 'Abertura', resultado: 'Resultado', atualizacao: 'Atualização' }
const finalidades = { extraordinaria: 'Operação extraordinária / oferta nova', mista: 'Rolagem e oferta nova', rolagem: 'Rolagem programada', 'nao-informada': 'Finalidade não detalhada' }
const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
const limite = 72 * 3600000
const janela = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo', weekday: 'short', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
})
function emHorarioDeColeta(agora) {
  const partes = Object.fromEntries(janela.formatToParts(agora).map(({ type, value }) => [type, value]))
  const minuto = Number(partes.hour) * 60 + Number(partes.minute)
  return !['Sat', 'Sun'].includes(partes.weekday) && minuto >= 480 && minuto <= 1245
}

const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', timeStyle: 'short' })
function propostas(e) {
  if (!['anuncio', 'abertura'].includes(e.fase)) return null
  const { inicio, fim } = e.janelaPropostas ?? {}
  const a = Date.parse(inicio)
  const b = Date.parse(fim)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null
  return <small>Propostas: <time dateTime={inicio}>{fmt.format(a)}</time> a <time dateTime={fim}>{hora.format(b)}</time> (Brasília)</small>
}

export default function AlertaSwap() {
  const [snapshot, setSnapshot] = useState(null)
  const [falhou, setFalhou] = useState(false)
  useEffect(() => {
    if (!DATA_BASE) return
    const fonte = DATA_BASE.replace(/\/data$/, '/swap-data').replace(/\/$/, '') + '/swap-bcb.json'
    const ctl = new AbortController()
    const stop = startVisiblePolling(async () => {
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

  const agora = Date.now()
  const eventos = snapshot?.eventos.filter(e => {
    if (!e || !/^\d+$/.test(e.id) || !Object.hasOwn(fases, e.fase) || !Object.hasOwn(finalidades, e.finalidade)) return false
    const idade = agora - Date.parse(e.publicadoEm)
    return typeof e.titulo === 'string' && idade >= 0 && idade < limite
  }) ?? []
  const destaque = eventos.find(e => ['extraordinaria', 'mista'].includes(e.finalidade))
  if (!snapshot && !falhou) return null
  const vencido = snapshot && agora - Date.parse(snapshot.generatedAt) >= 75 * 60000
  const falha = falhou || vencido
  const emHorario = emHorarioDeColeta(agora)
  return (
    <section className={`swap-aviso${destaque ? ' swap-aviso--extra' : ''}`} aria-label="Atuação cambial do Banco Central">
      <div role="status"><strong>BCB · Leilões de swap cambial</strong>{' '}
        {destaque ? <span>{finalidades[destaque.finalidade]} · {fases[destaque.fase]}</span> :
          <span>{eventos.length ? `${eventos.length} ${eventos.length === 1 ? 'comunicado recente' : 'comunicados recentes'}` : falha ? 'Sem confirmação recente' : 'Nenhum comunicado recente encontrado'}</span>}
      </div>
      {falha && <small>{falhou ? 'Consulta indisponível.' : emHorario ? 'Consulta desatualizada.' : 'Fora do horário programado de coleta.'}{snapshot && ` Última coleta: ${fmt.format(new Date(snapshot.generatedAt))} (Brasília).`}</small>}
      {snapshot?.janelaNaoConciliadaEm && <small>O feed oficial tem cobertura limitada. Pode haver comunicados não capturados entre consultas. Consulte a Busca de normas do Banco Central.</small>}
      {eventos.length > 0 && (
      <details open={destaque ? true : undefined}>
        <summary>Ver avisos oficiais</summary>
        <ul>{eventos.map(e => (
          <li key={e.id}>
            <strong>{fases[e.fase]}</strong> · {finalidades[e.finalidade]} · Publicado em <time dateTime={e.publicadoEm}>{fmt.format(new Date(e.publicadoEm))} (Brasília)</time><br />
            <a href={`https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Comunicado&numero=${e.id}`}>{e.titulo}</a>
            {propostas(e)}
          </li>
        ))}</ul>
      </details>
      )}
    </section>
  )
}
