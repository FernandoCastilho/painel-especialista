// Valores fictícios e os mesmos motores usados pela página.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const nodes={},$=id=>nodes[id]??={},text=id=>$(id).textContent;
const cash=v=>'R$ '+v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const ctx=vm.createContext({window:{},plan:{},cash,$,put:(id,t)=>$(id).textContent=t,operation:null,current:null});
const load=f=>vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+f+'.js'),'utf8'),ctx,{filename:f+'.js'});
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras','executivo','totais27'])load(f);
const base={painel:true,base:'dc',amount:250000,amountKind:'gross',term:36,graceMonths:0,system:'price',period:1,date:'2026-12-16',
  cal:ctx.calendarFor('Sorocaba - SP',[],[],true),rate:1.5,fee:0,tariff:0,other:0,registry:0,insurancePct:0,financed:{},taxMode:'pj'};
const ct=x=>Math.round(x*100);
function render(opts={},payment){
  const p=ctx.operation=ctx.giroLayout({...base,...opts});
  ctx.plan.findRate=!!payment;
  const s=ctx.current=payment?ctx.GiroMath.rateFromPayment(p,payment).s:ctx.GiroMath.solve(p);
  const payments=s.rows.reduce((sum,row)=>sum+ct(row.payment),0);
  const upfront=ct(s.gross)-ct(s.net),funded=ct(s.financedBalance??s.gross)-ct(s.gross);
  const other=ct(s.cost)-ct(s.interest)-ct(s.tax.total);
  ctx.window.refreshTotals27();
  assert.equal(text('totalPaid27'),cash((payments+upfront)/100));
  assert.equal(text('totalPaid27'),cash((ct(s.gross)+ct(s.cost))/100));
  assert.equal(text('expenseUpfront'),cash(upfront/100));
  assert.equal(text('expenseFinanced'),cash(funded/100));
  assert.equal(text('expenseTotal'),cash((other+ct(s.tax.total))/100));
  assert.equal(text('annualCet27'),ctx.giroPct(s.cet,true));
  for(const [key,cost] of [['Interest',ct(s.interest)],['Tax',ct(s.tax.total)],['Other',other]]){
    assert.equal(text('cost'+key+'27'),cash(cost/100));
    assert.equal(text('share'+key+'27'),ctx.giroPct(s.cost?100*cost/ct(s.cost):0,true));
  }
  return s;
}
assert.equal(text('totalPaid27'),'—');
const initial=render();
assert.equal(text('paymentNote27'),'1ª de 36 · 18/01/2027');
assert.equal(text('totalPaid27'),'R$ 334.155,13');
assert.equal(text('annualCet27'),'22,50%');
// Liberação em dezembro com primeiro período de 31 dias e sem carência.
// O dia incorporado é parte dos juros totais e do saldo a amortizar.
assert.equal($('graceCostLine27').hidden,false);
assert.equal(text('graceCost27'),'R$ 124,10');
assert.equal(initial.graceDays,1);
assert.equal(initial.rows.reduce((sum,r)=>sum+ct(r.interest),12410),ct(initial.interest));
assert.equal(initial.rows.reduce((sum,r)=>sum+ct(r.principal),-12410),ct(initial.financedBalance));
render({date:'2026-11-16'});
assert.equal($('graceCostLine27').hidden,true);
assert.equal(text('graceCost27'),'');
const mixed={amountKind:'net',graceMonths:6,fee:2,feePct:true,insurancePct:1.5,financed:{insurance:true,iof:true},tariff:400,other:100};
render(mixed);
assert.equal(text('expenseUpfront'),'R$ 5.612,24');
assert.equal(text('expenseFinanced'),'R$ 12.611,08');
assert.equal(text('totalPaid27'),'R$ 373.695,64');
assert.equal(text('feeInReais'),'R$ 5.112,24');
assert.equal(text('insuranceInReais'),'R$ 3.834,18');
assert.equal(text('graceCost27'),'R$ 25.354,92');
assert.equal($('graceCostLine27').hidden,false);
render({system:'sac',graceMonths:6,payGrace:true,fee:200,financed:{fee:true,iof:true}});
assert.match(text('paymentNote27'),/6 parcelas de juros/);
assert.equal(text('totalPaidNote27'),'Soma dos pagamentos');
for(const id of ['feeInReais','insuranceInReais','graceCostLine27'])assert.equal($(id).hidden,true);
render({dates:{1:'2027-01-20'},edits:{5:{key:'payment',value:350000}}});
assert.equal(text('paymentNote27'),'1ª de 5 · 20/01/2027');
render({term:12,system:'bullet',period:3});
assert.match(text('paymentNote27'),/^Quitação em/);
render({rate:0,taxMode:'zero'});
assert.equal(text('shareOther27'),'0,00%');
render({painel:false,base:'mensal',grace:3,fee:1.01,tariff:2.02,other:3.03});
assert.equal(text('costOther27'),'R$ 6,06');
assert.equal($('graceCostLine27').hidden,false);
render({fee:300,financed:{iof:true}},10000);
assert.match(text('paymentNote27'),/^36 × R\$ 10.000,00/);
render(mixed);
ctx.current=null;
ctx.window.refreshTotals27();
for(const node of Object.values(nodes))assert.ok(['','—'].includes(node.textContent)||node.hidden);
console.log('Quadros 02 e 03 conferidos em centavos nos modos direto e inverso.');
