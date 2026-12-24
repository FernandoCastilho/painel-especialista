process.chdir(require('node:path').join(__dirname,'../dist'));
const fs=require('node:fs'),vm=require('vm'),assert=require('node:assert/strict');
class El{
 constructor(id){this.id=id;this.classList={add(){},toggle(){}};this.events={};this.value='';this.dataset={};this.rows=[];this.children=[];this.selectedOptions=[{textContent:'DU'}];this.validity={valid:true};this.open=false;this.attributes={};this.isConnected=true;this.scrollLeft=this.scrollTop=0;this.textContent=''}
 querySelector(){return null}
 setAttribute(k,v){this.attributes[k]=String(v)}
 removeAttribute(k){delete this.attributes[k]}
 getAttribute(k){return this.attributes[k]||null}
 add(x){this.children.push(x)}
 addEventListener(k,v){this.events[k]=v}
 replaceChildren(...cs){this.children=cs}
 append(...cs){this.children.push(...cs)}
 closest(k){return k==='details'?['fee','other','tariff'].includes(this.id)?get('advCosts'):(this.id==='cap'?get('budget'):null):this}
 after(n){elements[n.id]=n}
 select(){}
 scrollIntoView(){}
 focus(){document.activeElement=this}
 remove(){this.isConnected=false}
}
const elements={},get=id=>elements[id]??=new El(id);
Object.assign(globalThis,{document:{activeElement:null,body:get('body'),querySelector:get,querySelectorAll(){return []},getElementById:get,createElement:tag=>new El(tag)},window:{},location:{search:''},Option:function(x,v){this.textContent=x;this.value=v},innerWidth:1200});
const defaults={amount:'250000',rate:'1,50',months:'48',grace:'0',fee:'1000',tariff:'500',other:'0',date:'2026-12-15',city:'Votorantim - SP',taxMode:'pj',base:'du',cap:''};
for(const [k,v] of Object.entries(defaults))get(k).defaultValue=get(k).value=v;
const exe=code=>vm.runInThisContext(code);
for(const f of ['cidades','estados','locais','referencias','calendar','fluxo','motor','regras','painel','orcamento','condicoes','praca','app','editor'])exe(fs.readFileSync(f+'.js','utf8'));
const currentOf=()=>exe('current'),snap=()=>structuredClone(exe('values()'));
const change=opts=>{for(let [k,v]of Object.entries(opts))get(k).value=String(v);exe('update()')};
function start(opts={},kind='net'){get('reset').onclick();exe("plan.painel=false;plan.kind='"+kind+"'");change({...defaults,...opts});assert(currentOf(),get('error').textContent)}
function op(n,key,val,scope='first'){
 let b=new El('cell'),cell=new El('td'),old=currentOf().rows[n-1];
 b.dataset={n,key};b.parentElement=cell;b.textContent=key==='date'?old.date:exe('fmt')(old[key]);exe("editCell")({target:b});
 let [i,err]=cell.children;
 i.value=String(val);i.oninput();
 let ok=exe('activeEdit.finish')(true,key==='date'?scope:undefined);
 return {ok,i,err,confirm(){assert(err.children.length);err.children[0].onclick()},cancel(){exe('activeEdit.close(true)')}}
}
let currentField=(n,k)=>currentOf().rows[n-1][k];
start({months:36},'gross');assert(op(1,'interest',2000).ok);
assert(op(1,'principal',5000).ok);
assert.equal(currentField(1,'payment'),7000);
assert.equal(currentField(1,'interest'),2000);
assert.equal(currentField(1,'principal'),5000);
assert.equal(currentOf().manual[1].interest,2000);
let confirm=op(1,'payment',10000);
assert.equal(confirm.ok,false);assert.equal(currentField(1,'principal'),5000);confirm.confirm();
assert.equal(currentField(1,'payment'),10000);assert.equal(currentField(1,'interest'),2000);
assert(op(1,'interest','').ok);
assert.equal(currentField(1,'interest'),3750);
assert.equal(currentField(1,'payment'),10000);
assert(op(1,'payment','').ok);
assert.equal(Object.keys(currentOf().manual).length,0);
console.log('04 juros + principal, travas, substituir e remover');
start();assert(op(2,'principal',5000).ok);
let prior=currentOf().rows.slice(0,2).map(v=>v.payment);
let x=op(3,'date','31/03/2027','all');console.log('05 proposta',x.ok,x.err.textContent);
assert(!x.ok);assert(x.err.textContent.includes('juros'));x.confirm();assert.equal(exe('activeEdit'),null);
assert.deepEqual(currentOf().rows.slice(0,2).map(v=>v.payment),prior);
assert.equal(currentField(3,'date'),'31/03/2027');
assert.equal(currentField(4,'planned'),'2027-04-30');
assert.equal(currentField(2,'principal'),5000);
assert.equal(currentOf().manual[2].interest,currentField(2,'interest'));
console.log('05 confirmado com prefixo',prior);
change({rate:'1,40'});assert(currentOf(),get('error').textContent);
assert.equal(currentField(3,'date'),'31/03/2027');
change({months:'6'});assert(currentOf(),get('error').textContent);assert(get('schedule').innerHTML.includes('fora deste prazo'));
change({months:'60'});assert(currentOf(),get('error').textContent);assert.equal(currentField(60,'planned'),'2031-12-31');
change({grace:'2'});assert.equal(currentOf(),null);assert.equal(get('discardFlow').hidden,false);
change({grace:'0'});assert(currentOf());assert.equal(currentField(2,'principal'),5000);
start({months:24,fee:0,tariff:0});prior=currentOf().rows.slice(0,5).map(v=>v.payment);
assert(op(6,'payment',20000).ok);assert.deepEqual(currentOf().rows.slice(0,5).map(v=>v.payment),prior);
console.log('05 fixa 6ª',prior,currentField(6,'payment'));
start({months:60,fee:0,tariff:0,rate:'2,50'},'gross');
x=op(3,'date','31/03/2027','all');
console.log('01 rejeitado',x.ok,x.err.textContent);assert(!x.ok);
assert(x.err.textContent.includes('juros'));x.cancel();
assert.equal(currentField(3,'date'),'15/03/2027');
let s=snap();s.dates={'invalid':{3:'2027-03-31'}};
exe('apply')(s);assert.equal(currentOf(),null);assert.equal(get('discardFlow').hidden,false);get('discardFlow').onclick();assert(currentOf());
console.log('01 recuperar fluxo v18');
start();
for(const k of ['fee','tariff','other','cap','city','date','months','rate','grace','amount']){
 const before=get(k).value;change({[k]:k==='cap'?'-1':''});assert.equal(currentOf(),null);assert.equal(get(k).getAttribute('aria-invalid'),'true');assert.equal(get(k).getAttribute('aria-describedby'),k+'Issue');assert(!get(k+'Issue').hidden);assert(get(k+'Issue').textContent.length);
 if(k==='fee')assert(get('advCosts').open);
 assert.equal(get('open').disabled,true);
 assert.equal(get('payment').textContent,'—');
 change({[k]:before});assert(currentOf());assert.equal(get(k).getAttribute('aria-invalid'),null);assert(get(k+'Issue').hidden);
}
console.log('14 validação e restauração dos 10 campos');
start();
const initial=currentOf();assert(op(3,'date','22/03/2027','first').ok);assert.equal(currentField(3,'date'),'22/03/2027');assert.equal(currentField(4,'date'),'15/04/2027');
for(const k of ['cost','interest','cet'])assert.notEqual(initial[k],currentOf()[k]);assert.notEqual(currentOf().tax.total,initial.tax.total);
assert(op(3,'date','','first').ok);assert.equal(currentField(3,'date'),'15/03/2027');assert.equal(initial.total,currentOf().total);
console.log('03 data individual e restauração');
console.log('App integrado, testes concluídos.');
start({months:12});
assert(op(3,'date','22/03/2027','all').ok);change({months:24});assert.equal(currentField(24,'planned'),'2028-12-22');assert(op(17,'date','18/05/2028','first').ok);assert.equal(currentField(17,'planned'),'2028-05-18');
change({months:36});assert.equal(currentField(17,'planned'),'2028-05-18');assert.equal(currentField(36,'planned'),'2029-12-22');
console.log('05 ampliar prazo e editar nova data sem ser substituída');
start({months:12});
assert(op(3,'payment',25000).ok);
assert(op(3,'interest',1000).ok);
assert.equal(currentField(3,'payment'),25000);assert.equal(currentField(3,'interest'),1000);assert.equal(currentField(3,'principal'),24000);
assert(op(3,'payment','').ok);assert.equal(currentField(3,'interest'),1000);
assert(op(3,'interest','').ok);assert(!Object.keys(currentOf().manual).length);
assert(op(12,'interest',0).ok);assert.equal(currentField(12,'interest'),0);
console.log('04 ordem de edição inversa e última parcela');
start({fee:1,tariff:0,amount:100},'gross');change({fee:'99'});
assert.equal(currentOf(),null);assert.equal(get('fee').getAttribute('aria-invalid'),'true');
get('fee').value='0';exe('update()');assert(currentOf());
console.log('14 custo cabe sem o IOF, mas excede o bruto quando IOF incluído');
for(let kind of ['net','gross'])for(let grace of [0,3])for(let base of ['du','dc','mensal'])for(let n of [1,3,6]){
 start({grace,base},kind);let prev=currentOf().rows.slice(0,grace+n-1).map(x=>[x.date,x.payment]);assert(op(n+grace,'payment',10000).ok);assert.deepEqual(currentOf().rows.slice(0,grace+n-1).map(x=>[x.date,x.payment]),prev);
 assert.equal(currentField(n+grace,'payment'),10000);
}
console.log('36 combinações preservando vencimentos e prestações nas bases DU/DC/mensal, sem e com 3 meses de carência, líquido e bruto.');
for(let kind of ['net','gross']){
 start({cap:10000},kind);
 exe("plan.adapt=true;plan.exceptions=[{annual:true,date:'2027-03',value:5000}];update()");
 assert(currentOf(),get('error').textContent);
 const before=currentOf().rows.map(row=>row.payment).slice(0,4);
 const out=op(5,'payment',9000);
 console.log('Redistribuição',kind,out.ok,out.err.textContent)
 assert(out.ok,out.err.textContent);assert.deepEqual(currentOf().rows.map(row=>row.payment).slice(0,4),before);
}
// Fluxo completo da taxa descoberta. Sem dependência da formatação numérica.
start({base:'mensal',months:60},'net');
get('solveRate').onclick();
const paymentBox=get('contractPayment');
function inputPayment(v){paymentBox.value=v;paymentBox.oninput();paymentBox.onblur()}
inputPayment('5.000,00');
assert.equal(exe('plan.kind'),'gross');
const fixedRate=exe('operation.rate');
assert(Math.abs(fixedRate-.618341316125)<1e-11);
assert.equal(get('payment').textContent,'0,62% a.m.');
assert(get('basis').textContent.includes('0,62% a.m.'));
assert.equal(get('ratePrecision').hidden,true);
assert.equal(currentOf().total,300000);
assert.equal(currentOf().tax.total,7852.46);
assert.equal(currentOf().net,240647.54);
const cetFees=currentOf().cet;
change({fee:0,tariff:0});
assert.equal(exe('operation.rate'),fixedRate);assert(currentOf().cet<cetFees);
inputPayment('3000');assert.equal(currentOf(),null);assert.equal(get('payment').textContent,'—');
inputPayment('5000');
get('solvePayment').onclick();
assert.equal(exe('operation.rate'),fixedRate);assert.equal(currentOf().payment,5000);
assert.equal(get('rate').value,'0,62');assert.equal(get('ratePrecision').hidden,false);
get('rate').onblur();assert.equal(exe('operation.rate'),fixedRate);
get('rate').value='1,00';get('rate').oninput();
const changedPayment=currentOf().payment;assert.notEqual(changedPayment,5000);
get('solveRate').onclick();
assert.equal(currentOf().payment,changedPayment);
inputPayment('5000');
change({base:'du'});const initialRate=exe('operation.rate');
assert(Math.abs(initialRate-.626602849132)<1e-11);
assert(op(3,'date','18032027').ok);assert.notEqual(exe('operation.rate'),initialRate);
assert.deepEqual(currentOf().rows.slice(0,4).map(r=>r.iso),['2027-01-15','2027-02-15','2027-03-18','2027-04-15']);
assert(currentOf().rows.every(r=>r.payment===5000));
const rateAfterDate=exe('operation.rate');
exe("plan.excluded={[activeCity]:['2027-12-08']};update()");
assert.notEqual(exe('operation.rate'),rateAfterDate);
get('holiday').value='2027-12-08';get('addDay').onclick();
assert.equal(exe('operation.rate'),rateAfterDate);assert.deepEqual(exe('days[activeCity]'),[]);
assert.deepEqual(exe('plan.excluded[activeCity]'),[]);
get('batchHolidays').value='18/03/2027; 2027-03-18; 25/12/2027';
get('acceptDays').onclick();assert.deepEqual(exe('days[activeCity]'),['2027-03-18']);
assert.equal(currentOf().rows[2].iso,'2027-03-19');
console.log('Taxa por parcela, troca de modo, custos e calendário conferidos.');
start({base:'mensal',months:100,amount:'999.999.999,99'},'gross');
get('solveRate').onclick();
inputPayment('10.000.000,00');
assert(get('payment').textContent.startsWith('< 0,01%'));
const tinyRate=exe('operation.rate');
get('solvePayment').onclick();get('rate').onblur();
assert(tinyRate>0&&tinyRate<.0000005);
assert.equal(get('rate').value,'0,00');
assert(get('ratePrecision').textContent.includes('positiva abaixo de 0,01%'));
assert.equal(exe('operation.rate'),tinyRate);
assert.equal(currentOf().interest,.01);
console.log('Preservada a taxa positiva de um centavo em 100 parcelas.');
// Restauração, arredondamento sem alteração do contrato e substituição explícita.
const tiny=snap();exe('apply')(tiny);assert.equal(exe('operation.rate'),tinyRate);
assert.equal(currentOf().interest,.01);
start({months:60,base:'mensal'},'gross');
function inputRate(v){
 const field=get('rate');field.value=v;field.oninput();field.onblur();
}
inputRate('0,618341');assert.equal(get('rate').value,'0,62');
assert.equal(exe('operation.rate'),.618341);assert.equal(get('ratePrecision').hidden,false);
const kept=snap(),given=currentOf().total;
inputRate('0,62');assert.equal(exe('operation.rate'),.62);assert.notEqual(currentOf().total,given);
assert.equal(get('ratePrecision').hidden,true);
exe('apply')(kept);assert.equal(exe('operation.rate'),.618341);assert.equal(currentOf().total,given);
inputRate('1,225');assert.equal(get('rate').value,'1,22');assert.equal(exe('operation.rate'),1.225);
inputRate('1,235');assert.equal(get('rate').value,'1,24');assert.equal(exe('operation.rate'),1.235);
inputRate('20,001');assert.equal(currentOf(),null);assert.equal(get('rate').value,'20,001');
inputRate('1,1234567');assert.equal(currentOf(),null);assert.equal(get('rate').value,'1,1234567');
inputRate('1');assert.equal(get('rate').value,'1,00');assert.equal(exe('operation.rate'),1);
// A taxa oferecida sob um teto precisa caber no orçamento com as duas casas exibidas.
start({months:60,base:'mensal',cap:5000},'gross');
let cloned;
window.cloneGiro=state=>{cloned=state};
// As sugestões saem depois do resultado, e uma nova alteração cancela as anteriores.
const timers=new Map(),{setTimeout:laterOf,clearTimeout:cancelOf}=globalThis;let timerId=0;
globalThis.setTimeout=fn=>{timers.set(++timerId,fn);return timerId};
globalThis.clearTimeout=id=>timers.delete(id);
get('budget').open=true;exe('refreshBudget()');
assert.equal(get('alternatives').children[1].children[0].children[1].textContent,'Calculando…');
change({cap:'5100'});change({cap:'5000'});
assert.equal(timers.size,1,'só a última digitação fica na fila');
while(timers.size){const [[id,run]]=timers;timers.delete(id);run()}
Object.assign(globalThis,{setTimeout:laterOf,clearTimeout:cancelOf});
const altRow=get('alternatives').children.slice(-3)[1];
assert.equal(altRow.children[0].children[1].textContent,'0,61% a.m.');
const target=exe("GiroMath.reverse(operation,'rate')");
altRow.children[1].onclick();assert.equal(cloned.inputs[1],'0,61');
assert.equal(target.rate,.61);
exe('apply')(cloned);assert.equal(exe('operation.rate'),target.rate);
assert.equal(currentOf().total,target.s.total);assert.equal(currentOf().capacity.over.length,0);
console.log('Taxas em duas casas, NBR 5891, restauração, limites e precisão interna conferidos.');
for(const [amount,rate,months,n] of [[1290,'1,99',4,2],[1080,'1,00',24,3],[100000,'2,70',60,60],[100000,'20,00',120,120]]){
 start({amount,rate,months,fee:0,tariff:0,base:'mensal',taxMode:'zero'},'gross');
 const s=currentOf(),day=s.rows[n-1].date;
 const t=op(n,'date','18/'+day.slice(3),'first');
 assert(t.ok,t.err.textContent);assert.notEqual(currentOf().rows[n-1].date,day);
 assert.deepEqual(currentOf().rows.map(r=>r.payment),s.rows.map(r=>r.payment));
 assert.equal(currentOf().total,s.total);assert.equal(currentOf().interest,s.interest);
}
start({months:60,grace:3,rate:'1,50',base:'mensal'},'net');
assert.match(get('termAlert').textContent,/5 anos/);
assert.match(get('termAlert').textContent,/carência/);
assert.match(get('tariffGuide').textContent,/5\.000,00/);
assert.equal(get('yearlyRate').textContent,'19,56% a.a.');
console.log('Alterações de data e prazos fora da referência comercial OK.');

