/* global GiroMath, calendarFor, giroLayout, giroPct, giroTotalPaid, presentComparison, presentOperation */
// node tests/apresentacao23.cjs — dados fictícios, mesmas funções da interface.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
process.chdir(require('node:path').join(__dirname,'../dist'));
class Box{
  constructor(tag){Object.assign(this,{tag,textContent:'',className:'',children:[],events:{},classList:{toggle(){}}})}
  append(...values){
    for(const value of values){
      if(value instanceof Box){
        if(value.parent)value.parent.children=value.parent.children.filter(x=>x!==value);
        value.parent=this;
      }
      this.children.push(value);
    }
  }
  prepend(...values){this.children.unshift(...values)}
  replaceChildren(...values){this.children=[];this.append(...values)}
  setAttribute(k,v){this[k]=v}
  addEventListener(k,f){this.events[k]=f}
  querySelector(selector){
    if(this.className.split(' ').includes(selector.slice(1))&&selector.startsWith('.'))return this;
    for(const child of this.children){
      const hit=child.querySelector?.(selector);
      if(hit)return hit;
    }
  }
  text(){return [this.textContent,...this.children.map(x=>x?.text?x.text():x)].join(' ').trim()}
  focus(){}
  showModal(){this.open=true}
  close(){this.open=false;this.events.close?.()}
}
globalThis.document={body:new Box('body'),createElement:t=>new Box(t),getElementById(){},addEventListener(){}};
globalThis.window=globalThis;
for(const name of ['estados','locais','referencias','calendar','fluxo','motor','regras','painel','executivo','present']){
  vm.runInThisContext(fs.readFileSync(name+'.js','utf8'),{filename:name+'.js'});
}
const dialog=document.body.children[0],city='Sorocaba - SP',cal=calendarFor(city,[],[],true);
function sample(index,patch={}){
  const v=giroLayout({painel:true,name:'Cenário '+index,system:'price',term:36,graceMonths:6,period:1,
    amountKind:'gross',rate:1.5,amount:250000,date:'2026-12-15',base:'dc',city,cal,taxMode:'pj',
    fee:1000,tariff:500,other:0,edits:{},dates:{},cap:0,exceptions:[],prefix:[],...patch});
  return {...v,s:GiroMath.solve(v)};
}
const cap=sample(1),paid=sample(2,{payGrace:true}),plain=sample(3,{graceMonths:0}),long=sample(4,{graceMonths:0,term:48});
const edited=sample(5,{dates:{3:'2027-09-22'}}),final=sample(6,{system:'bullet',period:0}),sac=sample(7,{period:3,system:'sac'});
let total=0;
function show(...items){
  const initial=JSON.stringify(items);
  if(items.length===1){
    window.getPresentationScenario=()=>items[0];
    assert.ok(presentOperation());
  }else assert.ok(presentComparison(...items));
  total++;
  assert.ok(dialog.open);
  const root=dialog.querySelector(items.length===1?'.prHighlights':'.prBoard');
  const text=root.text();
  if(items.length>1){
    const sorted=items; // ordem de criação, sem ordenar por custo (19/12/2026)
    const names=root.querySelector('.prCards').children.map(card=>card.querySelector('.prName').text());
    assert.deepEqual(names,sorted.map(it=>it.name));
  }
  assert.doesNotMatch(text,/NaN|Infinity|undefined|\[object Object\]/);
  const brl=n=>'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  for(const i of items){
    assert(text.includes(brl(giroTotalPaid(i.s))));
    if(items.length>1){
      assert(text.includes(i.name));
      assert(text.includes(brl(i.s.net)));
      assert(text.includes(giroPct(i.s.cet,true)));
    }
  }
  assert.equal(JSON.stringify(items),initial);
  dialog.close();
  return text;
}
for(const pair of [[cap,paid],[paid,cap]]){
  const view=show(...pair);
  for(const test of ['Juros capitalizados','Juros pagos mensalmente','22.752,23','0,00','15/07/2027','15/01/2027','11.437,10','10.449,34','22,68%','22,91%','Cenário 2 reduz o custo em R$ 6.880,79','sobe 0,23 ponto percentual','6 meses antes'])assert(view.includes(test),view);
}
assert(!show(plain,long).includes('Durante a carência'));
assert(show(edited,paid).includes('validação'));
assert(show(plain,paid,long).includes('Valor líquido'));
assert(show(paid).includes('22.752,23'));
// Prazos marcados: título pelo prazo, sem apelido repetido, com taxa e periodicidade próprias.
const prazos=[[12,1.5,1],[24,1.5,1],[36,1.5,1],[48,1.7,3],[60,1.8,6]].map(([term,rate,period])=>
  sample('x',{graceMonths:0,term,rate,period,prazo:true,name:term+' meses'}));
for(const grupo of [prazos,prazos.slice(1,4),prazos.slice(2,4),prazos.slice(0,2)]){
  assert.ok(presentComparison(...grupo));total++;
  const board=dialog.querySelector('.prBoard'),cards=board.querySelector('.prCards').children;
  assert.equal(cards.length,grupo.length);
  const proprias=new Set(grupo.map(v=>v.rate+'/'+v.period)).size>1;
  cards.forEach((card,i)=>{
    const v=grupo[i],t=card.text();
    assert(!card.querySelector('.prName'));assert(t.includes(v.name));
    for(const x of [giroTotalPaid(v.s),v.s.cost,v.s.net])assert(t.includes(x.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})),v.name);
    assert.equal(t.includes('Taxa mensal'),proprias);assert.equal(t.includes('Periodicidade'),proprias);
    if(proprias)assert(t.includes(giroPct(v.rate)));
  });
  assert.equal(board.text().includes('Além do prazo, mudam a taxa e a periodicidade.'),proprias);
  assert.doesNotMatch(board.text(),/Cenário|NaN|undefined/);
  dialog.close();
}
let themes=0;
window.giroToggleTheme=()=>themes++;
for(const one of [cap,paid,plain,edited,final,sac]){
  show(one);
  for(const two of [edited,paid,long,final]){
    if(one!==two)show(one,two);
  }
}
show(edited,paid,sac,final);
dialog.querySelector('.prTheme').onclick();
assert.equal(themes,1);
assert.equal(presentComparison(cap),false);
assert.equal(presentComparison(cap,{s:{rows:[]}}),false);
console.log('Apresentação 23 OK ·',total,'casos com 1 a 5 colunas.');
