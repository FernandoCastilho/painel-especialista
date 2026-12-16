// Trocas de modo no formulário real. Elementos mínimos, sem navegador ou rede.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
process.chdir(require('node:path').join(__dirname,'../dist'));
class Element{
  constructor(id){
    this.id=id;this.value=this.defaultValue=this.textContent='';this.dataset={};this.attributes={};
    this.classList={add(){},toggle(){}};this.validity={valid:true};this.children=[];this.rows=[];this.selectedOptions=[{textContent:'Dias corridos'}];
    this.scrollTop=this.scrollLeft=0;
  }
  setAttribute(k,v){this.attributes[k]=String(v)}
  getAttribute(k){return this.attributes[k]||null}
  removeAttribute(k){delete this.attributes[k]}
  addEventListener(){}
  closest(){return this}
  querySelector(){return null}
  after(){}
  replaceChildren(...cs){this.children=cs}
  append(...cs){this.children.push(...cs)}
  add(el){this.append(el)}
  focus(){document.activeElement=this}
  select(){}
}
const nodes={},el=id=>nodes[id]??=new Element(id);
Object.assign(globalThis,{window:{},innerWidth:1200,location:{search:''},Option:function(){},
  document:{body:el('body'),querySelector:el,querySelectorAll:()=>[],getElementById:el,createElement:tag=>new Element(tag)}});
const initial=['250.000,00','1,50','0','36','1.234,56','500,00','0,00','pj','Votorantim - SP','2026-12-15','dc',''];
['amount','rate','grace','months','fee','tariff','other','taxMode','city','date','base','cap']
  .forEach((id,i)=>el(id).value=el(id).defaultValue=initial[i]);
const read=code=>vm.runInThisContext(code);
for(const f of ['cidades','estados','locais','referencias','calendar','fluxo','motor','painel','regras','orcamento','condicoes','praca','app','editor']){
  vm.runInThisContext(fs.readFileSync(f+'.js','utf8'),{filename:f+'.js'});
}
const init=(settings={},inputs={})=>{
  read('apply')({inputs:Object.assign([...initial],inputs),plan:{...read('giroDefaultPlan()'),...settings}});
  assert.ok(read('current'),el('error').textContent);
};
const save=()=>JSON.parse(JSON.stringify(read('values()')));
const click=id=>el(id).onclick();
const type=(id,value)=>{const f=el(id);f.value=value;f.oninput();f.onblur()};
const unit=value=>{el('feeUnit').value=value;el('feeUnit').onchange()};
const result=()=>structuredClone(read('current'));
let cases=0;
for(const kind of ['net','gross'])for(const payGrace of [false,true]){
  init({kind,period:3,payGrace,financed:{fee:true,iof:true}},{2:'6'});
  type('rate','1,376581');
  assert.equal(el('rate').value,'1,38');
  const original=save(),flow=result();
  click('solveRate');
  assert.equal(read('plan.kind'),'gross');
  assert.equal(read("parse($('amount').value)"),flow.gross);
  assert.equal(el('months').value,'10');
  const saved=save();
  init(); // Um segundo cenário não pode substituir os dados do primeiro.
  read('apply')(saved);
  el('contractPayment').onblur();
  click('solvePayment');
  assert.equal(read('operation.rate'),1.376581);
  assert.equal(el('byNet').getAttribute('aria-pressed'),String(kind==='net'));
  assert.deepEqual(save(),original);
  assert.deepEqual(result(),flow);
  cases++;
}
// A precisão de uma taxa antes descoberta excede as seis casas digitáveis.
// O modo de entrada precisa sobreviver também a cenários das bases anteriores.
for(const base of ['dc','du','mensal']){
  init({exactRate:.6183413161253962},{1:'0,62',10:base});
  click('byNet');
  const original=save(),flow=result();
  for(let pass=0;pass<2;pass++){
    click('solveRate');
    el('contractPayment').onblur();
    click('solvePayment');
    assert.equal(read('operation.rate'),.6183413161253962);
    assert.equal(el('amount').value,'250.000,00');
    assert.deepEqual(save(),original);
    assert.deepEqual(result(),flow);
  }
  cases++;
}
// Uma alteração real da parcela precisa fixar a nova taxa, sem desfazer a edição.
init({kind:'net'});
click('solveRate');
const gross=read('current.gross');
type('contractPayment','10.000,00');
const rate=read('operation.rate');
assert.notEqual(rate,1.5);
click('solvePayment');
assert.equal(read('operation.rate'),rate);
assert.equal(read('current.gross'),gross);
assert.equal(read('plan.kind'),'gross');
assert.equal(read('plan.paymentOrigin'),undefined);
for(const kind of ['gross','net'])for(const funded of [false,true]){
  init({kind,financed:{fee:funded,iof:funded}});
  const original=save(),flow=result();
  unit('percent');
  assert.equal(read('operation.fee'),1234.56*100/flow.gross);
  if(kind==='gross')assert.equal(el('fee').value,'0,49');
  assert.match(el('feeHint').textContent,/1\.234,56/);
  assert.deepEqual(result(),flow);
  el('fee').onblur();
  const saved=save();
  init();
  read('apply')(saved);
  assert.deepEqual(result(),flow);
  unit('real');
  assert.equal(el('fee').value,'1.234,56');
  assert.deepEqual(save(),original);
  assert.deepEqual(result(),flow);
  cases++;
}
init();
unit('percent');
type('amount','500.000,00');
assert.equal(read('current.fee'),2469.12);
type('fee','0,49');
assert.equal(read('current.fee'),2450);
unit('real');
assert.equal(el('fee').value,'2.450,00');
init();
type('fee','0,01');
unit('percent');
assert.equal(el('fee').value,'0,00');
assert.equal(read('current.fee'),.01);
unit('real');
assert.equal(el('fee').value,'0,01');
type('amount','');
unit('percent');
assert.equal(el('feeUnit').value,'real');
assert.equal(el('fee').value,'0,01');
console.log('Alternância de cálculo e fee · '+cases+' fluxos idênticos após reabrir, precisão e edições conferidas.');
