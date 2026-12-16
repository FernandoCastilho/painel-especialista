/* global giroIOF */
// Giro prefixado. Adaptado a partir da revisão 2d96b206761ae18a107194194c9b1da422969af0.
// Núcleo de giroConta.js, emprestimo.js, iofRules.js e creditComparison.js.
// O calendário é injetado pelo aplicativo. Valores em reais, taxas de entrada e saída em %.
// As opções exclusivas do simulador (líquido-alvo, taxa inversa, juros e principal
// editáveis) são tratadas no adaptador ou identificadas em applyFlex.
(() => {
'use strict'
const DAY = 86400000, MAX_LOAN_MONEY = 1e12
const error = message => { throw new RangeError(message) }
const asCents = value => Math.round(value * 100)
function cgDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const [y, m, d] = text.split('-').map(Number)
  if (y < 1900 || y > 2199) return null
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null
}
const PERIODICIDADES = Object.freeze([
  { id: 1, label: 'Mensal' }, { id: 2, label: 'Bimestral' }, { id: 3, label: 'Trimestral' },
  { id: 4, label: 'Quadrimestral' }, { id: 6, label: 'Semestral' },
])

const fail = error => ({ ok: false, error })
const money = v => Number.isFinite(v) && v >= 0 && v <= MAX_LOAN_MONEY
const days = (a, b) => (cgDate(b) - cgDate(a)) / 86400000
const dmy = iso => iso.split('-').reverse().join('/')
const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// Fee em %: percentual sobre o valor solicitado, arredondado a centavos. Daí em diante é igual ao Fee em R$.
const giroFee = (value, percent) => roundReais(value * percent / 100)

// Parcelas = (prazo − carência) / periodicidade, que precisa ser inteiro. Sem isso, explica os prazos possíveis mais próximos.
function giroParcelas(term, grace, periodicidade) {
  const span = term - grace
  if (span % periodicidade === 0) return { ok: true, n: span / periodicidade }
  const label = PERIODICIDADES.find(item => item.id === periodicidade)?.label.toLowerCase() ?? ''
  const below = term - span % periodicidade, above = below + periodicidade
  const options = [below > grace ? below : null, above <= 600 ? above : null].filter(Boolean).map(t => `${t}`).join(' ou ')
  return { ok: false, error: `No pagamento ${label}, prazo menos carência precisa ser múltiplo de ${periodicidade} meses.${options ? ` Com ${grace} ${grace === 1 ? 'mês' : 'meses'} de carência, use prazo de ${options} meses.` : ''}` }
}

// Mesmo dia do mês, `months` meses antes ou depois (no fim do mês, o último dia). Igual ao loanDates de emprestimo.js.
function shiftMonths(text, months) {
  const from = cgDate(text)
  if (!from) return null
  const absolute = from.getUTCFullYear() * 12 + from.getUTCMonth() + months
  const year = Math.floor(absolute / 12), monthIndex = absolute - year * 12
  if (year < 1 || year > 9999) return null
  const month = new Date(0)
  month.setUTCFullYear(year, monthIndex, 1)
  const end = new Date(month)
  end.setUTCMonth(monthIndex + 1, 0)
  month.setUTCDate(Math.min(from.getUTCDate(), end.getUTCDate()))
  return month.toISOString().slice(0, 10)
}
function loanDates(start, firstDue, n, periodMonths = 1) {
  const parse = text => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text ?? '')) return null
    const d = new Date(`${text}T00:00:00Z`)
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === text ? d : null
  }
  const from = parse(start), first = parse(firstDue)
  if (!from || !first || first <= from || !Number.isInteger(n) || n < 1 || n > 600) return null
  if (!Number.isInteger(periodMonths) || periodMonths < 1) return null
  const dates = []
  for (let k = 0; k < n; k++) {
    const absoluteMonth = first.getUTCFullYear() * 12 + first.getUTCMonth() + k * periodMonths
    const year = Math.floor(absoluteMonth / 12), monthIndex = absoluteMonth % 12
    if (year > 9999) return null
    const month = new Date(0)
    month.setUTCFullYear(year, monthIndex, 1)
    const end = new Date(month)
    end.setUTCMonth(monthIndex + 1, 0)
    const last = end.getUTCDate()
    month.setUTCDate(Math.min(first.getUTCDate(), last))
    dates.push({ date: month.toISOString().slice(0, 10), days: (month - from) / 86400000 })
  }
  return dates
}

