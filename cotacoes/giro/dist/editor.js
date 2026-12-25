/* global $, activeCity, activeOverrides, bootGiro, cash, changes:writable, current, dates:writable, embedded, fmt, giroPct, hasLines, make, operation, parse, plan, prefixes:writable, put, q, recurringDueDates, resetFlow, selected, update */
/* exported renderFlow, changes, dates, prefixes */
const names={payment:'Parcela',interest:'Juros',principal:'Principal'};
const rowLabel=(n,g)=>n<=g?n+(operation.system==='bullet'?'ª cobrança de juros':'ª cobrança na carência'):(n-g)+'ª parcela';
const dueLabel=(n,g)=>'Vencimento '+(operation.painel?'da '+rowLabel(n,g):'do mês '+n);
function renderFlow(s,g,edits){
 // Ao mudar de modo de cálculo, retire a faixa de opções antes de substituir as linhas.
 activeEdit?.close(false);
 const painel=operation.painel,bullet=painel&&operation.system==='bullet';
 const qtd=s.rows.length;
 const info=painel?qtd+(qtd===1?' pagamento':' pagamentos'):qtd+' meses';
 const notes=['Valores em reais.'];
 if(painel){
   if(bullet)notes.push('O principal vence no fim do contrato. No Bullet, edite somente os vencimentos.');
   else if(!plan.findRate)notes.push('A última parcela quita o saldo. Juros editados ficam fixos.');
   if(s.capitalizedGrace>0)notes.push('O saldo inicial inclui '+cash(s.capitalizedGrace)+' de juros capitalizados antes da primeira parcela.');
   if(s.earlyEnd)notes.push('Quitação antecipada em '+s.rows.at(-1).date+'. A parcela foi limitada ao saldo devido.');
   if(s.rows.some(x=>x.jurosCarregados>0))notes.push('A coluna Juros mostra os juros do período. A parte adiada segue para o próximo pagamento, sem juros adicionais.');
 }else notes.push('Juros editados manualmente permanecem fixos. Na carência, os juros são incorporados ao saldo. Na última parcela, o principal quita o saldo restante.');
 put('flowFoot',notes.join(' '));
 put('flowInfo',activeCity+' · '+info+' · '+$('base').selectedOptions[0].textContent);
 put('flowCost',('Juros '+cash(s.interest)+' · IOF '+cash(s.tax.total)+' · Custo '+cash(s.cost)+' · CET '+giroPct(s.cet,true)+' a.a.').replaceAll('R$ ','R$\u00a0'));
 $('clearEdits').disabled=!hasLines(activeOverrides.allEdits)&&!hasLines(activeOverrides.allDates);
 ledger?.refresh(s,bullet);
 const byDay=operation.base==='dc';
 put('countBasis',byDay?'DC':'DU');
 const markup=s.rows.map(x=>{
 const cell=k=>{
 const label=fmt(x[k]);
 let detail='';
 if(k==='interest'&&x.jurosPagos!=null){
   detail='<small>Pagos '+fmt(x.jurosPagos)+'</small>';
   if(x.jurosAnterioresPagos>0)detail+='<small>Dos anteriores '+fmt(x.jurosAnterioresPagos)+'</small>';
   if(x.jurosCarregados>0)detail+='<small class="overNote">Adiados '+fmt(x.jurosCarregados)+'</small>';
 }
 const final=x.n===qtd&&(!painel||qtd>=operation.months+g);
 if(plan.findRate||bullet||(x.n<=g&&(!painel||k!=='payment'))||(final&&k!=='interest'))return '<td>'+label+detail+'</td>';
 return '<td><button type="button" data-n="'+x.n+'" data-key="'+k+'" class="'+((edits[x.n]?.key===k||(k==='interest'&&edits[x.n]?.interest!=null))?'changed':'')+'" aria-label="'+names[k]+' de '+x.date+', '+label+'">'+label+'</button>'+detail+'</td>'
 };
 const over=s.capacity.over.includes(x.n);
 const lim=s.capacity.limits[x.n-1];
 const note=over?'<small class="overNote">Acima do limite</small>':lim!=null&&plan.exceptions.length&&lim!==operation.cap?'<small>Limite '+fmt(lim)+'</small>':'';
 const graceNote=x.n<=g?'<small>'+(painel&&x.juros?'Só juros':'Carência')+'</small>':'';
 return '<tr data-index="'+x.n+'" class="'+(over?'overRow':'')+'"><th scope="row">'+String(x.n).padStart(2,'0')+'</th><td><button type="button" data-key="date" data-n="'+x.n+'" class="'+(s.dates[x.n]?'changed':'')+'" aria-label="'+dueLabel(x.n,g)+', '+x.date+'">'+x.date+'</button>'+graceNote+note+'</td><td>'+(byDay?x.dc:x.du)+'</td>'+Object.keys(names).map(cell).join('')+'<td>'+fmt(x.balance)+'</td></tr>'
 }).join('')
 // Durante a edição, preservar os botões evita perder o próximo toque ou foco.
 if(!$('flow').open||bodyFlow.rows.length!==s.rows.length){bodyFlow.innerHTML=markup;return}
 const fresh=document.createElement('tbody');
 fresh.innerHTML=markup;
 for(const [i,row] of Array.from(fresh.rows).entries()){
   bodyFlow.rows[i].className=row.className;
   for(const [j,cell] of Array.from(row.cells).entries()){
     const old=bodyFlow.rows[i].cells[j],button=old.querySelector('button'),next=cell.querySelector('button');
     if(button&&next){
       if(j===1||j===4){old.querySelectorAll('small').forEach(e=>e.remove());cell.querySelectorAll('small').forEach(e=>old.append(e.cloneNode(true)))}
       button.textContent=next.textContent;
       button.className=next.className;
       button.setAttribute('aria-label',next.getAttribute('aria-label'));
     }else old.innerHTML=cell.innerHTML;
   }
 }
}
const bodyFlow=q('#flow tbody');
const ledger=setupFlowLedger();

