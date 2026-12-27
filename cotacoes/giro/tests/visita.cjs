process.chdir(require('node:path').join(__dirname,'../dist'));
const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs');
const seed=process.cwd()+'/';
let storage={},local=null,cheio=false,noSlide=false;
function create(parent){
 const nodes={};
 class Elem{
  constructor(tag,id){this.tag=tag;this.attrs={};this.children=[];this.hidden=false;this.listeners={};this.classList={toggle(){},contains:x=>x==='giro-slide'&&noSlide&&this.tag==='body'};this.options=[];this.selectedOptions=[{textContent:'PJ'}];this.textContent='';this.value=this.defaultValue='';this.open=false;this.className='';if(id)this.id=id}
  set id(x){this._id=x;nodes[x]=this}get id(){return this._id}
  set innerHTML(html){if(html.includes('visitTitle')){this.append(new Elem('h2','visitTitle'),new Elem('p','visitMessage'),new Elem('div'))}}
  get lastElementChild(){return this.children.at(-1)}
  append(...nodes){for(const node of nodes){if(node instanceof Elem)node.parent=this;this.children.push(node)}}
  prepend(...nodes){this.children.unshift(...nodes)}
  click(){if(!this.disabled){this.focus();this.onclick?.();for(const f of this.listeners.click||[])f()}}
  showModal(){this.open=true}
  close(){this.open=false;for(const f of this.listeners.close||[])f()}
  select(){}
  focus(){document.activeElement=this}
  setAttribute(k,v){this.attrs[k]=String(v)}
  removeAttribute(k){delete this.attrs[k]}
  hasAttribute(k){return k in this.attrs}
  replaceChildren(...args){this.children=[];this.append(...args)}
  closest(x){return x==='.box'?this.parent:null}
  getBoundingClientRect(){return {top:42}}
  addEventListener(k,f){(this.listeners[k]||=[]).push(f)}
  querySelector(sel){
   if(sel==='.active button')return this.querySelector('.active')?.children[0];
   if(sel==='.active')return this.children.find(ch=>ch.className.includes('active'));
   return this.children.find(ch=>ch.tag===sel);
  }
 }
 const $=id=>nodes[id]||new Elem('div',id),q=id=>$(id);
 const escuta={};
 const document={addEventListener(k,f){(escuta[k]||=[]).push(f)},body:new Elem('body'),createElement:tag=>new Elem(tag),querySelector:q};
 $('scenarioSubset').append(new Elem('details'));
 $('compareScenarios').append(new Elem('span'));
 $('renameWrap').hidden=true;$('periodMode').onchange=()=>{};
 const fields=['amount','rate','grace','months','fee','tariff','other','city','date','base','cap'].map($);
 const seedValues=['250.000,00','1,50','0','36','0,00','0,00','0,00','Votorantim - SP','2026-12-15','dc',''];
 fields.forEach((f,i)=>{f.value=f.defaultValue=seedValues[i];new Elem('div').append(f)});
 const undo=$('undo'),redo=$('redo');
 undo.setAttribute('data-undo',true);redo.setAttribute('data-redo',true);
 const all=s=>s==='[data-undo]'?[undo]:s==='[data-redo]'?[redo]:s==='[data-undo],[data-redo]'?[undo,redo]:[];
 const sessionStorage={getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]};
 // A cópia do aparelho só entra nos testes de memória (memoria.cjs).
 const localStorage=local&&{getItem:k=>local[k],setItem:(k,v)=>{if(cheio)throw new Error('sem espaço');local[k]=v},removeItem:k=>delete local[k]};
 const parse=s=>+String(s).replaceAll('.','').replace(',','.');
 const ctx={all,$,q,fields,document,structuredClone,sessionStorage,localStorage,parent,embedded:!!parent,expanded:false,frame:null,activeEdit:null,Intl,Date,console,innerWidth:390,closeLimits(){},suggest(){},put:(k,t)=>$(k).textContent=t,matchMedia(){return {matches:false}},goalText:()=>'',readRate:parse,parse,fmtRate:x=>x.toFixed(2),cash:x=>x+' R$',selected:'k',changes:{},dates:{},prefixes:{},plan:{kind:'net',exceptions:[],adapt:false},days:{},activeCity:'Votorantim - SP',
  normalizeCity:x=>x,lookup:new Map(['Votorantim - SP','Sorocaba - SP','São Paulo - SP'].map(x=>[x,x]))};
 ctx.window=ctx;
 ctx.values=()=>({inputs:fields.map(f=>f.value),dates:ctx.dates,changes:ctx.changes,prefixes:ctx.prefixes,plan:ctx.plan,days:ctx.days});
 ctx.apply=v=>{fields.forEach((f,i)=>f.value=v.inputs[i]??'');ctx.dates=v.dates||{};ctx.days=v.days||{};ctx.changes=v.changes||{};ctx.plan=v.plan||{kind:'net',exceptions:[],adapt:false};ctx.prefixes=v.prefixes||{};ctx.normalizeRateInput();ctx.update()};
 ctx.update=()=>{
  ctx.activeCity=$('city').value;
  ctx.operation={rate:ctx.effectiveRate(parse($('rate').value),ctx.plan),fee:parse($('fee').value),tariff:parse($('tariff').value),
    other:parse($('other').value),cap:parse($('cap').value||0),date:$('date').value,amount:parse($('amount').value),
    amountKind:ctx.plan.kind,cal:ctx.calendarFor(ctx.activeCity,ctx.days[ctx.activeCity]||[],ctx.plan.excluded?.[ctx.activeCity]||[],ctx.painelRateMode()),
    base:$('base').value,edits:ctx.changes.k||{},dates:ctx.dates.k||{},
    exceptions:ctx.plan.exceptions,adapt:ctx.plan.adapt};
  ctx.current=null;
  if(ctx.operation.amount>0&&Number($('months').value)>0){
    Object.assign(ctx.operation,ctx.giroOperationFields(ctx.plan,ctx.values().inputs));
    if(ctx.plan.findRate){
      const answer=ctx.GiroMath.rateFromPayment(ctx.operation,parse(ctx.plan.installment));
      ctx.operation.rate=answer.rate;ctx.current=answer.s;
    }else ctx.current=ctx.GiroMath.solve(ctx.operation);
  }
  $('open').disabled=!ctx.current;ctx.refreshScenarios?.();ctx.refreshGiroUX?.()
 };
 ctx.presentOperation=()=>{ctx.presented=ctx.getPresentationScenario()};
 ctx.presentComparison=(...args)=>{ctx.presentedPair=args};
 vm.createContext(ctx);
 for(const k of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras','orcamento','condicoes','executivo'])vm.runInContext(fs.readFileSync(seed+k+'.js','utf8'),ctx,{filename:k+'.js'});
 ctx.plan=ctx.giroDefaultPlan();
 ctx.update();
 for(const k of ['memoria','scenarios','ux'])vm.runInContext(fs.readFileSync(seed+k+'.js','utf8'),ctx,{filename:k+'.js'});
 const click=k=>$(k).click(), val=(k,v)=>{$(k).value=String(v);ctx.update()},tab=i=>$('scenarioTabs').children[i].children[0].click(),sel=i=>$('subsetControls').children[i].click(),edit=()=>{const t=$('scenarioTabs').querySelector('.active');t.children[1].click()},pair=()=>ctx.getComparisonPair()?.map(v=>v.name).join('/');
 const digitou=()=>{for(const f of escuta.input||[])f({target:$('amount')})};
 return {digitou,ctx,click,val,tab,sel,edit,pair,book:ctx.giroBook,$,document};
}
let n=0;const eq=(got,want)=>{assert.equal(got,want);n++};
const c=create();const {$,ctx,click,val,tab,sel,edit,book,pair}=c;
eq(book.items.length,1);eq(book.items[0].name,'Cenário 1');eq($('compareScenarios').disabled,true);eq($('undo').disabled,true);
eq(ctx.plan.kind,'gross');eq(ctx.plan.painel,true);eq($('base').value,'dc');eq($('months').value,'36');
val('months',24);eq($('undo').disabled,false);edit();$('scenarioName').value='Visita anterior';click('showOperation');eq(ctx.presented.name,'Visita anterior');
click('newScenario');eq(book.items.length,2);eq(book.items[1].name,'Cenário 2');eq($('months').value,'24');eq($('undo').disabled,true);
val('months',48);click('compareScenarios');eq(pair(),'Visita anterior/Cenário 2');eq($('scenarioSubset').hidden,false);
sel(1);eq($('showPair').disabled,true);eq(ctx.getComparisonPair(),null);sel(1);eq($('showPair').disabled,false);click('showPair');eq(ctx.presentedPair.length,2);
click('backSimulation');tab(0);eq(c.document.activeElement.textContent,'Visita anterior');eq($('months').value,'24');click('undo');eq($('months').value,'36');tab(1);eq($('months').value,'48');
val('amount','');eq($('recoverScenario').hidden,false);eq($('newScenario').disabled,true);tab(0);eq($('amount').value,'250.000,00');tab(1);eq($('amount').value,'');eq($('undo').disabled,false);
const re=create();eq(re.$('amount').value,'');eq(re.$('recoverScenario').hidden,false);re.click('undo');eq(re.$('amount').value,'250.000,00');
click('recoverScenario');eq($('amount').value,'250.000,00');eq($('months').value,'48');tab(0);click('redo');eq($('months').value,'24');
click('newScenario');click('newScenario');click('newScenario');
click('compareScenarios');eq(pair(),'Visita anterior/Cenário 2');sel(3);sel(4);eq(pair(),'Visita anterior/Cenário 2/Cenário 4/Cenário 5');
sel(2);eq(pair(),'Visita anterior/Cenário 2/Cenário 4/Cenário 5');eq($('choiceNote').textContent.includes('Máximo'),true);sel(1);sel(2);eq(pair(),'Visita anterior/Cenário 3/Cenário 4/Cenário 5');click('backSimulation');click('compareScenarios');eq(pair(),'Visita anterior/Cenário 3/Cenário 4/Cenário 5');click('backSimulation');
const r2=create();r2.click('compareScenarios');eq(r2.pair(),'Visita anterior/Cenário 3/Cenário 4/Cenário 5');
edit();$('scenarioName').value='Visita anterior';ctx.presented=ctx.presentedPair=null;click('showOperation');eq($('renameWrap').hidden,false);eq(ctx.presented,null);eq(ctx.presentedPair,null);click('removeScenario');click('visitCancel');eq(book.items.length,5);click('removeScenario');click('visitAccept');eq(book.items.length,4);eq($('renameWrap').hidden,true);
tab(0);val('date','2026-12-15');val('amount','123456');ctx.dates={k:{2:'2027-02-28'}};ctx.update();eq(ctx.getPresentationScenario().edited,true);
const frame=create(ctx);frame.ctx.giroTransfer(ctx.values());eq(frame.$('amount').value,'123456');eq(frame.book.items.length,4);frame.click('newVisit');frame.click('visitCancel');eq(frame.book.items.length,4);frame.click('newVisit');frame.click('visitAccept');eq(frame.book.items.length,1);eq(frame.$('undo').disabled,true);eq(frame.$('compareScenarios').disabled,true);
eq($('amount').value,'250.000,00');eq(book.items.length,1);eq(book.items[0].name,'Cenário 1');eq(ctx.giroHistory.size,1);eq($('undo').disabled,true);
ctx.giroTransfer(frame.ctx.values());eq($('undo').disabled,true);eq($('amount').value,'250.000,00');eq(JSON.stringify(storage).includes('Visita anterior'),false);eq(ctx.getPresentationScenario().edited,false);
const r3=create();eq(r3.book.items.length,1);eq(r3.$('compareScenarios').disabled,true);eq(r3.$('undo').disabled,true);
const oldVisit={...r3.ctx.values(),plan:{kind:'net',exceptions:[],adapt:false}};
oldVisit.inputs[3]='24';oldVisit.inputs[9]='mensal';
storage={'giro.book.v2':JSON.stringify({items:[{name:'Antigo',state:oldVisit,s:{gross:0}},{name:'Antigo 2',state:oldVisit,s:{gross:0}}],active:1})};
const legacy=create();eq(legacy.book.items[0].s.net,250000);eq(legacy.book.items[1].s.net,250000);eq(storage['giro.book.v2'],undefined);
eq(legacy.$('base').value,'mensal');
// Restauração da v20, tanto para taxa descoberta como para taxa informada.
// Ao converter de seis para duas casas, o valor efetivo deve acompanhar o cenário.
const oldA=structuredClone(legacy.ctx.values()),oldB=structuredClone(oldA);
oldA.inputs[1]='0,618341';oldA.inputs[9]='du';oldA.plan.exactRate=.6183413161253962;
oldB.inputs[1]='1,376581';oldB.inputs[9]='dc';
storage={'giro.book.v3':JSON.stringify({items:[{state:oldA},{state:oldB}],active:1})};
const migrated=create();eq(migrated.$('rate').value,'1,38');eq(migrated.ctx.operation.rate,1.376581);
eq(migrated.$('base').value,'dc');eq(migrated.$('stickyRate').textContent,'1,38% a.m.');
migrated.tab(0);eq(migrated.$('base').value,'du');eq(migrated.$('rate').value,'0,62');
eq(migrated.ctx.operation.rate,oldA.plan.exactRate);eq(migrated.$('stickyRate').textContent,'0,62% a.m.');
const reopened=create();eq(reopened.ctx.operation.rate,oldA.plan.exactRate);
reopened.click('newScenario');eq(reopened.ctx.operation.rate,oldA.plan.exactRate);
delete reopened.ctx.plan.exactRate;reopened.val('rate','0,621348');
reopened.ctx.normalizeRateInput();reopened.ctx.update();
eq(reopened.ctx.operation.rate,.621348);eq(reopened.$('rate').value,'0,62');
eq(reopened.$('editCount').textContent,'1 campo alterado');
reopened.click('undo');eq(reopened.ctx.operation.rate,oldA.plan.exactRate);
eq(reopened.$('undo').disabled,true);eq(reopened.$('editCount').textContent,'');
reopened.click('redo');eq(reopened.ctx.operation.rate,.621348);
reopened.click('newVisit');reopened.click('visitAccept');
eq(reopened.$('rate').value,'1,50');eq(reopened.$('base').value,'dc');eq(reopened.ctx.operation.term,36);
reopened.ctx.plan.findRate=true;reopened.ctx.refreshGiroUX();
eq(reopened.$('stickyRate').textContent,reopened.ctx.cash(reopened.ctx.current.payment));
reopened.ctx.plan.findRate=false;reopened.ctx.refreshGiroUX();
eq(reopened.$('stickyRate').textContent,'1,50% a.m.');
// Um mesmo atendimento pode conter cenários v21 e novas operações do Painel.
// O período em meses e as linhas de juros não devem ser confundidos na reabertura.
const legacyDC=structuredClone(oldVisit);
legacyDC.inputs[9]='dc';legacyDC.inputs[2]='6';legacyDC.inputs[3]='36';legacyDC.inputs[8]='2026-12-15';
const currentDC=structuredClone(legacyDC);currentDC.plan=ctx.giroDefaultPlan();
currentDC.inputs[4]='1.000,00';currentDC.inputs[5]='500,00';currentDC.inputs[7]='Sorocaba - SP';
storage={'giro.book.v3':JSON.stringify({items:[{state:legacyDC},{state:currentDC}],active:1})};
const mix=create(),legacyTotal=mix.book.items[0].s.cost;
mix.click('compareScenarios');mix.click('showPair');mix.click('backSimulation');
const [older,panel]=mix.ctx.presentedPair; // ordem de criação
eq(panel.s.cost<older.s.cost,true);
eq(older.painel,false);eq(older.grace,6);eq(older.s.rows.length,42);eq(older.s.net,250000);
eq(panel.painel,true);eq(panel.term,36);eq(panel.graceMonths,6);eq(panel.grace,0);eq(panel.months,30);
eq(panel.s.rows.length,30);eq(panel.s.rows[0].iso,'2027-07-15');eq(panel.s.payment,11437.10);eq(panel.s.cost,102793.81);
mix.click('newScenario');mix.ctx.plan.payGrace=true;mix.ctx.update();
eq(mix.ctx.getPresentationScenario().grace,6);eq(mix.ctx.current.rows.length,36);eq(mix.ctx.current.rows[0].principal,0);
mix.click('undo');eq(mix.ctx.current.cost,panel.s.cost);mix.click('redo');eq(mix.ctx.current.cost,95913.02);
// A quitação durante a carência pode deixar menos linhas que o previsto.
mix.ctx.changes={k:{1:{key:'payment',value:500000}}};mix.ctx.update();
eq(mix.ctx.current.earlyEnd.number,1);eq(mix.ctx.current.rows.length,1);
eq(mix.ctx.getPresentationScenario().s.payment,mix.ctx.current.rows[0].payment);
const closed=create();eq(closed.ctx.current.rows.length,1);eq(closed.ctx.current.rows[0].balance,0);
mix.click('undo');eq(mix.ctx.current.cost,95913.02);
mix.ctx.plan.system='sac';mix.ctx.plan.period=3;mix.ctx.update();
eq(mix.ctx.operation.grace,2);eq(mix.ctx.operation.months,10);eq(mix.ctx.current.rows.length,12);
mix.val('fee','1,00');
Object.assign(mix.ctx.plan,{feePct:true,insurancePct:'0,30',registry:'125,00',
  financed:{fee:true,tariff:true,other:false,registry:true,insurance:false,iof:true}});
