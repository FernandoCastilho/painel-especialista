// Dividendos via empréstimo para PF residente e empresa não financeira no Lucro Real.
// Modelo de 19/11/2026. Vigência, interpretação e fontes em docs/regras-calculadoras.md.
import { PIS_COFINS, PIS_COFINS_END } from './aplicacaoPj.js'
import { irrfMes } from './dividendos.js'
import { IOF_PJ } from './emprestimo.js'
import { shiftMonths, t12 } from './format.js'
import { addDays, isBusinessDay } from './holidays.js'

export const PRAZOS = [12, 24, 36, 48, 60]
export const INICIO_IRRF_DIVIDENDOS = '2026-01-01'
export const FORMATOS = [
  { id: 'price', label: 'Parcelas iguais (Price)' },
  { id: 'sac', label: 'Amortização constante (SAC)' },
  { id: 'juros', label: 'Juros mensais, principal no fim' },
  { id: 'fim', label: 'Tudo no fim (juros acumulados)' },
]

export const diasCorridos = (meses) => Math.round((meses * 365) / 12)

// "1,31" → 1.31; "10.000.000,00" → 10000000; vazio ou inválido → NaN.
export function parseDecimal(text) {
  const t = String(text ?? '').trim().replace(/\s|%/g, '')
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(t)) return NaN
  return Number(t.replaceAll('.', '').replace(',', '.'))
}

export function irPessoaFisica(dias) {
  if (dias <= 180) return 0.225
  if (dias <= 360) return 0.2
  if (dias <= 720) return 0.175
  return 0.15
}

// Fluxo mensal do empréstimo: pagamento, juros do mês (dedutíveis) e amortização do principal.
export function fluxoEmprestimo(valor, i, n, formato) {
  const fluxo = []
  let saldo = valor
  const parcela = (valor * i) / (1 - (1 + i) ** -n) // taxa > 0 garantida pela validação
  for (let k = 1; k <= n; k++) {
    const juros = saldo * i
    let amortizacao = 0
    let pagamento = 0
    if (formato === 'price') { amortizacao = parcela - juros; pagamento = parcela; saldo -= amortizacao }
    else if (formato === 'sac') { amortizacao = valor / n; pagamento = amortizacao + juros; saldo -= amortizacao }
    else if (formato === 'juros') { amortizacao = k === n ? valor : 0; pagamento = juros + amortizacao }
    else if (formato === 'fim') { saldo += juros; amortizacao = k === n ? valor : 0; pagamento = k === n ? saldo : 0 }
    else throw new Error(`Formato desconhecido: ${formato}`)
    fluxo.push({ mes: k, pagamento, juros, amortizacao })
  }
  return fluxo
}

export function iofCredito(valor, fluxo, iof = IOF_PJ) {
  return valor * (iof.fixed / 100) + fluxo.reduce((a, f) => a + f.amortizacao * (iof.daily / 100) * Math.min(30 * f.mes, iof.maxDays), 0)
}

function calcularRetencao(p, atual) {
  if (p.transicaoConfirmada === true) {
    return { baseMensal: null, impostoDividendo: 0, valorAplicado: atual / 100, insuficiencia: 0 }
  }

  const anterior = Math.round((p.dividendoAnterior ?? 0) * 100)
  const retido = Math.round((p.irrfAnterior ?? 0) * 100)
  const total = anterior + atual
  if (anterior < 0 || !Number.isSafeInteger(total)) {
    return { error: 'Informe um total válido de dividendos tributáveis anteriores do mês.' }
  }
  if (!Number.isSafeInteger(retido) || retido < 0 || retido > anterior) {
    return { error: 'O IRRF já retido deve estar entre zero e o valor dos dividendos anteriores.' }
  }

  const imposto = Math.max(0, irrfMes(total) - retido)
  return {
    baseMensal: total / 100,
    impostoDividendo: imposto / 100,
    valorAplicado: Math.max(0, atual - imposto) / 100,
    insuficiencia: Math.max(0, imposto - atual) / 100,
  }
}

// Mantém 21 dias úteis equivalentes por mês. Só o período que cruza o fim de 2026 é repartido pelo calendário.
function diasEquivalentesTributados(inicio, fim) {
  if (fim <= PIS_COFINS_END) return 21
  if (inicio >= PIS_COFINS_END) return 0
  let uteis = 0
  let ateCorte = 0
  for (let dia = addDays(inicio, 1); dia <= fim; dia = addDays(dia, 1)) {
    if (!isBusinessDay(dia, 'BR')) continue
    uteis++
    if (dia <= PIS_COFINS_END) ateCorte++
  }
  return 21 * ateCorte / uteis
}

