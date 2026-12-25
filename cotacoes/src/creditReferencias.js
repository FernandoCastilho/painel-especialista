// Apoio da Necessidade do Cliente: referências que o Painel já coleta e as ressalvas de cada linha. Nenhuma conta mora aqui.
import { faixaTfb } from './finameMateriais.js'
import { keyOf, pointsOf } from './bndes.js'

const inteiro = t => (/^\d+$/.test(String(t ?? '').trim()) ? Number(t) : null)
const pt = (v, casas) => v.toFixed(casas).replace('.', ',')

// Ressalvas que mudam a leitura do número (carência, câmbio constante, imposto): vão junto dele na tela, na proposta e no e-mail.
export function ressalvas({ op, estado, r }) {
  return [...(estado === 'ok' ? [r.graceNote, ...(r.notes ?? [])] : []), ...op.avisosPerfil].filter(Boolean)
}

// Oferecidas só em campo ainda não tocado: TFB do prazo e câmbio de compra na tela.
export function referencias({ prazo: digitado }, { bndes, quotes } = {}) {
  const prazo = inteiro(digitado), out = {}
  if (prazo) {
    const ponto = pointsOf(bndes, keyOf(faixaTfb(prazo), 90)).at(-1)
    if (Number.isFinite(ponto?.[1])) out.bCost = { valor: pt(ponto[1], 2), fonte: `BNDES, ${ponto[0].slice(0, 10).split('-').reverse().join('/')}` }
  }
  out.cambio = Object.fromEntries(['USD', 'EUR'].filter(m => quotes?.[m]?.bid > 0 && quotes[m].timestamp > 0).map(m => [m, {
    valor: pt(quotes[m].bid, 4), fonte: `Painel, ${new Date(quotes[m].timestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}`,
  }]))
  return out
}
export function referenciaDoCampo(refs, campoId, valores) {
  if (campoId === 'bCost') return refs.bCost ?? null
  if (campoId === 'xFx') return refs.cambio[valores.xCurrency] ?? null
  if (campoId === 'fFx') return refs.cambio[valores.fCurrency] ?? null
  return null
}