mix.ctx.update();
const withCosts=mix.ctx.getPresentationScenario();
eq(withCosts.system,'sac');eq(withCosts.period,3);eq(withCosts.payGrace,true);
eq(withCosts.feePct,true);eq(withCosts.insurancePct,.30);eq(withCosts.registry,125);
eq(withCosts.s.fees.fee,2500);eq(withCosts.s.fees.insurance,750);eq(withCosts.s.net,249250);
eq(withCosts.s.financedFees,3125);eq(withCosts.s.financeIof,true);
eq(mix.$('chargeNote').textContent,mix.ctx.cash(withCosts.s.costs+withCosts.s.tax.total));
mix.ctx.plan.financed.fee=false;mix.ctx.update();
eq(withCosts.financed.fee,true);eq(mix.ctx.current.net,246750);
mix.click('undo');eq(mix.ctx.plan.financed.fee,true);
const again=create();
eq(again.ctx.current.cost,withCosts.s.cost);eq(again.book.items[0].s.cost,legacyTotal);eq(again.book.items[1].s.cost,panel.s.cost);
eq(again.ctx.getPresentationScenario().financed.fee,true);eq(again.ctx.getPresentationScenario().s.rows.length,12);
const mobile=create(again.ctx);mobile.ctx.giroTransfer(again.ctx.values());
eq(mobile.ctx.current.cost,withCosts.s.cost);eq(mobile.ctx.plan.system,'sac');
mobile.click('newScenario');mobile.val('grace',0);
Object.assign(mobile.ctx.plan,{system:'bullet',period:0,payGrace:false});mobile.ctx.update();
eq(mobile.ctx.current.rows.length,1);eq(mobile.ctx.current.rows[0].balance,0);
mobile.ctx.plan.period=6;mobile.ctx.update();
again.ctx.giroTransfer(mobile.ctx.values());eq(again.ctx.operation.system,'bullet');eq(again.ctx.operation.grace,5);
eq(again.ctx.current.rows.length,6);eq(again.ctx.current.rows[4].principal,0);
// Uma carência capitalizada maior que o número de parcelas não esvazia os pagamentos.
again.tab(1);again.val('grace','30');eq(again.ctx.current.rows.length,6);eq(again.ctx.operation.grace,0);
again.ctx.plan.findRate=true;again.ctx.plan.installment='70.000,00';again.val('months',6);
eq(again.ctx.operation.term,36);eq(again.ctx.current.payment,70000);
const rediscovered=create();eq(rediscovered.ctx.current.payment,70000);eq(rediscovered.ctx.operation.rate,again.ctx.operation.rate);
eq(rediscovered.ctx.getPresentationScenario().inferred,true);eq(rediscovered.ctx.getPresentationScenario().term,36);
eq(rediscovered.$('stickyRate').textContent,rediscovered.ctx.cash(70000));
rediscovered.click('newVisit');rediscovered.click('visitAccept');
eq(rediscovered.ctx.plan.kind,'gross');eq(rediscovered.ctx.plan.system,'price');eq(rediscovered.ctx.operation.period,1);
eq(rediscovered.ctx.plan.feePct,false);eq(rediscovered.ctx.operation.registry,0);eq(rediscovered.ctx.operation.insurancePct,0);
eq(rediscovered.ctx.operation.graceMonths,0);eq(rediscovered.ctx.operation.term,36);eq(rediscovered.book.items.length,1);
// A troca de abas e a reabertura preservam a forma de pagamento do IOF.
// O IOF é sempre PJ geral: diária e adicional, sem enquadramento.
rediscovered.ctx.plan.financed.iof=true
rediscovered.ctx.update()
const savedTax=rediscovered.ctx.current.tax.total
rediscovered.click('newScenario')
rediscovered.ctx.plan.financed.iof=false
rediscovered.ctx.update()
const reopenedTax=create()
eq(reopenedTax.ctx.current.financeIof,false)
eq(reopenedTax.ctx.current.tax.rate,820)
reopenedTax.tab(0)
eq(reopenedTax.ctx.current.financeIof,true)
eq(reopenedTax.ctx.current.tax.total,savedTax)
eq(reopenedTax.ctx.current.tax.daily>0,true)
eq(reopenedTax.ctx.current.tax.extra>0,true)
eq(savedTax>0,true)
console.log('Verificações de visita, rascunhos, comparação, foco, prévias e migração',n,'OK.');
