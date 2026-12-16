const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict'), path=require('node:path');
const elements=new Map();
class El{
  constructor(){
    this.children=[];this.classes=new Set();this.scrollLeft=this.scrollTop=0;
    this.classList={add:k=>this.classes.add(k),toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)};
  }
  set id(k){elements.set(k,this)}
  append(...els){this.children.push(...els)}
  before(){}after(){}setAttribute(k,v){this[k]=v}removeAttribute(k){delete this[k]}
  querySelector(k){if(k==='input:checked')return null;return this.node??=new El()}
  set innerHTML(html){
    this.html=html;
    this.rows=[...html.matchAll(/<tr data-term="(\d+)"/g)].map(m=>Object.assign(new El(),{dataset:{term:m[1]}}));
  }
  get innerHTML(){return this.html}
  querySelectorAll(){return this.rows}
}
function el(k){if(!elements.has(k))new El().id=k;return elements.get(k)}
const fmt=x=>x.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const ctx=vm.createContext({document:{getElementById:el,createElement:()=>new El()},fmt,cash:n=>'R$ '+fmt(n),
  expanded:false,flowOverrides:()=>({count:0,edits:{},due:{}}),plan:{},window:{}});
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras','prazos23']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+f+'.js'),'utf8'),ctx,{filename:f+'.js'});
}
const model=vm.runInContext('GiroMath',ctx);
const cfg={painel:true,base:'dc',amount:250000,amountKind:'gross',term:36,graceMonths:6,system:'price',period:1,payGrace:false,date:'2026-12-15',
  cal:ctx.calendarFor('Sorocaba - SP',[],[],true),rate:1.5,fee:1000,feePct:false,tariff:500,registry:0,other:0,insurancePct:0,financed:{},
  exceptions:[],prefix:[],dates:{},edits:{},cap:0,adapt:false,taxMode:'pj'};
