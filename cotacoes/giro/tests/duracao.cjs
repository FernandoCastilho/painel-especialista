// Prazo médio e duration: dados fictícios, refeitos aqui por outro caminho.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const ctx=vm.createContext({window:{},Intl});
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras','executivo'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+f+'.js'),'utf8'),ctx,{filename:f+'.js'});
const base={painel:true,base:'dc',amount:1e6,amountKind:'gross',graceMonths:0,system:'price',period:1,date:'2026-12-24',rate:1.5,
  cal:ctx.calendarFor('Votorantim - SP',[],[],true),fee:0,tariff:0,other:0,registry:0,insurancePct:0,financed:{},taxMode:'pj'};
const perto=(a,b,folga,texto)=>assert(Math.abs(a-b)<=folga,texto+': '+a+' x '+b);
function medir(o,edits={}){
  const p=ctx.giroLayout({...base,...o},o.term),s=vm.runInContext('GiroMath',ctx).solve({...p,edits,dates:{},prefix:[]});
  const m=ctx.giroTempoMedio({...p,s}),i=p.rate/100,dias=r=>(Date.UTC(...r.iso.split('-').map((n,k)=>k===1?n-1:+n))-Date.UTC(...p.date.split('-').map((n,k)=>k===1?n-1:+n)))/864e5;
  const soma=f=>s.rows.reduce((t,r)=>t+f(r),0),mes=r=>dias(r)/365*12,hoje=r=>r.payment/(1+i)**(dias(r)/30);
  perto(m.medio,soma(r=>r.principal*mes(r))/soma(r=>r.principal),1e-9,'Prazo médio');
  perto(m.duration,soma(r=>hoje(r)*mes(r))/soma(hoje),1e-9,'Duration');
  // As parcelas trazidas a valor presente pela taxa da operação voltam ao saldo financiado.
  if(!Object.keys(edits).length)perto(soma(hoje),s.financedBalance,.05,'Valor presente');
  assert(m.duration<=m.medio+1e-9&&m.duration>0&&m.medio<=mes(s.rows.at(-1))+1e-9);
  return m;
}
let casos=0;
for(const rate of [0,.8,1.5,3])for(const term of [12,24,36,60])for(const [system,period] of [['price',1],['price',3],['sac',1],['sac',2],['bullet',0],['bullet',1]])
  for(const [graceMonths,payGrace] of system==='bullet'?[[0]]:[[0],[6,false],[6,true]]){medir({rate,term,system,period,graceMonths,payGrace});casos++}
const um=n=>ctx.giroMeses(n);
vm.runInContext('globalThis.giroMeses=giroMeses',ctx);
for(const [term,medio,duration] of [[24,'13,2 meses','11,8 meses'],[36,'20,1 meses','16,9 meses'],[60,'35,0 meses','26,1 meses']]){
  const m=medir({term});assert.deepEqual([um(m.medio),um(m.duration)],[medio,duration]);
}
// Pagamento único: as duas medidas são o próprio prazo. O valor do crédito não muda nada.
const unico=medir({term:36,system:'bullet',period:0});assert.deepEqual([um(unico.medio),um(unico.duration)],['36,0 meses','36,0 meses']);
const a=medir({term:36}),b=medir({term:36,amount:5e7});perto(a.medio,b.medio,1e-4,'Valor');perto(a.duration,b.duration,1e-4,'Valor');
medir({term:36},{12:{key:'payment',value:90000}});
assert.equal(um(NaN),'—');
console.log('Prazo médio e duration OK · '+casos+' fluxos conferidos.');
