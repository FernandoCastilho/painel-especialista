/* global GiroMath, calendarFor, giroLayout */
// Validação do Giro pré sem rede, com dados fictícios e centavos inteiros.
// Casos de referência de giro-conta.test e praca-contrato.test na revisão
// 2d96b206761ae18a107194194c9b1da422969af0 e testes de integração com v22.
process.chdir(require('node:path').join(__dirname,'..'))
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
for(const f of ['estados','locais','referencias','calendar','fluxo','regras','motor','painel']){
  vm.runInThisContext(fs.readFileSync('dist/'+f+'.js','utf8'),{filename:f+'.js'})
}
const base={amount:250000,amountKind:'gross',fee:1000,tariff:500,rate:1.5,painel:true,base:'dc',date:'2026-12-15',cal:calendarFor('Sorocaba - SP'),term:36,graceMonths:6,months:30,grace:0}
const p={...base,months:60,term:60,graceMonths:0}



let count=0,lines=0
const cent=n=>Math.round(n*100)
const sum=(rows,fn)=>rows.reduce((v,row)=>v+cent(fn(row)),0)
const inspect=(s)=>{
  assert.equal(cent(s.cost),cent(s.interest)+cent(s.costs)+cent(s.tax.total))
  assert.equal(cent(s.total),cent(s.cost)+cent(s.net))
  assert.equal(cent(s.charges),cent(s.gross)-cent(s.net))
  assert.equal(cent(s.tax.total),cent(s.tax.extra)+cent(s.tax.daily))
  assert.equal(cent(s.financedBalance),cent(s.gross)+cent(s.financedFees)+(s.financeIof?cent(s.tax.total):0))
  assert.equal(cent(s.costs),cent(s.upfrontFees)+cent(s.financedFees))
  assert.equal(cent(s.costs),Object.values(s.fees).reduce((v,n)=>v+cent(n),0))
  assert.equal(sum(s.rows,x=>x.taxBase),cent(s.financedBalance))
  assert.equal(sum(s.rows,x=>x.principal),cent(s.financedBalance)+cent(s.capitalizedGrace))
  assert.equal(sum(s.rows,x=>x.payment),cent(s.total))
  assert.equal(sum(s.rows,x=>x.interest)+cent(s.capitalizedGrace),cent(s.interest))
  assert.equal(sum(s.rows,x=>x.jurosPagos??x.interest)+cent(s.capitalizedGrace),cent(s.interest))
  assert.equal(s.rows.at(-1).balance,0)
  assert.ok(Math.abs(s.rows.reduce((pv,x)=>pv+x.payment/(1+s.cet/100)**(x.days/365),0)-s.net)<.001)
  assert.ok(Math.abs((1+s.monthly/100)**12-1-s.cet/100)<1e-9)
  let days=0,balance=cent(s.financedBalance)+cent(s.capitalizedGrace)
  for(const x of s.rows) {
    days+=x.dc
    assert.equal(days,x.days)
    assert.ok(x.dc>0 && x.du>=0 && x.du<=x.dc)
    assert.equal(x.taxDays,Math.min(365,x.days))
    assert.equal(cent(x.principal)+cent(x.jurosPagos??x.interest),cent(x.payment))
    balance-=cent(x.principal)
    assert.equal(balance,cent(x.balance))
    lines++
  }
  count++
  return s
}
const solve=o=>inspect(GiroMath.solve({...base,...o}))
const pay=(value,carry=false)=>({key:'payment',value,carry})
const million={amount:1e6,fee:0,tariff:0,rate:2,date:'2026-11-21',cal:calendarFor('Nacional - BR'),term:24,months:24,graceMonths:0}
const ref=solve(million)
assert.deepEqual([ref.net,ref.payment,ref.cost,ref.interest,ref.tax.total],[972057.48,53046.05,301047.61,273105.09,27942.52])
const original=solve({})
assert.deepEqual([original.rows.length,original.rows[0].iso,original.rows.at(-1).iso,original.payment,original.net,original.interest,original.tax.total,original.cost,cent(original.cet)],
  [30,'2027-07-15','2029-12-17',11437.10,240319.45,93113.26,8180.55,102793.81,2268])
