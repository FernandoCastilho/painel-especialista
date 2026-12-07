import { liquidarParcelaFlexCpr } from './cprFlex.js'

// Simulação didática de CPR-F, não cotação oficial. Valores monetários em centavos.
const DIA = 86400000
const MAX = 100000000000000n // R$ 1 trilhão, com centavos representáveis na saída.
const S16 = 10n ** 16n
const S9 = 10n ** 9n
const F8 = 100000000
const E8 = 10n ** 8n
const meiaParaCima = (a, b) => (a + b / 2n) / b
const ptMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function texto(v) { return String(v ?? '').trim() }
function inteiroComDois(v, nome) {
  const s = texto(v)
  if (!/^\d{1,14}(?:[.,]\d{1,2})?$/.test(s)) throw new Error(nome + ': informe valor com até duas casas decimais.')
  const [a, b = ''] = s.replace(',', '.').split('.')
  const cents = BigInt(a) * 100n + BigInt(b.padEnd(2, '0'))
  if (cents > MAX) throw new Error(nome + ': valor fora do limite numérico.')
  return cents
}
function taxa(v, nome, min, max) {
  const s = texto(v)
  if (!/^-?\d{1,6}(?:[.,]\d{1,8})?$/.test(s)) throw new Error(nome + ': informe a taxa em %.')
  const n = Number(s.replace(',', '.'))
  if (n < min || n > max) throw new Error(nome + ': taxa fora do intervalo permitido.')
  return n / 100
}
function data(v) {
  const s = texto(v)
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== s) throw new Error('Data inválida. Confira emissão e vencimentos.')
  return ms
}
function numero(c) {
  if (c < 0n || c > MAX) throw new Error('Resultado fora do limite numérico do simulador.')
  return Number(c) / 100
}
function diasUteis(v, corridos) {
  const s = texto(v), n = Number(s)
  if (!/^\d{1,3}$/.test(s) || n < 1 || n > 756 || n > corridos) throw new Error('Dias úteis: informe de 1 a 756 por parcela, sem exceder os dias corridos.')
  return n
}
function mdc(a, b) {
  while (b) [a, b] = [b, a % b]
  return a
}
function jurosPre(saldo, n, base, pre, taxaOriginal) {
  const aproximado = Number(saldo) * Math.expm1(Math.log1p(pre) * n / base)
  if (!Number.isFinite(aproximado) || aproximado > Number(MAX) + 1) throw new Error('Juros fora do limite numérico da simulação.')
  const baixo = Math.floor(aproximado)
  const tolerancia = Math.max(1e-10, Math.abs(aproximado) * Number.EPSILON * 16)
  if (Math.abs(aproximado - baixo - 0.5) > tolerancia) return BigInt(Math.round(aproximado))
  // Perto do empate, compare exatamente o fator com o limiar de meio centavo.
  // (1 + taxa)^(n/base) >= (2·saldo + 2·juros_baixo + 1)/(2·saldo).
  const d = mdc(n, base)
  const num = BigInt(n / d), den = BigInt(base / d)
  if (num > 10000n) throw new Error('Prazo acima do limite numérico para este arredondamento. Divida o fluxo em parcelas.')
  const [inteira, frac = ''] = texto(taxaOriginal).replace(',', '.').replace(/^-/, '').split('.')
  const escala = 10000000000n
  const r = BigInt(inteira) * 100000000n + BigInt(frac.padEnd(8, '0'))
  const g = mdc(escala + r, escala)
  const saldo2 = 2n * saldo
  const esquerda = ((escala + r) / g) ** num * saldo2 ** den
  const direita = (escala / g) ** num * (saldo2 + 2n * BigInt(baixo) + 1n) ** den
  return BigInt(baixo) + (esquerda >= direita ? 1n : 0n)
}
function jurosDi(saldo, n, di, pct, spread, corridos = null) {
  // Constante por cenário. Percentual do DI com duas casas; multiplicação com precisão explícita.
  const diaria = BigInt(Math.round(Math.expm1(Math.log1p(di) / 252) * F8))
  const fatorDia = S16 + diaria * pct * 10000n
  let produt = S16
  for (let k = 0; k < n; k++) produt = produt * fatorDia / S16 // Trunca em 16 casas.
  const fatorDi8 = meiaParaCima(produt, E8)
  const spread9 = BigInt(Math.round(Math.exp(Math.log1p(spread) * (corridos === null ? n / 252 : corridos / 360)) * Number(S9)))
  const composto9 = meiaParaCima(fatorDi8 * spread9, E8)
  // Para Q=1 e juros não negativos, truncar em 8 casas monetárias e depois em 2
  // tem o mesmo resultado em centavos que esta divisão inteira.
  return (composto9 - S9) * saldo / S9
}

