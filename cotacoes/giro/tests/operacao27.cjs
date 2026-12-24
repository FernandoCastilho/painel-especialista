// Exercita o formulário e o motor reais com uma praça e valores fictícios.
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
  after(node){nodes[node.id]=node}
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
for(const name of ['cidades','estados','locais','referencias','calendar','fluxo','motor','painel','regras','orcamento','condicoes','praca','app','editor','operacao27']){
  vm.runInThisContext(fs.readFileSync(name+'.js','utf8'),{filename:name+'.js'});
}
window.refreshGiroLayout=window.refreshOperation27;
const save=()=>JSON.parse(JSON.stringify(read('values()')));
const result=()=>structuredClone(read('current'));
const choose=(id,value)=>{el(id).value=value;el(id).onchange()};
const unit=value=>choose('rateUnit',value);
const type=(id,value)=>{el(id).value=value;el(id).oninput();assert.equal(el(id).value,value);el(id).onblur()};
const annual=el('annualRate');
assert.ok(read('current'),el('error').textContent);
assert.equal(el('rateUnit').value,'am');
assert.equal(annual.hidden,true);

// Cenários antigos não têm unidade. Trocas de exibição mantêm
// a taxa original sem utilizar o resultado arredondado.
const oldState=save();
for(const base of ['dc','du','mensal']){
  const state=structuredClone(oldState);
  state.inputs[10]=base;
  read('apply')(state);
  type('rate','1,376581');
  const flow=result();
  for(let pass=0;pass<2;pass++){
    unit('aa');
    assert.equal(el('rate').hidden,true);
    assert.equal(el('#rateBox label').htmlFor,'annualRate');
    assert.match(annual.value,/^\d+,\d{2}$/);
    annual.onblur();
    assert.deepEqual(result(),flow);
    unit('am');
    assert.equal(el('#rateBox label').htmlFor,'rate');
    assert.equal(read('operation.rate'),1.376581);
    assert.equal(el('rate').value,'1,38');
    assert.deepEqual(result(),flow);
  }
}
read('apply')(structuredClone(oldState));
unit('aa');
assert.equal(annual.value,'19,56');
assert.equal(el('yearlyRate').textContent,'19,56% a.a.');
type('annualRate','17,298743');
const monthly=Math.expm1(Math.log1p(17.298743/100)/12)*100;
assert.equal(read('operation.rate'),monthly);
assert.equal(annual.value,'17,30');
assert.equal(el('yearlyRate').textContent,'17,30% a.a.');
assert.equal(el('rate').value,'1,34');
assert.equal(annual.getAttribute('aria-invalid'),null);
const flow=result();
assert.deepEqual(result(),flow);
const first=save();
unit('am');
assert.equal(read('operation.rate'),monthly);
assert.deepEqual(result(),flow);
type('rate','1,34');
assert.equal(read('operation.rate'),1.34);
const second=save();
read('apply')(first);
assert.equal(el('rateUnit').value,'aa');
assert.equal(annual.value,'17,30');
assert.deepEqual(result(),flow);
el('solveRate').onclick();
assert.equal(el('rateBox').hidden,true);
el('solvePayment').onclick();
assert.deepEqual(result(),flow);
assert.equal(annual.value,'17,30');
read('apply')(second);
assert.equal(el('rateUnit').value,'am');
assert.equal(read('operation.rate'),1.34);
unit('aa');

// Nem a taxa anterior nem um valor arredondado válido podem encobrir o erro.
for(const invalid of ['','1,','abc','-5','1.2.3','17,1234567','791,610045','800']){
  type('annualRate',invalid);
  assert.ok(!result());
  assert.equal(el('open').disabled,true);
  assert.equal(annual.getAttribute('aria-invalid'),'true');
  assert.equal(el('rate').getAttribute('aria-invalid'),null);
  assert.match(el('rateIssue').textContent,/taxa anual/);
  assert.equal(el('rateIssue').hidden,false);
  const draft=save();
  read('apply')(structuredClone(oldState));
  assert.ok(result());
  read('apply')(draft);
  assert.equal(annual.value,invalid);
  assert.ok(!result());
  type('annualRate','17.20');
  assert.ok(result());
  assert.equal(annual.value,'17,20');
  assert.equal(el('rateIssue').hidden,true);
}
type('annualRate','0');
assert.equal(read('operation.rate'),0);
assert.equal(annual.value,'0,00');
type('annualRate','0,000001');
assert.ok(read('operation.rate')>0);
assert.match(el('ratePrecision').textContent,/abaixo de 0,01%/);
el('reset').onclick();
assert.equal(el('rateUnit').value,'am');
assert.equal(annual.hidden,true);
assert.equal(read('operation.rate'),1.5);
assert.ok(result());
// Um cenário guardado com garantia abre igual, sem o item e sem mudar a conta.
const semGarantia=save(),contaAntes=result(),comGarantia=save();comGarantia.plan.guarantee='Aval';
read('apply')(comGarantia);assert.deepEqual(result(),contaAntes);assert.equal('guarantee' in save().plan,false);assert.deepEqual(save(),semGarantia);
assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/garantia \(só|id="guarantee"/i);
console.log('Operação 27 · unidades, precisão, cenário antigo com garantia, cenários, taxa inversa, validação e restauração OK.');

// Valor colado com o símbolo do campo. Unidade trocada continua recusada.
const strip=read('stripUnit'),number=read('parse');
assert.equal(number(strip(' R$ 500.000,00',false)),500000);
assert.equal(number(strip('R$\u00a01.234,56',false)),1234.56);
assert.equal(read('readRate')(strip('1,8%',true)),1.8);
assert.ok(Number.isNaN(number(strip('R$ 50',true))));
assert.ok(Number.isNaN(number(strip('1,8%',false))));
type('amount','500 mil');
assert.match(el('amountIssue').textContent,/Valor não reconhecido/);