// A base tributável exclui os juros incorporados. Cada parcela conserva
// os dias desde a liberação até o pagamento efetivo, com teto de 365.
function creditFlowIof(principal, rows, mode) {
  const weighted = rows.reduce((sum,row) => sum + BigInt(asCents(row.originalAmortization)) * BigInt(Math.min(row.days,365)), 0n)
  return giroIOF(asCents(principal),weighted,mode)
}

const roundReais = amount => {
  const cents = Math.abs(amount) * 100
  return Math.sign(amount) * Math.round(cents + cents * Number.EPSILON) / 100
}

// Principal acumulado por vencimento. No Price, o saldo teórico é o valor presente das parcelas restantes.
function creditAmortizationFractions(system, logs) {
  // A taxa zero produz a mesma distribuição do SAC. Usar a fração direta
  // evita perder meio centavo na subtração de valores próximos e alterar o IOF.
  if (system === 'sac' || logs.every(log => log === 0)) return logs.map((_, k) => (k + 1) / logs.length)
  let remainingDiscountSum = 0
  const afterPayment = []
  for (let k = logs.length - 1; k >= 0; k--) {
    afterPayment[k] = remainingDiscountSum
    remainingDiscountSum = (1 + remainingDiscountSum) * Math.exp(-logs[k])
  }
  return logs.map((_, k) => k === logs.length - 1 ? 1 : 1 - afterPayment[k] / remainingDiscountSum)
}
// CET pelo saldo líquido e datas reais. Interromper quando o ponto médio
// já é indistinguível dos extremos na precisão da máquina.
function creditCet(net, rows) {
  if (!(net > 0) || !rows.length || rows.some(r => !(r.days > 0) || !money(r.payment))) return null
  const pv = log => rows.reduce((sum, r) => sum + r.payment * Math.exp(-log * r.days / 365), 0)
  if (pv(0) < net - 1e-6) return null
  let lo = 0, hi = 1
  while (pv(hi) > net && hi < 700) hi = Math.min(700, hi * 2)
  if (pv(hi) > net) return null
  for (let i = 0; i < 180; i++) { const mid = (lo + hi) / 2; if (mid === lo || mid === hi) break; if (pv(mid) > net) lo = mid; else hi = mid }
  const rate = Math.expm1((lo + hi) / 2)
  // Acima de 1.000% a.a. o resultado deixa de ser informativo (ex.: tarifa quase igual ao valor): tratado como não mensurável.
  return Number.isFinite(rate) && rate <= 10 && Math.abs(pv(Math.log1p(rate)) - net) < 0.001 ? rate : null
}


