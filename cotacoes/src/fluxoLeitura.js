// Leitura do fluxo cambial cruzada com o dólar. Só descreve o que os meses mostram: não prevê e não aponta causa.
const num = (v, d) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
// Valor que arredonda para zero sai sem sinal.
const prefixo = (v, texto) => /[1-9]/.test(texto) ? v < 0 ? '−' : '+' : ''
export const sinal = (v, d) => { const t = num(v, d); return prefixo(v, t) + t }
// Espaço que não quebra: o símbolo, o número e a unidade ficam na mesma linha.
export const reais = (v) => `R$\u00a0${num(v, 4)}`
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MES_INTEIRO = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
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

const comSinal = (v) => { const t = num(v / 1000, 2); return `${prefixo(v, t)}US$\u00a0${t}\u00a0bi` }

export function leituraFluxo(historico) {
  const meses = mesesDoHistorico(historico)
  if (!meses) return null
  const x = medidasFluxo(meses), atual = meses.at(-1)
  const fraca = forca(x.rTotal) === 'fraca'
  const vezes = [
    x.saida && `com saída, o dólar subiu em ${x.saidaComAlta} de ${x.saida}`,
    x.entrada && `com entrada, ${x.saida ? '' : 'o dólar '}caiu em ${x.entradaComQueda} de ${x.entrada}`,
  ].filter(Boolean).join('; ')
  const iguais = meses.slice(0, -1).filter((l) => l.m.slice(5) === atual.m.slice(5))
  const pontos = [
    x.rTotal !== null && {
      rotulo: 'Em resumo',
      texto: `${fraca ? `fluxo e dólar quase não andaram juntos em ${x.n} meses fechados` : `em ${x.n} meses fechados, saldo maior tendeu a vir com dólar em ${x.rTotal > 0 ? 'alta' : 'queda'}`}. ${vezes ? `${vezes[0].toUpperCase()}${vezes.slice(1)}. ` : ''}Correlação ${forca(x.rTotal)}: ${sinal(x.rTotal, 2)} (escala de −1 a +1).`,
    },
    {
      rotulo: `${mesCurto(atual.m)}, até ${dia(historico.ate)}`,
      texto: `saldo de ${comSinal(atual.total)} e dólar ${sinal(atual.varDolar, 2)}% no mês, a ${reais(atual.dolar)}.${atual.m.endsWith('-01') ? '' : ` No ano, ${comSinal(x.saldoAno)} e dólar ${sinal(x.varDolarAno, 2)}%.`}`,
    },
    iguais.length >= 3 && {
      rotulo: `${MES_INTEIRO[Number(atual.m.slice(5)) - 1]} nos ${iguais.length} anos anteriores`,
      texto: `saída em ${iguais.filter((l) => l.total < 0).length} de ${iguais.length}, média de ${comSinal(iguais.reduce((s, l) => s + l.total, 0) / iguais.length)} no mês inteiro. Este ainda é parcial.`,
    },
    // Só aparece quando o comercial anda de fato mais perto do dólar do que o saldo total.
    x.rComercial >= 0.3 && x.rComercial > Math.abs(x.rTotal) && {
      rotulo: 'Comercial',
      texto: `correlação ${forca(x.rComercial)} com o dólar (${sinal(x.rComercial, 2)}): o saldo tendeu a ser maior nos meses de alta. Pode ser exportador fechando câmbio na alta, mas os dados não provam o motivo.`,
    },
    x.rTotal !== null && { rotulo: 'Com o cliente', texto: 'trate o fluxo como retrato do mês, não previsão do dólar.' },
  ]
  return {
    periodo: `Meses fechados de ${mesCurto(x.de)} a ${mesCurto(x.ate)}`,
    pontos: pontos.filter(Boolean),
    nota: 'Fonte: Banco Central, câmbio contratado e PTAX de venda. Andar junto não é causa: juros, risco, commodities e atuação do Banco Central também mexem no dólar.',
  }
}
