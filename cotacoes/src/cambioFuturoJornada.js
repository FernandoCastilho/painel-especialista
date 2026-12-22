import { simularParcelasCambiais, mostrarBrutoTravaCruzada } from './cambioFuturoCenario.js'
import { iofEntrada } from './emprestimo4131.js'

const valido = value => Number.isFinite(value) && value > 0
const dataValida = date => {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = Date.parse(date + 'T12:00:00Z')
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === date
}
export const quantidadeCotacao = (modalidade, quantidade) => modalidade === 'bullet' ? 1 : quantidade
export const cotacaoVazia = () => ({ spotUsd: '', futuroUsd: '', spotAlvo: '', futuroAlvo: '', produtoUsd: '', produtoAlvo: '' })
export const alterarVencimento = (linha, vencimento) => linha.vencimento === vencimento ? linha : { ...linha, ...cotacaoVazia(), vencimento }

export function calcularCotacaoMesa(inicio, parcelas, liquidoBrl = null) {
  const linhas = parcelas.map(linha => {
    const apta = dataValida(inicio) && dataValida(linha.vencimento) && linha.vencimento > inicio &&
      valido(linha.principal) && Number.isFinite(linha.juros) && linha.juros >= 0
    const soma = apta ? (Math.round(linha.principal * 100) + Math.round(linha.juros * 100)) / 100 : null
    const comJuros = valido(soma) ? soma : null
    const valorInicial = apta ? mostrarBrutoTravaCruzada(linha.principal, linha.spotUsd, 1) : null
    const paridade = valido(linha.spotUsd) && valido(linha.spotAlvo) ? linha.spotUsd / linha.spotAlvo : null
    return { ...linha, comJuros, valorInicial, paridade, equivalente: valido(comJuros * paridade) ? comJuros * paridade : null }
  })
  const desembolso = linhas.length && linhas.every(linha => valido(linha.valorInicial))
    ? linhas.reduce((acc, linha) => acc + Math.round(linha.valorInicial * 100), 0) / 100 : null
  // IOF-câmbio na entrada (Decreto 6.306/2007, art. 15-B, XI e XII): prazo médio ponderado pelo principal de até
  // 364 dias paga 3,5% sobre o desembolso estimado, que entra líquido na TIR. O CET usa o líquido informado
  // (já após custos e tributos), sem desconto de novo.
  const dia = iso => Date.parse(iso + 'T12:00:00Z') / 86400000
  const principalTotal = linhas.reduce((s, l) => s + (valido(l.principal) ? l.principal : NaN), 0)
  const prazoMedioDias = desembolso != null && principalTotal > 0 && dataValida(inicio) &&
    linhas.every(l => dataValida(l.vencimento) && l.vencimento > inicio)
    ? linhas.reduce((s, l) => s + l.principal * (dia(l.vencimento) - dia(inicio)), 0) / principalTotal : null
  const iofRate = prazoMedioDias == null ? null : iofEntrada(prazoMedioDias)
  const iofBrl = desembolso != null && iofRate != null ? Math.round(desembolso * iofRate) / 100 : null
  const desembolsoLiquido = desembolso != null && iofBrl != null ? Math.round((desembolso - iofBrl) * 100) / 100 : desembolso
  const cotar = (campoValor, campoTaxa, liquido = desembolsoLiquido) => simularParcelasCambiais({
    inicio, liquidoBrl: liquido,
    parcelas: linhas.map(l => ({
      id: String(l.id), vencimento: l.vencimento, valorMoeda: l[campoValor],
      taxaTrava: valido(l[campoTaxa]) ? l[campoTaxa] : null,
    })),
  })
  const cet = (valor, taxa) => {
    const anual = valido(liquidoBrl) ? cotar(valor, taxa, liquidoBrl).tirComTravaPct : null
    return { anual, mensal: Number.isFinite(anual) ? Math.expm1(Math.log1p(anual / 100) / 12) * 100 : null }
  }
  return { linhas, desembolso, desembolsoLiquido, prazoMedioDias, iofRate, iofBrl, usd: cotar('comJuros', 'futuroUsd'), alvo: cotar('equivalente', 'futuroAlvo'),
    cet: { usd: cet('comJuros', 'futuroUsd'), alvo: cet('equivalente', 'futuroAlvo') } }
}