function applyFlex(base, flex, { opening, principal, system, graceEnd, logFactor, nextUseful, start }) {
  const count = base.length
  const fixed = base.map(row => flex[row.number] ?? null)
  const f = fixed.findIndex(Boolean)
  if (f < 0) return { ok: true, rows: base, earlyEnd: null }
  for (let k = f; k < count; k++) {
    const item = fixed[k]
    if (!item) continue
    if (item.date != null && !cgDate(item.date)) return fail(`Parcela ${base[k].number}: informe uma data válida.`)
    if (item.payment != null && !money(item.payment)) return fail(`Parcela ${base[k].number}: informe um valor válido.`)
  }
  const dates = base.map((row, k) => fixed[k]?.date ? nextUseful(fixed[k].date) : row.date)
  for (let k = f; k < count; k++) {
    if (!fixed[k]?.date) continue
    const before = k ? dates[k - 1] : graceEnd, after = dates[k + 1]
    if (!(dates[k] > before) || (after && !(dates[k] < after))) {
      return fail(`Parcela ${base[k].number}: o vencimento precisa ficar entre ${dmy(before)} e ${after ? dmy(after) : 'o fim'}.`)
    }
  }
  if (days(start, dates.at(-1)) > 22000) return fail('Informe datas reais e horizonte de até 60 anos.')
  const growth = dates.map((date, k) => Math.expm1(logFactor(k ? dates[k - 1] : graceEnd, date)))
  // Além dos ajustes de data e pagamento do Painel, uma amortização
  // fixada em reais substitui a daquela linha. Juros explícitos substituem
  // o valor do período sem alterar a taxa contratada dos demais.
  const kind = base.map((row, k) => {
    if (k < f) return 'before'
    if (fixed[k]?.payment != null) return 'pay'
    if (fixed[k]?.principal != null) return 'principal'
    if (fixed[k]) return 'keep'
    return row.juros ? 'juros' : 'free'
  })
  const opened = f ? base[f - 1].balance : opening
  const price = system === 'price'
  const permiteCarrego = fixed.some(item => item?.carregarJuros === true)
  // Juros carregados não entram no principal remunerado. O próximo pagamento livre os recolhe à parte.
  const finalBalance = x => {
    let balance = opened, carry = 0
    for (let k = f; k < count; k++) {
      const interest = fixed[k]?.interest ?? balance * growth[k]
      let amortization
      if (kind[k] === 'pay') {
        amortization = fixed[k].payment - interest - carry
        if (fixed[k].carregarJuros === true && amortization < 0) {
          carry = -amortization
          amortization = 0
        } else carry = 0
      } else {
        amortization = kind[k] === 'principal' ? fixed[k].principal
          : kind[k] === 'keep' ? base[k].amortization
          : kind[k] === 'free' ? (price ? x - interest : x) : 0
        carry = 0
      }
      balance -= amortization
    }
    return balance
  }
  const freeCount = kind.filter(item => item === 'free').length
  let common = null
  if (freeCount) {
    const at0 = finalBalance(0), at1 = finalBalance(1)
    const estimate = at0 / (at0 - at1)
    if (!permiteCarrego) common = roundReais(estimate)
    else if (at0 <= 0) common = 0
    else {
      // A mudança de regime (pagar juros ou carregá-los) quebra a linearidade do Price.
      let min = 0, max = Math.max(1, opened, Number.isFinite(estimate) ? estimate : 0)
      for (let i = 0; i < 48 && finalBalance(max) > 0; i++) max *= 2
      if (!Number.isFinite(max) || finalBalance(max) > 0) return fail('Não foi possível reconciliar as parcelas com os juros carregados.')
      for (let i = 0; i < 64; i++) {
        const mid = (min + max) / 2
        if (finalBalance(mid) > 0) min = mid
        else max = mid
      }
      common = roundReais(max)
    }
  }
  const run = early => {
    const rows = base.slice(0, f).map(row => ({ ...row }))
    let balance = opened, negative = false, earlyEnd = null, carry = 0, houveCarrego = false
    for (let k = f; k < count; k++) {
      const last = k === count - 1
      const interest = fixed[k]?.interest ?? roundReais(balance * growth[k])
      const saldoAnterior = carry
      const jurosDevidos = roundReais(saldoAnterior + interest)
      let amortization = 0
      if (kind[k] === 'pay') {
        if (last && fixed[k].carregarJuros === true && fixed[k].payment < roundReais(balance + jurosDevidos)) {
          return { error: 'Não é possível carregar juros após a última parcela. O último pagamento precisa quitar o saldo.' }
        }
        if (fixed[k].payment < jurosDevidos) {
          if (fixed[k].carregarJuros !== true) return { error: `Parcela ${base[k].number}: o valor não cobre os juros do período (${brl(jurosDevidos)}).` }
          houveCarrego = true
        }
        amortization = roundReais(Math.max(0, fixed[k].payment - jurosDevidos))
        carry = roundReais(Math.max(0, jurosDevidos - fixed[k].payment))
      } else if (kind[k] === 'principal') amortization = fixed[k].principal
      else if (kind[k] === 'keep') amortization = base[k].amortization
      else if (kind[k] === 'free') amortization = early ? 0 : price ? roundReais(common - interest) : common
      if (kind[k] !== 'pay') carry = 0
      if (amortization < 0) negative = true
      if (last) amortization = balance
      else if (amortization >= balance && balance > 0) { amortization = balance; earlyEnd = { number: base[k].number, date: dates[k] } }
      balance = roundReais(balance - amortization)
      const row = { date: dates[k], days: days(start, dates[k]), number: base[k].number, interest, amortization, originalAmortization: 0,
        payment: roundReais(amortization + jurosDevidos - carry), balance: Math.max(0, balance), cumulative: 0 }
      if (carry > 0) row.jurosCarregados = carry
      const anterioresPagos = roundReais(Math.min(saldoAnterior, jurosDevidos - carry))
      if (anterioresPagos > 0) row.jurosAnterioresPagos = anterioresPagos
      if (saldoAnterior > 0 || carry > 0) row.jurosPagos = roundReais(jurosDevidos - carry)
      if (fixed[k]?.carregarJuros === true) row.carregarJuros = true
      if (base[k].juros && amortization === 0) row.juros = true
      if (fixed[k]) row.fixed = true
      rows.push(row)
      if (earlyEnd) break
    }
    return { rows, negative, earlyEnd, houveCarrego }
  }
  let outcome = run(false)
  if (outcome.error) return fail(outcome.error)
  if (outcome.negative) {
    // Os valores fixados quitam o saldo antes das parcelas livres: elas ficam só com os juros até a quitação.
    outcome = run(true)
    if (outcome.error) return fail(outcome.error)
    if (!outcome.earlyEnd) return fail('Com estes valores fixados, as parcelas seguintes ficariam menores que os juros do período. Reduza os valores fixados.')
  }
  const rows = outcome.rows
  // Sem parcela livre depois da primeira ajustada, a última fecha o saldo: se ela tem valor fixado, ele precisa bater.
  const lastRow = rows.at(-1), lastFixed = fixed[rows.length - 1]
  if ((!freeCount || outcome.houveCarrego) && !outcome.earlyEnd && lastFixed?.payment != null && Math.abs(lastRow.payment - lastFixed.payment) >= 0.005) {
    return fail(`Com as parcelas fixadas, o saldo não fecha: a parcela ${lastRow.number} precisaria ser de ${brl(lastRow.payment)}. Deixe uma parcela sem valor fixado ou ajuste os valores.`)
  }
  // O protótipo expõe também controles de principal/juros. Uma
  // solicitação incompatível com o saldo não pode ser ignorada.
  if (fixed.slice(rows.length).some(item => item && !item.automatic)) return fail('A quitação antecipada excluiria uma parcela já ajustada. Retire o ajuste posterior.')
  if (lastFixed?.principal != null && lastFixed.principal !== lastRow.amortization)
    return fail('O principal informado não coincide com o saldo de quitação.')
  if (!outcome.earlyEnd && lastFixed?.payment != null && lastFixed.payment !== lastRow.payment)
    return fail('O pagamento informado não coincide com o valor de quitação.')
  // IOF: o principal (sem juros capitalizados) acompanha, em proporção, o que o fluxo ajustado amortiza.
  let originalLeft = principal
  for (let k = 0; k < f; k++) originalLeft = roundReais(originalLeft - base[k].originalAmortization)
  let cumulative = 0
  for (let k = f; k < rows.length; k++) {
    const row = rows[k]
    if (k === rows.length - 1) { row.originalAmortization = roundReais(originalLeft - cumulative); break }
    const reached = roundReais(originalLeft * (opened - row.balance) / opened)
    row.originalAmortization = roundReais(reached - cumulative)
    cumulative = reached
  }
  return { ok: true, rows, earlyEnd: outcome.earlyEnd }
}
// Parâmetros da ficha e da planilha editável.
function prepare(raw, inverse = false) {
  const o = { rate: 0, amountKind: 'gross', fee: 0, tariff: 0, other: 0, registry: 0, insurancePct: 0,
    system: 'price', graceMonths: 0, taxMode: 'pj', cap: 0, ...raw, exceptions: raw.exceptions || [] }
  const { system, date: start, amount, rate, cal, graceMonths, taxMode } = o
  if (!['price', 'bullet', 'sac'].includes(system)) error('Confira a amortização.')
  const bullet = system === 'bullet'
  const period = o.period ?? (bullet ? 0 : 1)
  const p = period || 1
  const term = o.term ?? (graceMonths + o.months * p)
  if (!PERIODICIDADES.some(v => v.id === period) && !(bullet && period === 0))
    error('Escolha uma periodicidade válida.')
  if (!Number.isInteger(term) || term < 1 || term > 600) error('Confira o prazo total em meses.')
  if (!Number.isInteger(graceMonths) || graceMonths < 0 || graceMonths >= term || (bullet && graceMonths > 0))
    error('A carência deve ser menor que o prazo e não se aplica ao Bullet.')
  const parcels = bullet ? {ok:true, n:1} : giroParcelas(term, graceMonths, p)
  if (!parcels.ok) error(parcels.error)
  const n = parcels.n
  if (o.months != null && o.months !== n) error('O número de parcelas diverge do prazo, da carência e da periodicidade.')
  if (!money(amount) || roundReais(amount)!==amount || amount<=0 || !['gross','net'].includes(o.amountKind))
    error('Confira o valor da operação. Use um valor positivo com até duas casas decimais.')
  if (!inverse && (!money(rate) || rate>20)) error('Informe uma taxa de 0,00% a 20,00% ao mês.')
  if (!['pj','simples','adicional','zero'].includes(taxMode)) error('Confira o enquadramento do IOF.')
  if (![o.fee,o.tariff,o.other,o.registry,o.insurancePct].every(money)) error('Confira as despesas. Use valores positivos ou zero.')
  if ((o.feePct && o.fee > 100) || o.insurancePct > 100) error('Fee e seguro em percentual devem ficar entre 0,00% e 100,00%.')
  if (typeof cal !== 'function' || !cgDate(start)) error('Confira a data de liberação e o calendário.')
  if (start < '2025-07-17') error('Informe uma data a partir de 17/07/2025.')
  const nextUseful = day => {
    const d = cgDate(day)
    if (!d) error('Informe um vencimento válido.')
    for (let i=0;i<=62;i++) {
      const iso = new Date(+d + DAY*i).toISOString().slice(0,10)
      if (!iso.endsWith('-12-31') && cal(iso)) return iso
    }
    error('Confira o calendário. Não há dia útil próximo ao vencimento.')
  }
  const firstDue = o.firstDue || shiftMonths(start, bullet ? term : graceMonths + p)
  const rawDates = loanDates(start, firstDue, n, p)
  if (!rawDates || !cgDate(rawDates.at(-1).date) || rawDates.at(-1).days > 22000)
    error('Confira os vencimentos e a data de liberação.')
  const interestOnly = bullet ? period > 0 : !!(o.payGrace && (graceMonths || o.firstDue))
  // Pagamentos de juros são contados para trás a partir da primeira
  // amortização. No Bullet periódico, contam a partir da quitação.
  const charged = []
  if (interestOnly) {
    for (let k=1;k<=600;k++) {
      const day=shiftMonths(firstDue,-k*p)
      if (!day || day<=start) break
      charged.unshift(day)
    }
  }
  const graceCount = charged.length
  if (o.grace != null && graceCount !== o.grace) error('Confira o primeiro vencimento e a quantidade de pagamentos de juros.')
  const planned = charged.concat(rawDates.map(row=>row.date))
  const flex = Object.create(null)
  const validIndex = key => {
    const index=Number(key)
    if (!Number.isInteger(index) || index<1 || index>planned.length || String(index)!==key)
      error('A edição está fora do prazo do fluxo.')
    return index
  }
  for (const [key,day] of Object.entries(o.dates||{})) {
    validIndex(key)
    if (!cgDate(day) || day<=start || days(start,day)>22000) error('Informe um vencimento válido após a liberação.')
    flex[key]={date:day}
  }
  for (const [key,edit] of Object.entries(o.edits||{})) {
    const index=validIndex(key)
    if (!edit || !['interest','payment','principal'].includes(edit.key) || !money(edit.value) ||
        (edit.interest!=null && !money(edit.interest))) error('Informe uma edição válida, em reais.')
    if (bullet || (index<=graceCount && edit.key!=='payment')) error('Edite os pagamentos Price ou SAC. Na carência, ajuste o valor da parcela.')
    const item = flex[key] ||= {}
    item[edit.key]=roundReais(edit.value)
    if (edit.automatic) item.automatic=true
    if (edit.interest!=null && edit.key!=='interest') item.interest=roundReais(edit.interest)
    if (edit.key==='payment' && (edit.carry || edit.carregarJuros)) item.carregarJuros=true
  }
  // A taxa inversa exige prestações uniformes nas datas editadas. No
  // cálculo direto, applyFlex preserva o principal da linha remarcada.
  const recalendar = inverse || bullet
  const adjusted = planned.map((day,index)=>{
    const custom = flex[index+1]?.date
    const date = nextUseful(recalendar && custom || day)
    if (custom) planned[index] = custom
    return {date,days:days(start,date)}
  })
  for (let k=0;k<adjusted.length;k++)
    if (adjusted[k].date <= (k ? adjusted[k-1].date : start))
      error('Os vencimentos ajustados devem ser crescentes e não podem coincidir.')
  const dates=adjusted.slice(graceCount), graceDates=adjusted.slice(0,graceCount)
  let graceDays=0
  if (!bullet && !graceCount) {
    if (p===1) graceDays=Math.max(0,Math.min(rawDates[0].days,dates[0].days)-30)
    else {
      const end=shiftMonths(firstDue,-p)
      graceDays=end && end>start ? days(start,end) : 0
    }
  }
  const graceEnd=new Date(+cgDate(start)+DAY*graceDays).toISOString().slice(0,10)
  if (dates[0].date<=graceEnd) error('O primeiro vencimento deve ser posterior à carência.')
  return {o, start, n, term, system, planned, dates, graceDates, graceDays, graceEnd, nextUseful,
    flex: !recalendar && Object.keys(flex).length ? flex : null}
}

