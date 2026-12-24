/* global GiroMath, activeEdit, bodyFlow, br, calendarFor, cidades, clearCalendarInput, cloneFixedRate, closeLimits, drawContract, drawPanelControls, drawPanelTable, effectiveRate, finishPanel, giroAnnual, giroDefaultPlan, giroOperationFields, giroPct, labelContractRate, normalizeRateInput, painelRateMode, readRate, recurringDueDates, refreshBudget, renderFlow, restoreControls, setupBudget, setupCalendarUI, setupContract, setupGiroPanel, useContractRate */
/* exported bootGiro */
const $=id=>document.getElementById(id),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],fmt=n=>n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),cash=n=>'R$ '+fmt(n),put=(id,t)=>$(id).textContent=t;
const embedded=location.search.includes('frame=1');
if(embedded)document.body.classList.add('framed');
$('date').defaultValue=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
const fields=['amount','rate','grace','months','fee','tariff','other','city','date','base','cap'].map($);
const normalizeCity=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const lookup=new Map(cidades.map(x=>[normalizeCity(x),x]));
let days={},changes={},dates={},prefixes={},current,selected,make,activeCity;
let plan=giroDefaultPlan(), operation;
function values(){return {inputs:fields.map(el=>el.value),days,changes,dates,prefixes,plan}}
function apply(v){
 // Estado salvo antes de 19/12/2026 trazia o enquadramento do IOF no índice 7;
 // ele não existe mais (IOF PJ geral fixo) e sai na leitura, sem deslocar o resto.
 const inputs=v.inputs?.length===12?v.inputs.filter((_,i)=>i!==7):v.inputs;
 fields.forEach((el,i)=>el.value=inputs[i]??'');
 plan={kind:'gross',adapt:false,...v.plan,exceptions:Array.isArray(v.plan?.exceptions)?v.plan.exceptions:[]};
 // A garantia era só anotação e saiu da tela em 24/12/2026. Um cenário guardado abre sem ela.
 delete plan.guarantee;
 days=v.days||{};restoreControls();changes=v.changes||{};dates=v.dates||{};prefixes=v.prefixes||{};update()
}
function suggest(){
 const key=normalizeCity($('city').value);
 $('cities').replaceChildren(...[...lookup].filter(([k])=>k.startsWith(key)).slice(0,60).map(([,name])=>new Option(name,name)));
}
function extras(){
 $('extras').replaceChildren(...(days[activeCity]||[]).map(x=>{
 const b=document.createElement('button'); b.textContent=br(x)+' ×';b.setAttribute('aria-label','Retirar data adicional '+br(x));b.onclick=()=>{days[activeCity]=days[activeCity].filter(v=>v!==x);update()};return b
 }));
}
function parse(v){v=v.trim();if(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(v))v=v.replaceAll('.','');return /^\d+([.,]\d{1,2})?$/.test(v)?Number(v.replace(',','.')):NaN}
// Quem cola um valor da planilha ou do e-mail traz "R$" ou "%". O símbolo só sai
// quando é o da unidade do campo: "R$ 50" em um fee percentual continua recusado.
const stripUnit=(v,percent)=>percent?v.replace(/\s*%\s*$/,''):v.replace(/^\s*R\$\s*/i,'');
function setupPaste(){
 const money='#amount,#tariff,#other,#cap,#registry,#contractPayment,#exceptionValue,.inlineValue';
 document.body.addEventListener('input',e=>{
   const el=e.target;
   if(!el.matches(money+',#fee,#rate,#annualRate,#insurancePct'))return;
   const clean=stripUnit(el.value,el.id==='fee'?$('feeUnit').value==='percent':!el.matches(money));
   if(clean!==el.value)el.value=clean;
 },true);
}
let expanded=false;
$('expand').onclick=()=>{expanded=!expanded;put('expand',expanded?'Prazos principais':'Ver de 12 a 60');$('expand').setAttribute('aria-expanded',expanded);update()};
$('options').onclick=e=>{const b=e.target.closest('tr[data-term]');if(!b)return;if(plan.findRate&&cloneFixedRate(Number(b.dataset.term)))return;if(plan.findRate)useContractRate();$('months').value=b.dataset.term;update();q('#options [aria-pressed=true]')?.focus({preventScroll:true})};
// O calendário da praça e a base de dias são premissas da simulação.
// Os limites comerciais publicados servem de referência, sem impedir testes de outras linhas.
function describeTerms(){
 const simulation=current, p=operation;
 const descriptions={
  mensal:'Na base mensal, cada período vale um mês. Mudar apenas o dia de vencimento pode alterar IOF e CET sem alterar os juros.',
  du:'Simulação com juros compostos por dias úteis da praça. Cada período usa os dias úteis divididos por 21. Confira a convenção do contrato.',
  dc:'Simulação com juros compostos por dias corridos. Cada período usa os dias corridos divididos por 30. Confira a convenção do contrato.'
 };
 put('convention',descriptions[$('base').value]||'');
 put('yearlyRate','—');
 put('tariffGuide','Informe a tarifa prevista na proposta.');
 put('dueSummary','');put('priceSummary','');
 const warning=$('termAlert');
 warning.hidden=true;
 if(!simulation||!p)return;
 const {rows,gross}=simulation, first=rows[p.painel?0:p.grace],last=rows.at(-1);
 const daysTo=iso=>Math.round((Date.parse(iso)-Date.parse(p.date))/86400000);
 const firstDays=daysTo(first.planned),lastDays=daysTo(last.iso);
 const until=new Date(p.date);
 until.setUTCFullYear(until.getUTCFullYear()+5);
 const out=p.term>60||Date.parse(last.planned)>+until;
 const terms=[];
 if(out)terms.push('Prazo superior aos 5 anos da oferta pública.');
 if(p.graceMonths>0)terms.push(p.payGrace?'Juros pagos durante a carência.':'Os juros da carência entram no saldo.');
 if(firstDays>(p.painel?31:30))terms.push('1ª parcela em '+firstDays+' dias. A instituição divulga 30 dias como referência.');
 const edits=Object.keys(simulation.dates||{}).length;
 if(edits&&p.base==='mensal')terms.push('Na base mensal, os juros usam um período por parcela.');
 if(out||firstDays>(p.painel?31:30))terms.push('Confira a proposta.');
 warning.hidden=p.painel?!out:!terms.length;
 warning.textContent=terms.join(' ');
 put('yearlyRate',giroPct(giroAnnual(p.rate))+' a.a.');
 const label={du:'Dias úteis',dc:'Dias corridos',mensal:'Mensal fixa'}[p.base];
 put('priceSummary',label+' · '+giroPct(p.rate)+' a.m. sobre '+cash(simulation.financedBalance??gross)+'. '+descriptions[p.base]);
 put('dueSummary','Primeiro pagamento em '+first.date+' e último em '+last.date+'. São '+lastDays.toLocaleString('pt-BR')+(lastDays===1?' dia corrido.':' dias corridos.'));
 const max=Math.max(5000,Math.min(500000,Math.floor((Math.round(gross*100)*3+50)/100)))/100;
 put('tariffGuide','O teto de referência do Giropré para este bruto é '+cash(max)+'. '+(p.tariff>max?'A tarifa informada supera a referência. Confira a linha e o valor.':'Use o valor negociado na proposta.'));
}
function update(){
 drawPanelControls();recalculate();refreshBudget();
 if(!current&&(!$('contractError').hidden||[...issueNodes.values()].some(note=>!note.hidden))){
   $('quickError').hidden=true;$('capResults').hidden=true;
 }
 window.refreshScenarios?.();window.refreshGiroUX?.();
 window.refreshGiroSummary?.(current,current?operation:null);
 drawContract();describeTerms();finishPanel();window.refreshGiroLayout?.();
}
// Os avisos pertencem aos campos. Um controle inválido não pode desaparecer em um grupo recolhido.
const issueNodes=new Map();
function openFieldGroups(el){
 let group=el.closest('details');
 while(group){group.open=true;group=group.parentElement?.closest('details')}
}
function fieldWarnings(issues){
 for(const el of fields){
   const message=issues.get(el.id);
   let note=issueNodes.get(el);
   if(!note&&!message)continue;
   if(!note){
     note=document.createElement('p');note.id=el.id+'Issue';note.className='inputIssue';
     note.setAttribute('role','alert');
     el.closest('.box').after(note);issueNodes.set(el,note);
   }
   if(note.textContent!==(message||''))note.textContent=message||'';
   note.hidden=!message;
   const descriptions=(el.getAttribute('aria-describedby')||'').split(/\s+/).filter(x=>x&&x!==note.id);
   if(message){
     descriptions.push(note.id);el.setAttribute('aria-invalid','true');
     openFieldGroups(el);
   }else el.removeAttribute('aria-invalid');
   if(descriptions.length)el.setAttribute('aria-describedby',descriptions.join(' '));
   else el.removeAttribute('aria-describedby');
 }
}
for(const group of [$('advCosts'),$('budget')]){
 group.addEventListener('toggle',()=>{
   if(group.open)return;
   const bad=group.querySelector('[aria-invalid="true"]');
   if(bad){group.open=true;bad.focus()}
 });
}
const hasLines=obj=>Object.keys(obj||{}).length>0;
function resetFlow(){
 activeEdit?.close(false);changes={};dates={};prefixes={};update();
}
$('discardFlow').onclick=()=>{resetFlow();if(current)q('#flow > summary')?.focus()};
// A fonte da edição é o último fluxo personalizado. Derivar uma visão para cada
// prazo evita descartar datas quando o usuário ainda está digitando o novo prazo.
let activeOverrides;
function flowOverrides(signature,n,g,fallback){
 const end=n+g;
 const origin=hasLines(changes[signature])||hasLines(dates[signature])?signature:fallback;
 const source=prefixes[origin]||{};
 let repeat=source.repeat;
 let allDates={...dates[origin]},allEdits={...changes[origin]};
 if(operation.painel&&origin&&signature!==origin){
   let meta;
   try{meta=JSON.parse(origin)}catch{ /* recurso opcional indisponível */ }
   if(Array.isArray(meta)&&meta.includes('painel')&&Number.isInteger(meta[3])&&meta[3]!==g){
     const prior=meta[3],offset=g-prior;
     if([...Object.keys(allDates),...Object.keys(allEdits)].some(i=>+i<=prior)){
       throw new RangeError('Há pagamentos editados durante a carência. Restaure o fluxo antes de alterar essas cobranças.');
     }
     const shift=obj=>Object.fromEntries(Object.entries(obj).map(([n,value])=>[+n+offset,value]));
     allDates=shift(allDates);allEdits=shift(allEdits);
     if(repeat)repeat={...repeat,first:repeat.first+offset,through:repeat.through+offset};
   }
 }
 if(repeat&&repeat.through<end&&repeat.first<=end){
   const extra=recurringDueDates(repeat.anchor,repeat.first,end,{},operation.painel?(operation.period||1):repeat.step||1);
   for(let i=repeat.through+1;i<=end;i++)allDates[i]=extra[i];
 }
 const visible=obj=>Object.fromEntries(Object.entries(obj).filter(([k])=>Number(k)<=end));
 const edits=visible(allEdits),due=visible(allDates);
 const skipped=new Set([...Object.keys(allEdits),...Object.keys(allDates)].filter(k=>Number(k)>end));
 return {edits,due,allEdits,allDates,repeat,skipped:skipped.size,origin,
   prefix:signature===origin?source:[],count:new Set([...Object.keys(edits),...Object.keys(due)]).size};
}

