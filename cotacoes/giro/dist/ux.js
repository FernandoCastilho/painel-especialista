/* global $, activeCity, activeEdit, all, apply, cash, current, days, effectiveRate, embedded, fields, frame, giroFeeInput, labelContractRate, operation, parse, plan, put, q, readRate, suggest, values */
(()=>{
  const valid=()=>!!current&&!$('open').disabled;
  const clone=v=>structuredClone(v);
  const numeric=v=>v&&Number.isFinite(parse(String(v)))?parse(String(v)):v;
  const val=(v,i,settings)=>i===1?effectiveRate(readRate(v),settings):i===4?giroFeeInput(numeric(v),settings):i<7||i===11?numeric(v):v;
  const installment=p=>numeric(p?.installment??'');
  // A formatação ao sair do campo não é uma segunda alteração do valor.
  const signature=s=>JSON.stringify({...s,inputs:s.inputs.map((v,i)=>val(v,i,s.plan)),
    plan:{...s.plan,exactRate:undefined,installment:installment(s.plan),
      insurancePct:numeric(s.plan.insurancePct),registry:numeric(s.plan.registry)}});
  const initial=fields.map(el=>el.id==='base'?'dc':el.defaultValue);
  const defaults=window.giroDefaultPlan();
  const snapshot=()=>({state:clone(values()),valid:valid()});
  const book=window.giroBook;
  let shared;
  if(embedded){try{shared=parent.giroHistory}catch{ /* recurso opcional indisponível */ }}
  const histories=window.giroHistory=shared||new Map();
  function historyOfActive(){
    const item=book.items[book.active];
    if(!histories.has(item.id)){
      const prior=item.fallback?[{state:clone(item.fallback),valid:true}]:[];
      histories.set(item.id,{past:prior,future:[],last:snapshot()});
    }
    return histories.get(item.id)
  }
  let restoring=false,typing=null,group=null;
  function reflectHistory(){
    const stack=historyOfActive();
    for(const [selector,entries] of [['[data-undo]',stack.past],['[data-redo]',stack.future]]){
      for(const b of all(selector)){
        b.disabled=!entries.length||!!(b.closest('#flow')&&!entries.at(-1)?.valid);
      }
    }
  }
  function record(){
    const stack=historyOfActive(),old=stack.last,now=snapshot();
    if(!restoring&&signature(now.state)!==signature(old.state)){
      if(!typing||group!==typing){
        stack.past.push(old);
        if(stack.past.length>100)stack.past.shift();
      }
      group=typing;
      stack.future.length=0;
    }
    stack.last=now;
  }
  // Uma mudança recusada na Comparação volta sem deixar passo no histórico.
  window.giroGuardarHistorico=()=>{
    const stack=historyOfActive(),past=[...stack.past],future=[...stack.future],last=stack.last,grupo=group;
    return ()=>{Object.assign(stack,{past,future,last});group=grupo;reflectHistory()};
  };
  // Uma digitação completa corresponde a um passo, mesmo com cálculo a cada tecla.
  document.addEventListener('input',e=>{
    if(['annualRate','contractPayment','registry','insurancePct'].includes(e.target.id)||(fields.includes(e.target)&&e.target.type==='text')||e.target.name==='termRate')typing=e.target;
    else typing=group=null;
  },true);
  document.addEventListener('focusout',()=>{typing=group=null});
  document.addEventListener('change',e=>{if(['annualRate','contractPayment','registry','insurancePct'].includes(e.target.id)||fields.includes(e.target))typing=group=null});
  // O simulador e a prévia compartilham o histórico por identificador de cenário.
  window.giroTransfer=(state,newSession=false)=>{
    restoring=true;typing=group=null;
    try{
      window.prepareGiroTransfer(newSession);
      apply(clone(book.items[book.active].state||state));suggest()
    }finally{restoring=false}
  };
  function move(redo){
    const stack=historyOfActive();
    const from=redo?stack.future:stack.past,to=redo?stack.past:stack.future;
    if(!from.length||($('flow').contains?.(document.activeElement)&&!from.at(-1).valid))return;
    activeEdit?.close(false);
    typing=group=null;
    to.push(snapshot());
    const target=from.pop();
    restoring=true;
    try{
      $('holiday').value='';put('dayError','');
      apply(clone(target.state));suggest();
      window.giroTaxaEmUso?.();
      put('historyLive',redo?'Alteração refeita.':'Alteração desfeita.');
    }finally{restoring=false}
  }
  for(const b of all('[data-undo],[data-redo]'))b.onclick=()=>move(b.hasAttribute('data-redo'));
  document.addEventListener('keydown',e=>{
    if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||e.defaultPrevented||activeEdit||
       frame||$('visitConfirm').open||$('presentGiro').open||$('zapGiro').open||$('ajudaPrazo').open||$('ajudaCet').open||e.target===$('scenarioName')||e.target===$('holiday')||e.target===$('batchHolidays')||e.target.closest?.('#exceptionForm'))return;
    const key=e.key.toLowerCase();
    if(key==='z'||key==='y'){e.preventDefault();move(key==='y'||e.shiftKey)}
  });
  function highlight(){
    const base=book.items[book.source]?.state;
    const prior=base?.plan||defaults;
    const panel=plan.painel===true&&$('base').value==='dc';
    let n=0;
    function mark(el,changed){
      if(!el)return;
      const label=el.id==='rate'?q('#rateBox label'):q('label[for="'+el.id+'"]')||el.closest('label')||el;
      el.closest('.box')?.classList.toggle('wasChanged',changed);
      label.classList.toggle('wasChanged',changed);
      if(changed){
        n++;
        label.title='Alterado em relação '+(base?'a '+book.items[book.source].name:'aos valores iniciais');
      }else label.removeAttribute('title');
    }
    for(const [i,el] of fields.entries()){
      const changed=val(el.value,i,plan)!==val(base?.inputs?.[i]??initial[i],i,prior)||
        (el.id==='amount'&&plan.kind!==prior.kind)||
        (el.id==='fee'&&panel&&!!plan.feePct!==!!prior.feePct);
      mark(el,changed);
    }
    for(const id of ['system','period','payGrace','registry','insurancePct','firstDue']){
      const value=p=>p[id]??defaults[id];
      const normalize=p=>id==='registry'||id==='insurancePct'?numeric(value(p)):value(p);
      mark($(id),panel&&normalize(plan)!==normalize(prior));
    }
    for(const key of ['fee','tariff','insurance','other','registry','iof']){
      const id='fin'+key[0].toUpperCase()+key.slice(1);
      mark($(id),panel&&!!plan.financed?.[key]!==!!prior.financed?.[key]);
    }
    mark($('contractPayment'),!!plan.findRate&&installment(plan)!==installment(base?.plan));
    const changedDays=JSON.stringify(days[activeCity]||[])!==JSON.stringify(base?.days?.[activeCity]||[]);
    const changedLocal=JSON.stringify(plan.excluded?.[activeCity]||[])!==JSON.stringify(base?.plan?.excluded?.[activeCity]||[]);
    if(changedDays||changedLocal)n++;
    $('calendar').classList.toggle('wasChanged',changedDays||changedLocal);
    for(const d of all('.moreTerms'))d.classList.toggle('hasChanges',!!d.querySelector('.wasChanged'));
    put('editCount',n?n+(n===1?' campo alterado':' campos alterados'):'');
    const marked=all('#flow button.changed');
    for(const b of marked){
      b.title='Editado manualmente';
      b.setAttribute('aria-description',b.title);
    }
    for(const b of all('#flow button[aria-description]:not(.changed)')){
      b.removeAttribute('aria-description');b.removeAttribute('title');
    }
  }
  function draw(){
    reflectHistory();highlight();
    const ok=valid(),r=effectiveRate(readRate($('rate').value),plan);
    $('showOperation').disabled=!ok;
    // A recuperação da aba também chama draw() depois de iniciar os cenários.
    const aux=plan.findRate?(ok?cash(current.payment):'—'):
      Number.isFinite(r)&&r>=0&&r<=20?labelContractRate(r):'—';
    put('stickyRate',aux);
    // O cabeçalho inclui também os encargos financiados. Só a retenção reduz o líquido.
    const charges=ok&&operation.painel?current.costs+current.tax.total:current?.charges;
    put('chargeNote',ok?cash(charges):'—');
    const extra=(days[activeCity]||[]).length,removed=(plan.excluded?.[activeCity]||[]).length;
    const basis={du:'Dias úteis',dc:'Dias corridos',mensal:'Mensal fixa'}[$('base').value];
    put('dateNote',basis+(extra?' · +'+extra+(extra===1?' data':' datas'):'')+(removed?' · −'+removed:''));
    const peak=$('peakRow');
    peak.replaceChildren();peak.hidden=true;
    if(ok){
      // No Painel não há linhas sem desembolso para a carência capitalizada.
      const paid=operation.painel?current.rows:current.rows.slice(operation.grace);
      if(!paid.length)return;
      const cents=row=>Math.round(row.payment*100);
      const high=paid.reduce((a,b)=>cents(a)>=cents(b)?a:b);
      if(paid.some(x=>cents(high)-cents(x)>1)&&Math.round(current.capacity.monthlyPeak.total*100)!==cents(high)){
        const label=document.createElement('span'),sum=document.createElement('b'),line=document.createElement('div');
        label.textContent='Maior parcela individual · '+high.date;sum.textContent=cash(high.payment);
        line.className='row';line.append(label,sum);peak.append(line);peak.hidden=false;
      }
    }
  }
  $('showOperation').onclick=()=>window.showGiroPresentation?window.showGiroPresentation():window.presentOperation();
  $('showPair').onclick=()=>{const pair=window.getComparisonPair();if(pair)window.presentComparison(...pair)};
  window.refreshGiroUX=()=>{record();draw()};
  if(!shared)draw();
})();