function jurosDiPeriodo(saldo, uteis, corridos, diAnual, spread, trechos = null) {
  // CDI informado por período (100%, base 252 DU) e spread Exp360 (dias corridos).
  // Fatores DI (8), spread (9) e composto (9); juros pós truncados em centavos.
  const taxaUnica = trechos && trechos.every(t => t.taxa === trechos[0].taxa) ? trechos[0].taxa : diAnual
  const expoente = trechos && taxaUnica === null
    ? trechos.reduce((total, t) => total + Math.log1p(t.taxa) * t.diasUteis / 252, 0)
    : Math.log1p(taxaUnica) * uteis / 252
  const fatorDi8 = BigInt(Math.round(Math.exp(expoente) * F8))
  const spread9 = BigInt(Math.round(Math.exp(Math.log1p(spread) * corridos / 360) * Number(S9)))
  const composto9 = meiaParaCima(fatorDi8 * spread9, E8)
  return (composto9 - S9) * saldo / S9
}

function custoEfetivo(liquido, eventos) {
  const f = t => eventos.reduce((s, x) => s + x.total * Math.exp(-t * x.diasDesdeEmissao / 365), 0) - liquido
  if (Math.abs(f(0)) < 0.00000001) return { custoAnual: 0, custoMensal: 0 }
  let lo = 0, hi = 1
  while (hi < 512 && f(hi) > 0) hi *= 2
  if (f(hi) > 0) throw new Error('Custo efetivo fora do intervalo numérico da simulação.')
  for (let i = 0; i < 110; i++) {
    const mid = (lo + hi) / 2
    if (f(mid) > 0) lo = mid
    else hi = mid
  }
  return { custoAnual: Math.expm1(hi) * 100, custoMensal: Math.expm1(hi / 12) * 100 }
}

