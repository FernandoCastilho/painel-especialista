// node tests/prazos23.cjs — dados fictícios. Tabela "Comparação": prazos nas
// colunas, taxa e periodicidade próprias, marcas, prévia das parcelas e ajustes.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
// DOM mínimo: lê a marcação que a tela gera e mantém os mesmos elementos entre cálculos.
const ids=new Map(),storage={};
class El{
  constructor(tag='div'){
    Object.assign(this,{tagName:tag.toUpperCase(),children:[],attrs:{},events:{},dataset:{},hidden:false,disabled:false,checked:false,scrollLeft:0,scrollTop:0,clientWidth:900,offsetLeft:0,own:''});
    const set=this.classes=new Set();
    this.classList={add:k=>set.add(k),contains:k=>set.has(k),toggle:(k,on)=>(on??!set.has(k))?set.add(k):set.delete(k)};
  }
  set className(v){for(const k of v.split(/\s+/).filter(Boolean))this.classes.add(k)}
  set id(k){this.attrs.id=k;ids.set(k,this)}
  setAttribute(k,v){
    v=String(v);this.attrs[k]=v;
    if(k==='class')this.className=v;else if(k==='id')ids.set(v,this);
    else if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;
    else if(['disabled','checked','selected'].includes(k))this[k]=true;
    else if(['name','type'].includes(k))this[k]=v;else if(k==='value')this.val=v;
  }
  getAttribute(k){return this.attrs[k]??null}
  removeAttribute(k){delete this.attrs[k]}
  get value(){return this.tagName==='SELECT'?(this.val??this.children.find(o=>o.selected)?.attrs.value):this.val}
  set value(v){this.val=String(v)}
  append(...els){for(const el of els){el.parent=this;this.children.push(el)}}
  before(el){this.parent?.append(el)}
  after(el){(this.parent||page).append(el)}
  replaceChildren(...els){this.children=[];this.append(...els)}
  contains(el){for(;el;el=el.parent)if(el===this)return true;return false}
  get isConnected(){return page.contains(this)}
  get textContent(){return this.own+this.children.map(c=>c.textContent).join('')}
  set textContent(v){this.children=[];this.own=String(v)}
  get rows(){return this.tagName==='TABLE'?this.all().filter(e=>e.tagName==='TR'):undefined}
  get cells(){return this.children}
  get innerHTML(){return this.html??''}
  set innerHTML(html){
    this.html=html;this.children=[];this.own='';let at=this;
    for(const [,close,tag,attrs,text] of html.matchAll(/<(\/?)([a-z0-9]+)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*>|([^<]+)/gi)){
      if(text){const t=new El('#text');t.own=text;at.append(t)}
      else if(close){assert.equal(at.tagName,tag.toUpperCase(),'Marcação fechada fora de ordem');at=at.parent}
      else{
        const e=new El(tag);
        for(const [,k,v] of attrs.matchAll(/([a-z-]+)(?:="([^"]*)")?/gi))e.setAttribute(k,v??'');
        at.append(e);if(tag!=='input')at=e;
      }
    }
    assert.equal(at,this,'Marcação incompleta');
  }
  all(){return this.children.flatMap(c=>[c,...c.all()])}
  matches(sel){
    const m=sel.match(/^([a-z]*)((?:\.[\w-]+)*)((?:\[[^\]]+\])*)$/i);assert(m,sel);
    return (!m[1]||this.tagName===m[1].toUpperCase())&&m[2].split('.').filter(Boolean).every(k=>this.classes.has(k))&&
      [...m[3].matchAll(/\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]/g)].every(([,k,v])=>k in this.attrs&&(v===undefined||this.attrs[k]===v));
  }
  querySelectorAll(sel){
    const parts=sel.split(' '),last=parts.pop();
    return this.all().filter(e=>e.matches(last)&&parts.every(p=>{for(let a=e.parent;a;a=a.parent)if(a.matches(p))return true;return false}));
  }
  querySelector(sel){return this.querySelectorAll(sel)[0]||null}
  addEventListener(k,f){this.events[k]=f}
  focus(){if(document.activeElement!==this){document.activeElement?.blur?.();document.activeElement=this;box.events.focusin?.({target:this})}}
  blur(){if(document.activeElement===this){document.activeElement=null;box.events.focusout?.({target:this})}}
  select(){}setSelectionRange(){}
}
const page=new El('body');
const document={body:page,activeElement:null,createElement:t=>new El(t),getElementById:id=>{
  if(!ids.has(id)){const e=new El();e.id=id;page.append(e)}
  return ids.get(id);
}};
const $=document.getElementById,box=$('gradePrazos'),scroll=new El('div'),editor=new El('div');
scroll.className='scroll';editor.className='flowBody';editor.append(scroll);$('flow').append(editor);$('termFlowPreview');
for(const id of ['compare','expand','termsBox','hint','basis','scenarioMessage','months','rate'])$(id);
const fmt=x=>x.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const cents=n=>Math.round(n*100);
const ctx=vm.createContext({document,fmt,cash:n=>'R$ '+fmt(n),expanded:false,plan:{},window:{},structuredClone,
  sessionStorage:{getItem:k=>storage[k],setItem:(k,v)=>{storage[k]=v}},
  flowOverrides:()=>extras()});
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras','executivo']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist/'+f+'.js'),'utf8'),ctx,{filename:f+'.js'});
}
// As duas funções de taxa vêm do próprio arquivo da tela.
const orc=fs.readFileSync(path.join(__dirname,'../dist/orcamento.js'),'utf8');
for(const n of ['readRate','fmtRate'])vm.runInContext(orc.match(new RegExp('const '+n+'=.*'))[0].replace('const ','var '),ctx);
const screen=fs.readFileSync(path.join(__dirname,'../dist/prazos23.js'),'utf8');
const memoria=fs.readFileSync(path.join(__dirname,'../dist/memoria.js'),'utf8');
ctx.window.sessionStorage=ctx.sessionStorage;
const load=()=>{vm.runInContext(memoria,ctx,{filename:'memoria.js'});vm.runInContext(screen,ctx,{filename:'prazos23.js'})};
load();
const giroMeses=vm.runInContext('giroMeses',ctx),model=vm.runInContext('GiroMath',ctx),totalPaid=vm.runInContext('giroTotalPaid',ctx);
const cfg={painel:true,base:'dc',amount:250000,amountKind:'gross',graceMonths:6,system:'price',payGrace:false,date:'2026-12-15',
  cal:ctx.calendarFor('Sorocaba - SP',[],[],true),fee:1000,feePct:false,tariff:500,registry:0,other:0,insurancePct:0,financed:{},
  exceptions:[],prefix:[],dates:{},cap:0,adapt:false,taxMode:'pj'};