// Giro pré. Exercita o mesmo editor da tela, com os estados anteriores e o novo
// motor. O prazo é contratual, enquanto a grade numera os pagamentos efetivos.
function painel(opts={},settings={}){
 get('budget').open=false;
 get('reset').onclick();
 Object.assign(exe('plan'),exe('giroDefaultPlan()'),settings);
 change({...defaults,base:'dc',city:'Sorocaba - SP',months:36,grace:6,...opts});
 assert(currentOf(),get('error').textContent);
 assert.equal(exe('operation.painel'),true);
}
function edited(...args){
 const edit=op(...args);
 assert(edit.ok,edit.err.textContent);
 assert(currentOf(),get('error').textContent);
}
function assertPaid(s=currentOf()){
 assert.equal(s.rows.at(-1).balance,0);
 assert.equal(Math.round(s.rows.reduce((total,row)=>total+row.payment,0)*100),Math.round(s.total*100));
 assert.equal(Math.round((s.total-s.net)*100),Math.round(s.cost*100));
}
painel();
let baseline=currentOf();
assert.equal(baseline.rows.length,30);
assert.equal(baseline.payment,11437.10);
assert.equal(baseline.cost,102793.81);
assert.equal(baseline.tax.total,8180.55);
assert.equal(currentField(1,'date'),'15/07/2027');
edited(3,'date','22/09/2027');
assert.equal(currentField(3,'principal'),baseline.rows[2].principal);
assert.equal(currentField(4,'planned'),'2027-10-15');
assert.deepEqual(currentOf().rows.slice(0,2).map(r=>r.payment),baseline.rows.slice(0,2).map(r=>r.payment));
for(const k of ['cost','interest','cet'])assert.notEqual(currentOf()[k],baseline[k]);
assert.notEqual(currentOf().tax.total,baseline.tax.total);
edited(3,'date','');
assert.equal(currentOf().cost,baseline.cost);
assertPaid();
for(const period of [1,2,3,4,6]){
 painel({months:36,grace:0},{period,system:period%2?'price':'sac'});
 const opening=currentOf().rows.slice(0,2).map(r=>[r.date,r.payment]);
 const anchor='22/'+currentField(3,'date').slice(3);
 edited(3,'date',anchor,'all');
 const expectedDate=n=>new Date(Date.UTC(2026,11+n*period,22)).toISOString().slice(0,10);
 for(let i=3;i<=36/period;i++)assert.equal(currentField(i,'planned'),expectedDate(i));
 assert.deepEqual(currentOf().rows.slice(0,2).map(r=>[r.date,r.payment]),opening);
 change({months:48});
 assert(currentOf(),get('error').textContent);
 assert.equal(currentField(48/period,'planned'),expectedDate(48/period));
 assertPaid();
}
painel({months:36,grace:6},{period:3,payGrace:true});
assert.equal(currentOf().rows.length,12);
assert(currentOf().rows[0].juros&&currentOf().rows[1].juros);
edited(3,'date','30/09/2027','all');
assert.equal(currentField(4,'planned'),'2027-12-30');
assert.equal(currentField(5,'planned'),'2028-03-30');
assertPaid();
painel({grace:0});
edited(2,'interest','1000');
edited(2,'principal','5000');
assert.equal(currentField(2,'payment'),6000);
assert.equal(currentField(2,'interest'),1000);
assert.equal(currentField(2,'principal'),5000);
assertPaid();
for(const payGrace of [false,true]){
 painel({},{payGrace});
 const first=currentField(1,'payment');
 const ask=op(2,'payment','100');
 assert.equal(ask.ok,false);
 assert.equal(ask.err.children[0].textContent,'Adiar juros');
 assert(!currentOf().manual[2]);
 ask.confirm();
 assert.equal(exe('activeEdit'),null);
 assert.equal(currentField(1,'payment'),first);
 assert.equal(currentField(2,'payment'),100);
 assert.equal(currentField(2,'jurosPagos'),100);
 assert.equal(currentField(2,'principal'),0);
 assert.equal(currentField(2,'jurosCarregados'),currentField(3,'jurosAnterioresPagos'));
 assert(ask.err.textContent.includes(exe('cash')(currentField(2,'jurosCarregados'))));
 assert(exe('bodyFlow.innerHTML').includes('Adiados '));
 assert(exe('bodyFlow.innerHTML').includes('Dos anteriores '));
 assert(currentOf().manual[2].carry);
 assertPaid();
 edited(2,'payment','');
 assert(!currentField(2,'jurosCarregados'));
 assert(!exe('bodyFlow.innerHTML').includes('Adiados '));
}
painel({},{payGrace:true,financed:{iof:true}});
const beforeIOF=currentOf();
let checkDue=op(8,'date','23/08/2027');
assert.equal(checkDue.ok,false);
assert.equal(checkDue.err.children[0].textContent,'Recalcular juros');
checkDue.cancel();
assert.equal(beforeIOF,currentOf());
checkDue=op(8,'date','23/08/2027');checkDue.confirm();
assert.equal(currentField(8,'date'),'23/08/2027');
assert.deepEqual(currentOf().rows.slice(0,7).map(r=>r.iso),beforeIOF.rows.slice(0,7).map(r=>r.iso));
assert.notEqual(currentField(1,'interest'),beforeIOF.rows[0].interest);
assertPaid();
painel({},{payGrace:true});
edited(2,'payment','500000');
assert.equal(currentOf().rows.length,2);
assert.equal(currentOf().earlyEnd.number,2);
assertPaid();
edited(2,'payment','');
assert.equal(currentOf().rows.length,36);
painel({grace:0,months:24},{system:'bullet',period:3});
assert(!exe('bodyFlow.innerHTML').includes('data-key="payment"'));
assert.equal(currentOf().rows.length,8);
assert.equal(currentField(8,'principal'),250000);
edited(2,'date','22/06/2027','all');
assert.equal(currentField(8,'planned'),'2028-12-22');
assertPaid();
painel({grace:0,months:60});
get('solveRate').onclick();inputPayment('5.000,00');
const annualBefore=currentOf().cet;
assert.equal(get('payment').textContent,'0,61% a.m.');
edited(3,'date','22/03/2027','all');
assert.notEqual(currentOf().cet,annualBefore);
assert.equal(currentOf().total,300000);
assert(currentOf().rows.every(r=>r.payment===5000));
assertPaid();
console.log('Giro pré · edição de valores e de datas, cinco periodicidades, carrego, carência, quitação, Bullet e taxa inversa OK.');