export function simularCpr(x) {
  const principal = inteiroComDois(x.principal, 'Valor de emissão')
  if (principal === 0n) throw new Error('Informe um valor de emissão positivo.')
  const despesas = inteiroComDois(texto(x.despesas) || '0', 'Despesas')
  if (despesas >= principal) throw new Error('Despesas precisam ser inferiores ao valor de emissão.')
  if (!['emissao', 'saldo', 'igual'].includes(x.baseAmort)) throw new Error('Escolha a base de amortização.')
  if (!['pre','di','di-periodo'].includes(x.modalidade)) throw new Error('Escolha a modalidade.')
  const di = x.modalidade === 'di', porPeriodo = x.modalidade === 'di-periodo'
  const base = di || porPeriodo ? 252 : Number(x.baseDias)
  if (![252,360,365].includes(base)) throw new Error('Escolha a base de contagem.')
  const pre = di || porPeriodo ? 0 : taxa(x.taxaPre, 'Taxa prefixada', 0, 100)
  const diAnual = di ? taxa(x.diAnual, 'DI do cenário', 0, 100) : 0
  const spreadDi = di || porPeriodo ? taxa(texto(x.spreadDi) || '0', 'Spread contratual', 0, 100) : 0
  const pct = di ? inteiroComDois(x.percentualDi, 'Percentual do DI') : 0n
  if (pct > 20000n) throw new Error('Percentual do DI: máximo 200%.')
  if (!Array.isArray(x.parcelas) || x.parcelas.length === 0) throw new Error('Informe ao menos uma parcela.')
  const amortizacaoIgual = x.baseAmort === 'igual'
  const cota = amortizacaoIgual ? principal / BigInt(x.parcelas.length) : 0n
  if (amortizacaoIgual && cota === 0n) throw new Error('Cada parcela deve amortizar pelo menos um centavo. Reduza o número de parcelas.')
  const ajustes = x.ajustesFlex ?? (x.ajusteFlex == null ? [] : [x.ajusteFlex])
  if (!Array.isArray(ajustes) || (ajustes.length && !amortizacaoIgual) ||
      ajustes.some(a => !Number.isInteger(a?.indice) || a.indice < 0 || a.indice >= x.parcelas.length) ||
      new Set(ajustes.map(a => a.indice)).size !== ajustes.length) {
    throw new Error('Informe parcelas distintas e válidas no fluxo flexível da CPR.')
  }
  const ajustesPorParcela = new Map(ajustes.map(a => [a.indice, a]))
  const primeiroAjuste = ajustes.length ? Math.min(...ajustesPorParcela.keys()) : Infinity
  const inicio = data(x.emissao)
  let anterior = inicio, saldo = principal, pgtos = 0n, carrego = 0n, cotaFlex = null
  const parcelas = x.parcelas.map((p, idx) => {
    const atual = data(p.data), corridos = (atual - anterior) / DIA
    if (corridos < 1) throw new Error('Datas das parcelas devem ser posteriores à emissão e em ordem crescente.')
    const n = base === 252 ? diasUteis(p.diasUteis, corridos) : corridos
    const ap = amortizacaoIgual ? 0n : inteiroComDois(p.amortizacao, 'Amortização')
    if (ap > 10000n) throw new Error('Amortização: máximo 100% por parcela.')
    if (saldo === 0n) throw new Error('Não deve haver parcela após a quitação.')
    // Só no modo igual a última parcela amortiza o saldo exato, incluindo o resto dos centavos.
    const amort = amortizacaoIgual
      ? (idx === x.parcelas.length - 1 ? saldo : (cotaFlex ?? cota))
      : meiaParaCima((x.baseAmort === 'emissao' ? principal : saldo) * ap, 10000n)
    if (amort > saldo) throw new Error('Parcela ' + (idx + 1) + ' excede o saldo em ' + ptMoeda.format(numero(amort - saldo)) + '. Ajuste a amortização.')
    let trechos = null
    if (porPeriodo && p.cdiTrechos !== undefined) {
      if (!Array.isArray(p.cdiTrechos) || !p.cdiTrechos.length) throw new Error('Informe o CDI anual de todos os períodos utilizados.')
      trechos = p.cdiTrechos.map(t => {
        if (!Number.isInteger(t.diasUteis) || t.diasUteis < 0 || t.diasUteis > n) throw new Error('Dias úteis inválidos nos trechos de CDI.')
        return { diasUteis: t.diasUteis, taxa: taxa(t.diAnual, 'CDI anual do trecho', 0, 100) }
      })
      if (trechos.reduce((total, t) => total + t.diasUteis, 0) !== n) throw new Error('Dias úteis dos trechos de CDI não conferem com a parcela.')
    }
    const jurosCalculados = porPeriodo ? jurosDiPeriodo(saldo, n, corridos, trechos ? null : taxa(p.diAnual, 'CDI anual da parcela ' + (idx + 1), 0, 100), spreadDi, trechos)
      : di ? jurosDi(saldo, n, diAnual, pct, spreadDi, x.spreadExp360 === true ? corridos : null) : jurosPre(saldo, n, base, pre, x.taxaPre)
    const ajuste = ajustesPorParcela.get(idx)
    const editada = Boolean(ajuste)
    const juros = editada && texto(ajuste.juros) !== ''
      ? inteiroComDois(ajuste.juros, 'Juros informados') : jurosCalculados
    if (idx >= primeiroAjuste) {
      const ultima = idx === x.parcelas.length - 1
      const liquidacao = liquidarParcelaFlexCpr({ saldo, carrego, juros, amortizacao: amort,
        pagamento: editada && texto(ajuste.pagamento) !== '' ? inteiroComDois(ajuste.pagamento, 'Pagamento') : null,
        intermediaria: idx > 0 && !ultima, ultima })
      saldo = liquidacao.saldo
      carrego = liquidacao.carregoFinal
      pgtos += liquidacao.pagamento
      anterior = atual
      if (editada && !ultima && liquidacao.amortizacao !== amort) cotaFlex = saldo / BigInt(x.parcelas.length - idx - 1)
      return { data: p.data, dias: n, diasDesdeEmissao: (atual - inicio) / DIA,
        amortizacao: numero(liquidacao.amortizacao), juros: numero(juros), total: numero(liquidacao.pagamento), saldo: numero(saldo),
        jurosPagos: numero(liquidacao.jurosPagos), carregoAnteriorPago: numero(liquidacao.carregoAnteriorPago),
        carregoNovo: numero(liquidacao.carregoNovo), carregoFinal: numero(carrego), editada,
        jurosManuais: editada && texto(ajuste.juros) !== '' }
    }
    if (amort + juros <= 0n) throw new Error('Cada parcela precisa ter pagamento positivo.')
    saldo -= amort
    pgtos += amort + juros
    anterior = atual
    return { data: p.data, dias: n, diasDesdeEmissao: (atual - inicio) / DIA, amortizacao: numero(amort),
      juros: numero(juros), total: numero(amort + juros), saldo: numero(saldo) }
  })
  if (saldo !== 0n) throw new Error('Ainda há saldo devedor de ' + ptMoeda.format(numero(saldo)) + '. Ajuste a amortização.')
  const liquido = numero(principal - despesas)
  return { liquido, total: numero(pgtos), iof: 0, parcelas, prazo: (anterior - inicio) / DIA, ...custoEfetivo(liquido, parcelas) }
}