let patch={},linhas={},scenario=1,current;
const extras=()=>({edits:linhas,due:{},count:Object.keys(linhas).length});
// O cálculo lê os campos do cenário, como na tela.
const params=()=>{
  const rate=ctx.plan.exactRate??ctx.readRate($('rate').value);
  return ctx.giroLayout({...cfg,rate,period:ctx.plan.period??1,term:Number($('months').value),...patch,edits:linhas});
};
ctx.window.getScenarioMeta=()=>({id:scenario});
ctx.update=()=>{
  try{
    const p=params(),s=model.solve(p);
    ctx.window.giroDrawTerms(s,p,extras(),n=>model.solve({...p,months:n}),()=>extras().count,()=>extras());
    current=s;
    assert.equal(cents(s.net+s.cost),cents(s.total));
  }catch(e){if(process.env.VER)console.error(e);if(e.code==='ERR_ASSERTION')throw e;current=null;ctx.window.giroClearTerms()}
  return current;
};
const start=(extra={},{term=36,rate='1,50',period=1,plan={},edits={},padrao=false}={})=>{
  ctx.window.giroForgetMarks();document.activeElement=null;
  patch=extra;linhas=edits;ctx.plan={...plan,period};if(!padrao)ctx.plan.prazos={colunas:[12,24,36,48,60],...plan.prazos};$('months').value=term;$('rate').value=rate;ctx.expanded=false;
  return ctx.update();
};
const duracoes=new Map(),LINHAS=['taxa','ritmo','parcela','juros','liquido','custo','total','iof','cet','medio'];
const cols=()=>box.querySelectorAll('thead th[data-term]').map(th=>Number(th.dataset.term));
const cell=(t,linha)=>box.querySelector('table').rows[LINHAS.indexOf(linha)+1].cells[cols().indexOf(t)+1];
const head=t=>box.querySelector('thead th[data-term="'+t+'"]');
const check=t=>head(t).querySelector('input');
const value=(t,linha)=>cell(t,linha).querySelector('input')?.value??cell(t,linha).querySelector('select')?.value??cell(t,linha).textContent.replace(/^✓\s*/,'');
// Prazos com o visto verde em uma linha da tabela.
const vistos=linha=>cols().filter(t=>cell(t,linha).textContent.includes('✓'));
const cetDe=s=>ctx.giroPct(s.cet,true)+' ('+ctx.giroPct(s.monthly,true)+')';
const mark=(t,on=true)=>{check(t).checked=on;box.onchange({target:check(t)})};
const type=(t,...texts)=>{
  cell(t,'taxa').querySelector('input').focus();
  for(const v of texts){const i=cell(t,'taxa').querySelector('input');i.value=v;box.oninput({target:i});assert.equal(document.activeElement,cell(t,'taxa').querySelector('input'),'O campo em uso não pode ser trocado')}
};
const rate=(t,...texts)=>{type(t,...texts);document.activeElement.blur()};
const rhythm=(t,n)=>{const s=cell(t,'ritmo').querySelector('select');s.value=n;box.onchange({target:s})};
const chosen=()=>cols().filter(t=>check(t).checked);
const snapshot=()=>ctx.window.giroTermSnapshot();
const text=id=>$(id).textContent;
const buttons=()=>$('termPreview').querySelector('.termActions').children.map(b=>b.attrs.id);
// Cada coluna precisa ser igual a um cenário de verdade com as mesmas condições.
function real(t,taxa,ritmo){
  const p=ctx.giroLayout({...cfg,...patch,rate:taxa,period:ritmo,term:t,edits:linhas});
  return model.solve(p);
}
function same(t,taxa,ritmo){
  const s=real(t,taxa,ritmo),pago=totalPaid(s);
  assert.equal(value(t,'taxa'),ctx.fmtRate(taxa));assert.equal(value(t,'ritmo'),String(ritmo));
  assert.equal(value(t,'parcela'),fmt(s.payment));
  assert.deepEqual(['juros','liquido','custo','total','iof'].map(l=>value(t,l)),[s.interest,s.net,s.cost,pago,s.tax.total].map(fmt));
  assert.equal(value(t,'cet'),cetDe(s));
  const tempo=ctx.giroTempoMedio({painel:true,rate:taxa,date:cfg.date,...patch,s});
  assert.equal(value(t,'medio'),giroMeses(tempo.medio));duracoes.set(t,giroMeses(tempo.duration));
  return s;
}
const flowIs=(t,s)=>{
  const view=$('termFlowPreview');
  assert.equal(view.hidden,false);assert.equal(editor.hidden,true);
  assert.match(view.textContent,new RegExp('(Prazo|Cotação) selecionad[oa] · '+Math.floor(t)+' meses'));
  assert.doesNotMatch(view.innerHTML,/undefined|NaN|Infinity/);
  const got=view.querySelectorAll('tbody tr');assert.equal(got.length,s.rows.length);
  s.rows.forEach((r,i)=>{
    const c=got[i].cells.map(x=>x.children[0].own);
    assert.deepEqual(c.slice(1),[r.date,String(r.dc),fmt(r.payment),fmt(r.interest),fmt(r.principal),fmt(r.balance)]);
  });
  assert(view.textContent.replaceAll('\u00a0',' ').includes('Juros R$ '+fmt(s.interest)+' · IOF R$ '+fmt(s.tax.total)+' · Custo R$ '+fmt(s.cost)));
};