function recalculate(){
 const [a,rateInput,graceInput,termInput,f,t,o]=values().inputs.map((v,i)=>i===1?readRate(v):parse(v));
 const panel=painelRateMode();
 let detail={painel:panel,term:termInput,months:termInput,grace:graceInput,graceMonths:graceInput,period:1,system:'price'},layoutError='';
 try{detail=giroOperationFields(plan,values().inputs)}catch(e){layoutError=e.message}
 const {months:m,grace:g}=detail;
 const issues=new Map(),inverse=!!plan.findRate;
 const installment=parse(plan.installment||'');
 let r=inverse?0:effectiveRate(rateInput,plan);
 if(inverse&&!(installment>0&&Number.isFinite(installment)))issues.set('contractPayment','Informe o valor de cada parcela.');
 if(!(a>0&&a<=1e9))issues.set('amount',Number.isNaN(a)&&$('amount').value.trim()?'Valor não reconhecido. Digite como 500.000,00.':'Informe um valor positivo de até R$ 1 bilhão.');
 if(!(r>=0&&r<=20))issues.set('rate',Number.isFinite(r)?'Informe uma taxa de 0,00% a 20,00% ao mês.':'Informe a taxa mensal com até seis casas decimais.');
 const firstError=/primeira amortização/i.test(layoutError);
 put('firstError',firstError?layoutError:'');$('firstError').hidden=!firstError;
 if(firstError)openFieldGroups($('firstError'));
 const extraError=/seguro|registro|fee/i.test(layoutError);
 if(!Number.isInteger(graceInput)||graceInput<0||graceInput>(panel?599:24))
   issues.set('grace',panel?'Informe a carência em meses inteiros, menor que o prazo.':'Use de 0 a 24 meses de carência.');
 if(!Number.isInteger(termInput)||termInput<1||termInput>(panel?600:120))
   issues.set('months',panel?(inverse?'Informe a quantidade de parcelas.':'Use de 1 a 600 meses inteiros.'):'Informe de 1 a 120 parcelas inteiras.');
 else if(layoutError&&!extraError&&!firstError)issues.set(/menor que o prazo/.test(layoutError)?'grace':'months',layoutError);
 put('extraCostError',extraError?layoutError:'');
 $('extraCostError').hidden=!extraError;
 if(extraError)openFieldGroups($('extraCostError'));
 const costs=[['fee',f,'Fee'],['tariff',t,'Tarifa de contratação'],['other',o,'Outros custos']];
 for(const [id,value,label] of costs)if(!Number.isFinite(value)||value<0||value>1e9)
   issues.set(id,label+' — informe de zero a R$ 1 bilhão.');
 if(!panel&&plan.kind==='gross'&&a>0&&costs.every(([,v])=>Number.isFinite(v))&&
    costs.reduce((sum,[,v])=>sum+Math.round(v*100),0)>=Math.round(a*100)){
   const [field]=costs.find(([id,v])=>v>0&&id===document.activeElement?.id)||costs.find(([,v])=>v>0)||costs[0];
   issues.set(field,'Os custos somados devem ser menores que o valor bruto.');
 }
 const date=$('date').value;
 activeCity=lookup.get(normalizeCity($('city').value));
 extras();
 if(!activeCity)issues.set('city','Escolha a cidade e a UF na lista.');
 if(date&&date<'2025-07-17')issues.set('date','O Painel simula operações a partir de 17/07/2025.');
 else if(!date||!$('date').validity.valid)issues.set('date','Informe uma data de liberação válida em DD/MM/AAAA.');
 const cal=activeCity&&calendarFor(activeCity,days[activeCity]||[],plan.excluded?.[activeCity]||[],panel);
 put('coverage',cal?'':'Escolha a cidade.');
 put('method','');
 const cap=$('cap').value.trim()?parse($('cap').value):0;
 if($('cap').value.trim()&&!(cap>0&&cap<=1e9))issues.set('cap','Informe uma parcela máxima positiva de até R$ 1 bilhão ou limpe o limite.');
 fieldWarnings(issues);
 let err=issues.values().next().value||layoutError||'';
 const key=n=>JSON.stringify([a,inverse?'fixa':r,n,g,date,activeCity,days[activeCity]||[],$('base').value,...(plan.excluded?.[activeCity]?.length?[plan.excluded[activeCity]]:[]),...(plan.kind==='net'?['net']:[]),...(panel?['painel',detail.system,detail.period,detail.graceMonths,detail.payGrace,detail.term,detail.firstDue]:[]),...(plan.adapt?['adapt']:[])]);
 operation={amount:a,amountKind:plan.kind,rate:r,months:m,grace:g,fee:f,tariff:t,other:o,date,cal,base:$('base').value,cap,exceptions:plan.exceptions,adapt:plan.adapt,...detail};
 selected=key(m);
 const fallback=[...new Set([...Object.keys(changes),...Object.keys(dates)])].reverse().find(k=>hasLines(changes[k])||hasLines(dates[k]));
 const views=new Map();
 const view=n=>{
   if(!views.has(n))views.set(n,flowOverrides(key(n),n,g,fallback));
   return views.get(n)
 };
 const count=n=>view(n).count;
 // Um campo explicitamente fixado em uma linha anterior tem precedência, exceto
 // juros isolados que podem coexistir com a prestação congelada daquela linha.
 function flowParams(n,e,d,prefix){
   const locked={...e};
   const regular=operation.base==='mensal'&&plan.kind==='gross'&&!plan.adapt&&!Object.keys(e).length;
   for(const [index,edit] of Object.entries(prefix?.payments||{})){
     if(regular)break;
     if(!locked[index])locked[index]=edit;
     else if(locked[index].key==='interest')locked[index]={key:'payment',value:edit.value,interest:locked[index].value};
   }
   return {...operation,months:n,edits:locked,dates:d,prefix:regular?[]:Array.isArray(prefix)?prefix:(prefix?.factors||[])};
 }
 make=(n,e,d,prefix)=>{
   if(inverse&&n===m){
     const ans=GiroMath.rateFromPayment(flowParams(n,{},d,[]),installment);
     return ans.s;
   }
   return GiroMath.solve(flowParams(n,e,d,prefix));
 };
 const calc=n=>{
   const {edits,due,prefix}=view(n);
   if(Object.keys(edits).some(k=>Number(k)<=g&&!(panel&&edits[k].key==='payment')))throw new Error('A carência inclui uma parcela com valor fixado. Reduza a carência ou retire os ajustes do fluxo.');
   let s;
   if(inverse&&n===m){
     if(Object.keys(edits).length)throw new RangeError('Retire os ajustes de valor para calcular a taxa de parcelas iguais.');
     operation=flowParams(n,{},due,[]);
     const ans=GiroMath.rateFromPayment(operation,installment);
     r=operation.rate=ans.rate;
     s=ans.s;
   }else{
     if(n===m)operation=flowParams(n,edits,due,prefix);
     s=make(n,edits,due,prefix);
   }
   if(n===m){s.manual=structuredClone(edits);s.dates=structuredClone(due)}
   return s;
 };
 let s;
 activeOverrides=null;
 $('discardFlow').hidden=true;
 if(!err)try{
   activeOverrides=view(m);
   s=calc(m);
 }catch(e){
   err=e.message;
   if(!fallback&&plan.kind==='gross'&&!panel&&/custos|despesas|IOF/.test(err)){
     const costly=costs.find(([id,v])=>v>0&&id===document.activeElement?.id)||costs.find(([,v])=>v>0);
     issues.set(costly?.[0]||'amount',err);fieldWarnings(issues);
   }
   if(inverse&&!issues.size&&!/vencimento|datas|feriado|calendário/i.test(err))issues.set('contractPayment',err);
   if(fallback&&!issues.size){
     $('discardFlow').hidden=false;
     err+=' Reveja as condições ou retire os ajustes deste fluxo.';
   }
 }
 const contractError=issues.get('contractPayment')||'';
 put('contractError',contractError);
 $('contractError').hidden=!contractError;
 $('contractPayment').setAttribute('aria-invalid',String(!!contractError));
 $('contractPayment').setAttribute('aria-describedby',contractError?'contractError contractHelp':'contractHelp');
 put('error',issues.size?'':err);$('open').disabled=!!err;
 $('schedule').replaceChildren();
 $('retainedNote').hidden=true;
 if(err){window.giroClearTerms?.();current=null;put('payLabel','Parcela');bodyFlow.replaceChildren();put('flowCost','');put('flowInfo','');$('iof').value='—';put('taxInfo','');put('taxBreak','');['payment','cet','gross','totalTerm','graceTerm','net','total','interest','paid','charges','iofValue','cost'].forEach(k=>put(k,'—'));['duration','options','basis'].forEach(k=>put(k,''));return}
 current=s;
 const edits=activeOverrides.edits;
 const tax=s.tax,iof=tax.total;
 if(panel){
   const financed=s.financedFees+(s.financeIof?iof:0);
   const detail=[];
   if(s.charges>0)detail.push(cash(s.charges)+' retidos na liberação.');
   if(financed>0)detail.push(cash(financed)+' incorporados ao saldo.');
   $('retainedNote').hidden=!detail.length;put('retainedNote',detail.join(' '));
 }else if(f+t+o+iof>0){
   put('retainedNote',cash(f+t+o+iof)+' já descontados do valor bruto.');
   $('retainedNote').hidden=false;
 }
 $('iof').value=fmt(iof);
 put('taxInfo','IOF PJ geral: adicional de 0,38% e R$ 8,20 ao dia por R$ 100.000,00 de principal, proporcionalmente, por até 365 dias.');
 put('taxBreak','Adicional de '+cash(tax.extra)+' e componente diário de '+cash(tax.daily)+'. IOF total de '+cash(iof)+'.');
 const first=s.rows[panel?0:g];
 const cents=s.rows.slice(g).map(row=>Math.round(row.payment*100));
 const varying=Math.max(...cents)-Math.min(...cents)>1;
 put('payLabel',varying?'Primeira parcela':'Parcela mensal');
 const summaries=[['Cidade',activeCity],['Primeiro vencimento',first.date],...(count(m)?[['Parcelas editadas',count(m)]]:[])];
 const reminders=[];
 if(!cal(date))reminders.push('Liberação em dia não útil. Confira a data informada.');
 if(s.earlyEnd)reminders.push('Quitação antecipada em '+s.rows.at(-1).date+'. O pagamento foi limitado ao saldo devido.');
 if(activeOverrides.skipped)reminders.push('Há ajustes fora deste prazo. Amplie o prazo para recuperá-los.');
 if(activeOverrides.count&&activeOverrides.origin!==selected)reminders.push('Ajustes mantidos nas mesmas posições do fluxo. Confira os vencimentos e valores.');
 $('schedule').innerHTML=summaries.map(([label,v])=>'<div class="row">'+label+'<b>'+v+'</b></div>').join('')+'<p class="sub">'+reminders.join(' ')+'</p>';
 put('charges',cash(panel?s.costs:f+t+o));put('iofValue',cash(iof));put('cost',cash(s.cost));put('paid',cash(s.paid));
 if(window.giroDrawTerms){
   if(!$('compare').hidden)window.giroDrawTerms(s,operation,activeOverrides,calc,count,view);
 }
 else if(panel)drawPanelTable(s,operation,activeOverrides);
 else{
 put('basis','Valores em reais. Selecione uma linha para simular. '+(g?'Some '+g+' meses de carência ao número de parcelas. ':'')+'O IOF varia com o prazo. Valor '+(plan.kind==='net'?'líquido':'bruto')+' mantido em '+cash(a)+'.');
 const terms=[...new Set([...(expanded?Array.from({length:49},(_,i)=>i+12):[12,24,36,48,60]),m])].sort((x,y)=>x-y);
 if(inverse)put('basis','Parcelas e custos em reais à taxa de '+labelContractRate(r)+' Selecione uma linha para manter a taxa e mudar o prazo.');
 if(inverse&&g) $('basis').textContent+=' Carência adicional de '+g+(g===1?' mês.':' meses.');
 if(terms.some(n=>count(n)))$('basis').textContent+=' * Fluxo editado.';
 const labels=['Parcelas','1ª parcela','Custo total','IOF','Soma das parcelas','CET a.m.','CET a.a.'];
 const box=$('options'),x=box.scrollLeft,y=box.scrollTop;
 box.innerHTML='<table aria-label="Prazos e custos em reais"><thead><tr>'+labels.map(l=>'<th scope="col">'+l+'</th>').join('')+'</tr></thead><tbody>'+terms.map(n=>{
 let c;try{c=n===m?s:calc(n)}catch{return '<tr><td>'+n+'×</td><td colspan="6">'+(plan.adapt?'Incompatível com os limites':'Confira datas e edições')+'</td></tr>'}
 return '<tr data-term="'+n+'" class="'+(n===m?'selected':'')+'"><th scope="row"><button aria-label="Simular '+n+' parcelas" aria-pressed="'+(n===m)+'">'+n+'×'+(count(n)?' *':'')+'</button>'+(g?'<small class="termPeak">'+(n+g)+' meses</small>':'')+'</th>'+[fmt(c.payment)+(Math.round(c.capacity.monthlyPeak.total*100)>Math.round(c.payment*100)+1?'<small class="termPeak">Máx. mensal '+fmt(c.capacity.monthlyPeak.total)+'</small>':''),fmt(c.cost),fmt(c.tax.total),fmt(c.total),giroPct(c.monthly,true),giroPct(c.cet,true)].map(v=>'<td>'+v+'</td>').join('')+'</tr>'
 }).join('')+'</tbody></table>';
 box.scrollLeft=x;box.scrollTop=y;
 }
 const monthsLabel=n=>n+(n===1?' mês':' meses');
 put('totalTerm',monthsLabel(detail.term));put('graceTerm',monthsLabel(detail.graceMonths));
 put('payment',cash(s.payment));put('cet',giroPct(s.monthly,true)+' a.m. · '+giroPct(s.cet,true)+' a.a.');put('gross',cash(s.gross));put('net',cash(s.net));put('interest',cash(s.interest));put('total',cash(s.total));put('duration','Prazo total de '+monthsLabel(detail.term)+' · 1ª parcela no mês '+(detail.graceMonths+1));
 renderFlow(s,g,edits);
}
fields.forEach(el=>{el.oninput=()=>{if(el.id==='rate')delete plan.exactRate;if(el.id==='cap'&&!el.value.trim()&&!plan.exceptions.length)plan.adapt=false;if(el.id==='city'){clearCalendarInput();suggest();$('holiday').value='';put('dayError','')};update()};el.onfocus=()=>{if(el.type==='text')el.select()};el.onblur=()=>{if(el.id==='rate'){normalizeRateInput();update();return}const v=parse(el.value);if(Number.isFinite(v)&&['amount','fee','tariff','iof','other','cap'].includes(el.id))el.value=fmt(v);update()}});
$('reset').onclick=()=>{apply({inputs:fields.map(e=>e.id==='base'?'dc':e.defaultValue),days:{},changes:{},plan:giroDefaultPlan()});closeLimits();$('holiday').value='';put('dayError','');};
$('open').onclick=()=>window.giroOpenPanel?.('flow');
$('close').onclick=()=>{$('flow').open=false};
let frame,w=0;const stage=$('stage');
function fit(){
 if(!frame)return;
 const width=Math.min(w,innerWidth-16),scale=width/w;
 const preferred=w===390?844:875;
 const available=innerHeight-$('mast').offsetHeight-20;
 const height=innerWidth>=960?Math.max(360,Math.min(preferred,Math.floor(available/scale))):preferred;
 stage.style.width=width+'px';stage.style.height=height*scale+'px';
 stage.style.boxShadow='0 8px 36px #12336521';stage.style.borderRadius='16px';
 frame.style.transform='scale('+scale+')';frame.width=w;frame.height=height
}
all('.modes button').forEach(b=>b.onclick=()=>{
 if(frame){if(frame.contentWindow.giroTransfer){window.giroTransfer(structuredClone(frame.contentWindow.values()))}frame.remove();frame=null}
 all('.modes button').forEach(k=>{k.classList.toggle('on',k===b);k.setAttribute('aria-pressed',k===b)});
 w=+b.dataset.w;stage.hidden=!w;q('main').hidden=!!w;
 if(w){frame=document.createElement('iframe');frame.title='Simulador em '+b.textContent;frame.src='?frame=1';const child=frame;child.onload=()=>{if(child===frame){child.contentWindow.giroTransfer(structuredClone(values()));}};stage.append(frame);fit()}
});
function bootGiro(){setupPaste();setupGiroPanel();window.values=values;window.onresize=fit;setupContract();setupCalendarUI();setupBudget();suggest();update();}