function expenses(o,gross) {
  const {fee,feePct,tariff,registry,insurancePct,other,financed={}}=o
  const fees={fee:feePct?giroFee(gross,fee):roundReais(fee),tariff:roundReais(tariff),
    registry:roundReais(registry),insurance:giroFee(gross,insurancePct),other:roundReais(other)}
  const sum = isFinanced => Object.entries(fees).reduce((v,[k,x])=>v+(!!financed[k]===isFinanced?x:0),0)
  return {fees,financedFees:sum(true),upfrontFees:sum(false),financeIof:o.taxMode!=='zero' && !!financed.iof}
}

// A taxa mensal de prestações iguais resolve VP = saldo financiado.
// Havendo pagamentos só de juros, o saldo ainda é integral ao fim deles.
function implicitRate(principal,payment,dates,offset) {
  const total=asCents(payment)*dates.length, funded=asCents(principal)
  if (total<funded) error('A soma das prestações é menor que o valor financiado. A taxa seria negativa.')
  if (total===funded) return 0
  const times=dates.map(d=>(d.days-offset)/30)
  const residual=r=>{
    const log=Math.log1p(r/100)
    let delta=(total-funded)/asCents(payment)
    for(const t of times) delta+=Math.expm1(-log*t)
    return delta
  }
  let lo=0,hi=20
  if (residual(hi)>1e-12) error('A parcela informada exige uma taxa acima de 20,00% ao mês.')
  if (times.length===1 && times[0]===1) return (total-funded)*100/funded
  for(let j=0;j<90;j++){
    const m=(lo+hi)/2
    if(m===lo||m===hi)break
    if(residual(m)>0)lo=m
    else hi=m
  }
  return (lo+hi)/2
}