const paid=solve({payGrace:true,grace:6})
assert.deepEqual([paid.rows.length,paid.payment,paid.interest,paid.cost],[36,10449.34,86232.47,95913.02])
assert.ok(paid.rows.slice(0,6).every(r=>r.juros && r.principal===0 && r.taxBase===0))
const one={amount:100000,term:1,months:1,graceMonths:0,rate:2,fee:0,tariff:0,date:'2026-12-28',firstDue:'2027-01-25'}
for(const [city,due,pmt,tax,cet] of [['Nacional - BR','2027-01-25',101865.43,609.60,3780],['São Paulo - SP','2027-01-26',101932.69,617.80,3757]]){
  const r=solve({...one,cal:calendarFor(city)})
  assert.deepEqual([r.rows[0].iso,r.payment,r.tax.total,cent(r.cet)],[due,pmt,tax,cet])
}
const yearEnd=solve({...one,firstDue:'2026-12-31',date:'2026-11-30'})
assert.equal(yearEnd.rows[0].iso,'2027-01-04')
for(const system of ['price','sac']){
  const fixed={...million,system}
  const before=solve(fixed)
  const changed=solve({...fixed,edits:{5:pay(100000)}})
  assert.deepEqual(changed.rows.slice(0,4),before.rows.slice(0,4))
  assert.equal(changed.rows[4].payment,100000)
  const date=solve({...fixed,dates:{3:'2027-02-26'}})
  assert.equal(date.rows[2].principal,before.rows[2].principal)
  assert.ok(date.rows[2].interest>before.rows[2].interest)
  const carry=solve({...fixed,edits:{4:pay(1,true),5:pay(0,true),6:pay(100000)}})
  const [third,fourth,fifth,sixth]=carry.rows.slice(2,6)
  assert.equal(fifth.balance,third.balance)
  assert.equal(cent(fifth.jurosCarregados),cent(fourth.interest)+cent(fifth.interest)-100)
  assert.equal(sixth.jurosAnterioresPagos,fifth.jurosCarregados)
  assert.equal(cent(sixth.interest),cent(third.balance*(1.02**(sixth.dc/30)-1)))
  assert.throws(()=>solve({...fixed,edits:{4:pay(1)}}),/não cobre os juros/)
  const editable=solve({...fixed,edits:{2:{key:'principal',value:12345},3:{key:'interest',value:100},4:{key:'payment',value:50000,interest:2000}}})
  assert.deepEqual([editable.rows[1].principal,editable.rows[2].interest,editable.rows[3].principal],[12345,100,48000])
}
const early=solve({...million,edits:{6:pay(2e6)}})
assert.equal(early.rows.length,6)
assert.equal(early.earlyEnd.number,6)
assert.ok(early.rows[5].payment<2e6)
const tri={...million,term:24,graceMonths:6,payGrace:true,grace:2,period:3,months:6}
assert.deepEqual(solve(tri).rows.filter(x=>x.juros).map(x=>x.iso),['2027-02-22','2027-05-21'])
assert.ok(solve({...tri,edits:{1:pay(100000)}}).rows[0].principal>0)
const earlyGrace=solve({...tri,edits:{1:pay(2e6)}})
assert.equal(earlyGrace.earlyEnd.number,1)
assert.equal(earlyGrace.payment,earlyGrace.rows[0].payment)
const bullet={...million,system:'bullet',months:1,period:0}
const end=solve(bullet)
const coupons=solve({...bullet,period:3,grace:7})
assert.equal(end.tax.total,coupons.tax.total)
assert.ok(coupons.interest<end.interest && coupons.rows.length===8)
assert.equal(solve({...bullet,term:25,period:3,grace:8}).rows[0].iso,'2026-12-21')
assert.throws(()=>solve({...tri,term:25}),/múltiplo/)
assert.throws(()=>solve({...tri,period:5}),/periodicidade/)
assert.throws(()=>solve({dates:{2:'2027-07-12'}}),/vencimento/)
assert.throws(()=>solve({date:'2025-07-16'}),/17.07.2025/)
assert.throws(()=>solve({fee:101,feePct:true}),/100,00/)
assert.equal(solve({amount:30000,taxMode:'simples'}).tax.rate,274)
assert.equal(solve({amount:30000.01,taxMode:'simples'}).tax.rate,820)
assert.equal(solve({amount:30000,taxMode:'zero'}).tax.total,0)
// Adicional independente da diária, inclusive se financiado, segundo a opção informada.
const fiscal={...one,firstDue:'',date:'2026-12-16',taxMode:'adicional'}
const extra=solve(fiscal)
assert.deepEqual([extra.tax.total,extra.tax.extra,extra.tax.daily,extra.net],[380,380,0,99620])
const noTax=solve({...fiscal,taxMode:'zero',financed:{iof:true}})
assert.deepEqual([noTax.tax.total,noTax.tax.extra,noTax.financeIof,noTax.net],[0,0,false,100000])
assert.ok(noTax.cet<extra.cet)
const funded=solve({...fiscal,financed:{iof:true}})
assert.equal(funded.net,100000)
assert.equal(funded.financedBalance,100381.45)
assert.equal(cent(funded.tax.total),Math.round(cent(funded.financedBalance)*.0038))
assert.equal(solve({...fiscal,amount:99620,amountKind:'net'}).gross,100000)
assert.throws(()=>solve({...fiscal,taxMode:'inválido'}),/enquadramento/)
const split={...fiscal,amount:1001.32,rate:0,taxMode:'pj'}
for(const painel of [true,false]){
 const tx=GiroMath.solve({...base,...split,painel})
 assert.deepEqual([tx.rows[0].iso,tx.tax.extra,tx.tax.daily,tx.tax.total],['2027-01-18',3.81,2.70,6.51])
}
// Sem juros, a base do IOF deve coincidir linha a linha em Price e SAC,
// inclusive quando o principal acumulado termina em meio centavo.
for(const term of [12,24,36,48,60]){
 const zeroRate={...split,amount:250135.47,term,months:term}
 const price=solve({...zeroRate,system:'price'}),sac=solve({...zeroRate,system:'sac'})
 assert.deepEqual(price.rows,sac.rows)
 assert.deepEqual(price.tax,sac.tax)
 if(term===12)assert.equal(price.tax.total,5010)
 let cumulative=0
 for(const row of price.rows){
   cumulative+=cent(row.taxBase)
   assert.equal(cumulative,Math.floor((2*25013547*row.n+term)/(2*term)))
 }
}
const threshold={...fiscal,amount:29550,term:36,months:36,rate:1.5,taxMode:'simples'}
for(const settings of [{financed:{iof:true},seedBalance:30500},{amountKind:'net',seedGross:30500}]){
 const tx=solve({...threshold,...settings})
 assert.deepEqual([tx.net,tx.financedBalance,tx.tax.rate,tx.tax.total],[29550,29926.45,274,376.45])
}
const financedLimit=solve({...threshold,amount:30000,financed:{iof:true}})
assert.equal(financedLimit.tax.rate,820)
const budget=solve({...threshold,amount:29720,term:12,months:12,financed:{iof:true},adapt:true,cap:1050,
 exceptions:[{date:'2027-01',value:35000}]})
