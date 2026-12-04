import { busDaysIn, nextBusinessDay } from './holidays.js'
import { trechosCdiCpr } from './cprCdiAnual.js'

function ehData(data) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data ?? '')) return false
  const d = new Date(data + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === data
}

const br = data => data.split('-').reverse().join('/')

// Reconstrói só os intervalos que mudaram. Os dias contratuais manuais
// permanecem na simulação se seus limites não foram alterados.
export function ajustarVencimentosCpr({ entradaBase, ajustes, calendarios, periodos, taxasCdi }) {
  const originais = entradaBase.parcelas
  const porLinha = new Map(ajustes.map(a => [a.indice, a]))
  let datas = originais.map(p => p.data), avisos = []
  for (const a of ajustes) {
    if (!Number.isInteger(a.indice) || a.indice < 0 || a.indice >= datas.length || !ehData(a.data)) {
      throw new Error('Informe uma data e uma parcela válidas.')
    }
    const efetiva = nextBusinessDay(a.data, calendarios)
    if (efetiva > originais.at(-1).data) throw new Error('O ajuste ultrapassa o vencimento final da cotação.')
    if (efetiva !== a.data) avisos.push(`${br(a.data)} não é dia útil. Vencimento ajustado para ${br(efetiva)}.`)
    datas[a.indice] = efetiva
  }
  let mudouDu = false
  const parcelas = originais.map((p, i) => {
    const antes = i ? datas[i-1] : entradaBase.emissao
    if (datas[i] <= antes) throw new Error('As datas das parcelas devem permanecer em ordem crescente e não podem coincidir.')
    const anteriorOriginal = i ? originais[i-1].data : entradaBase.emissao
    if (datas[i] === p.data && antes === anteriorOriginal) return p
    const novo = { ...p, data: datas[i] }
    if (entradaBase.modalidade === 'pre') return novo
    mudouDu = true
    if (entradaBase.modalidade === 'di-periodo') {
      return { ...novo, ...trechosCdiCpr({
        de: antes, ate: novo.data, periodos, calendarios, diasInformados: '',
        taxaDoPeriodo: periodo => taxasCdi[periodo.ano], indice: i+1,
      }) }
    }
    return { ...novo, diasUteis: String(busDaysIn(antes, novo.data, calendarios)) }
  })
  if (mudouDu) avisos.push('Dias úteis dos intervalos alterados foram recalculados pelo calendário da praça.')
  return {
    entrada: { ...entradaBase, parcelas, ajustesFlex: [...porLinha.values()].map(({ indice, pagamento, juros }) => ({ indice, pagamento, juros })) },
    avisos,
  }
}