// Geração do fluxo em centavos, inclusive distribuição acumulada do
// principal original para IOF, independente da capitalização dos juros.
function schedule(params,principal,rate,paymentTarget) {
  const {start,system,dates,graceDates,graceEnd,flex,nextUseful}=params
  const monthly=rate/100
  const logFactor=(from,to)=>Math.log1p(monthly)*days(from,to)/30
  let prior = graceDates.length ? graceDates.at(-1).date : graceEnd
  const logs = dates.map(d => { const log = logFactor(prior, d.date); prior = d.date; return log })
  prior = start
  const graceLogs = graceDates.map(d => { const log = logFactor(prior, d.date); prior = d.date; return log })

  // Como no giroOperation: arredonda-se o principal acumulado por vencimento, na distribuição teórica de Price, SAC e Bullet.
  const amortizationFractions = creditAmortizationFractions(system, logs)

  const opening = roundReais(principal * Math.exp(logFactor(start, graceEnd)))
  let balance = opening, originalBalance = principal, paid = 0, interestTotal = roundReais(opening - principal)
  const graceRows = graceDates.map((d, j) => {
    const interest = roundReais(balance * Math.expm1(graceLogs[j]))
    interestTotal = roundReais(interestTotal + interest)
    paid = roundReais(paid + interest)
    return { date: d.date, days: d.days, number: j + 1, interest, amortization: 0, originalAmortization: 0, payment: interest, balance, cumulative: paid, juros: true }
  })
  let rows = graceRows.concat(dates.map((d, k) => {
    let interest = roundReais(balance * Math.expm1(logs[k]))
    const last = k === dates.length - 1
    const fraction = amortizationFractions[k]
    const amortization = last ? balance : roundReais(roundReais(opening * fraction) - (opening - balance))
    balance = roundReais(balance - amortization)
    const originalAmortization = last ? originalBalance : roundReais(roundReais(principal * fraction) - (principal - originalBalance))
    originalBalance = roundReais(originalBalance - originalAmortization)
    // No modo inverso o valor informado é o compromisso contratual.
    // Concilie os centavos dos juros ao pagamento exato, preservando o
    // saldo e a distribuição do principal da Price de datas reais.
    if (paymentTarget != null) interest = roundReais(paymentTarget - amortization)
    const payment = roundReais(amortization + interest + 0)
    interestTotal = roundReais(interestTotal + interest)
    paid = roundReais(paid + payment)
    return { ...d, number: graceRows.length + k + 1, interest, amortization, originalAmortization, payment, balance: Math.max(0, balance), cumulative: paid }
  }))
  let earlyEnd = null
  if (flex) {
    const adjusted = applyFlex(rows, flex, { opening, principal, system, graceEnd, logFactor, nextUseful, start })
    if (!adjusted.ok) return adjusted
    rows = adjusted.rows; earlyEnd = adjusted.earlyEnd
    paid = 0; interestTotal = roundReais(opening - principal)
    for (const row of rows) {
      interestTotal = roundReais(interestTotal + row.interest)
      paid = roundReais(paid + row.payment)
      row.cumulative = paid
    }
  }
  if (!money(opening) || !money(paid) || rows.some(r => !money(r.payment) || r.amortization < -0.000001 || !money(r.interest))) {
    return fail('Condições fora do limite numérico ou com amortização negativa. Reduza taxa, prazo ou carência.')
  }
  return { ok: true, opening, rows, paid, interestTotal, earlyEnd }
}

