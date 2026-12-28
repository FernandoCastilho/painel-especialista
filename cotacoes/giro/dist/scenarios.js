/* global $, activeCity, all, apply, changes, closeLimits, current, dates, days, embedded, expanded:writable, fields, fmtRate, giroOperationFields, goalText, lookup, normalizeCity, operation, plan, put, q, renderExecutive, selected, suggest, update, values */
(()=>{
 'use strict';
 const STORE='giro.book.v3',memoria=window.giroMemoria;
 const tabs=$('scenarioTabs'),rename=$('scenarioName'),editor=$('renameWrap');
 const compare=$('compareScenarios'),add=$('newScenario'),panel=$('scenarioDialog'),subset=$('scenarioSubset');
 const choices=$('subsetControls'),feedback=q('.scenarioFeedback');
 const newButton=(id,text,container)=>{
   const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;container.append(b);return b
 };
 const erase=newButton('removeScenario','Excluir',editor);
 erase.setAttribute('aria-label','Excluir cenário');
 const recover=newButton('recoverScenario','Recuperar último valor válido',feedback);
 recover.hidden=true;
 const usarHoje=newButton('usarHoje','Usar hoje',feedback);
 usarHoje.hidden=true;usarHoje.title='Trocar a data da liberação deste cenário para hoje';
 const newVisit=newButton('newVisit','Nova visita',feedback);
 compare.setAttribute('aria-controls','scenarioDialog');
 const back=$('backSimulation');
 back.textContent='Voltar à simulação';
 back.parentElement?.prepend(back);
 $('reset').title='Restaurar somente o cenário aberto';
 const confirmBox=document.createElement('dialog');
 confirmBox.id='visitConfirm';
 confirmBox.setAttribute('aria-labelledby','visitTitle');
 confirmBox.setAttribute('aria-describedby','visitMessage');
 confirmBox.innerHTML='<h2 id="visitTitle"></h2><p id="visitMessage"></p><div class="visitActions"></div>';
 document.body.append(confirmBox);
 const cancel=newButton('visitCancel','Cancelar',confirmBox.lastElementChild);
 const confirm=newButton('visitAccept','Confirmar',confirmBox.lastElementChild);
 cancel.onclick=()=>confirmBox.close();
 function request(title,message,label,action){
   put('visitTitle',title);put('visitMessage',message);confirm.textContent=label;
   confirm.onclick=()=>{confirmBox.close();action()};
   confirmBox.showModal();cancel.focus({preventScroll:true})
 }
 const read=memoria.ler;
 const valid=()=>!!current&&!$('open').disabled;
 const simpleState=v=>Array.isArray(v?.inputs)&&[11,12].includes(v.inputs.length);
 // Aplicar os padrões do Painel somente a novas visitas. Em particular, uma
 // simulação antiga em dias corridos ainda usava carência adicional à parcela.
 const initial={inputs:fields.map(el=>el.id==='base'?'dc':el.defaultValue),
   days:{},changes:{},dates:{},prefixes:{},plan:window.giroDefaultPlan()};
 const DATA=8;
 const fresh=()=>{
   const state=structuredClone(initial);
   state.inputs[DATA]=memoria.hoje();
   return state
 };
 const first=()=>({name:'Cenário 1',id:1,source:-1,state:fresh()});
 // Uma prévia móvel usa exatamente o conjunto de cenários da visita da aba principal.
 let shared;
 if(embedded&&parent!==window){try{shared=parent.giroBook}catch{ /* recurso opcional indisponível */ }}
 function load(){
   const data=read(STORE)||read('giro.book.v2');
   if(Array.isArray(data?.items)&&data.items.every(it=>simpleState(it?.state))&&data.items[data.active])return data;
   const prev=read('giro.current.v1'),old=read('giro.scenarios.v1'),drafts=read('giro.drafts.v1');
   const items=(Array.isArray(old)?old:[]).filter(it=>simpleState(it?.state)&&it.s?.rows?.length);
   let active=items[prev?.active]?prev.active:items.length-1;
   if(prev?.active===-1&&simpleState(prev.state)){
     items.push({name:prev.name||'Cenário '+(items.length+1),state:prev.state,source:prev.source});
     active=items.length-1
   }
   for(const d of Array.isArray(drafts)?drafts:[])if(d&&d.id!==prev?.id&&simpleState(d.state))items.push(d);
   if(!items.length)items.push(first());
   return {items,active:Math.max(0,active),source:-1}
 }
 // Ao voltar em outro dia, a liberação que era a data do dia acompanha o dia. Cada
 // cenário guarda em "definida" o dia em que a data dele foi escrita: só é "hoje" a data
 // igual a esse dia. Data escolhida, ou com primeira amortização ou parcelas ajustadas,
 // fica como estava.
 let lembrado='';
 const rolaram=new Set(),guardadas=new Map(),cheio=obj=>Object.keys(obj||{}).length>0;
 const ordenado=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort()):x);
 const seguiaDia=({state,definida})=>definida===state.inputs[DATA];
 const intocado=it=>seguiaDia(it)&&it.state.inputs.every((v,i)=>i===DATA||v===initial.inputs[i])&&
   ![it.state.days,it.state.changes,it.state.dates].some(cheio)&&ordenado(it.state.plan)===ordenado(initial.plan);
 function retomar(data){
   // O slide mostra os mesmos números da calculadora aberta: nele a data não muda.
   const slide=document.body.classList.contains?.('giro-slide');
   const hoje=memoria.hoje(),antes=/^\d{4}-\d{2}-\d{2}$/.test(data.dia)?data.dia:'';
   data.dia=antes||hoje;
   for(const it of data.items)if(typeof it.name!=='string')delete it.name;
   if(antes&&antes!==hoje){
     if(!slide&&data.items.length===1&&intocado(data.items[0]))return {items:[first()],active:0,source:-1,dia:hoje};
     lembrado='Simulação de '+antes.split('-').reverse().join('/')+'.';
   }
   for(const it of data.items){
     const {state,fallback}=it,data0=state.inputs[DATA];
     if(!slide&&data0<hoje&&seguiaDia(it)&&!state.plan?.firstDue&&!cheio(state.changes)&&!cheio(state.dates)){
       state.inputs[DATA]=it.definida=hoje;
       if(simpleState(fallback)&&fallback.inputs[DATA]===data0)fallback.inputs[DATA]=hoje;
       rolaram.add(it.id)
     }else if(antes)guardadas.set(it.id,data0||fallback?.inputs?.[DATA])
   }
   return data
 }
 const book=window.giroBook=shared||retomar(load()),items=book.items;
 let pair=[],tabStamp='',status='',loading=false;
 // Enquanto o grupo tem menos de dois cenários, respeitar a seleção em
 // andamento sem substituir a última comparação salva nesta visita.
 let pendingChoice=null;

 const available=()=>items.flatMap((it,i)=>it.s?[i]:[]);
 const selection=()=>{
   const ready=available(),picked=ready.filter(i=>!book.choice||book.choice.includes(items[i].id));
   if(pendingChoice&&ready.length>=2)return ready.filter(i=>pendingChoice.includes(items[i].id));
   // Ordem de criação, sem ordenar por custo (19/12/2026): nenhum cenário
   // aparece como vencedor ou recomendado. Desde 27/12/2026, a pedido, a tabela
   // marca com visto verde os menores valores de custo, total pago e CET.
   return (picked.length>=2?picked:ready).slice(0,4)
 };
 // Apresentar e Comparar respeitam a mesma seleção, inclusive ao consultar
 // uma simulação fora do grupo. Há outra ação para exibir só a operação ativa.
 // Prazos marcados na tabela viram colunas da comparação. São derivados do
 // cenário aberto a cada cálculo: não ocupam abas nem são gravados.
 let deMarcas,porPrazo=null;
 function prazos(){
   const marcados=valid()&&window.giroMarkedTerms?.();
   if(!marcados){deMarcas=undefined;return porPrazo=null}
   const base=items[book.active];
   if(!base.s)return null;
   if(deMarcas===marcados&&porPrazo?.origem===base.name)return porPrazo.itens;
   deMarcas=marcados;
   const itens=marcados.map(m=>{
     // Duas cotações do mesmo prazo têm chaves diferentes: 36 e 36.01.
     const chave=m.chave??m.term,name=m.nome??m.term+(m.term===1?' mês':' meses'),id='prazo-'+String(chave).replace('.','-');
     if(chave===operation.term)return {...base,id,name,prazo:true};
     const s=structuredClone(m.solved),edits=structuredClone(m.fluxo.edits||{}),due=structuredClone(m.fluxo.due||{});
     s.manual=edits;s.dates=due;
     const state=structuredClone(base.state);
     state.inputs[3]=String(operation.painel?m.term:m.op.months);
     // Taxa e periodicidade próprias da coluna.
     if(m.op.rate!==operation.rate){state.inputs[1]=fmtRate(m.op.rate);state.plan.exactRate=m.op.rate}
     state.plan.period=m.op.period;
     const fim=s.rows.at(-1).iso;
     return {...base,id,name,prazo:true,state,term:m.term,months:m.op.months,grace:m.op.grace,rate:m.op.rate,period:m.op.period,payGrace:m.op.payGrace,s,
       amount:s.gross,edits,manual:edits,dates:due,locked:edits,prefix:[],inferred:false,
       calendarRecord:operation.cal?.record?.(operation.date,fim),
       calendarNote:operation.cal?.summary?.(operation.date,fim)||$('method').textContent,
       edited:!!(Object.keys(edits).length||Object.keys(due).length)}
   });
   porPrazo={origem:base.name,itens};
   return itens
 }
 const forPresentation=()=>prazos()||selection().map(i=>items[i]);
 window.giroPickedScenarios=forPresentation;
 let ultimos='';
 function persist(){
   if(document.body.classList.contains?.('giro-slide'))return;
   // Guardam-se apenas os dados de entrada. Todos os fluxos são recalculados ao reabrir.
   const states=items.map(({id,name,source,state,fallback,definida})=>({id,name,source,state,fallback,definida}));
   // "Simulação de" é o dia da última alteração, não o da última abertura.
   const agora=JSON.stringify(states.map(it=>it.state));
   if(ultimos&&ultimos!==agora){book.dia=memoria.hoje();esquecerAviso()}
   ultimos=agora;
   const onde=memoria.gravar({items:states,active:book.active,next:book.next,choice:book.choice,dia:book.dia},v=>lookup.has(normalizeCity(v)));
   book.volatile=!onde;
   put('scopeStorage',onde==='aparelho'?'Salvo neste aparelho.':onde?'Salvo até fechar a aba.':'Só na memória. Não recarregue.');
   $('scopeStorage').classList.toggle('warnStorage',book.volatile)
 }
 function capture(){
   const old=items[book.active],item={id:old.id,name:old.name,source:book.source,state:structuredClone(values())};
   item.definida=old.state?.inputs[DATA]===item.state.inputs[DATA]&&old.definida||memoria.hoje();
   if(!valid()){
     item.fallback=old.s?old.state:old.fallback;
     return item
   }
   const {rate,months,grace,fee,tariff,other,cap,painel,term,graceMonths,system,period,
     payGrace,feePct,insurancePct,registry,financed}=operation;
   const edits=structuredClone(current.manual||changes[selected]||{}),due=structuredClone(current.dates||dates[selected]||{});
   // O prazo contratual inclui a carência. A grade e o PDF usam a contagem de
   // pagamentos do próprio fluxo, inclusive quando há só juros antes da amortização.
   return {...item,amount:current.gross,rate,months,grace,fee,tariff,other,cap,exceptions:structuredClone(plan.exceptions),adapt:plan.adapt,
     painel:painel===true,firstDue:operation.firstDue||'',term,graceMonths,system,period,payGrace,feePct,insurancePct,registry,financed:structuredClone(financed),
     city:activeCity,date:$('date').value,base:$('base').selectedOptions[0].textContent,
     baseCode:operation.base,amountKind:operation.amountKind,locked:structuredClone(operation.edits||{}),prefix:structuredClone(operation.prefix||[]),
     inferred:!!plan.findRate,excludedDays:[...(plan.excluded?.[activeCity]||[])],
     calendarRecord:operation.cal?.record?.(operation.date,current.rows.at(-1).iso),
     calendarNote:operation.cal?.summary?.(operation.date,current.rows.at(-1).iso)||$('method').textContent,extraDays:[...(days[activeCity]||[])],
     edits,manual:edits,dates:due,edited:!!(Object.keys(edits).length||Object.keys(due).length),s:structuredClone(current)}
 }
 const equal=(a,b)=>a.trim().toLocaleLowerCase('pt-BR')===b.trim().toLocaleLowerCase('pt-BR');
 function nextName(){
   let n=items.length+1;while(items.some(x=>equal(x.name,'Cenário '+n)))n++;
   return 'Cenário '+n
 }
 $('reset').addEventListener('click',()=>{
   window.giroForgetMarks?.(items[book.active].id);update();
   if(items.length>1)put('scenarioMessage','Só este cenário foi restaurado. Para outro atendimento, use Nova visita.')
 });
 const focusTab=()=>tabs.querySelector('.active button')?.focus({preventScroll:true});
 function drawTabs(){
   const stamp=JSON.stringify([book.active,items.map(v=>[v.id,v.name,!!v.s])]);
   if(stamp===tabStamp)return;
   tabStamp=stamp;
   tabs.replaceChildren();
   items.forEach((it,i)=>{
     const cell=document.createElement('div'),b=document.createElement('button');
     const here=i===book.active;
     cell.className='scenarioTab'+(here?' active':'');
     b.textContent=it.name;b.type='button';
     b.setAttribute('aria-pressed',here);
     if(!it.s){b.className='unready';b.textContent+=' · Revisar';b.title='Revise as condições deste cenário'}
     b.onclick=()=>{if(!here)openItem(i,true)};
     cell.append(b);
     if(here){
       const edit=document.createElement('button');
       edit.type='button';edit.setAttribute('aria-label','Renomear cenário');edit.title='Renomear ou excluir cenário (F2)';
       edit.className='editScenario';
       edit.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"><path d="m4 16 12-12q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4"/></svg>';
       edit.onclick=()=>{
         tabs.hidden=true;editor.hidden=false;erase.hidden=items.length<2;
         rename.value=items[book.active].name;rename.focus();rename.select()
       };
       b.ondblclick=edit.onclick;
       b.setAttribute('aria-keyshortcuts','F2');
       b.onkeydown=e=>{if(e.key==='F2'){e.preventDefault();edit.onclick()}};
       cell.append(edit)
     }
     tabs.append(cell)
   });
   const here=tabs.querySelector('.active');
   if(here)tabs.scrollLeft=here.offsetLeft-(tabs.clientWidth-here.offsetWidth)/2
 }
 function doneName(cancel,focus=false){
   if(editor.hidden)return true;
   const text=rename.value.trim();
   if(!cancel&&text&&items.some((it,i)=>i!==book.active&&equal(it.name,text))){
     put('scenarioMessage','Já existe uma proposta com esse nome.');rename.focus();return false
   }
   if(!cancel&&text)items[book.active].name=text;
   editor.hidden=true;tabs.hidden=false;refresh();
   if(focus)focusTab();
   return true
 }
 rename.onkeydown=e=>{if(['Escape','Enter'].includes(e.key)){e.preventDefault();doneName(e.key==='Escape',true)}};
 $('doneName').onclick=()=>doneName(false,true);
 // Quem volta vê de que dia são os dados e se a liberação mudou. Isso sai na primeira
 // alteração. O aviso de data vencida fica até a data daquele cenário ser trocada.
 const passou=()=>{const id=items[book.active].id,data=$('date').value;return !!data&&guardadas.get(id)===data&&data<memoria.hoje()};
 const aviso=()=>[lembrado,rolaram.has(items[book.active].id)?'Liberação atualizada para hoje.':passou()?'A data da liberação já passou.':''].filter(Boolean).join(' ');
 const esquecerAviso=()=>{lembrado='';rolaram.clear()};
 document.addEventListener('input',esquecerAviso,true);
 usarHoje.onclick=()=>{
   const state=structuredClone(values());
   state.inputs[DATA]=memoria.hoje();
   status='Liberação atualizada para hoje.';
   apply(state);suggest();focusTab()
 };
 function refresh(){
   items[book.active]=capture();
   if(loading)return;
   const count=available().length,picked=selection(),termos=prazos();
   add.disabled=!valid();
   compare.disabled=count<2;
   compare.querySelector('span').textContent='Comparar cenários';
   const names=picked.map(i=>items[i].name).join(' · ');
   compare.title=count<2?'Crie mais um cenário para comparar':picked.length<2?'Concluir a seleção de cenários':names;
   compare.setAttribute('aria-expanded',String(panel.open));
   $('showOperation').title=termos?'Apresentar '+termos.map(x=>x.name).join(' · '):valid()&&count>1?(picked.length<2?compare.title:'Apresentar '+names):'Apresentar o cenário atual';
   recover.hidden=valid()||!items[book.active].fallback;
   usarHoje.hidden=!passou();
   drawTabs();persist();
   const pendencia=!valid()?(count>=2?'Rascunho incompleto. A comparação usa só os cenários válidos.':'Rascunho incompleto.'):!termos&&picked.length>=2&&!picked.includes(book.active)?'Este cenário está fora da apresentação. Ajuste a seleção em Comparar cenários.':status;
   const text=[pendencia,pendencia&&pendencia===status?'':aviso()].filter(Boolean).join(' ');
   if($('scenarioMessage').textContent!==text)put('scenarioMessage',text);
   status='';
   put('resumoCenarios',(termos||(picked.length>1?picked.map(i=>items[i]):[])).map(x=>x.name).join(' · '));
   if(panel.open)draw();
   else window.refreshGiroOverview?.()
 }
 function clearView(){
   tabStamp='';rename.value='';editor.hidden=true;tabs.hidden=false;
   $('holiday').value='';put('dayError','');closeLimits()
 }
 function openItem(i,focus=false){
   if(!items[i])return;
   clearView();
   book.active=i;book.source=items[i].source??-1;
   apply(structuredClone(items[i].state));suggest();
   if(focus)focusTab()
 }
 function duplicate(state,notice,byTerm=false){
   if(!valid()||!doneName(false))return false;
   const source=book.active,id=book.next++;
   const priorChoice=book.choice,priorPending=pendingChoice;
   items.push({id,name:nextName(),state:structuredClone(state||values()),source,definida:items[source].definida});
   if(guardadas.has(items[source].id))guardadas.set(id,guardadas.get(items[source].id));
   if(byTerm){book.choice=[items[source].id,id];pendingChoice=null}
   status=notice||'Condições copiadas. Edite o que muda.';
   if(byTerm){
     // Validar também os vencimentos personalizados e os limites de caixa
     // pelo mesmo cálculo da tela. Nunca salvar uma cópia inviável.
     loading=true;
     let reason='';
     try{
       openItem(items.length-1);
       if(!valid())reason=$('error').textContent||'O novo prazo é incompatível com as condições atuais.';
     }catch(err){reason=err.message||'Confira o prazo e os ajustes das parcelas.'}
     finally{loading=false}
     if(reason){
       items.pop();book.next=id;book.choice=priorChoice;pendingChoice=priorPending;
       window.giroHistory?.delete(id);
       status=reason;openItem(source,true);
       return false
     }
     refresh();focusTab()
   }else openItem(items.length-1,true);
   if(state)$('budget').open=false;
   const top=document.querySelector('.scenarioBar .lineup')||document.querySelector('.scenarioBar');
   if(top.getBoundingClientRect().top<0)top.scrollIntoView({block:'start'});
   if(!state&&innerWidth>760&&!matchMedia('(pointer:coarse)').matches)$('months').focus({preventScroll:true});
   return true
 }
 add.onclick=()=>duplicate();
 window.cloneGiro=duplicate;
 window.cloneGiroTerm=(months,cond)=>{
   if(!valid()||!doneName(false))return false;
   const term=Number(months),state=structuredClone(values());
   // Fora do Painel o campo contém o número de parcelas após a carência.
   const input=operation.painel?term:term-operation.grace;
   if(!Number.isInteger(term)||input<1||input>(operation.painel?600:120)){
     put('scenarioMessage','Confira o prazo e a carência.');return false
   }
   if(term===operation.term&&(!cond||cond.rate===operation.rate&&cond.period===operation.period)){
     put('scenarioMessage','Esse é o prazo atual. Para mudar outras condições, use o botão + ao lado dos cenários.');return false
   }
   if(state.plan.findRate){
     // O comparativo de prazos mantém a taxa exata, não a prestação informada.
     state.inputs[1]=fmtRate(operation.rate);
     Object.assign(state.plan,{kind:'gross',exactRate:operation.rate});
     delete state.plan.findRate;delete state.plan.previousKind;delete state.plan.paymentOrigin;delete state.plan.installment;
   }
   state.inputs[3]=String(input);
   // Leva a taxa e a periodicidade ajustadas na coluna da comparação.
   if(cond&&cond.rate!==operation.rate){
     state.inputs[1]=fmtRate(cond.rate);delete state.plan.annualDraft;
     state.plan.exactRate=cond.rate
   }
   delete state.plan.prazos;
   if(cond&&operation.painel)state.plan.period=cond.period;
   if(cond?.semAjustes)state.changes={},state.dates={},state.prefixes={};
   try{giroOperationFields(state.plan,state.inputs)}
   catch(e){put('scenarioMessage',e.message);return false}
   return duplicate(state,'Novo prazo de '+term+' meses. Compare com '+items[book.active].name+'.',true)
 };
 recover.onclick=()=>{
   const prior=items[book.active].fallback;
   if(!prior)return;
   status='Última simulação válida recuperada.';
   apply(structuredClone(prior));suggest();focusTab()
 };
 function clearTransient(){
   pendingChoice=null;
   clearComparison();
   clearView();
   for(const el of all('#terms details'))el.open=false;
   for(const id of ['exceptionMonth','exceptionEnd'])$(id).value='';
   $('periodMode').selectedIndex=0;$('periodMode').onchange();
   put('historyLive','');
   if(expanded)expanded=false;
   window.resetGiroPanels?.();
 }
 newVisit.onclick=()=>request('Iniciar nova visita?','As simulações desta tela serão apagadas, inclusive a cópia salva neste aparelho. Não dá para desfazer. A tela volta aos valores iniciais.','Iniciar nova visita',()=>{
   clearTransient();window.giroHistory.clear();window.giroForgetMarks?.();
   if(!document.body.classList.contains?.('giro-slide'))memoria.apagar();
   esquecerAviso();guardadas.clear();ultimos='';book.dia=memoria.hoje();
   items.splice(0,items.length,first());
   book.next=2;book.choice=null;
   status='Nova visita iniciada.';
   openItem(0,true);
   if(shared)parent.giroTransfer(items[0].state,true)
 });
 erase.onclick=()=>{
   if(items.length<2)return;
   const i=book.active,old=items[i];
   request('Excluir cenário?','O cenário “'+old.name+'” e seu histórico serão removidos desta visita.','Excluir cenário',()=>{
     window.giroHistory.delete(old.id);
     window.giroForgetMarks?.(old.id);
     items.splice(i,1);
     for(const it of items)it.source=it.source===i?-1:it.source>i?it.source-1:it.source;
     if(book.choice)book.choice=book.choice.filter(id=>id!==old.id);
     if(pendingChoice)pendingChoice=items.length<2?null:pendingChoice.filter(id=>id!==old.id);
     status='Cenário excluído.';
     openItem(Math.min(i,items.length-1),true)
   })
 };
 const choiceNote=document.createElement('p');choiceNote.id='choiceNote';choiceNote.setAttribute('role','status');subset.append(choiceNote);
 const chooser=subset.querySelector('details');
 choices.setAttribute('role','group');choices.setAttribute('aria-label','Cenários incluídos');
 const choiceButtons=new Map();
 function clearComparison(){
   pair=[];choiceButtons.clear();choices.replaceChildren();
   $('executiveView').replaceChildren();$('showPair').disabled=true;
   subset.hidden=true;chooser.open=false;choiceNote.textContent=''
 }
 function pick(id){
   const selected=selection().map(i=>items[i].id);
   const on=selected.includes(id);
   if(!on&&selected.length>=4){choiceNote.textContent='Máximo de quatro. Desmarque um cenário antes de incluir outro.';return}
   const next=on?selected.filter(n=>n!==id):[...selected,id];
   if(next.length>=2){book.choice=next;pendingChoice=null}
   else pendingChoice=next;
   refresh()
 }
 function drawChoice(ready,picked){
   const first=subset.hidden;
   subset.hidden=false;
   subset.classList.toggle('onlyPair',items.length===2&&picked.length===2);
   if(picked.length<2||first&&(ready.length>4||!picked.includes(book.active)))chooser.open=true;
   put('subsetText','Cenários incluídos · '+picked.length+' de '+ready.length);
   choiceNote.textContent=picked.length<2?'Selecione de dois a quatro cenários para comparar.':!picked.includes(book.active)?items[book.active].name+' não está na seleção.':'';
   // Manter o botão em uso ao editar valores, trocar a seleção ou renomear.
   const nodes=ready.map(i=>{
     const {name,id}=items[i];
     let b=choiceButtons.get(id);
     if(!b){
       b=document.createElement('button');b.type='button';b.onclick=()=>pick(id);
       choiceButtons.set(id,b)
     }
     if(b.textContent!==name)b.textContent=name;
     b.setAttribute('aria-pressed',picked.includes(i));
     return b
   });
   if(nodes.length!==choices.children.length||nodes.some((b,i)=>b!==choices.children[i])){
     const focused=document.activeElement;
     const index=Array.from(choices.children).indexOf(focused);
     for(const [key,b] of choiceButtons)if(!nodes.includes(b))choiceButtons.delete(key);
     choices.replaceChildren(...nodes);
     if(index!==-1)(nodes.includes(focused)?focused:nodes[Math.min(index,nodes.length-1)]).focus({preventScroll:true})
   }
 }
 $('prazosVoltar').onclick=()=>window.giroUnmarkTerms();
 function draw(){
   const ready=available(),termos=prazos();
   $('prazosComparados').hidden=!termos;
   if(termos){
     subset.hidden=true;
     put('prazosTexto','Prazos marcados · '+items[book.active].name);
     put('prazosVoltar','Comparar os cenários');$('prazosVoltar').hidden=ready.length<2
   }
   if(ready.length<2&&!termos)clearComparison();
   else{
     const picked=selection();
     if(!termos)drawChoice(ready,picked);
     const next=termos||picked.map(i=>items[i]);
     const changed=pair.length!==next.length||next.some((it,i)=>it!==pair[i]);
     pair=next;
     $('showPair').disabled=pair.length<2;
     const view=$('executiveView');
     if(pair.length<2)view.replaceChildren();
     else if(changed){
       // renderExecutive preserva a expansão do detalhamento já visível.
       renderExecutive(view,...pair);
       const target=pair.find(x=>x.cap||x.exceptions?.length);
       if(target&&pair.every(x=>x.cap===target.cap&&JSON.stringify(x.exceptions||[])===JSON.stringify(target.exceptions||[]))){
         const note=document.createElement('p');note.className='goalNote';
         note.textContent=goalText(target.cap,target.exceptions);view.prepend(note)
       }
     }
   }
   window.refreshGiroOverview?.()
 }
 window.syncInlineComparison=()=>{
   compare.setAttribute('aria-expanded',String(panel.open));
   if(panel.open&&!loading)draw()
 };
 window.canCompareGiro=()=>!!prazos()||available().length>=2;
 // Marcar o segundo prazo já abre a comparação, sem mover a página.
 let abertoPorPrazo=false,comparavaPrazos=false;
 window.giroPrazosMarcados=()=>{
   const termos=prazos();
   if(termos&&!comparavaPrazos&&!panel.open){panel.open=true;abertoPorPrazo=true}
   comparavaPrazos=!!termos;
   if(!termos&&abertoPorPrazo){
     abertoPorPrazo=false;
     if(available().length<2)panel.open=false
   }
   refresh();window.refreshGiroLayout?.()
 };
 window.showGiroPresentation=()=>{
   if(!doneName(false)||!valid())return false;
   update();
   if(!valid())return false;
   const list=forPresentation();
   if(list.length<2&&window.canCompareGiro()){
     window.compareGiro();
     return false
   }
   if(list.length<2)return window.presentOperation()!==false;
   if(!list.every(x=>x.s?.rows?.length))return false;
   return window.presentComparison(...list)!==false
 };
 compare.onclick=window.compareGiro=()=>{
   if(!doneName(false))return false;
   if(prazos()&&available().length>1)window.giroUnmarkTerms();
   update();if(compare.disabled)return false;
   if(window.giroOpenPanel)window.giroOpenPanel('scenarioDialog');
   else{panel.open=true;window.syncInlineComparison()}
   return panel.open
 };
 back.onclick=()=>{panel.open=false;window.giroGoHome?.()};
 window.getScenarioMeta=()=>({id:items[book.active].id,active:book.active,source:book.source,draft:items[book.active].name});
 window.getPresentationScenario=()=>doneName(false)&&valid()?capture():null;
 window.getComparisonPair=()=>panel.open&&pair.length>=2?pair:null;
 window.refreshScenarios=refresh;
 window.prepareGiroTransfer=newSession=>{if(newSession)clearTransient();else clearView()};
 if(!shared){
   // Recriar a prévia e o PDF pelas regras atuais inclusive ao migrar de uma versão anterior.
   const active=book.active;
   try{
   book.next=Math.max(items.length+1,...items.map(it=>(it.id||0)+1),Number(book.next)||1);
   book.choice=Array.isArray(book.choice)?book.choice:null;
   loading=true;
   items.forEach((it,i)=>{
     it.id=it.id||i+1;it.name=it.name||'Cenário '+(i+1);
     it.source=items[it.source]&&it.source!==i?it.source:-1;
     if(i!==active)openItem(i)
   });
   loading=false;openItem(active)
   }catch{
     // Um dado guardado que não abre mais não pode impedir a calculadora de abrir.
     esquecerAviso();guardadas.clear();window.giroForgetMarks?.();
     items.splice(0,items.length,first());
     book.next=2;book.choice=null;book.source=-1;
     loading=false;openItem(0)
   }
 }
})();
