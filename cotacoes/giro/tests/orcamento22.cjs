/* global GiroMath, calendarFor, giroLayout, giroPct */
// Casos de caixa do Giro pré. As propostas são reaplicadas exatamente como na tela.
process.chdir(require('node:path').join(__dirname,'../dist'));
const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras']) vm.runInThisContext(fs.readFileSync(f+".js","utf8"),{filename:f+".js"});
const baseP=giroLayout({amount:250000,amountKind:"gross",fee:1000,tariff:500,other:0,registry:0,insurancePct:0,financed:{},rate:1.5,term:36,system:"price",period:1,graceMonths:6,payGrace:false,taxMode:"pj",base:"dc",painel:true,cal:calendarFor("Sorocaba - SP"),date:"2026-12-15",exceptions:[],cap:12000,edits:{},dates:{}});
const cents=n=>Math.round(n*100);
let cases=0;
function check(p,s){
  assert.equal(cents(p.amountKind==='net'?s.net:s.gross),cents(p.amount));
  assert.equal(s.rows.at(-1).balance,0);
  assert.equal(cents(s.interest)+cents(s.costs)+cents(s.tax.total),cents(s.cost));
  assert.equal(cents(s.total)-cents(s.net),cents(s.cost));
  const usage={};
  for(const row of s.rows){
    const ym=row.iso.slice(0,7);
    usage[ym]=(usage[ym]||0)+cents(row.payment);
  }
  for(const [month,value] of Object.entries(usage)){
    const ex=p.exceptions.find(x=>!x.annual&&x.date===month)||p.exceptions.find(x=>x.annual&&x.date.slice(5)===month.slice(5));
    if(ex||p.cap)assert(value<=cents(ex?.value??p.cap));
  }
  assert.equal(s.capacity.over.length,0);
  cases++;
}
function suggestions(p,modes=['term','rate','amount']){
  const results={};
  for(const mode of modes){
    const suggestion=GiroMath.reverse(p,mode);
    const q=giroLayout({...p,amount:suggestion.amount,rate:suggestion.rate,adapt:suggestion.adapt,edits:{},dates:{}},suggestion.term);
    const s=GiroMath.solve(q);
    assert.equal(q.months,suggestion.months);
    assert.deepEqual(s.rows,suggestion.s.rows);
    check(q,s);
    results[mode]=suggestion;
  }
  return results;
}
const base=GiroMath.solve(baseP);
assert.equal(base.payment,11437.10);
assert.equal(base.cost,102793.81);
assert.equal(suggestions(baseP).term.term,35);
const small=giroLayout({...baseP,rate:.5,cap:5000,term:60,graceMonths:0});
const options=suggestions(small);
assert.equal(options.term.term,58);
assert.equal(giroPct(options.rate.rate),'0,60%');
assert.equal(options.rate.s.capacity.monthlyPeak.total,4986.98);
const negociacao={...small,date:'2026-12-16',fee:0,tariff:0};
const oferta=suggestions(negociacao,['rate']).rate;
assert.equal(oferta.rate,.60);
assert.equal(oferta.s.payment,4986.78);
assert.equal(oferta.s.capacity.monthlyPeak.total,4986.79);
assert.equal(GiroMath.solve({...negociacao,rate:.61}).capacity.monthlyPeak.total,5001.24);
const contrato=GiroMath.rateFromPayment({...negociacao,cap:0},5000);
assert.ok(contrato.rate>.6091&&contrato.rate<.6092);
assert.equal(contrato.s.total,300000);
assert.ok(contrato.s.rows.every(r=>r.payment===5000));
assert.equal(GiroMath.rateFromPayment({...small,cap:0},5000).s.total,300000);
assert.equal(suggestions(giroLayout({...baseP,system:'sac'})).term.term,42);
const quarterly=giroLayout({...baseP,period:3,graceMonths:4,payGrace:true,term:34,cap:35000});
const q=suggestions(quarterly);
assert.equal(q.term.term%3,1);
assert.equal(q.term.months,(q.term.term-4)/3);
assert.equal(q.term.s.rows.length,q.term.months+2);
suggestions(giroLayout({...baseP,system:'bullet',period:3,cap:275000}));
suggestions(giroLayout({...baseP,system:'bullet',period:0,cap:490000}));
assert.throws(()=>GiroMath.reverse({...small,cap:2},'term'),/600/);
assert.throws(()=>GiroMath.reverse({...small,cap:2},'rate'),/juros zero/);
assert.throws(()=>GiroMath.solve({...baseP,cap:1,adapt:true}),/limites/);
for(const amountKind of ['gross','net'])for(const financed of [{},{iof:true,fee:true}]){
  for(const date of ['2026-12-15','2026-12-30','2026-12-28'])for(const system of ['price','sac']){
    const seasonal=date==='2026-12-15';
    const p=giroLayout({...baseP,amountKind,date,system,financed,graceMonths:0,term:48,cap:seasonal?10000:12000,
      exceptions:seasonal?[{date:'2028-03',value:2500}]:[],adapt:true});
    const s=GiroMath.solve(p);
    check(p,s);
    if(!seasonal)assert(s.rows.length>s.capacity.periods.length);
    if(seasonal&&system==='price'&&amountKind==='net'&&financed.iof)suggestions(p);
  }
}
const manual=giroLayout({...baseP,graceMonths:0,term:48,cap:10000,edits:{1:{key:'payment',value:8500}},exceptions:[{date:'2028-03',value:2500}],adapt:true});
const test=GiroMath.solve(manual);
check(manual,test);
assert.equal(test.rows[0].payment,8500);
assert.throws(()=>GiroMath.solve({...manual,cap:8000}),/editada/);
console.log('Limites e cenários de caixa conferidos no Painel · '+cases+' fluxos.');