// O IOF financiado altera o principal que dá origem ao próprio IOF.
// A taxa inversa, quando solicitada, também é apurada a cada iteração.
function calculate(params,gross,payment) {
  const {o,dates,graceDates}=params
  const costs=expenses(o,gross)
  const {upfrontFees,financedFees,financeIof}=costs
  const value=roundReais(gross+financedFees)
  // No limite do Simples, dois saldos podem liquidar o mesmo pedido.
  // Parta do crédito sem imposto para tentar primeiro a alíquota reduzida.
  let principal=financeIof && o.taxMode!=='simples' && money(o.seedBalance) && o.seedBalance>0 ? roundReais(o.seedBalance) : value
  for(let step=0;step<24;step++) {
    if(!money(principal)) error('Valor financiado fora do limite de cálculo.')
    const rate=payment==null?o.rate:implicitRate(principal,payment,dates,graceDates.at(-1)?.days||0)
    const flow=schedule(params,principal,rate,payment)
    if(!flow.ok) error(flow.error)
    const tax=creditFlowIof(principal,flow.rows,o.taxMode)
    const iof=tax.total
    const next=roundReais(value+iof)
    if(!financeIof || next===principal) {
      const net=roundReais(gross-upfrontFees-(financeIof?0:iof))
      return {flow,tax,net,principal,rate,costs,gross}
    }
    principal=next
  }
  error('Não foi possível fechar o saldo financiado e o IOF em centavos.')
}

