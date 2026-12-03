import { addMonths } from './creditModalities.js'
import { addDays, nextBusinessDay, paymentCalendars } from './holidays.js'
import { lmSchedule } from './linhaMestra.js'
import { pracaCalendars } from './pracaContrato.js'
import { entradaCpr } from './cprNumeros.js'

export const CPR_BASE_PREFIXADA = 360

const dataValida = texto => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(texto ?? ''))) return false
  const data = new Date(texto + 'T00:00:00Z')
  return Number.isFinite(data.valueOf()) && data.toISOString().slice(0, 10) === texto
}

export function cprVencimentos({ emissao, prazo, carencia, primeira, praca }) {
  const agenda = lmSchedule({ term: prazo, grace: carencia, system: 'sac' })
  if (!agenda.ok) return agenda
  if (!dataValida(emissao)) return { ok: false, error: 'Data de emissão inválida.' }
  if (primeira && (!dataValida(primeira) || primeira <= emissao)) {
    return { ok: false, error: 'Informe um primeiro vencimento posterior à emissão.' }
  }
  // Exceção pedida para CPR: sem carência, o primeiro vencimento nominal é D+30.
  const inicioPadrao = agenda.grace ? addMonths(emissao, agenda.dueMonths) : addDays(emissao, 30)
  const calendarios = paymentCalendars(pracaCalendars(praca))
  // Uma data posterior ao vencimento nominal pode cair no mesmo dia útil.
  // Preserve a âncora do padrão nesse caso, sem reancorar datas anteriores já válidas.
  const utilPadrao = nextBusinessDay(inicioPadrao, calendarios)
  const equivaleAoPadrao = primeira === utilPadrao ||
    (primeira > inicioPadrao && nextBusinessDay(primeira, calendarios) === utilPadrao)
  const manual = equivaleAoPadrao ? '' : primeira
  const inicio = manual || inicioPadrao
  if (manual && (manual > inicioPadrao || (agenda.grace && manual <= addMonths(emissao, agenda.grace)))) {
    return { ok: false, error: 'O primeiro vencimento informado não cabe no prazo e na carência. Revise os dados do contrato.' }
  }
  const vencimentos = Array.from({ length: agenda.n }, (_, i) => {
    const nominal = i === 0 ? inicio : addMonths(inicio, i)
    return { nominal, data: nextBusinessDay(nominal, calendarios) }
  })
  return { ok: true, vencimentos }
}

export function cprTaxaAnualDeMensal(valor) {
  const texto = entradaCpr(valor)
  if (!/^\d{1,6}(?:[.,]\d{1,8})?$/.test(texto)) throw new Error('Informe a taxa contratual ao mês, em %.')
  const anual = 100 * Math.expm1(12 * Math.log1p(Number(texto.replace(',', '.')) / 100))
  if (!Number.isFinite(anual) || anual > 100) throw new Error('Taxa contratual fora do intervalo permitido.')
  // O contrato do motor aceita até 8 decimais na taxa %. Não arredondar a taxa antes da conversão.
  return anual.toFixed(8)
}