// Desenho: um prazo por coluna, uma informação por linha.
start();
assert.deepEqual(cols(),[12,24,36,48,60]);
assert.deepEqual(box.querySelector('table').rows.map(r=>r.cells[0].textContent),
  ['Prazo (meses)','Taxa a.m.','Periodicidade','1ª parcela','Juros totais','Valor líquido','Custo total','Total pago','IOF','CET a.a. (a.m.)','Prazo médio']);
assert.deepEqual(chosen(),[36]);assert(head(36).classes.has('termCurrent'));assert.match(head(36).textContent,/Atual/);
assert($('termPreview').hidden);assert.equal(ctx.window.giroMarkedTerms(),null);
assert($('termMain').querySelector('svg')&&$('expand').querySelector('svg'));
assert.match($('termMain').attrs['aria-label'],/12 a 48 meses/);assert.match($('expand').attrs['aria-label'],/12 a 60 meses/);
for(const t of cols())same(t,1.5,1);
// Total pago inclui os encargos descontados na liberação.
assert.deepEqual(['parcela','liquido','custo','total','cet'].map(l=>value(48,l)),['8.871,40','240.230,18','132.368,62','382.368,62','22,15% (1,68%)']);
// Visto verde no menor total pago e no menor CET, que podem cair em prazos diferentes. Só nessas duas linhas.
assert.deepEqual([vistos('total'),vistos('cet')],[[12],[60]]);
assert.deepEqual(LINHAS.filter(l=>vistos(l).length),['total','cet']);
assert.deepEqual(box.querySelectorAll('.execCheck').map(c=>[c.attrs.role,c.attrs['aria-label']]),[['img','menor total pago'],['img','menor CET']]);
assert.equal(cents(real(48,1.5,1).total),37259880);
// Com duas parcelas no mesmo mês, a coluna segue mostrando só o valor da 1ª parcela.
start({date:'2026-12-26',graceMonths:0});
assert(real(36,1.5,1).capacity.monthlyPeak.total>real(36,1.5,1).payment*1.9);same(36,1.5,1);
start();