function targetNet(params) {
  const {o}=params
  const fixed=expenses(o,0).upfrontFees
  const pct=((o.feePct && !o.financed?.fee?o.fee:0)+(!o.financed?.insurance?o.insurancePct:0))/100
  if(pct>=1) error('Os custos à vista consomem o valor bruto.')
  const wanted=asCents(o.amount)
  let gross=asCents(o.taxMode!=='simples' && money(o.seedGross) && o.seedGross>0 ? o.seedGross : (o.amount+fixed)/(1-pct)), lo=0, hi=Infinity
  for(let step=0;step<52;step++) {
    if(!money(gross/100)) error('O bruto necessário ultrapassa o limite de simulação.')
    const candidate=calculate(params,gross/100)
    const delta=wanted-asCents(candidate.net)
    if(!delta) return candidate
    if(delta>0) lo=gross
    else hi=gross
    if(hi-lo<=1) break
    const next=gross+Math.round(delta/(1-pct))
    gross=next>lo && next<hi?next:Math.floor((lo+hi)/2)
  }
  error('Não foi possível atingir o valor líquido em centavos. Confira os custos e o fluxo.')
}

function complete(params,result) {
  const {o,graceDays,planned}=params
  const {flow,tax,principal,net,rate,gross,costs}=result
  if(!(net>0))error('IOF e custos iniciais devem ser menores que o valor contratado.')
  const annual=creditCet(net,flow.rows)
  if(annual===null) error('CET fora do intervalo de cálculo do Painel. Confira os custos e os vencimentos.')
  const {fees,upfrontFees,financedFees,financeIof}=costs
  const capitalizedGrace=roundReais(flow.opening-principal)
  const start=Date.parse(o.date)
  let prev=0
  const rows=flow.rows.map((x,i)=>{
    const dc=x.days-prev
    const interestDays=dc-(i===0?graceDays:0)
    let du=0
    for(let d=prev+1;d<=x.days;d++) if(o.cal(new Date(start+d*DAY).toISOString().slice(0,10)))du++
    prev=x.days
    return {...x,juros:!!x.juros,n:x.number,iso:x.date,planned:planned[i],date:dmy(x.date),du,dc,
      rate:Math.expm1(Math.log1p(rate/100)*interestDays/30),years:x.days/365,
      principal:x.amortization,taxBase:x.originalAmortization,taxDays:Math.min(365,x.days)}
  })
  if(rows.at(-1).balance!==0 || rows.at(-1).jurosCarregados>0 ||
     asCents(flow.paid)!==asCents(principal)+asCents(flow.interestTotal))
    error('O fluxo não reconciliou juros e principal. Confira os ajustes.')
  const factors=rows.map((x,i)=>x.payment?(i?rows[i-1].balance:flow.opening)/x.payment:1)
  const lastEdit=Math.max(0,...Object.keys(o.edits||{}).map(Number))
  const capacity=globalThis.GiroMath.capacity(o,rows)
  return {gross,net,financedBalance:roundReais(principal),upfrontFees:roundReais(upfrontFees),financedFees:roundReais(financedFees),
    costs:roundReais(upfrontFees+financedFees),fees,...fees,financeIof,capitalizedGrace,graceDays,charges:roundReais(gross-net),
    total:flow.paid,paid:flow.paid,cost:roundReais(flow.paid-net),interest:flow.interestTotal,interestFloor:false,tax,
    payment:(rows.find(row=>!row.juros)||rows.at(-1)).payment,nextPayment:lastEdit?rows[lastEdit]?.payment??null:null,
    monthly:Math.expm1(Math.log1p(annual)/12)*100,cet:annual*100,rows,factors,capacity,earlyEnd:flow.earlyEnd}
}

function solve(raw) {
  const params=prepare(raw)
  const candidate=params.o.amountKind==='net'?targetNet(params):calculate(params,params.o.amount)
  return complete(params,candidate)
}

function rateFromPayment(raw,payment) {
  const params=prepare(raw,true)
  const {o}=params
  if(o.amountKind!=='gross')error('Informe o valor bruto para descobrir a taxa.')
  if(o.system!=='price')error('Para descobrir a taxa de parcelas iguais, use a Tabela Price.')
  if(o.adapt || o.cap || o.exceptions.length || Object.keys(o.edits||{}).length)
    error('Retire limites e edições de valores para calcular a taxa de parcelas iguais.')
  if(!money(payment) || !payment || roundReais(payment)!==payment)
    error('Informe uma parcela positiva com até duas casas decimais.')
  const candidate=calculate(params,o.amount,payment)
  return {rate:candidate.rate,s:complete(params,candidate)}
}
globalThis.PainelGiro=Object.freeze({solve,rateFromPayment,projection:prepare})
})()
