import { busDaysIn } from './holidays.js'

export function periodosCdiCpr(emissao, prazo, vencimentoEfetivo) {
  const horizonte = Math.ceil(Number(prazo) / 12)
  if (!Number.isInteger(horizonte) || horizonte < 1 || !vencimentoEfetivo || vencimentoEfetivo <= emissao) return []
  const ano0 = Number(emissao.slice(0, 4))
  const mesDia = emissao.slice(5)
  const rows = []
  let de = emissao
  for (let ano = 1; ano <= horizonte && de < vencimentoEfetivo; ano++) {
    const y = ano0 + ano
    const bissexto = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
    const aniversario = `${y}-${mesDia === '02-29' && !bissexto ? '02-28' : mesDia}`
    const ate = ano === horizonte || aniversario > vencimentoEfetivo ? vencimentoEfetivo : aniversario
    rows.push({ id: `${de}/${ate}`, ano, de, ate, parcial: ate < aniversario })
    de = ate
  }
  return rows
}

export function trechosCdiCpr({ de, ate, periodos, calendarios, diasInformados, taxaDoPeriodo, indice }) {
  const sobreposicoes = periodos.filter(p => p.ate > de && p.de < ate)
  if (!sobreposicoes.length || sobreposicoes[0].de > de || sobreposicoes.at(-1).ate < ate) {
    throw new Error('A projeção anual não cobre todo o intervalo da parcela ' + indice + '.')
  }
  const calculados = sobreposicoes.map(p => ({
    diAnual: taxaDoPeriodo(p),
    diasUteis: busDaysIn(p.de > de ? p.de : de, p.ate < ate ? p.ate : ate, calendarios),
  }))
  const total = calculados.reduce((soma, t) => soma + t.diasUteis, 0)
  const informado = String(diasInformados ?? '').trim()
  if (informado && calculados.length > 1 && Number(informado) !== total) {
    throw new Error(`Parcela ${indice}: o intervalo cruza anos da operação. Os dias úteis informados (${informado}) devem coincidir com o calendário da praça (${total}). Corrija o valor ou deixe em branco para usar o calendário.`)
  }
  if (informado && calculados.length === 1) calculados[0].diasUteis = Number(informado)
  return { cdiTrechos: calculados, diasUteis: informado || String(total) }
}
