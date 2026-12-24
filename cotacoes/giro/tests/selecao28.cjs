// Reproduz os eventos delegados e a reconstrução das tabelas após um recálculo.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function element(tagName='DIV'){
  const events={},classes=new Set();
  return {
    tagName,events,classes,dataset:{},attrs:{},
    classList:{contains:name=>classes.has(name),toggle(name,enabled){if(enabled)classes.add(name);else classes.delete(name)}},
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
const executiveView=element(),presentGiro=element(),nodes={flow,gradePrazos:options,termFlowPreview,scenarioTabs,executiveView,presentGiro};
let slideCells=[],slideItems=[],slideRows=[],zerou=0;
presentGiro.querySelectorAll=sel=>sel.includes('dl>div')?slideItems:sel.endsWith('tbody tr')?slideRows:slideCells;
const janela={getScenarioMeta:()=>({id:scenario}),getSelection:()=>({isCollapsed:!drag}),resetGiroPanels:()=>zerou++};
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
  window:janela,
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
// Comparação de cenários: um valor destaca linha e coluna, o nome só a linha, o cabeçalho só a coluna.
function celula(tag,texto){
  const c=element(tag);
  c.textContent=texto;
  c.querySelector=sel=>sel==='.linhaPick28'&&c.firstElementChild?.className==='linhaPick28'?c.firstElementChild:c.firstElementChild;
  return c;
}
let grade;
function montar(ids,nomes){
  const tabela={tHead:null,rows:[]},corpo={},linhasDaTabela=[];
  const liga=(row,dentro)=>row.cells.forEach((c,i)=>{c.cellIndex=i;c.closest=sel=>sel==='table'?tabela:sel==='tr'?row:
    sel.includes('.execScroll td')?(c.tagName==='TD'||c.dataset.scenarioId?c:null):null;c.dentro=dentro});
  const cab={cells:[celula('TH','Valores'),...ids.map(id=>Object.assign(celula('TH','C'+id),{dataset:{scenarioId:String(id)}}))],closest:()=>null};
  liga(cab,false);tabela.tHead={rows:[cab]};
  for(const nome of nomes){
    const row=element('TR');
    row.cells=[celula('TH',nome),...ids.map(id=>celula('TD',nome+id))];
    row.closest=sel=>sel==='table'?tabela:sel==='tbody'?corpo:null;
    row.querySelector=()=>row.cells[0].firstElementChild;
    liga(row,true);linhasDaTabela.push(row);
  }
  tabela.rows=[cab,...linhasDaTabela];
  grade={cab,linhas:linhasDaTabela,tabela};
  executiveView.querySelectorAll=sel=>sel.startsWith('thead')?cab.cells.slice(1):sel==='table'?[tabela]:sel.endsWith('tbody th')?linhasDaTabela.map(l=>l.cells[0]):linhasDaTabela;
  executiveView.mutate();
}
const estado=()=>[grade.linhas.filter(l=>l.classes.has('linhaRealce28')).map(l=>l.cells[0].textContent).join(),
  grade.cab.cells.filter(c=>c.classes.has('columnPicked28')).map(c=>c.dataset.scenarioId).join()];
montar([1,2],['Valor líquido','Custo total']);
executiveView.send('click',grade.linhas[1].cells[2]);assert.deepEqual(estado(),['Custo total','2']);
assert.equal(grade.linhas[1].cells[0].firstElementChild.attrs['aria-pressed'],'true');
montar([1,2],['Valor líquido','Custo total']);assert.deepEqual(estado(),['Custo total','2'],'volta depois do recálculo');
executiveView.send('click',grade.linhas[0].cells[2]);assert.deepEqual(estado(),['Valor líquido','2']);
executiveView.send('click',grade.linhas[0].cells[2]);assert.deepEqual(estado(),['','']);
executiveView.send('click',grade.linhas[0].cells[0]);assert.deepEqual(estado(),['Valor líquido','']);
executiveView.send('click',grade.cab.cells[1]);assert.deepEqual(estado(),['Valor líquido','1']);
executiveView.send('click',grade.cab.cells[1]);assert.deepEqual(estado(),['Valor líquido','']);
options.send('click',linhas[1]);assert.deepEqual(acesas(),['Custo total']);
janela.resetGiroPanels();assert.equal(zerou,1);assert.deepEqual(acesas(),[]);
montar([1,2],['Valor líquido','Custo total']);assert.deepEqual(estado(),['','']);
// Apresentar: o item acende em todos os cartões, e uma linha da tabela apaga os cartões.
const itemDe=nome=>{const x=element();x.querySelector=sel=>sel==='dt'?{textContent:nome}:null;x.closest=sel=>sel.includes('dl>div')?x:null;return x};
slideItems=['Custo total','CET anual','Custo total','CET anual'].map(itemDe);
slideRows=['IOF','Juros'].map(nome=>{const l=element('TR');l.querySelector=()=>null;l.closest=sel=>sel==='.execScroll tbody tr'?l:null;l.cells=[{textContent:nome}];return l});
slideCells=[celula('DT','Custo total')];
const luz=xs=>xs.map(x=>Number(x.classes.has('linhaRealce28'))).join('');
presentGiro.send('giro:apresentar',null);assert.equal(slideCells[0].firstElementChild.className,'linhaPick28');
presentGiro.send('click',slideItems[2]);assert.equal(luz(slideItems),'1010');
presentGiro.send('click',slideItems[1]);assert.equal(luz(slideItems),'0101');
presentGiro.send('click',slideRows[0]);assert.equal(luz(slideItems)+luz(slideRows),'000010');
presentGiro.send('click',slideRows[0]);assert.equal(luz(slideRows),'00');
console.log('Destaques 28 OK. Linhas da Comparação. Fluxo, teclado, seleção de texto, prévia, cenários reordenados e detalhes.');