export function simularFunding(x) {
  if (!['taxa','spread'].includes(x.direcao)) throw new Error('Escolha o que deseja apurar no funding.')
  let funding
  if (x.origem === 'manual') funding = taxa(x.taxaFunding, 'Custo de funding', 0, 100)
  else if (x.origem === 'tabela') {
    if (data(x.vigencia) < data(x.emissao)) throw new Error('Tabela vencida na data de emissão.')
    if (!Number.isSafeInteger(x.prazo) || x.prazo <= 0) throw new Error('Informe as datas de emissão e vencimento final para a tabela de funding.')
    const pontos = new Map()
    for (const linha of texto(x.tabela).split(/\r?\n/).filter(l => l.trim())) {
      const p = linha.match(/^\s*(\d{1,7})\s*;\s*([^;]+)\s*$/)
      if (!p || Number(p[1]) < 1) throw new Error('Tabela inválida: use uma linha por ponto no formato dias corridos;taxa anual.')
      const prazo = Number(p[1])
      if (pontos.has(prazo)) throw new Error('Prazo duplicado na tabela de funding.')
      pontos.set(prazo, taxa(p[2], 'Funding da tabela', 0, 100))
    }
    if (!pontos.has(x.prazo)) throw new Error('Tabela sem o prazo exato de ' + x.prazo + ' dias corridos. Não há interpolação.')
    funding = pontos.get(x.prazo)
  } else throw new Error('Escolha a origem do funding.')
  const direta = x.direcao === 'taxa'
  const min = -99.99999999
  const input = taxa(x.taxaComercial, direta ? 'Spread comercial' : 'Taxa comercial', min, direta ? 200 : 500)
  const resultado = direta ? (1 + funding) * (1 + input) - 1 : (1 + input) / (1 + funding) - 1
  const exibido = Number((resultado * 100).toFixed(8))
  if (exibido < min || exibido > (direta ? 500 : 200)) throw new Error('Resultado fora do intervalo reversível do simulador de funding.')
  return { resultado: exibido, funding: funding * 100, direcao: x.direcao }
}
