// Explicação do CET: o quadro refaz a conta da tela por outro caminho e fecha no centavo.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const {giroCetExemplo}=require('../dist/cet.js');
const ctx=vm.createContext({window:{},Intl});
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+f+'.js'),'utf8'),ctx,{filename:f+'.js'});
const base={painel:true,base:'dc',amount:1e6,amountKind:'gross',graceMonths:0,system:'price',period:1,date:'2026-12-24',rate:1.5,term:36,
  cal:ctx.calendarFor('Votorantim - SP',[],[],true),fee:0,tariff:0,other:0,registry:0,insurancePct:0,financed:{},taxMode:'pj'};
const M=vm.runInContext('GiroMath',ctx),n=t=>Math.round(Number(t.replace('R$\u00a0','').replaceAll('.','').replace(',','.'))*100);
const dias=(a,b)=>(Date.parse(b)-Date.parse(a))/864e5;
let casos=0;
for(const o of [{},{term:1},{term:3},{term:12},{term:48,system:'sac'},{system:'bullet',period:0},{graceMonths:6,payGrace:true},{graceMonths:6},{period:3},{rate:0},{rate:4},
  {fee:2,feePct:true,tariff:500},{fee:5000,financed:{fee:true,iof:true}},{amountKind:'net',amount:250000},...[1,2,3,4].flatMap(term=>[.57,1.13,2.4].map(rate=>({term,rate})))]){
  const p=ctx.giroLayout({...base,...o},o.term??36),s=M.solve({...p,edits:{},dates:{},prefix:[]}),x=giroCetExemplo(s,p.term);
  assert.equal(x.residuo,0,JSON.stringify(o));
  assert.equal('R$\u00a0'+x.total[2],x.liquido);assert.equal(n(x.total[1]),Math.round(s.total*100));assert.equal(n(x.liquido),Math.round(s.net*100));
  assert.equal(x.linhas.reduce((v,l)=>v+n(l[1]),0),Math.round(s.total*100));assert.equal(x.linhas.reduce((v,l)=>v+n(l[2]),0),Math.round(s.net*100));
  const pagas=s.rows.filter(r=>r.payment>0);
  assert.equal(x.linhas.length,pagas.length<=4?pagas.length:4);
  // Dias corridos pelas datas, sem usar o prazo que o motor guardou.
  const hoje=r=>r.payment/(1+s.cet/100)**(dias(p.date,r.iso)/365);
  assert(Math.abs(n(x.linhas[0][2])-Math.round(hoje(pagas[0])*100))<=1);
  assert(Math.abs(pagas.reduce((v,r)=>v+hoje(r),0)-s.net)<.02);
  casos++;
}
// O exemplo escrito na explicação fecha com o próprio enunciado.
assert.equal((110000/98000).toFixed(4),'1.1224');
const tela=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
assert.match(tela,/110\.000 ÷ 98\.000 = 1,1224\. O CET é <b>12,24% ao ano<\/b>/);
console.log('Explicação do CET OK · '+casos+' fluxos fecham com o valor líquido.');
