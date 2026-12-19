/* global GiroMath, calendarFor */
// Executar com node tests/taxa.cjs. Dados fictícios, sem acesso à rede.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../dist'));
for(const f of ['estados','locais','referencias','calendar','fluxo','motor'])
  vm.runInThisContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),{filename:f});
const {solve,rateFromPayment}=GiroMath;
const cal=calendarFor('Votorantim - SP');
const example={amount:250000,months:60,grace:0,date:'2026-09-08',base:'mensal',cal};
const ct=x=>Math.round(100*x);
const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<=tol,a+' ≠ '+b+' ± '+tol);
let cases=0,refused=0;
function check(input,payment){
  const p={...example,...input}, {rate,s}=rateFromPayment(p,payment);
  assert.ok(rate>=0&&rate<=20);
  assert.equal(s.interestFloor,false);
  assert.deepEqual(s,solve({...p,rate}));
  assert.equal(s.rows.length,p.months+p.grace);
  assert.equal(s.total,ct(payment)*p.months/100);
  assert.equal(s.interest,(ct(payment)*p.months-ct(p.amount))/100);
  assert.equal(s.gross,p.amount);
  assert.equal(s.rows.at(-1).balance,0);
  let balance=ct(p.amount),business=0,pv=0,net=0;
  for(const row of s.rows){
    assert.equal(row.payment,row.n<=p.grace?0:payment);
    assert.ok(row.principal>=0&&row.interest>=0);
    balance+=ct(row.interest)-ct(row.payment);
    assert.equal(ct(row.balance),balance);
    business+=row.du;
    const days=(Date.parse(row.iso)-Date.parse(p.date))/86400000;
    const periods=p.base==='du'?business/21:p.base==='dc'?days/30:row.n;
    pv+=row.payment/(1+rate/100)**periods;
    net+=row.payment/(1+s.cet/100)**(days/365);
  }
  near(pv,p.amount,Math.max(1e-8,p.amount*5e-14));
  near(net,s.net,Math.max(1e-8,s.net*5e-14));
  cases++;
  return {rate,s};
}
function reject(input,payment,pattern){
  assert.throws(()=>rateFromPayment({...example,...input},payment),
    e=>e instanceof RangeError&&(!pattern||pattern.test(e.message)));
  refused++;
}

// Referências calculadas pela fórmula fechada da Price em precisão decimal.
const reference=check({},5000);
near(reference.rate,0.61834131612539633,1e-14);
assert.equal(reference.s.interest,50000);
near(check({amount:123456.78,months:12,grace:3},12345.67).rate,1.961826415601584,1e-14);
near(check({amount:999999999.99,months:100},10000000).rate,1.9801980198153124e-11,1e-23);
near(check({amount:1e9,months:120,grace:24},12356078954.40).rate,18.99999999999887,1e-13);
near(check({months:120},50000).rate,19.99999999370087,1e-13);
reject({months:120},50000.01,/20,00%/);
const one={amount:100000000,months:1};
assert.equal(check(one,120000000).rate,20);
near(check(one,119999999.99).rate,19.99999999,1e-13);
reject(one,120000000.01,/20,00%/);
const semJuros=check({amount:300000,grace:24},5000);assert.equal(semJuros.rate,0);
assert.ok(semJuros.s.tax.total>0&&semJuros.s.net<300000); // IOF PJ geral sempre entra
reject({amount:300000.01},5000,/negativa/);

// A liberação antecede duas capitalizações e o feriado de 8/12 em Votorantim.
const du={base:'du',grace:2};
const dated=check(du,5000);
assert.equal(dated.s.rows[2].planned,'2026-12-08');
assert.equal(dated.s.rows[2].iso,'2026-12-09');
assert.ok(dated.s.rows[1].balance>dated.s.rows[0].balance);
near(dated.rate,0.5865135716609158,1e-12);
assert.equal(dated.s.tax.total,8031.03);
const charges=check({...du,fee:1000,tariff:500,other:73.25},5000);
assert.equal(charges.rate,dated.rate);
assert.equal(charges.s.net,240395.72);
assert.ok(charges.s.cet>dated.s.cet);
const holiday=check({...du,cal:calendarFor('Votorantim - SP',['2026-12-09'])},5000);
assert.equal(holiday.s.rows[2].iso,'2026-12-10');
assert.notEqual(holiday.rate,dated.rate);
const pair={base:'du',date:'2026-12-30'};
const march=check(pair,5000);
assert.equal(march.s.capacity.monthlyPeak.total,10000);
assert.ok(check({...pair,dates:{1:'2027-02-03'}},5000).rate<march.rate);
assert.ok(check({base:'dc',grace:2},5000).rate<dated.rate);

// A taxa da primeira parcela arredondada pode diferir da original, mas o
// fluxo inverso deve repetir a prestação em todos os vencimentos, até o fim.
for(const base of ['du','dc','mensal'])for(const grace of [0,3,24])
  for(const months of [1,2,12,48,60,120])for(const rate of [0.01,0.67,1.5]){
    const p={...example,base,grace,months,rate,amount:23456.78};
    const original=solve(p);
    const ans=check(p,original.payment);
    near(ans.rate,rate,0.00006);
    assert.equal(ans.s.tax.rate,820); // IOF PJ geral fixo
  }

// Vencimentos irregulares e juros acima da parcela impedem manter a série.
reject({base:'du',months:120},20000,/fixa/);
reject({base:'dc',dates:{1:'2026-11-06'}},10000,/juros/);
reject({dates:{1:'2026-11-08'}},5000,/vencimento/);
for(const change of [{amountKind:'net'},{cap:5000},{exceptions:[{date:'2027-01',value:5000}]},
  {prefix:[1]},{adapt:true},{edits:{1:{key:'interest',value:300}}},{amount:0},{months:0},
  {months:121},{months:1.5},{grace:25},{fee:250000},{amount:250000.001}])reject(change,5000);
for(const invalid of [0,-1,NaN,Infinity,5000.001,'5000'])reject({},invalid);
console.log('Taxa por parcela · '+cases+' fluxos conferidos, '+refused+' entradas recusadas corretamente.');