function setupFlowLedger(){
 const flow=$('flow'),head=flow.querySelector('thead tr');
 if(!head)return;
 const scroll=flow.querySelector('.scroll'),toolbar=flow.querySelector('.flowActions');
 const summary=flow.querySelector('summary'),line=flow.querySelector('.flowBody>.row');
 const actions=flow.querySelector('.editTools');
 const makeEl=(tag,cls,text='')=>{
   const el=document.createElement(tag);
   el.className=cls;
   el.textContent=text;
   return el;
 };
 const makeButton=(cls,label,text)=>{
   const b=makeEl('button',cls,text);
   b.type='button';b.title=label;b.setAttribute('aria-label',label);
   return b;
 };
 const number=makeEl('th','flowNum','Nº');
 number.scope='col';head.prepend(number);
 head.cells[6].textContent='Saldo devedor';
 head.cells[1].classList.add('canEdit');
 // O título e a contagem já estão no cabeçalho do quadro.
 const context=makeEl('div','flowContext');
 const scenario=makeEl('strong','flowScenario'),terms=makeEl('span','flowTerms');
 context.append(scenario,terms,$('flowInfo'));
 line.prepend(context);
 const pdf=makeButton('flowPDF','Exportar PDF com parcelas','Exportar PDF');
 const warning=makeEl('p','flowWarning');
 warning.setAttribute('role','alert');
 line.before(warning);
 line.insertBefore(actions,$('close'));
 actions.append(pdf);
 $('close').hidden=true;
 $('cancelDue').setAttribute('aria-label','Cancelar edição do vencimento');
 $('cancelDue').title='Cancelar edição';
 $('cancelDue').textContent='×';
 pdf.onclick=()=>{
   warning.textContent='';
   if(!window.giroFinishFlowEdit())return;
   const item=window.getPresentationScenario?.();
   let sent=false;
   if(item&&embedded&&window.parent!==window){
     try{sent=window.parent.downloadGiroFlowPDF(item)}catch{ /* recurso opcional indisponível */ }
   }
   if(!sent&&item)sent=window.downloadGiroFlowPDF?.(item);
   if(!sent)warning.textContent='Não foi possível gerar o PDF. Confira os valores e tente novamente.';
 };
 const range=makeEl('span','flowRange'),pageButtons=makeEl('div','flowPages');
 const prev=makeButton('flowPrev','Ver parcelas anteriores','‹');
 const next=makeButton('flowNext','Ver próximas parcelas','›');
 const pager=makeEl('div','flowPager');
 pageButtons.append(prev,next);pager.append(range,pageButtons);
 toolbar.prepend(flow.querySelector('.bottom'));toolbar.append(pager);
 // A rolagem é livre. As setas se movem por conjuntos de linhas visíveis.
 let pending=false;
 function syncRange(){
   pending=false;
   if(!flow.open||!current||!bodyFlow.rows.length)return;
   const rect=scroll.getBoundingClientRect(),top=head.cells[0].getBoundingClientRect().bottom;
   let first,last;
   for(const row of bodyFlow.rows){
     if(!row.dataset.index)continue;
     const box=row.getBoundingClientRect();
     if(box.top>=rect.bottom)break;
     if(box.bottom<=top)continue;
     first??=row;last=row;
   }
   if(!first)return;
   range.textContent=first.dataset.index+' a '+last.dataset.index+' de '+current.rows.length;
   prev.disabled=scroll.scrollTop<=1;
   next.disabled=scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-1;
   pageButtons.hidden=prev.disabled&&next.disabled;
 }
 function queueRange(){
   if(!pending&&flow.open){pending=true;requestAnimationFrame(syncRange)}
 }
 const step=direction=>scroll.scrollBy({top:direction*Math.max(44,scroll.clientHeight-head.offsetHeight-24)});
 prev.onclick=()=>step(-1);next.onclick=()=>step(1);
 scroll.addEventListener('scroll',queueRange,{passive:true});
 if(typeof ResizeObserver==='function'){
   const resize=new ResizeObserver(queueRange);
   resize.observe(scroll);resize.observe(bodyFlow);
 }
 let scenarioId;
 function scenarioTitle(){
   const meta=window.getScenarioMeta?.();
   if(scenarioId!==meta?.id){
     scroll.scrollTop=scroll.scrollLeft=0;
     scenarioId=meta?.id;
     queueRange();
   }
   scenario.textContent=meta?.draft||'';
 }
 // A troca do nome refaz as abas, sem passar pelo cálculo do fluxo.
 new MutationObserver(()=>{if(flow.open)scenarioTitle()})
   .observe($('scenarioTabs'),{childList:true});
 flow.addEventListener('toggle',()=>{
   if(flow.open){scenarioTitle();scroll.scrollLeft=0;queueRange()}
   else {activeEdit?.close(false);warning.textContent=''}
 });
 // Não recolher enquanto houver uma decisão sobre o vencimento ou um erro de valor.
 summary.addEventListener('click',e=>{
   if(flow.open&&!e.defaultPrevented&&!window.giroFinishFlowEdit())e.preventDefault();
 });
 flow.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||!flow.open||e.defaultPrevented||e.isComposing)return;
   e.preventDefault();e.stopPropagation();
   if(activeEdit){activeEdit.close(true);return}
   summary.click();summary.focus({preventScroll:true});
   summary.scrollIntoView({block:'nearest'});
 });
 // Abrir o grupo de ações imediatamente abaixo da parcela, dentro da planilha.
 function insertScope(cell){
   const row=cell.closest('tr'),section=$('dateScope');
   const band=makeEl('tr','flowScopeRow'),holder=band.insertCell();
   holder.colSpan=head.cells.length;row.after(band);holder.append(section);
   queueRange();
   return ()=>{
     scroll.before(section);band.remove();queueRange();
   };
 }
 function refresh(s,bullet){
   scenarioTitle();warning.textContent='';
   const months=n=>n+(n===1?' mês':' meses');
   const grace=operation.graceMonths??operation.grace;
   terms.textContent=[cash(s.gross),giroPct(operation.rate)+' a.m.',
     grace?months(grace)+' de carência':'Sem carência'].join('  ·  ');
   for(const i of [3,4,5])head.cells[i].classList.toggle('canEdit',!plan.findRate&&!bullet&&(i===4||operation.months>1||i===3&&operation.grace>0));
   if(!plan.findRate){
     const help=$('flowHelp');
     help.dataset.normal=help.textContent=bullet?'Toque ou dê dois cliques no vencimento para editar. Use DD/MM/AAAA. Esc cancela.':
       'Toque ou dê dois cliques para editar. Datas em DD/MM/AAAA. Enter confirma e Esc cancela. Apague para restaurar.';
   }
   $('countBasis').title=operation.base==='dc'?'Dias corridos':'Dias úteis';
   $('countBasis').setAttribute('aria-label',$('countBasis').title);
   queueRange();
 }
 return {refresh,insertScope};
}
let activeEdit=null;
// Os atalhos externos usam o mesmo fechamento da própria planilha.
window.giroFinishFlowEdit=()=>!activeEdit||activeEdit.leave();
function changeAmount(old,key,raw){
 const fixedInterest=old?.key==='interest'?old.value:old?.interest;
 if(!raw){
   if(key==='interest'&&old?.interest!=null){const edit={...old};delete edit.interest;return edit}
   if(old?.key!==key)return old;
   return key!=='interest'&&fixedInterest!=null?{key:'interest',value:fixedInterest}:undefined;
 }
 const value=parse(raw);
 if(!Number.isFinite(value)||value<0)throw new Error('Informe um valor válido, igual ou maior que zero.');
 if(key==='interest'&&old&&old.key!=='interest')return {...old,interest:value};
 if(key!=='interest'&&fixedInterest!=null)return {key,value,interest:fixedInterest};
 return {key,value};
}
function lockBefore(s,grace,n,edited){
 const payments={};
 for(const prev of s.rows.slice(grace,n-1)){
   if(!edited[prev.n]||edited[prev.n].key==='interest')payments[prev.n]={key:'payment',value:prev.payment,...(!plan.adapt&&prev.unrounded!=null?{unrounded:prev.unrounded}:{})};
 }
 return {factors:operation.painel?[]:s.factors.slice(0,n-1),payments};
}
function checkEarlier(s,proposal,grace,n){
 return s.rows.slice(grace,n-1).filter(prev=>{
   const next=proposal.rows[prev.n-1];
   return !next||next.iso!==prev.iso||Math.round(next.payment*100)!==Math.round(prev.payment*100);
 });
}
function editCell(e){
 const button=e.target.closest('button[data-key]');
 if(!button)return;
 if(!window.giroFinishFlowEdit())return;
 const n=Number(button.dataset.n),key=button.dataset.key,cell=button.parentElement;
 const input=document.createElement('input'),error=document.createElement('div');
 const initial=button.textContent,isDate=key==='date';
 const chooseScope=isDate&&n<current.rows.length;
 const painel=operation.painel,step=painel?operation.period||1:1;
 const scope=$('dateScope');
 let removeBand;
 function describeScope(){
   const raw=input.value.trim(),day=/^(\d{1,2})\//.exec(raw)?.[1];
   const warning=Object.keys(activeOverrides.allDates).some(i=>Number(i)>n);
   const installment=n-operation.grace;
   const label=painel?rowLabel(n,operation.grace):installment>0?installment+'ª parcela':'Mês '+n+' de carência';
   put('scopeTitle',(raw?'Aplicar vencimento':'Restaurar vencimento')+' · '+label);
   const info=raw&&day&&Number(day)>0&&Number(day)<=31
     ? 'Dia '+Number(day)+(step===1?' de cada mês':' a cada '+step+' meses')+(Number(day)>28?' ou o último dia do mês, se for mais curto.':'.')
     : 'Escolha quais datas alterar.';
   put('scopeInfo',info+(warning?' “Nesta e nas próximas” substitui as datas seguintes já editadas.':''));
 }

 input.value=initial;input.inputMode=isDate?'numeric':'decimal';input.enterKeyHint='done';input.className='inlineValue';
 if(isDate){input.placeholder='DD/MM/AAAA';input.maxLength=10;input.autocomplete='off'}
 input.setAttribute('aria-label',isDate?dueLabel(n,operation.grace)+' em dia, mês e ano':names[key]+' de '+current.rows[n-1].date+' em reais');
 input.setAttribute('aria-describedby','editError');
 error.id='editError';error.setAttribute('role','alert');
 button.hidden=true;cell.append(input,error);
 function close(refocus){
   activeEdit=null;input.onblur=null;
   if(chooseScope){
     scope.hidden=true;removeBand?.();$('flowHelp').hidden=false;
     $('firstOnly').onclick=$('allDue').onclick=$('cancelDue').onclick=null;
   }
   input.remove();error.remove();button.hidden=false;
   if(refocus)button.focus({preventScroll:true});
 }
 // Uma mesma edição pode substituir uma trava e adiar parte dos juros.
 // Conservam-se apenas as decisões referentes a este valor digitado.
 const accepted=new Set();
 let conflictPending=false;
 function askInline(message,action,scopeChoice,decision){
   conflictPending=true;
   error.textContent=message+' ';
   const accept=document.createElement('button'),cancel=document.createElement('button');
   accept.type=cancel.type='button';accept.textContent=action;cancel.textContent='Cancelar';
   accept.onclick=()=>{conflictPending=false;finish(true,scopeChoice,decision)};
   cancel.onclick=()=>close(true);
   error.append(accept,cancel);accept.focus();
   return false;
 }
 function finish(refocus,scopeChoice,confirmed=false){
   if(!input.isConnected)return true;
   if(conflictPending)return false;
   if(confirmed)accepted.add(confirmed);
   const raw=input.value.trim();
   if(chooseScope&&!scopeChoice){
     $('firstOnly').focus();
     return false;
   }
   const allDue=scopeChoice==='all';
   if(!allDue&&(raw===initial||(!isDate&&parse(raw)===parse(initial)))){close(refocus);return true}
   const next={...activeOverrides.edits};
   let due={...activeOverrides.due},repeat=activeOverrides.repeat,prefix;
   const end=current.rows.length;
   const later=obj=>Object.fromEntries(Object.entries(obj).filter(([k])=>Number(k)>end));
   try{
     if(isDate){
       if(!raw){
         for(let j=n;j<=(allDue?end:n);j++)delete due[j];
         if(allDue)repeat=null;
       }else{
         const parts=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
         if(!parts)throw new Error('Use DD/MM/AAAA.');
         due[n]=parts[3]+'-'+parts[2].padStart(2,'0')+'-'+parts[1].padStart(2,'0');
         if(allDue){
           repeat={first:n,anchor:due[n],through:end,...(painel?{step}:{})};
           due=recurringDueDates(due[n],n,end,due,step);
         }
       }
     }else{
       const old=next[n],edited=changeAmount(old,key,raw);
       if(!accepted.has('replace')&&raw&&old&&old.key!==key&&key!=='interest'&&old.key!=='interest')
         return askInline('O novo valor substitui o campo já fixado ('+names[old.key].toLowerCase()+').','Substituir',scopeChoice,'replace');
       if(edited)next[n]=edited;else delete next[n];
       if(accepted.has('carry')&&edited)edited.carry=true;
     }
     const grace=operation.grace;
     const hasOverrides=hasLines(due)||hasLines(next);
     const monthlyDate=isDate&&operation.base==='mensal'&&!plan.findRate&&!plan.adapt&&!hasLines(next);
     // A data não altera o fator de juros mensal. Refaça sem travar pagamentos
     // e preserve os anteriores somente se o novo IOF mudar o bruto necessário.
     // O motor do Painel conserva o trecho anterior ao primeiro ajuste. Não
     // transforme as linhas anteriores em parcelas flex sem necessidade.
     prefix=!plan.findRate&&hasOverrides&&!monthlyDate&&!painel?lockBefore(current,grace,n,next):{};
     // Fixar um principal e preservar a mesma prestação pode exigir a trava
     // dos juros, pois o bruto varia no modo líquido. Exigir escolha explícita.
     const preview=()=>make(operation.months,next,due,prefix);
     let proposal=preview();
     if((painel&&!plan.findRate||monthlyDate&&plan.kind==='net')&&hasOverrides&&checkEarlier(current,proposal,grace,n).length){
       prefix=lockBefore(current,grace,n,next);
       proposal=preview();
     }
     if(hasOverrides){
       let conflicts=checkEarlier(current,proposal,grace,n);
       if(conflicts.length&&conflicts.every(row=>next[row.n]?.key==='principal'&&next[row.n].interest==null)){
         const label=conflicts.map(row=>(row.n-grace)+'ª').join(', ');
         if(!accepted.has('interest'))return askInline('O novo bruto afeta a prestação anterior com principal fixado ('+label+'). Para manter o valor, os juros dessa linha também ficarão fixos.','Fixar juros e manter',scopeChoice,'interest');
         for(const row of conflicts)next[row.n]={...next[row.n],interest:row.interest};
         proposal=preview();
         conflicts=checkEarlier(current,proposal,grace,n);
       }
       if(conflicts.length)throw new Error('A edição mudaria uma prestação anterior. Revise os valores fixados ou mantenha as condições atuais.');
     }
     // O valor líquido fixo ou o IOF financiado pode mudar o saldo sobre
     // o qual se cobram juros na carência. Fixá-los criaria uma amortização
     // ou um carrego que não foram solicitados.
     if(painel&&grace&&!plan.findRate&&!accepted.has('grace')&&
         current.rows.slice(0,Math.min(n-1,grace)).some((r,i)=>r.payment!==proposal.rows[i]?.payment)){
       return askInline('O novo saldo altera juros de vencimentos anteriores. As datas serão mantidas.','Recalcular juros',scopeChoice,'grace');
     }
   }
   catch(initialError){
     let err=initialError;
     if(painel&&key==='payment'&&raw&&n<operation.months+operation.grace&&!next[n]?.carry&&/não cobre os juros/i.test(err.message)){
       const badLine=/parcela (\d+)/i.exec(err.message);
       if(!badLine||Number(badLine[1])===n){
         try{
           const trial=make(operation.months,{...next,[n]:{...next[n],carry:true}},due,prefix);
           const pending=trial.rows[n-1]?.jurosCarregados;
           if(pending>0)return askInline('Faltam '+cash(pending)+' para cobrir os juros. Adiar para a próxima parcela, sem juros adicionais?','Adiar juros',scopeChoice,'carry');
         }catch(trialError){
           err=trialError;
         }
       }
     }
     input.setAttribute('aria-invalid','true');error.textContent=err.message;
     if(refocus)input.focus();
     return false;
   }
   if(repeat)repeat={...repeat,through:Math.max(repeat.through,end)};
   const futureDates=allDue?{}:later(activeOverrides.allDates);
   const storedDates={...futureDates,...due},storedEdits={...later(activeOverrides.allEdits),...next};
   close(refocus);
   changes=hasLines(storedEdits)?{[selected]:storedEdits}:{};
   dates=hasLines(storedDates)?{[selected]:storedDates}:{};
   prefixes=hasLines(storedEdits)||hasLines(storedDates)?{[selected]:{...prefix,repeat}}:{};
   update();return true;
 }
 function leave(){
   if(input.value.trim()===initial){close(false);return true}
   if(conflictPending){error.querySelector('button')?.focus();return false}
   return finish(true);
 }
 activeEdit={finish,close,leave};
 if(chooseScope){
   put('firstOnly','Só nesta parcela');put('allDue','Nesta e nas próximas');
   removeBand=ledger?.insertScope(cell);
   scope.hidden=false;$('flowHelp').hidden=true;
   describeScope();
   input.setAttribute('aria-describedby','editError scopeInfo');
   $('firstOnly').onclick=()=>finish(true,'first');
   $('allDue').onclick=()=>finish(true,'all');
   $('cancelDue').onclick=()=>close(true);
 }
 input.oninput=()=>{
   conflictPending=false;
   accepted.clear();
   if(isDate&&/^\d{3,8}$/.test(input.value))input.value=input.value.replace(/^(\d{2})(\d{1,2})(\d*)$/,(_,d,m,y)=>d+'/'+m+(y?'/'+y:''));
   else if(isDate&&/^\d{2}\/\d{3,6}$/.test(input.value))input.value=input.value.slice(0,5)+'/'+input.value.slice(5);
   if(chooseScope)describeScope();
   input.removeAttribute('aria-invalid');error.textContent=''};
 input.onkeydown=event=>{
   if(event.isComposing)return;
   if(chooseScope&&event.key==='Tab'&&!event.shiftKey){
     event.preventDefault();$('firstOnly').focus();return;
   }
   if(event.key==='Escape'||event.key==='Enter'){
     event.preventDefault();event.stopPropagation();
     if(event.key==='Escape')close(true);else finish(true);
   }
 };
 if(!chooseScope)input.onblur=()=>{if(!conflictPending)finish(false)};
 input.focus();input.select();input.scrollIntoView({block:'nearest',inline:'nearest'});
 if(removeBand){
   // Conservar o campo e as duas opções juntos, inclusive perto do fim da lista.
   const scroll=cell.closest('.scroll');
   const bottom=scope.getBoundingClientRect().bottom-scroll.getBoundingClientRect().bottom;
   const space=input.getBoundingClientRect().top-scroll.querySelector('thead th').getBoundingClientRect().bottom;
   if(bottom>0&&space>0)scroll.scrollTop+=Math.min(bottom+6,space-1);
 }
}
bodyFlow.ondblclick=editCell;
bodyFlow.onclick=e=>{if(innerWidth<=760||e.detail===0||e.pointerType==='touch'||matchMedia('(pointer:coarse)').matches)editCell(e)};
$('clearEdits').onclick=resetFlow;
bootGiro();
