import { isFxConverterPage } from './fxEditorialNews.js'
import { marketDate } from './marketReturns.js'

// t vem do pubDate editorial no feed, não de generatedAt ou do horário da cotação.
export function temHorarioDaNoticia(item, dia) {
  return Boolean(item?.title && !isFxConverterPage(item.title) && /^https?:\/\//.test(item.link ?? '') &&
    item.source && !item.semHora && Number.isFinite(item.t) && item.t > 0 &&
    item.t % 3600000 !== 0 && marketDate(item.t) === dia)
}

export function bandeirasPublicadas(points, listas, dia) {
  if (!points?.length || !dia) return []
  const [inicio, fim] = [points[0].t, points.at(-1).t]
  const vistos = new Set()
  const porBloco = new Map()
  for (const n of listas.flat()) {
    if (!temHorarioDaNoticia(n, dia) || n.t < inicio || n.t > fim || vistos.has(n.link)) continue
    vistos.add(n.link)
    const bloco = Math.floor(n.t / (15 * 60000))
    const grupo = porBloco.get(bloco) ?? []
    grupo.push(n)
    porBloco.set(bloco, grupo)
  }
  return [...porBloco.values()].map(itens => {
    itens.sort((a,b) => a.t - b.t)
    const t = itens[0].t
    const perto = points.reduce((a,b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)
    return { t, bid: perto.bid, dia, tom: 'news', itens }
  }).sort((a,b) => a.t - b.t)
}

export function janelaNoticiasPublicadas(arquivo, de, ate) {
  const dias = [...new Set(Object.keys(arquivo?.moedas?.USD?.dias ?? {}).concat(Object.keys(arquivo?.moedas?.MERCADO?.dias ?? {})))].sort()
  return dias.filter(dia => dia >= de && dia <= ate && ['USD', 'MERCADO'].some(code =>
    arquivo?.moedas?.[code]?.dias?.[dia]?.itens?.some(item => temHorarioDaNoticia(item, dia))))
}

export function arquivoComHorario(arquivo, dias) {
  const moedas = Object.fromEntries(['USD', 'MERCADO'].map(code => [code, { dias: Object.fromEntries(dias.map(dia => [
    dia, { itens: (arquivo?.moedas?.[code]?.dias?.[dia]?.itens ?? []).filter(item => temHorarioDaNoticia(item, dia)) },
  ])) }]))
  return { moedas }
}
