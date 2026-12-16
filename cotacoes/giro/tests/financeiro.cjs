/* global GiroMath, calendarFor, recurringDueDates */
// Executar com node tests/financeiro.cjs ou informar o diretório dist no primeiro argumento.
// The official working-day predicate is an input. All other regular math is computed below.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../dist'));
for(const f of ['estados','locais','referencias','calendar','fluxo','motor']) vm.runInThisContext(fs.readFileSync(path.join(root,f+'.js'),'utf8'),{filename:f});
const {solve,reverse}=GiroMath;
const p={amount:250000,amountKind:'net',rate:1.5,months:48,grace:0,fee:1000,tariff:500,other:0,date:'2026-12-15',cal:calendarFor('Votorantim - SP',[]),base:'du',taxMode:'pj',edits:{},dates:{},prefix:[],cap:0,exceptions:[],adapt:false};
const stats={root,cases:{},rows:0,checks:0,failed:0,failedCases:0,failBy:{},firstFailures:{},maxPriceErrorInCents:{},maxCetErrorPP:0,maxPvErrorBRL:0,observations:{}};
let tag,group;
function run(g,name,fn){
 group=g;tag=name;stats.cases[g]=(stats.cases[g]||0)+1;
 const before=stats.failed;
 try{fn()}catch(e){fail('exception: '+e.message,e.stack?.split('\n')[1],'no exception')}
 if(stats.failed>before)stats.failedCases++;
}
function fail(key,got,expected){
 stats.failed++;let k=group+'/'+key;
 stats.failBy[k]=(stats.failBy[k]||0)+1;
 stats.firstFailures[k]??={tag,got,expected};
}
function eq(k,a,b){stats.checks++;if(a!==b)fail(k,a,b)}
function near(k,a,b,tol){stats.checks++;if(!(Math.abs(a-b)<=tol))fail(k,a,b)}
function reject(fn){try{fn();fail('expected rejection','accepted','RangeError')}catch(e){eq('rejection',e.name,'RangeError')}}
const sum=xs=>xs.reduce((t,x)=>t+x,0),c=x=>Math.round(x*100),round=x=>Math.round(x+1e-7);
const day=86400000,iso=d=>new Date(d).toISOString().slice(0,10);
const datesCache=new WeakMap();
function schedule(q){
 if(!datesCache.has(q.cal))datesCache.set(q.cal,new Map());
 const cache=datesCache.get(q.cal),key=q.date+JSON.stringify(q.dates);
 if(cache.has(key))return cache.get(key);
 let start=Date.parse(q.date),cur=start,ds=[],[y,m,d]=q.date.split('-').map(Number),du=0;
 for(let i=1;i<=144;i++){
  const last=new Date(Date.UTC(y,m+i,0)); last.setUTCDate(Math.min(d,last.getUTCDate()));
  let planned=q.dates[i]||iso(last),target=Date.parse(planned),bus=0,prev=cur;
  while(cur<target||!q.cal(iso(cur))){cur+=day;if(q.cal(iso(cur)))bus++}
  du+=bus;ds.push({n:i,planned,iso:iso(cur),dc:(cur-prev)/day,du:bus,business:du,days:(cur-start)/day});
 }
 cache.set(key,ds);return ds;
}
// Simula em centavos com arredondamento único do total do imposto.
function tax(q,A,principal,ds){
 const base=sum(principal),rate=q.taxMode==='zero'||q.taxMode==='adicional'?0:q.taxMode==='simples'&&A<=3000000?274:820;
 let acc=0,allocated=0,weighted=0;
 const bases=principal.map((v,i)=>{
  acc+=v;
  const pos=base===A?acc:Number((2n*BigInt(A)*BigInt(acc)+BigInt(base))/(2n*BigInt(base)));
  const part=pos-allocated;allocated=pos;weighted+=part*Math.min(365,ds[i].days);return part;
 });
 const amountFixed=q.taxMode==='zero'?0:A*38/10000;
 const extra=round(amountFixed);
 const daily=round(amountFixed+weighted*rate/10000000)-extra;
 return {extra,daily,bases,net:A-extra-daily-c(q.fee)-c(q.tariff)-c(q.other)};
}
// Price derived from all dated discount factors. Balance = PV of future instalments.
function model(q){
 const ds=schedule(q).slice(0,q.grace+q.months);
 const discount=ds.map(t=>(1+q.rate/100)**(-(q.base==='du'?t.business/21:q.base==='dc'?t.days/30:t.n)));
 const den=sum(discount.slice(q.grace));
 const tail=[];let subtotal=0;
 for(let i=ds.length-1;i>=0;i--){tail[i]=subtotal;if(i>=q.grace)subtotal+=discount[i]}
 function price(A){
  let last=A,posted=A,paid=0,peak=0;
  const pmt=A/den;
  const rows=ds.map((t,i)=>{
   const grace=i<q.grace,bal=grace?A/discount[i]:pmt*tail[i]/discount[i];
   const balance=round(bal),principal=grace?0:posted-balance;
   const payment=grace?0:q.rate===0?principal:q.base==='mensal'?round(pmt):round(pmt*(i+1-q.grace))-paid;
   const interest=grace?balance-posted:payment-principal;
   const theory={balance:bal,principal:grace?0:last-bal,payment:grace?0:pmt,interest:grace?bal-last:pmt-last+bal};
   last=bal;posted=balance;paid+=payment;peak=Math.max(peak,payment);
   return {balance,principal,payment,interest,theory};
  });
  return {A,rows,pmt,peak,...tax(q,A,rows.map(r=>r.principal),ds)};
 }
 function requested(){
  const wanted=c(q.amount);
  if(q.amountKind==='gross')return price(wanted);
  let low=wanted-1,hi=(wanted+c(q.fee)+c(q.tariff)+c(q.other))*2;
  if(q.taxMode==='simples'&&wanted<3000000&&price(3000000).net>=wanted)hi=3000000;
  while(hi-low>1){const mid=Math.floor((low+hi)/2);if(price(mid).net<wanted)low=mid;else hi=mid}
  return price(hi);
 }
 return {den,price,requested};
}
function audit(q,s,regular=true){
 const ds=schedule(q),A=c(s.gross),N=c(s.net),rows=s.rows;
 const ref=regular?model(q).requested():null;
 if(ref)eq('gross cents',A,ref.A);
 eq('requested cents',q.amountKind==='net'?N:A,c(q.amount));
 eq('size',rows.length,q.months+q.grace);
 const T=tax(q,A,rows.map(x=>c(x.principal)),ds);
 eq('IOF extra',s.tax.extra,T.extra/100);eq('IOF daily',s.tax.daily,T.daily/100);
 eq('IOF total',s.tax.total,(T.daily+T.extra)/100);eq('net',s.net,T.net/100);
 eq('charges',s.charges,(A-T.net)/100);
 let last=A,paid=0,interest=0;
 const periods=new Map();
 for(const [i,r] of rows.entries()){
  stats.rows++;
  const t=ds[i],pay=c(r.payment),am=c(r.principal),j=c(r.interest),end=c(r.balance);
  for(const k of ['iso','n','dc','du','planned'])eq(k,r[k],t[k]);
  eq('IOF base',r.taxBase,T.bases[i]/100);eq('IOF days',r.taxDays,Math.min(365,t.days));
  for(const k of ['payment','principal','interest','balance']){
   eq(k+' cents',r[k],c(r[k])/100);eq(k+' nonnegative',r[k]>=0,true);
   if(ref){
    const expected=ref.rows[i];
    eq('oracle '+k,c(r[k]),expected[k]);
    const delta=Math.abs(c(r[k])-expected.theory[k]);
    stats.maxPriceErrorInCents[k]=Math.max(stats.maxPriceErrorInCents[k]||0,delta);
    near('Price '+k,c(r[k]),expected.theory[k],({payment:1,principal:1,interest:2,balance:.5})[k]+1e-7);
   }
  }
  eq('conservation',end,last+j-pay);
  if(i<q.grace){eq('grace principal',am,0);eq('grace payment',pay,0)}
  else {eq('breakdown',pay,am+j);eq('amortization',am,last-end)}
  last=end;paid+=pay;interest+=j;
  const ym=t.iso.slice(0,7);
  const limit=q.exceptions.find(x=>!x.annual&&x.date===ym)?.value??q.exceptions.find(x=>x.annual&&x.date.slice(5)===ym.slice(5))?.value??(q.cap||null);
  periods.set(ym,{total:(periods.get(ym)?.total||0)+pay,limit,n:i+1});
 }
 eq('ending',last,0);eq('first',s.payment,rows[q.grace].payment);eq('sum paid',s.total,paid/100);
 eq('cost',s.cost,(paid-N)/100);eq('interest',s.interest,interest/100);eq('sum interest',interest,paid-A);
 eq('retained charges counted once',s.paid,paid/100);
 const over=[];
 eq('months',s.capacity.periods.length,periods.size);
 for(const [month,v] of periods){
  const actual=s.capacity.periods.find(x=>x.month===month);
  eq('period total',actual?.total,v.total/100);eq('period limit',actual?.limit,v.limit);
  if(v.limit!==null&&v.total>c(v.limit))over.push(v.n);
 }
 eq('over',JSON.stringify(s.capacity.over),JSON.stringify(over));
 eq('monthly peak',s.capacity.monthlyPeak?.total,Math.max(...[...periods.values()].map(x=>x.total))/100);
 if(q.adapt)eq('adapted within limits',over.length,0);
 const pv=y=>sum(rows.map((r,i)=>r.payment/(1+y)**(ds[i].days/365)));
 let lo=0,hi=1;
 while(pv(hi)>s.net&&hi<1e200)hi*=2;
 for(let i=0;i<80;i++){const mid=(lo+hi)/2;if(pv(mid)>s.net)lo=mid;else hi=mid}
 near('CET annual pp',s.cet,hi*100,1e-8);
 near('CET monthly pp',s.monthly,(Math.pow(1+hi,1/12)-1)*100,1e-8);
 near('PV BRL',pv(s.cet/100),s.net,1e-6);
 stats.maxPvErrorBRL=Math.max(stats.maxPvErrorBRL,Math.abs(pv(s.cet/100)-s.net));
 stats.maxCetErrorPP=Math.max(stats.maxCetErrorPP,Math.abs(s.cet-hi*100));
 return s;
}
const bases=['du','dc','mensal'],kinds=['net','gross'],modes=['pj','simples','zero','adicional'];
const name=q=>[q.base,q.amountKind,q.taxMode,q.amount,q.rate,q.grace,q.months,q.date,q.cap].join('|');
for(const base of bases)for(const amountKind of kinds)for(const grace of [0,3])for(const rate of [0,1.5])for(let months=12;months<=60;months++){
 const q={...p,base,amountKind,grace,rate,months};run('regular',name(q),()=>audit(q,solve(q)));
}
for(const base of bases)for(const amountKind of kinds)for(const taxMode of modes)for(const amount of [20000,250000])for(const [rate,grace,months,date] of [[0,0,12,'2026-12-15'],[1.5,0,36,'2026-12-15'],[1.5,3,48,'2026-12-15'],[2.19,6,60,'2026-12-30'],[1.78,12,24,'2027-01-29'],[.973,24,120,'2027-03-15']]){
 const q={...p,base,amountKind,taxMode,amount,rate,grace,months,date,other:73.25};
 run('extended',name(q),()=>audit(q,solve(q)));
}
// Uniform caps and no double due dates. A cumulative rounding can admit up
// to half a cent on the final total. Check the highest admissible cent.
function optimum(q,mode){
 const cap=c(q.cap),fits=v=>model(v).requested().peak<=cap;
 if(mode==='term'){
  for(let months=1;months<=120;months++)if(fits({...q,months}))return months;
  return null;
 }
 if(mode==='rate'){
  if(!fits({...q,rate:0}))return null;
  let lo=0,hi=20000001;
  while(hi-lo>1){
   const m=Math.floor((lo+hi)/2);
   if(fits({...q,rate:m/1e6}))lo=m;else hi=m;
  }
  // Busca independente em seis casas. A proposta precisa caber em
  // centésimos de ponto percentual, inclusive quando o teto não é exato.
  return Math.floor(lo/10000)/100;
 }
 const t=model(q);
 let a=Math.ceil((cap+(q.base==='mensal'&&q.rate>0?.5:.5/q.months))*t.den)-1;
 while(t.price(a).peak>cap)a--;
 if(q.amountKind==='gross')return a/100;
 return Math.max(t.price(a).net,q.taxMode==='simples'&&a>3e6?t.price(3e6).net:0)/100;
}
const observe=stats.observations;
for(const base of bases)for(const amountKind of kinds)for(const taxMode of modes)for(const [amount,months,rate,grace,cap] of [[250000,60,1.5,0,5000],[250000,48,1.5,3,8000],[20000,36,2,6,650],[250000,36,2.1,0,3500]])for(const mode of ['term','rate','amount']){
 const q={...p,base,amountKind,taxMode,amount,months,rate,grace,cap};
 run('reverse',mode+'|'+name(q),()=>{
  const expected=optimum(q,mode);let ans;
  try{ans=reverse(q,mode)}catch(e){if(e.name==='RangeError'&&expected===null){eq('infeasible',expected,null);return}throw e}
  const key=mode==='term'?'months':mode;
  eq('optimum '+mode,ans[key],expected);
  if(base==='du'&&amountKind==='net'&&taxMode==='pj'&&cap===5000)observe['reference '+mode]={engine:ans[key],independent:expected};
  eq('cap respected',ans.s.capacity.over.length,0);
  audit({...q,[key]:ans[key]},ans.s);
 });
}
for(const amount of [29999.99,30000,30000.01])for(const taxMode of modes){
 const q={...p,amountKind:'gross',amount,taxMode};run('threshold',name(q),()=>audit(q,solve(q)));
}
for(const change of [{amount:0},{amount:-1},{rate:20.01},{rate:-1},{months:0},{months:121},{months:1.5},{grace:-1},{grace:25},{fee:-1},{amount:100,amountKind:'gross'},{date:'2026-02-29'},{date:'2025-07-16'},{taxMode:'inválido'},{cap:-.01},{dates:{1:'2027-02-15'}},{dates:{3:'2027-04-31'}},{dates:{1:'2026-12-15'}},{edits:{2:{key:'payment',value:1}}},{edits:{48:{key:'principal',value:10}}},{edits:{1:{key:'interest',value:-1}}}])run('reject',JSON.stringify(change),()=>reject(()=>solve({...p,...change})));
for(const [date,want,city,extra] of [['2026-11-25','2026-12-28'],['2026-12-01','2027-01-04'],['2026-11-08','2026-12-09'],['2026-11-08','2026-12-08','Sorocaba - SP'],['2026-11-08','2026-12-10',null,['2026-12-09']],['2027-02-26','2027-03-29'],['2027-06-09','2027-07-12'],['2026-12-31','2027-02-01'],['2027-12-31','2028-01-31'],['2027-01-08','2027-02-10']]){
 run('calendar',date+' '+want,()=>eq('effective date',solve({...p,date,cal:calendarFor(city||'Votorantim - SP',extra||[])}).rows[0].iso,want));
}
const ex=(label,fn)=>run('audit',label,fn);
const verify=q=>audit(q,solve(q),false);
const clean={...p,fee:0,tariff:0};
ex('reference',()=>{
 const s=audit(p,solve(p));
 observe.reference=[s.gross,s.tax.total,s.net,s.total,s.interest,s.cost,s.cet];
 eq('v18 figures',JSON.stringify(observe.reference.slice(0,6)),JSON.stringify([259604.86,8104.86,250000,364461.38,104856.52,114461.38]));
 eq('v18 CET',c(s.cet),2177);
});
ex('01 negative',()=>{
 const q={...clean,months:60,amountKind:'gross',rate:2.5};
 const prefix=solve(q).factors.slice(0,2),dates=recurringDueDates('2027-03-31',3,60);
 for(const edits of [{},{3:{key:'interest',value:0}}])reject(()=>solve({...q,edits,prefix,dates}));
});
for(const months of [12,24,36,48,60])ex('02 from '+months,()=>{
 const q={...clean,months,date:'2027-01-26',rate:1,cap:5000};
 const ans=reverse(q,'term');eq('term invariant',ans.months,76);
 audit({...q,months:ans.months,adapt:ans.adapt},ans.s,false);
 (observe.terms??=[]).push(ans.months);
});
const seasonal={...p,cap:10000,exceptions:[{date:'2028-03',annual:false,value:2500}],adapt:true};
ex('03 seasonal',()=>{
 const s=verify(seasonal);eq('March cap',s.rows[14].payment<=2500,true);
 observe.seasonal=[s.net,s.rows[14].payment,s.capacity.monthlyPeak.total];
});
for(const mode of ['rate','amount','term'])ex('03 '+mode,()=>{
 const ans=reverse(seasonal,mode);
 const key=mode==='term'?'months':mode;
 eq('feasible '+mode,mode==='term'?ans.months<=48:ans[key]>=seasonal[key],true);
 audit({...seasonal,[key]:ans[key]},ans.s,false);
 observe['seasonal '+mode]=ans[key];
});
ex('04 locks',()=>{
 const s=verify({...p,months:36,amountKind:'gross',edits:{1:{key:'principal',value:5000,interest:2000}}});
 eq('combined locks',s.rows[0].payment,7000);eq('fixed interest',s.rows[0].interest,2000);
});
ex('05 past frozen with locked amounts',()=>{
 const q={...p,edits:{2:{key:'principal',value:5000}}},s=verify(q);
 const fixed={1:{key:'payment',value:s.rows[0].payment},2:{...q.edits[2],interest:s.rows[1].interest}};
 const after=verify({...q,edits:fixed,dates:recurringDueDates('2027-03-31',3,48),prefix:s.factors.slice(0,2)});
 for(let i=0;i<2;i++)eq('previous',after.rows[i].payment,s.rows[i].payment);
});
ex('06 double',()=>{
 const q={...p,date:'2026-12-30'},s=verify(q);
 const march=s.rows.filter(x=>x.iso.startsWith('2027-03'));
 eq('March count',march.length,2);eq('March max',s.capacity.monthlyPeak.total,sum(march.map(x=>c(x.payment)))/100);
 observe.double=march.map(r=>r.payment);
});
ex('07 precedence',()=>{
 const q={...clean,months:99,cap:5000,exceptions:[{date:'2027-01',annual:true,value:2000},{date:'2028-01',annual:false,value:3000}]};
 const s=verify(q);
 eq('annual',s.capacity.periods[0].limit,2000);eq('specific',s.capacity.periods[12].limit,3000);
});
ex('08 extension',()=>{
 const s=verify({...p,dates:{48:'2032-12-15'},prefix:solve(p).factors.slice(0,47)});
 eq('maturity',s.rows.at(-1).iso,'2032-12-15');observe.last=s.rows.at(-1).payment;
});
ex('09 waiver',()=>{
 const a=solve(p),b=verify({...p,cap:8000,edits:{3:{key:'interest',value:0}}});
 eq('waiver',b.rows[2].interest,0);eq('less cost',b.cost<a.cost,true);observe.waiver=[c(a.cost-b.cost)/100,b.cet];
});
ex('10 explicit holiday',()=>{
 const s=verify({...p,months:12,date:'2026-01-02',cal:calendarFor('Itu - SP',['2026-02-02'])});
 eq('Itu',s.rows[0].iso,'2026-02-03');
});
ex('odd cents',()=>{
 const s=verify({...p,date:'2026-12-30',cap:12000.01,adapt:true});
 eq('odd monthly cap',s.capacity.monthlyPeak.total<=12000.01,true);
 observe.odd=s.rows.slice(1,3).map(x=>x.payment);
});
console.log(JSON.stringify(stats,null,2));if(stats.failed)process.exitCode=1;
