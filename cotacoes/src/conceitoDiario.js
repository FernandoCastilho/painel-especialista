import { CONCEITOS } from './educacao.js'

// Rotação diária de conceitos do Aprender (a faixa "Conceito do dia" do Resumo saiu em 14/12/2026;
// a rotação continua para o conteúdo do Aprender).
export function selecionarConceitoDoDia(conceitos, now = new Date()) {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const [ano, mes, data] = dia.split('-').map(Number)
  const indice = Math.floor(Date.UTC(ano, mes - 1, data) / 86400000)
  return { dia, conceito: conceitos[indice % conceitos.length] }
}
export const conceitoDoDia = now => selecionarConceitoDoDia(CONCEITOS, now)