let home=0,cloned=0,scenarioId=1;
ctx.window.getScenarioMeta=()=>({id:scenarioId});
const render=(extra={})=>{
  const p=ctx.giroLayout({...cfg,...extra});
  const s=model.solve(p);
  ctx.window.giroDrawTerms(s,p,{count:Object.keys(p.edits).length},n=>model.solve({...p,months:n}),()=>0);
  assert.equal(Math.round((s.net+s.cost)*100),Math.round(s.total*100));
  return s;
};
ctx.update=()=>render();ctx.window.cloneGiroTerm=x=>{cloned=x;return true};ctx.window.giroGoHome=()=>home++;
const pick=n=>el('options').onchange({target:{name:'termChoice',value:n}});
render();
const box=el('options');
const snapshot=()=>ctx.window.giroTermSnapshot();
const selected=()=>box.rows.filter(row=>row.querySelector('input').checked).map(row=>Number(row.dataset.term));
const expectCurrent=months=>{
  assert.deepEqual(selected(),[months]);
  assert.equal(el('termPreview').hidden,true);
  assert.equal(el('termCreate').hidden,true);
  assert.equal(el('termApply').hidden,true);
  assert.deepEqual(Array.from(snapshot().filter(t=>t.active),t=>t.months),[months]);
};
assert.equal(box.querySelectorAll().length,5);
expectCurrent(36);
assert.equal(el('termMain').textContent,'Principais');
assert.equal(el('expand').textContent,'Todos');
for(const id of ['termMain','expand']){
  assert.match(el(id)['aria-label'],/12.*60 meses/);
  assert.equal(el(id)['aria-label'],el(id).title);
}
pick(48);
assert.equal(el('termPreview').hidden,false);
assert.deepEqual(selected(),[48]);
const beforeBlur=box.rows;
render();
assert.equal(box.rows,beforeBlur);
assert.deepEqual(selected(),[48]);
assert.equal(el('termHeadline').textContent,'De 36 para 48 meses');
for(const v of ['8.871,40','240.230,18','132.368,62','372.598,80','22,15%','1,68%'])assert(box.innerHTML.includes(v));
assert.equal(el('termImpact').textContent,'A primeira parcela cai R$ 2.565,70 e os juros totais sobem R$ 29.485,54.');
pick(36);expectCurrent(36);el('termCreate').onclick();assert.equal(cloned,0);
pick(24);assert.equal(cloned,0);assert.equal(el('months').value,undefined);
el('termCreate').onclick();assert.equal(cloned,24);assert.equal(home,1);
ctx.window.cloneGiroTerm=()=>{scenarioId++;render();scenarioId--;render();return false};
el('scenarioMessage').textContent='Revise este cenário.';
el('termCreate').onclick();assert.equal(home,1);assert.equal(el('termWarning').textContent,'Revise este cenário.');
assert.deepEqual(selected(),[24]);assert.equal(el('termPreview').hidden,false);
el('expand').onclick();assert.equal(box.querySelectorAll().length,49);
assert.deepEqual(selected(),[24]);
pick(44);el('termMain').onclick();expectCurrent(36);
pick(48);assert.equal(el('termCreate').textContent,'Criar cenário de 48 meses');
scenarioId++;render();expectCurrent(36);
pick(48);render({term:30});expectCurrent(30);
assert.deepEqual(Array.from(snapshot(),t=>t.months),[12,24,30,36,48,60]);
assert.equal(box.rows.length,6);
const paidGrace=render({period:3,graceMonths:6,payGrace:true});assert.match(box.innerHTML,/1ª com amortização/);
expectCurrent(36);
assert.equal(snapshot().length,5);
assert.equal(snapshot().find(t=>t.active).payment,paidGrace.rows[2].payment);
assert.notEqual(paidGrace.rows[0].payment,paidGrace.rows[2].payment);
render({period:1,painel:false,base:'mensal',grace:6});pick(48);el('termApply').onclick();assert.equal(el('months').value,'42');
const bullet=render({system:'bullet',period:3,graceMonths:0});assert.match(box.innerHTML,/Quitação/);
assert.equal(snapshot().find(t=>t.active).payment,bullet.rows.at(-1).payment);
pick(48);assert.match(el('termImpact').textContent,/A quitação/);
render({system:'sac',period:1,graceMonths:0,cap:5000});pick(24);assert.match(el('termWarning').textContent,/limite/);
render({edits:{1:{key:'payment',value:11000}}});pick(48);
assert(el('compare').classes.has('hasEdits'));assert.match(el('termWarning').textContent,/ajustes/);
assert.equal(snapshot().find(t=>t.active).payment,11000);
render({term:72,graceMonths:60});assert.equal(box.querySelectorAll().length,1);
expectCurrent(72);assert(!el('compare').classes.has('hasEdits'));
assert.deepEqual(Array.from(snapshot(),t=>t.months),[12,24,36,48,60,72]);
assert(snapshot().filter(t=>!t.active).every(t=>t.payment===undefined));
assert(el('termCreate').hidden);ctx.window.giroClearTerms();assert(el('termPreview').hidden);
assert.equal(snapshot(),null);
box.innerHTML='';
render({term:72,graceMonths:60});expectCurrent(72);
console.log('Prazos OK. Prazo atual, seleção, prévia, custos, CET, carência, quitação, ajustes, cenários e dados inválidos.');