// O "?" fica no Prazo médio e explica com os prazos da simulação. O duration só aparece na explicação.
const ajuda=box.querySelectorAll('.ajudaPick');
assert.deepEqual(ajuda.map(a=>[a.parent.textContent,a.dataset.ajuda]),[['CET a.a. (a.m.)','cet'],['Prazo médio','prazo']]);assert.match(ajuda[1].attrs['aria-label'],/Prazo médio e Duration/);
assert.deepEqual(box.querySelectorAll('.linhaMenor').map(r=>r.cells[0].textContent),['Prazo médio']);assert.doesNotMatch(box.innerHTML.replace(/(title|aria-label)="[^"]*"/g,''),/duration/i);
let aberta=0;$('ajudaPrazo').showModal=()=>aberta++;
box.onclick({target:{closest:s=>s==='.ajudaPick'}});box.onclick({target:{closest:()=>null}});
assert.equal(aberta,1);
let cetAberto=0;ctx.window.giroExplicarCet=()=>cetAberto++;box.onclick({target:{closest:()=>ajuda[0]}});assert.deepEqual([aberta,cetAberto],[1,1]);
// O quadro traz o duration de cada prazo da simulação, com os marcados em destaque.
const quadro=()=>$('ajudaExemplo').children.map(r=>[...r.children.map(c=>c.textContent),r.classList.contains('ajudaMarcado')?'ajudaMarcado':'']);
const linhasQuadro=(marcados,termos=[12,24,36,48,60])=>termos.map(t=>[t+' meses',value(t,'medio'),duracoes.get(t),marcados.includes(t)?'ajudaMarcado':'']);
[12,24,36,48,60].forEach(t=>same(t,Number(value(t,'taxa').replace(',','.')),+value(t,'ritmo')));
assert.deepEqual(chosen(),[36]);assert.deepEqual(quadro(),linhasQuadro([36]));
mark(60);box.onclick({target:{closest:()=>true}});assert.deepEqual(quadro(),linhasQuadro([36,60]));assert.equal($('ajudaDestaque').hidden,false);

// Marcar o segundo prazo explica a troca, mostra as parcelas e entrega a comparação.
const before=start();
mark(48);
assert.deepEqual(chosen(),[36,48]);assert.equal(text('termHeadline'),'De 36 para 48 meses');
assert.equal(text('termImpact'),'A primeira parcela cai R$ 2.565,70 e os juros totais sobem R$ 29.485,54.');
assert.deepEqual(buttons(),['termCompare','termApply']);
flowIs(48,real(48,1.5,1));
assert.equal(fmt(real(48,1.5,1).cost-before.cost),'29.574,81');
let given=ctx.window.giroMarkedTerms();
assert.deepEqual(Array.from(given,m=>m.term),[36,48]);
assert.equal(ctx.window.giroMarkedTerms(),given,'Sem mudança, a mesma simulação');
assert.equal(given[1].solved.cost,real(48,1.5,1).cost);
mark(24);mark(12);mark(60);
assert.deepEqual(chosen(),[12,24,36,48,60]);assert.equal(text('termHeadline'),'5 prazos marcados, o máximo');
assert.deepEqual(buttons(),['termCompare','termClear']);
// O sexto não entra, nem quando a lista mostra todos os prazos.
$('expand').onclick();assert.equal(cols().length,49);assert(check(30).disabled);mark(30);
assert.deepEqual(chosen(),[12,24,36,48,60]);mark(12,false);assert(!check(30).disabled);mark(30);
assert.deepEqual(chosen(),[24,30,36,48,60]);$('termMain').onclick();assert.deepEqual(cols(),[12,24,30,36,48,60]);
$('termClear').onclick();assert.deepEqual(chosen(),[36]);assert($('termPreview').hidden);assert.equal(editor.hidden,false);
assert.equal(ctx.window.giroMarkedTerms(),null);
// A marca do prazo atual acompanha o prazo digitado e não apaga as demais no caminho.
mark(48);mark(60);
for(const m of ['4','48','4','42'])$('months').value=m,ctx.update();
assert.deepEqual(chosen(),[42,48,60]);
// Cada cenário tem as próprias marcas, que voltam ao recarregar a página.
scenario=2;$('months').value=36;ctx.update();assert.deepEqual(chosen(),[36]);
scenario=1;$('months').value=42;ctx.update();assert.deepEqual(chosen(),[42,48,60]);
assert.deepEqual(JSON.parse(storage['giro.prazos.v2'])[0],[1,true,[48,60]]);
// Fechar e abrir de novo, duas vezes, com recarga no meio: as marcas voltam sempre (27/12/2026).
{
  const local={};
  ctx.window.localStorage={getItem:k=>local[k],setItem:(k,v)=>{local[k]=v},removeItem:k=>{delete local[k]}};
  const sessao=ctx.sessionStorage;sessao.removeItem=k=>{delete storage[k]};
  const grava=()=>ctx.window.giroMemoria.gravar({items:[{id:1,name:'Cenário 1',state:{inputs:[]}}],active:0},()=>true);
  load();ctx.update();grava();
  for(const aba of ['nova','recarga','nova']){
    if(aba==='nova')for(const k of Object.keys(storage))delete storage[k];
    load();document.activeElement=null;ctx.update();grava();assert.deepEqual(chosen(),[42,48,60],aba);
  }
  delete ctx.window.localStorage;
}

// Taxa e periodicidade próprias: só a coluna mexida muda.
start();
mark(48);rate(48,'1','1,','1,7');rhythm(48,3);
same(48,1.7,3);for(const t of [12,24,36,60])same(t,1.5,1);
assert(cell(48,'taxa').classes.has('termOwn')&&cell(48,'ritmo').classes.has('termOwn')&&!cell(60,'taxa').classes.has('termOwn'));
assert.equal(text('termHeadline'),'De 36 para 48 meses');
assert.match(text('termImpact'),/^Os juros totais sobem R\$ .* O pagamento passa de mensal para trimestral\.$/);
flowIs(48,real(48,1.7,3));
given=ctx.window.giroMarkedTerms();assert.equal(given[1].op.rate,1.7);assert.equal(given[1].op.period,3);
assert.equal(given[1].solved.cost,real(48,1.7,3).cost);
mark(60);assert.equal(text('termHeadline'),'3 prazos marcados · 1 ajustado');
assert.deepEqual(buttons(),['termCompare','termClear','termReset']);
// Uma nova taxa no cenário vale para as colunas sem ajuste.
$('rate').value='1,40';ctx.update();same(36,1.4,1);same(60,1.4,1);same(48,1.7,3);
$('termReset').onclick();for(const t of cols())same(t,1.4,1);
// Voltar à condição do cenário desfaz o ajuste.
rate(60,'2');assert.match(text('termHeadline'),/1 ajustado/);rate(60,'1,40');assert.doesNotMatch(text('termHeadline'),/ajustado/);
// O ajuste viaja com o cenário: desfazer é repor o plano anterior.
const saved=structuredClone(ctx.plan);rate(24,'3,00');same(24,3,1);ctx.plan=saved;ctx.update();same(24,1.4,1);

// Na coluna do prazo atual, muda o próprio cenário e as outras não se mexem.
start();
rate(36,'1,2');assert.equal($('rate').value,'1,20');same(36,1.2,1);for(const t of [12,24,48,60])same(t,1.5,1);
rhythm(36,2);assert.equal(ctx.plan.period,2);same(36,1.2,2);same(48,1.5,1);
// Trocar o prazo do cenário não leva a condição de uma coluna para outra.
for(const m of ['1','12','120'])$('months').value=m,ctx.update();
same(12,1.5,1);same(36,1.2,2);same(120,1.2,2);
// Mudar a taxa direto no campo do cenário volta a valer para todas as colunas.
start();rate(36,'1,2');$('rate').value='1,30';ctx.update();for(const t of cols())same(t,1.3,1);

// Taxa inválida não fica no campo e não muda a conta.
start();rate(48,'1,8');
for(const bad of ['25','abc','','-1','1,2,3']){
  type(48,bad);
  assert.equal(cell(48,'taxa').querySelector('input').attrs['aria-invalid'],'true',bad);
  document.activeElement.blur();same(48,1.8,1);
  assert.match(text('termAviso'),/O prazo de 48 meses voltou para 1,80%/);
}
type(48,'2','25');document.activeElement.blur();same(48,1.8,1);

// Uma mudança que as parcelas editadas não aceitam volta inteira: campos, plano, histórico e quadro aberto.
start({graceMonths:0},{edits:{1:{key:'payment',value:11000}}});
let voltou=0;ctx.window.giroGuardarHistorico=()=>()=>voltou++;$('flow').open=true;
const antesDaRecusa=JSON.stringify([ctx.plan.period,ctx.plan.prazos,$('rate').value,$('months').value]);
rhythm(36,3);assert.equal(voltou,1);assert.equal($('flow').open,true);
assert.equal(JSON.stringify([ctx.plan.period,ctx.plan.prazos,$('rate').value,$('months').value]),antesDaRecusa);
assert.match(text('termAviso'),/não é compatível com os limites ou com as parcelas editadas\. O prazo de 36 meses não foi alterado/);
assert.equal(value(36,'ritmo'),'1');assert.equal(value(36,'taxa'),'1,50');assert.equal(snapshot().find(t=>t.active).payment,11000);
rate(36,'1,4');assert.equal(voltou,1);assert.equal($('rate').value,'1,40');
// Desfazer com o cursor na taxa: o campo mostra a taxa da conta, sem perder o cursor.
start();const planoAntes=structuredClone(ctx.plan);type(48,'1,8');
ctx.plan=planoAntes;ctx.update();assert.equal(cell(48,'taxa').querySelector('input').value,'1,8');
ctx.window.giroTaxaEmUso();assert.equal(cell(48,'taxa').querySelector('input').value,'1,50');
assert.equal(document.activeElement,cell(48,'taxa').querySelector('input'));document.activeElement.blur();same(48,1.5,1);

// Aplicar leva a condição da coluna ao cenário; criar cenário leva a cópia dela.
let home=0,cloned,opened='';
ctx.window.giroGoHome=()=>home++;ctx.window.giroOpenPanel=id=>opened=id;
start();rate(48,'1,7');rhythm(48,3);mark(48);$('termApply').onclick();
assert.equal(home,1);assert.equal($('months').value,'48');assert.equal($('rate').value,'1,70');assert.equal(ctx.plan.period,3);
same(48,1.7,3);same(36,1.5,1);assert(head(48).classes.has('termCurrent'));
start();rate(24,'1,9');mark(24);
ctx.window.cloneGiroTerm=(...args)=>{cloned=args;return true};
$('termEdit').onclick();assert.equal(cloned[0],24);assert.equal(cloned[1].rate,1.9);assert.equal(cloned[1].period,1);assert.equal(opened,'flow');
ctx.window.cloneGiroTerm=()=>false;$('scenarioMessage').textContent='Revise este cenário.';
$('termEdit').onclick();assert.equal(text('termWarning'),'Revise este cenário.');assert.deepEqual(chosen(),[24,36]);

// Carência paga, SAC, Bullet, taxa anual, líquido e taxa zero, com condições próprias.
start({payGrace:true},{period:3});
assert.equal(snapshot().find(t=>t.active).payment,current.rows[2].payment);assert.notEqual(current.rows[0].payment,current.rows[2].payment);
rate(48,'1,1');rhythm(48,6);same(48,1.1,6);same(60,1.5,3);
start({system:'sac',graceMonths:0});rate(60,'2,1');rhythm(60,4);same(60,2.1,4);
start({system:'bullet',graceMonths:0},{period:3});rhythm(24,0);same(24,1.5,0);
assert.equal(snapshot().find(t=>t.active).payment,current.rows.at(-1).payment);assert.match(box.textContent,/Quitação/);
mark(48);assert.match(text('termImpact'),/^A quitação/);
// O pagamento único não existe fora do Bullet: a coluna volta ao ritmo do cenário.
patch={...patch,system:'price'};ctx.update();same(24,1.5,3);
start({amountKind:'net',amount:300000,tariff:2000,financed:{iof:true}},{rate:'1,77'});rate(24,'0');same(24,0,1);same(36,1.77,1);
start({},{plan:{rateUnit:'aa'}});
assert.match(box.textContent,/Taxa a\.a\./);assert.equal(value(48,'taxa'),ctx.fmtRate(ctx.giroAnnual(1.5)));
rate(48,'24');assert.equal(value(48,'taxa'),'24,00');mark(48);
assert(Math.abs(ctx.giroAnnual(ctx.window.giroMarkedTerms()[1].op.rate)-24)<1e-9);

// Situações em que a coluna não fecha.
start({graceMonths:0},{period:6});assert.equal(cols().length,5);
start({graceMonths:0},{term:30,period:6});assert.deepEqual(cols(),[12,24,30,36,48,60]);
start({graceMonths:60},{term:72});
assert.deepEqual(chosen(),[72]);assert(head(24).classes.has('termInvalid'));assert(check(24).disabled);
assert.match(cell(24,'parcela').textContent,/Prazo menor ou igual à carência/);
assert.deepEqual(Array.from(snapshot(),t=>t.months),[12,24,36,48,60,72]);assert(snapshot().filter(t=>!t.active).every(t=>t.payment===undefined));
// Limite de caixa e parcelas editadas aparecem no aviso.
start({system:'sac',graceMonths:0,cap:5000});mark(24);assert.match(text('termWarning'),/limite/);
start({graceMonths:0},{edits:{1:{key:'payment',value:11000}}});mark(48);
assert($('compare').classes.has('hasEdits'));assert.match(text('termWarning'),/ajustes/);assert.equal(snapshot().find(t=>t.active).payment,11000);
rhythm(48,3);assert.match(text('termWarning'),/não entram neste prazo/);assert(!buttons().includes('termApply'));
// Versão anterior do cálculo, com o número de parcelas no lugar do prazo.
start({painel:false,base:'mensal',grace:6},{});
mark(48);$('termApply').onclick();assert.equal($('months').value,'42');
// Descobrir a taxa: na coluna atual ela é resultado, não campo.
start({graceMonths:0,dates:{1:'2027-01-20'}},{plan:{findRate:true}});
assert.equal(cell(36,'taxa').querySelector('input'),null);assert(cell(48,'taxa').querySelector('input'));
mark(48);assert(!buttons().includes('termApply'));assert(!$('termFlowPreview').innerHTML.includes('id="termUse"'));

// Sem dados válidos, a tabela sai e volta inteira.
start();mark(48);ctx.window.giroClearTerms();
assert.equal(snapshot(),null);assert.equal(box.innerHTML,'');assert.equal(ctx.window.giroMarkedTerms(),null);assert(editor.hidden&&$('termFlowPreview').hidden);
ctx.update();assert.deepEqual(chosen(),[36,48]);
// Recarregar a página mantém marcas e ajustes.
rate(48,'1,7');load();ids.delete('termMain');ctx.update();assert.deepEqual(chosen(),[36,48]);same(48,1.7,1);
// Meses editáveis na grade. O padrão vai até 48. 60 aparece em Todos.
const campoMeses=t=>head(t).querySelector('input[name=termMonths]');
const trocar=(t,v)=>{campoMeses(t).focus();campoMeses(t).value=v;document.activeElement.blur()};
const novo=(extra,opts={})=>{start(extra,{...opts,padrao:true});return cols()};
assert.deepEqual(novo(),[12,24,36,48]);assert.equal(ctx.plan.prazos,undefined);
$('expand').onclick();assert.equal(cols().length,49);assert.equal(campoMeses(60),null);$('termMain').onclick();assert.deepEqual(cols(),[12,24,36,48]);
// Duas cotações de 36 meses, cada uma com a própria taxa.
trocar(48,'36');assert.deepEqual(cols(),[12,24,36,36.01]);assert.equal(campoMeses(36.01).value,'36');
const duas=(t,taxa,ritmo=1)=>{const r=real(36,taxa,ritmo);assert.equal(value(t,'taxa'),ctx.fmtRate(taxa));assert.deepEqual(['juros','custo','iof'].map(l=>value(t,l)),[r.interest,r.cost,r.tax.total].map(fmt));assert.equal(value(t,'cet'),cetDe(r))};
duas(36,1.5);duas(36.01,1.5);
// Valores iguais na tela: as duas cotações recebem o visto.
assert.deepEqual(vistos('cet'),[36,36.01]);
rate(36.01,'1,7');duas(36,1.5);duas(36.01,1.7);assert(head(36).classes.has('termCurrent')&&!head(36.01).classes.has('termCurrent'));
mark(36.01);assert.equal(text('termHeadline'),'Outra cotação de 36 meses');assert.match(text('termImpact'),/^A primeira parcela .* sobe/);
given=ctx.window.giroMarkedTerms();assert.deepEqual(Array.from(given,m=>[m.chave,m.term,m.nome]),[[36,36,'36 meses a 1,50% a.m.'],[36.01,36,'36 meses a 1,70% a.m.']]);
assert.equal(given[1].solved.cost,real(36,1.7,1).cost);assert.equal(given[1].op.term,36);
rate(36.01,'1,5');assert.deepEqual(Array.from(ctx.window.giroMarkedTerms(),m=>m.nome),['36 meses a 1,50% a.m. (1)','36 meses a 1,50% a.m. (2)']);
rate(36.01,'1,7');rhythm(36.01,3);assert.equal(ctx.window.giroMarkedTerms()[1].nome,'36 meses a 1,70% a.m., trimestral');rhythm(36.01,1);
// Uma terceira também cabe, e outra coluna não muda.
trocar(24,'36');assert.deepEqual(cols(),[12,36,36.01,36.02]);duas(36.01,1.7);duas(36.02,1.5);assert.deepEqual(chosen(),[36,36.01]);
// Aplicar a segunda troca as duas de lugar.
$('termApply').onclick();assert.equal($('rate').value,'1,70');assert.equal($('months').value,'36');duas(36,1.7);duas(36.01,1.5);
// A segunda cotação de outro prazo vira a do cenário, e a primeira continua na tela.
novo();trocar(24,'48');rate(48.01,'1,2');mark(48.01);$('termApply').onclick();assert.equal($('months').value,'48');assert.equal($('rate').value,'1,20');
assert.deepEqual(cols(),[12,36,48,48.01]);assert.equal(value(48.01,'taxa'),'1,50');assert.equal(value(36,'taxa'),'1,50');
// Editar em novo cenário leva o prazo de verdade.
novo();trocar(48,'36');rate(36.01,'1,9');mark(36.01);cloned=null;ctx.window.cloneGiroTerm=(...a)=>{cloned=a;return true};$('termEdit').onclick();assert.equal(cloned[0],36);assert.equal(cloned[1].rate,1.9);
// Na coluna do cenário, muda o prazo dele. A taxa e as outras colunas ficam.
novo();rate(36,'1,2');trocar(36,'40');assert.equal($('months').value,'40');assert.equal($('rate').value,'1,20');assert.deepEqual(cols(),[12,24,40,48]);
assert(head(40).classes.has('termCurrent'));same(40,1.2,1);for(const t of [12,24,48])same(t,1.5,1);
trocar(40,'48');assert.deepEqual(cols(),[12,24,48,48.01]);same(48,1.2,1);assert.equal(value(48.01,'taxa'),'1,50');assert.equal($('months').value,'48');
// Um prazo novo que vira coluna não traz ajuste antigo escondido.
novo();ctx.plan.prazos={proprios:{60:{rate:3,period:1}}};ctx.update();trocar(48,'60');assert.deepEqual(cols(),[12,24,36,60]);same(60,1.5,1);
// Valores inválidos não mudam nada.
novo();for(const bad of ['','0','601','abc','3,5','-4']){trocar(24,bad);assert.deepEqual(cols(),[12,24,36,48],bad);assert.equal(campoMeses(24).value,'24');assert.match(text('termAviso'),/Informe de 1 a 600 meses\. O prazo de 24 meses não foi alterado/)}
trocar(24,'24');assert.equal(ctx.plan.prazos,undefined);
// Prazo menor que a carência avisa na própria coluna.
novo();trocar(12,'5');assert.match(cell(5,'parcela').textContent,/menor ou igual à carência/);trocar(5,'12');assert.deepEqual(cols(),[12,24,36,48]);same(12,1.5,1);
// Desfazer repõe as colunas, e as marcas acompanham.
novo();mark(48);const antesTroca=structuredClone(ctx.plan);trocar(48,'42');assert.deepEqual(chosen(),[36,42]);const depoisTroca=structuredClone(ctx.plan);
ctx.plan=antesTroca;ctx.update();assert.deepEqual(cols(),[12,24,36,48]);assert.deepEqual(chosen(),[36,48]);
ctx.plan=depoisTroca;ctx.update();assert.deepEqual(cols(),[12,24,36,42]);assert.deepEqual(chosen(),[36,42]);
// Igualar as taxas mantém os prazos escolhidos. O quadro da explicação mostra os mesmos.
rate(42,'2');$('termReset').onclick();assert.deepEqual(cols(),[12,24,36,42]);same(42,1.5,1);
box.onclick({target:{closest:()=>true}});assert.deepEqual($('ajudaExemplo').children.map(r=>r.children[0].textContent),['12 meses','24 meses','36 meses','42 meses']);
// Coluna trazida de Todos pela marca, trocada e desfeita: volta ao prazo que tinha.
novo();$('expand').onclick();mark(30);$('termMain').onclick();const antesMarca=structuredClone(ctx.plan);trocar(30,'33');assert.deepEqual(chosen(),[33,36]);
ctx.plan=antesMarca;ctx.update();assert.deepEqual(chosen(),[30,36]);assert.deepEqual(cols(),[12,24,30,36,48]);
// Todos mostra também as colunas próprias, mesmo sem marca.
novo();trocar(48,'36');trocar(24,'72');$('expand').onclick();assert(cols().includes(36.01)&&cols().includes(72));$('termMain').onclick();assert.deepEqual(cols(),[12,36,36.01,72]);
// Na coluna do cenário, o aviso diz o motivo certo e nada muda.
novo({graceMonths:6});trocar(36,'5');assert.match(text('termAviso'),/maior que a carência de 6 meses\. O prazo de 36 meses não foi alterado/);assert.equal($('months').value,'36');
novo({graceMonths:0},{period:3});trocar(36,'40');assert.match(text('termAviso'),/não fecha com a periodicidade do cenário \(trimestral\)/);assert.deepEqual(cols(),[12,24,36,48]);
// Ao descobrir a taxa, o campo do cenário é o número de parcelas: 24 meses por trimestre são 8.
{
  const comum=ctx.update;
  ctx.update=()=>{const parcelas=$('months').value;$('months').value=String(Number(parcelas)*(ctx.plan.period||1)+(patch.graceMonths||0));try{return comum()}finally{$('months').value=parcelas}};
  novo({graceMonths:0},{term:12,period:3,plan:{findRate:true}});assert(head(36).classes.has('termCurrent'));
  trocar(36,'24');assert.equal($('months').value,'8');assert(head(24).classes.has('termCurrent'));
  novo({graceMonths:6},{term:30,plan:{findRate:true}});assert(head(36).classes.has('termCurrent'));
  trocar(36,'48');assert.equal($('months').value,'42');assert(head(48).classes.has('termCurrent'));
  ctx.update=comum;
}
// O toque que tira o cursor do campo vale para a coluna certa, e um toque antigo não volta.
{
  const espera=[];ctx.setTimeout=f=>espera.push(f);El.prototype.click=function(){this.checked=!this.checked;box.onchange({target:this})};
  const tocar=t=>box.events.pointerdown({target:{closest:()=>head(t).querySelector('label')}}),solta=()=>{while(espera.length)espera.shift()()};
  novo();tocar(24);mark(24);trocar(48,'30');solta();assert.deepEqual(chosen(),[24,36]);
  novo();campoMeses(48).focus();campoMeses(48).value='30';tocar(24);document.activeElement.blur();solta();assert.deepEqual(chosen(),[24,36]);
  novo();campoMeses(48).focus();campoMeses(48).value='30';const taxa12=cell(12,'taxa').querySelector('input');
  box.events.focusout({target:campoMeses(48),relatedTarget:taxa12});document.activeElement=null;solta();assert.equal(document.activeElement,cell(12,'taxa').querySelector('input'));document.activeElement.blur();
}
// Parcelas editadas que não aceitam o prazo novo: tudo volta.
{
  const conta=ctx.update;ctx.update=()=>{if($('months').value==='31'){current=null;ctx.window.giroClearTerms();return null}return conta()};
  novo({graceMonths:0},{edits:{1:{key:'payment',value:11000}}});mark(48);const estado=()=>JSON.stringify([cols(),chosen(),$('months').value,$('rate').value,ctx.plan]),antes=estado();
  trocar(36,'31');assert.equal(estado(),antes);assert.match(text('termAviso'),/parcelas editadas\. O prazo de 36 meses não foi alterado/);ctx.update=conta;
}
// Recarregar mantém as duas cotações e as marcas.
novo();trocar(48,'36');rate(36.01,'1,7');mark(36.01);load();ids.delete('termMain');ctx.update();assert.deepEqual(cols(),[12,24,36,36.01]);assert.deepEqual(chosen(),[36,36.01]);duas(36.01,1.7);
console.log('Comparação de prazos OK. Colunas, marcas, limite de 5, taxa e periodicidade próprias, cenário, desfazer, avisos e recarga.');
