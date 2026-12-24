// Leitura do fluxo cambial cruzada com o dólar. Só descreve o que os meses mostram: não prevê e não aponta causa.
const num = (v, d) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
const usBi = (v) => `US$ ${num(v / 1000, 2)} bi`
export const sinal = (v, d) => `${v < 0 ? '−' : '+'}${num(v, d)}`
const reais = (v) => `R$ ${num(v, 4)}`
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const mesCurto = (m) => `${MES[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`
const dia = (d) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(2, 4)}`

// Meses válidos e em sequência, ou null: um arquivo antigo ou incompleto não vira gráfico pela metade.
export function mesesDoHistorico(historico) {
  const meses = historico?.meses
  if (!Array.isArray(meses) || meses.length < 13) return null
  const ok = meses.every((l, i) => /^\d{4}-\d{2}$/.test(l?.m) && [l.total, l.comercial, l.financeiro, l.dolar, l.varDolar].every(Number.isFinite) && l.dolar > 0
    && (!i || Number(l.m.slice(0, 4)) * 12 + Number(l.m.slice(5)) === Number(meses[i - 1].m.slice(0, 4)) * 12 + Number(meses[i - 1].m.slice(5)) + 1))
  return ok ? meses : null
}

// Correlação de Pearson (−1 a 1). Sem variação em um dos lados não há correlação a medir.
export function correlacao(a, b) {
  const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n
  let ab = 0, aa = 0, bb = 0
  a.forEach((v, i) => { ab += (v - ma) * (b[i] - mb); aa += (v - ma) ** 2; bb += (b[i] - mb) ** 2 })
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : null
}
const forca = (r) => Math.abs(r) < 0.3 ? 'fraca' : Math.abs(r) < 0.7 ? 'moderada' : 'forte'

// O último mês do arquivo é parcial e fica fora das contagens e da correlação.
export function medidasFluxo(meses) {
  const fechados = meses.slice(0, -1), dolar = fechados.map((l) => l.varDolar)
  const saida = fechados.filter((l) => l.total < 0), entrada = fechados.filter((l) => l.total > 0)
  const atual = meses.at(-1), noAno = meses.filter((l) => l.m.startsWith(atual.m.slice(0, 4)))
  return {
    n: fechados.length, de: fechados[0].m, ate: fechados.at(-1).m,
    saida: saida.length, saidaComAlta: saida.filter((l) => l.varDolar > 0).length,
    entrada: entrada.length, entradaComQueda: entrada.filter((l) => l.varDolar < 0).length,
    rTotal: correlacao(fechados.map((l) => l.total), dolar),
    rComercial: correlacao(fechados.map((l) => l.comercial), dolar),
    saldoAno: noAno.reduce((s, l) => s + l.total, 0),
    varDolarAno: (noAno.reduce((p, l) => p * (1 + l.varDolar / 100), 1) - 1) * 100,
  }
}

const moveu = (v) => Math.abs(v) < 0.005 ? 'ficou estável' : `${v > 0 ? 'subiu' : 'caiu'} ${num(v, 2)}%`
const saldo = (v) => `${v < 0 ? 'saíram' : 'entraram'} ${usBi(v)} a mais do que ${v < 0 ? 'entraram' : 'saíram'}`

export function leituraFluxo(historico) {
  const meses = mesesDoHistorico(historico)
  if (!meses) return null
  const x = medidasFluxo(meses), atual = meses.at(-1), anterior = meses.at(-2)
  const fraca = x.rTotal === null || Math.abs(x.rTotal) < 0.3
  const ano = atual.m.endsWith('-01') ? '' : ` No ano, ${saldo(x.saldoAno)} e o dólar ${moveu(x.varDolarAno)}.`
  const iguais = meses.slice(0, -1).filter((l) => l.m.slice(5) === atual.m.slice(5))
  const mediaIguais = iguais.reduce((s, l) => s + l.total, 0) / iguais.length
  const pontos = [
    x.rTotal !== null && {
      rotulo: 'Em resumo',
      texto: `o saldo ${fraca ? 'quase não acompanhou' : 'acompanhou em parte'} o dólar em ${x.n} meses fechados. Em ${x.saida} meses de saída, o dólar subiu em ${x.saidaComAlta}; em ${x.entrada} de entrada, caiu em ${x.entradaComQueda}. Correlação ${forca(x.rTotal)}, de ${sinal(x.rTotal, 2)} (vai de −1 a +1).`,
    },
    { rotulo: `${mesCurto(atual.m)}, até ${dia(atual.dolarEm)}`, texto: `${saldo(atual.total)}: comercial ${sinal(atual.comercial / 1000, 2)} bi, financeiro ${sinal(atual.financeiro / 1000, 2)} bi. O dólar ${moveu(atual.varDolar)}, de ${reais(anterior.dolar)} para ${reais(atual.dolar)}.${ano}` },
    iguais.length >= 3 && { rotulo: `O mesmo mês nos ${iguais.length} anos anteriores`, texto: `saída líquida em ${iguais.filter((l) => l.total < 0).length} de ${iguais.length}, com saldo médio de ${mediaIguais < 0 ? '−' : '+'}${usBi(mediaIguais)}.` },
    // Só aparece quando o comercial anda de fato mais perto do dólar do que o saldo total.
    x.rComercial >= 0.3 && x.rComercial > Math.abs(x.rTotal) && {
      rotulo: 'Comercial',
      texto: `andou mais perto do dólar, com correlação ${forca(x.rComercial)}, de ${sinal(x.rComercial, 2)}. Nos meses de alta do dólar, o saldo comercial tendeu a ser maior. Combina com exportador que fecha câmbio na alta, mas os dados não provam o motivo.`,
    },
    x.rTotal !== null && { rotulo: 'Com o cliente', texto: fraca ? 'use o fluxo para explicar o mês, não para prever o dólar.' : 'o fluxo ajuda a explicar o mês, mas não prevê o dólar.' },
  ]
  return {
    periodo: `Meses fechados de ${mesCurto(x.de)} a ${mesCurto(x.ate)}`,
    pontos: pontos.filter(Boolean),
    nota: `Fonte: Banco Central, câmbio contratado e PTAX de venda, até ${dia(historico.ate)}. Andar junto não é causa: juros, risco, commodities e atuação do Banco Central também mexem no dólar.`,
  }
}