assert.deepEqual([budget.financedBalance,budget.tax.total,budget.tax.rate,budget.capacity.over.length],[29910.16,190.16,274,0])
// Referência independente nos quatro regimes, com e sem carência. O valor presente
// descontado pelo CET precisa coincidir com o líquido, verificado em inspect().
for(const taxMode of ['zero','adicional','simples','pj'])for(const finance of [true,false]){
 for(const graceMonths of [0,6])for(const payGrace of [true,false]){
   const q={...threshold,amount:20000,taxMode,graceMonths,months:36-graceMonths,payGrace,grace:payGrace?graceMonths:0,
     fee:150,tariff:120,financed:{iof:finance,fee:finance}}
   const s=solve(q)
   const fix=taxMode==='zero'?0:.0038
   const rate=taxMode==='pj'?.000082:taxMode==='simples'?.0000274:0
   const expected=s.rows.reduce((v,r)=>v+r.taxBase*Math.min(365,(Date.parse(r.iso)-Date.parse(q.date))/86400000)*rate,
     s.financedBalance*fix)
   assert.equal(cent(s.tax.total),Math.round(expected*100+1e-7))
   assert.equal(cent(s.cost),cent(s.interest)+27000+cent(s.tax.total))
 }
}
const finance={feePct:true,fee:.5,insurancePct:.25,other:100,registry:200,financed:{fee:true,insurance:true,iof:true}}
for(const term of [12,24,36,48,60]) for(const period of [1,2,3,4,6]) {
  for(const system of ['price','sac'])for(const payGrace of [false,true])for(const expenses of [{},finance]){
    const next=giroLayout({...base,...expenses,term,period,system,payGrace,graceMonths:period})
    const s=solve(next)
    const target=solve({...next,amountKind:'net',amount:s.net})
    assert.equal(target.net,s.net)
    if(expenses===finance){
      assert.equal(s.fee,1250)
      assert.equal(s.insurance,625)
      assert.equal(s.financedFees,1875)
      assert.equal(s.gross-s.net,800)
    }
  }
}
for(const expenses of [{},finance])for(const [g,paid] of [[0,false],[6,false],[6,true]])for(const dates of [{},{3:'2027-03-18'}]) {
  const params={...p,...expenses,graceMonths:g,term:60+g,payGrace:paid,grace:paid?g:0,dates:g && !paid?{}:dates}
  const result=GiroMath.rateFromPayment(params,5000)
  const s=inspect(result.s)
  const offset=s.rows[params.grace-1]?.days||0
  const pv=s.rows.slice(params.grace).reduce((v,x)=>v+x.payment/(1+result.rate/100)**((x.days-offset)/30),0)
  assert.ok(Math.abs(pv-s.financedBalance)<1e-5)
  assert.ok(s.rows.slice(params.grace).every(r=>r.payment===5000))
}
assert.throws(()=>GiroMath.rateFromPayment(p,3000),/menor/)
assert.throws(()=>GiroMath.rateFromPayment({...p,system:'sac'},5000),/Price/)
console.log('Motor do Painel · '+count+' fluxos e '+lines+' parcelas reconciliados.')