// Fator que leva um desembolso do mês m ao fim da operação, com os tributos de cada período futuro.
function fatoresCaixa({ dataInicio, aliquotaPj }, n, rendimentoDia) {
  const brutoMensal = (1 + rendimentoDia) ** 21 - 1
  const fatores = Array(n + 1)
  fatores[n] = 1
  for (let m = n - 1; m >= 0; m--) {
    const dias = dataInicio < PIS_COFINS_END
      ? diasEquivalentesTributados(shiftMonths(dataInicio, m), shiftMonths(dataInicio, m + 1))
      : 0
    const pisCofins = ((1 + rendimentoDia) ** dias - 1) * PIS_COFINS
    const liquido = (brutoMensal - pisCofins) * (1 - aliquotaPj)
    fatores[m] = fatores[m + 1] * (1 + liquido)
  }
  return fatores
}

function simularOperacao(p, n, formato, retencao, rendimentoDia, fatores) {
  const { valor, taxaMes, aliquotaPj, comIof = true } = p
  const fluxo = fluxoEmprestimo(valor, taxaMes, n, formato)
  const juros = fluxo.reduce((a, f) => a + f.juros, 0)
  const iof = comIof ? iofCredito(valor, fluxo) : 0
  const economiaIr = aliquotaPj * (juros + iof)

  // Sócio.
  const bruto = (1 + rendimentoDia) ** (21 * n) - 1
  const ir = irPessoaFisica(diasCorridos(n))
  const ganhoSocio = retencao.valorAplicado * bruto * (1 - ir)

  // Empresa: valor futuro dos desembolsos líquidos de IR pelo CDI líquido do caixa da empresa.
  let custoEmpresa = iof * (1 - aliquotaPj) * fatores[0] - valor
  for (const f of fluxo) custoEmpresa += (f.pagamento - aliquotaPj * f.juros) * fatores[f.mes]
  const custoNominal = juros + iof - economiaIr
  const efeitoTempo = custoEmpresa - custoNominal

  const eficiencia = ganhoSocio - retencao.impostoDividendo - custoEmpresa
  // Se a empresa pagasse o dividendo com caixa próprio: o sócio teria o mesmo ganho e a empresa perderia o rendimento do caixa.
  const custoCaixaProprio = valor * (fatores[0] - 1)
  const emprestimoVsCaixa = custoCaixaProprio - custoEmpresa // positivo: o empréstimo sai mais barato que usar o caixa

  return {
    n, formato, juros, iof, economiaIr, primeiroPagamento: fluxo[0].pagamento,
    impostoDividendo: retencao.impostoDividendo, ir, ganhoSocio, efeitoTempo, eficiencia, emprestimoVsCaixa,
  }
}

export function simularDividendosEmprestimo(p) {
  const centavos = Math.round(p.valor * 100)
  if (!Number.isSafeInteger(centavos) || centavos <= 0) return { ok: false, error: 'Informe um valor válido para o dividendo.' }
  const data = t12(p.dataInicio)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.dataInicio) || !Number.isFinite(data) || p.dataInicio < INICIO_IRRF_DIVIDENDOS || new Date(data).toISOString().slice(0, 10) !== p.dataInicio) {
    return { ok: false, error: 'Informe uma data válida a partir de janeiro de 2026.' }
  }
  if (!(p.taxaMes > 0 && p.taxaMes < 0.2)) return { ok: false, error: 'Informe a taxa do empréstimo ao mês, entre 0% e 20%. Ex.: 1,31.' }
  if (!(p.cdi > 0 && p.cdi < 1)) return { ok: false, error: 'Informe o CDI ao ano. Ex.: 14,15.' }
  if (!(p.pctCdi >= 0.01 && p.pctCdi <= 2)) return { ok: false, error: 'Informe o % do CDI da aplicação entre 1% e 200%.' }
  if (!(p.aliquotaPj >= 0 && p.aliquotaPj < 1)) return { ok: false, error: 'Informe a alíquota de IR/CSLL da empresa. Ex.: 34.' }
  const retencao = calcularRetencao(p, centavos)
  if (retencao.error) return { ok: false, error: retencao.error }
  if (retencao.valorAplicado === 0) {
    const error = retencao.insuficiencia > 0
      ? 'O IRRF supera o pagamento atual. A eficiência fica suspensa até o ajuste da diferença.'
      : 'O IRRF consome todo o pagamento atual. A simulação exige saldo para a aplicação do sócio.'
    return { ok: false, retencao, error }
  }
  const rendimentoDia = ((1 + p.cdi) ** (1 / 252) - 1) * p.pctCdi
  const operacao = { ...p, valor: centavos / 100 }
  const prazos = (p.prazos ?? PRAZOS).map((n) => {
    const fatores = fatoresCaixa(operacao, n, rendimentoDia)
    const formatos = FORMATOS.map((f) => simularOperacao(operacao, n, f.id, retencao, rendimentoDia, fatores))
    const melhor = formatos.reduce((a, b) => (b.eficiencia > a.eficiencia ? b : a))
    return { n, formatos, melhor: melhor.formato }
  })
  return { ok: true, prazos, retencao }
}