// Conferência do prazo informado, contagem de juros antes da amortização e
// manutenção do número da parcela ao migrar entre versões.
painel({},{payGrace:true});
get('firstDue').value='2027-07-20';get('firstDue').onchange();
assert.equal(exe('operation.grace'),7);
assert.equal(currentOf().rows[0].iso,'2026-12-21');
assert.equal(currentOf().rows[7].planned,'2027-07-20');
assert.equal(currentOf().rows[8].planned,'2027-08-20');
get('firstDue').value='2026-12-10';get('firstDue').onchange();assert.equal(currentOf(),null);
get('clearFirst').onclick();assert.equal(currentOf().cost,95913.02);
get('payGrace').checked=false;get('payGrace').onchange();assert.equal(currentOf().cost,102793.81);
edited(3,'date','20/09/2027','all');
get('payGrace').checked=true;get('payGrace').onchange();
assert.equal(currentOf().rows[8].iso,'2027-09-20');
assert.equal(currentOf().rows[2].iso,'2027-03-15');
get('payGrace').checked=false;get('payGrace').onchange();
assert.equal(currentOf().rows[2].iso,'2027-09-20');
for(const inverse of [true,false]){
 start({grace:6,months:30,base:'mensal'},'gross');
 if(inverse)get('solveRate').onclick();
 edited(9,'date','20/09/2027','first');
 get('panelCopy').onclick();
 assert.equal(cloned.inputs[3],inverse?'30':'36');
 exe('apply')(cloned);
 assert.equal(exe('operation.months'),30);
 assert.equal(exe('operation.term'),36);
 assert.equal(currentOf().rows[2].iso,'2027-09-20');
 assert.equal(currentOf().rows[8].iso,'2028-03-15');
}
console.log('Primeira amortização opcional e migração de vencimentos na carência OK.');
