// Insight do Aprender: um trecho aleatório de um conceito (a frase, a analogia ou um "cuidado"), sorteado a cada entrada no app
// e a cada atualização manual das cotações. Não repete o último mostrado na sessão.
import { APRENDER_RESUMOS } from './aprenderResumos.generated.js'

const opcoes = APRENDER_RESUMOS.flatMap((c) => [
  { id: c.id, nome: c.nome, tipo: 'O que é', texto: c.frase },
  { id: c.id, nome: c.nome, tipo: 'Para lembrar', texto: c.analogia },
  ...c.lacunas.map((l) => ({ id: c.id, nome: c.nome, tipo: 'Cuidado', texto: l })),
]).filter((o) => o.texto && o.texto.length <= 280)

export function sortearInsight(rand = Math.random, evitar = '') {
  const pool = opcoes.filter((o) => chaveInsight(o) !== evitar)
  return pool[Math.floor(rand() * pool.length) % pool.length]
}
export const chaveInsight = (i) => (i ? `${i.id}|${i.texto}` : '')

export const CONCEITO_DIA_KEY = 'aprender-conceito-dia'
export function selecionarConceitoDoDia(conceitos, now = new Date()) {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const [ano, mes, data] = dia.split('-').map(Number)
  const indice = Math.floor(Date.UTC(ano, mes - 1, data) / 86400000)
  return { dia, conceito: conceitos[indice % conceitos.length] }
}

export const conceitoBreveDoDia = now => selecionarConceitoDoDia(APRENDER_RESUMOS, now)

export function conceitoVisto(dia) {
  try { return globalThis.localStorage?.getItem(CONCEITO_DIA_KEY) === dia } catch { return false }
}
export function marcarConceito(dia) {
  try { globalThis.localStorage?.setItem(CONCEITO_DIA_KEY, dia) } catch { /* sessão apenas */ }
}