// A prévia e a tabela compartilham o fluxo. Uma seleção não troca o cenário.
const preview=el('termFlowPreview'), editor=el('flow').querySelector('.flowBody');
const visible=()=>preview.innerHTML;
const compareToFlow=(term,params={})=>{
  const p=ctx.giroLayout({...cfg,...params,term});
  const s=model.solve(p);
  assert.equal(preview.hidden,false);
  assert.equal(editor.hidden,true);
  assert.match(visible(),new RegExp('Prazo selecionado · '+term+' meses'));
  assert(!/undefined|NaN|Infinity/.test(visible()));
  assert.equal([...visible().matchAll(/<tr data-index=/g)].length,s.rows.length);
  const rows=visible().split('<tbody>')[1].split('</tbody>')[0].split('</tr>');
  for(const [i,r] of s.rows.entries()){
    const cells=[...rows[i].matchAll(/<td>([^<]*)/g)].map(m=>m[1]);
    assert.deepEqual(cells,[r.date,String(p.base==='dc'?r.dc:r.du),fmt(r.payment),fmt(r.interest),fmt(r.principal),fmt(r.balance)]);
  }
  assert(visible().includes('Juros R$ '+fmt(s.interest)+' · IOF R$ '+fmt(s.tax.total)));
  const option=box.innerHTML.split('<tr data-term="'+term+'"')[1].split('</tr>')[0];
  const cols=[...option.matchAll(/<td>([^<]*)/g)].map(m=>m[1]);
  assert.equal(cols.length,9);
  assert.equal(cols[0],ctx.giroPct(ctx.plan.rateUnit==='aa'&&!ctx.plan.findRate?ctx.giroAnnual(p.rate,'mensal'):p.rate));
  assert.deepEqual(cols.slice(1,6),[s.payment,s.interest,s.net,s.cost,s.total].map(fmt));
  return s;
};
const base=render();
assert.match(box.innerHTML,/Prazo<\/th><th scope="col">Taxa a\.m\.<\/th><th scope="col">1ª parcela<\/th><th scope="col">Juros totais/);
pick(48);const longer=compareToFlow(48);
assert.equal(fmt(longer.cost-base.cost),'29.574,81');
assert.equal(fmt(longer.interest-base.interest),'29.485,54');
assert(!el('termImpact').textContent.includes('29.574,81'));
pick(24);compareToFlow(24);
assert.match(el('termImpact').textContent,/sobe R\$ .* e os juros totais caem R\$/);
const alt={amountKind:'net',amount:300000,rate:1.77,payGrace:true,period:3,tariff:2000,financed:{iof:true}};
render(alt);compareToFlow(24,alt);
assert.match(el('termImpact').textContent,/com amortização/);
ctx.plan.rateUnit='aa';render(alt);compareToFlow(24,alt);
assert.match(box.innerHTML,/Taxa a\.a\./);
ctx.plan={};
render({rate:0});compareToFlow(24,{rate:0});
assert.match(el('termImpact').textContent,/os juros totais não mudam/);
for(const options of [{system:'sac'},{system:'bullet',period:3},{painel:false,base:'mensal',grace:6}]){
  render(options);pick(48);compareToFlow(48,options);
}
pick(36);expectCurrent(36);
assert.equal(editor.hidden,false);assert(preview.hidden);assert.equal(visible(),'');
assert.equal(el('termImpact').textContent,'');
render();el('expand').onclick();pick(43);compareToFlow(43);
el('termsBox').open=false;render({rate:1.2});compareToFlow(43,{rate:1.2});
el('termsBox').open=true;el('termMain').onclick();expectCurrent(36);
assert.equal(editor.hidden,false);assert(preview.hidden);assert.equal(visible(),'');
pick(48);ctx.window.giroClearTerms();
assert(editor.hidden&&preview.hidden);assert.equal(visible(),'');
for(const id of ['termHeadline','termImpact','termWarning','basis'])assert.equal(el(id).textContent,'');
render();expectCurrent(36);
let opened='';
ctx.window.giroOpenPanel=id=>opened=id;
ctx.window.cloneGiroTerm=term=>{scenarioId++;render({term});return true};
const idBefore=scenarioId;
pick(48);assert.equal(scenarioId,idBefore);
el('termEdit').onclick();
assert.equal(opened,'flow');assert.equal(scenarioId,idBefore+1);expectCurrent(48);
assert.equal(editor.hidden,false);assert(preview.hidden);
opened='';pick(24);
ctx.update=()=>render({term:Number(el('months').value)});
el('termUse').onclick();expectCurrent(24);
assert.equal(opened,'flow');assert.equal(scenarioId,idBefore+1);
assert.equal(editor.hidden,false);assert(preview.hidden);
ctx.plan={rateUnit:'aa',findRate:true};
render({graceMonths:0,dates:{1:'2027-01-20'}});pick(48);
assert(el('termApply').hidden);assert(!el('termCreate').hidden);
assert.match(box.innerHTML,/Taxa a\.m\./);assert(!visible().includes('id="termUse"'));
assert(visible().includes('id="termEdit"'));
console.log('Seleção de prazo OK. Taxa, juros, parcelas completas, recálculo, invalidação, edição e criação sem trocar o cenário por engano.');
