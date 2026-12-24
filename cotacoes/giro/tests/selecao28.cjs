// Reproduz os eventos delegados e a reconstrução das tabelas após um recálculo.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function element(tagName='DIV'){
  const events={},classes=new Set();
  return {
    tagName,events,classes,dataset:{},attrs:{},
    classList:{toggle(name,enabled){if(enabled)classes.add(name);else classes.delete(name)}},
    addEventListener(name,fn){events[name]=fn},
    send(name,target,extra={}){events[name]({target,...extra})},
    setAttribute(name,value){this.attrs[name]=value},
    removeAttribute(name){delete this.attrs[name]},
    replaceChildren(child){this.firstElementChild=child},
    querySelector(){return this.firstElementChild},
    contains(){return true},
    closest(){return null},
    focus(){this.focused=true},scrollIntoView(){}
  };
}
const flow=element(),body=element(),termFlowPreview=element(),options=element(),scenarioTabs=element();
const executiveView=element(),nodes={flow,gradePrazos:options,termFlowPreview,scenarioTabs,executiveView};
let term='36',scenario=2,drag=false;
options.dataset={get foco(){return term}};
const makeRow=index=>{
  const row=element('TR');
  row.dataset.index=String(index);
  row.cells=[element('TH')];
  row.closest=selector=>selector==='tbody tr[data-index]'?row:null;
  return row;
};
let rows=[makeRow(1),makeRow(2)];
flow.querySelector=selector=>selector==='tbody'?body:rows.find(r=>selector.includes('[data-index="'+r.dataset.index+'"]'));
const scroll={matches:()=>true,closest:()=>({querySelectorAll:()=>rows})};
let tables=[];
function comparison(ids){
  tables=Array.from({length:3},()=>{
    const th=[element('TH'),...ids.map(()=>element('TH'))],td=th.map(()=>element('TD'));
    const t={rows:[{cells:th},{cells:td}],tHead:{rows:[{cells:th}]}};
    for(const cells of [th,td])cells.forEach((c,i)=>{
      c.cellIndex=i;
      c.closest=selector=>selector==='table'?t:selector.includes('td')?c:null;
      if(c.tagName==='TH'&&i)c.dataset.scenarioId=String(ids[i-1]);
    });
    return {th,td};
  });
  executiveView.mutate?.();
}
executiveView.querySelectorAll=sel=>sel.startsWith('thead')?tables.flatMap(t=>t.th.slice(1)):[];
comparison([9,2]);
class Observer{
  constructor(fn){this.fn=fn}
  observe(node){const antes=node.mutate;node.mutate=()=>{antes?.();this.fn()}}
}
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../dist/selecao28.js'),'utf8'),{
  window:{getScenarioMeta:()=>({id:scenario}),getSelection:()=>({isCollapsed:!drag})},
  document:{getElementById:id=>nodes[id],createElement:tag=>element(tag.toUpperCase())},MutationObserver:Observer,
});
const marked=()=>rows.filter(r=>r.attrs['aria-current']==='true').map(r=>r.dataset.index);
flow.send('click',rows[1]);assert.deepEqual(marked(),['2']);
drag=true;flow.send('click',rows[0]);assert.deepEqual(marked(),['2']);drag=false;
rows=rows.map(r=>makeRow(r.dataset.index));body.mutate();assert.deepEqual(marked(),['2']);
term='48';options.send('change',{name:'termChoice'});assert.deepEqual(marked(),[]);
rows=[makeRow(1),makeRow(2)];termFlowPreview.mutate();flow.send('click',rows[0]);
flow.send('keydown',scroll,{key:'ArrowDown',preventDefault(){}});assert.deepEqual(marked(),['2']);
assert.equal(rows[1].cells[0].focused,true);
scenario=3;scenarioTabs.mutate();assert.deepEqual(marked(),[]);
function checkColumn(position){
  for(const {th,td} of tables){
    for(const cells of [td,th])cells.forEach((cell,index)=>assert.equal(cell.classes.has('columnPicked28'),position===index));
    th.slice(1).forEach((header,index)=>assert.equal(header.firstElementChild.attrs['aria-pressed'],String(position===index+1)));
  }
}
executiveView.send('pointerover',tables[0].td[2],{pointerType:'mouse'});
assert(tables[0].th[2].classes.has('columnPeek28'));checkColumn(null);
executiveView.send('pointerleave',null);assert(!tables[0].td[2].classes.has('columnPeek28'));
executiveView.send('click',tables[0].td[1]);checkColumn(1);
comparison([2,9,5]);checkColumn(2);
executiveView.send('click',tables[2].th[2]);checkColumn(null);
executiveView.send('click',tables[1].td[3]);checkColumn(3);
comparison([2,9]);checkColumn(null);
// Linhas da Comparação: clicar destaca, clicar de novo apaga, e o destaque volta quando a tabela é refeita.
const linhaDe=nome=>{
  const row=element('TR'),pick=element('BUTTON');
  row.cells=[{textContent:nome}];row.querySelector=()=>pick;row.pick=pick;
  row.closest=sel=>sel==='tbody tr'?row:null;
  return row;
};
let linhas=['Taxa a.m.','Custo total','CET a.a.'].map(linhaDe);
options.querySelectorAll=()=>linhas;
const acesas=()=>linhas.filter(r=>r.classes.has('linhaRealce28')).map(r=>r.cells[0].textContent);
options.send('click',linhas[1]);assert.deepEqual(acesas(),['Custo total']);
assert.deepEqual(linhas.map(r=>r.pick.attrs['aria-pressed']),['false','true','false']);
linhas=['Taxa a.m.','Custo total','CET a.a.'].map(linhaDe);options.mutate();assert.deepEqual(acesas(),['Custo total']);
options.send('click',linhas[2]);assert.deepEqual(acesas(),['CET a.a.']);
drag=true;options.send('click',linhas[0]);assert.deepEqual(acesas(),['CET a.a.']);drag=false;
// Digitar uma taxa ou marcar um prazo não acende a linha.
options.send('click',{closest:sel=>sel==='tbody tr'?linhas[0]:sel.includes('input')?{}:null});assert.deepEqual(acesas(),['CET a.a.']);
options.send('click',linhas[2]);assert.deepEqual(acesas(),[]);
console.log('Destaques 28 OK. Linhas da Comparação. Fluxo, teclado, seleção de texto, prévia, cenários reordenados e detalhes.');
