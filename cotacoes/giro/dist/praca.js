/* global $, activeCity, br, calendarFor, current, days, operation, plan, put, update */
/* exported clearCalendarInput, setupCalendarUI */
// As regras e exceções são próprias de cada cenário e cidade.
function clearCalendarInput(){
  for(const id of ['holiday','batchHolidays','localYear'])$(id).value='';
  for(const id of ['dayError','batchError'])put(id,'');
  $('localYear').dataset.period='';
}
function parseLocalDates(text){
  const strings=text.trim().split(/[\s,;]+/).filter(Boolean);
  if(!strings.length)throw new Error('Informe uma data.');
  const list=strings.map((s,i)=>{
    const x=s.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/,'$3-$2-$1');
    if(!/^\d{4}-\d\d-\d\d$/.test(x)||x<'2024-01-01'||x>'2160-12-31'||
       !Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)
      throw new Error('Confira a data '+(i+1)+'. Use dia, mês e ano completos.');
    return x;
  });
  return [...new Set(list)].sort();
}
function setupCalendarUI(){
  const field=$('localYear'),panel=$('calendar'),parentGroup=$('advDates');
  const toggle=()=>{
    $('method').setAttribute('aria-expanded',String(panel.open&&parentGroup.open));
    if(panel.open)drawMunicipalCalendar();
  };
  panel.addEventListener('toggle',toggle);
  parentGroup.addEventListener('toggle',toggle);
  $('method').onclick=()=>{
    if(panel.open&&parentGroup.open){panel.open=false;return}
    parentGroup.open=panel.open=true;
    drawMunicipalCalendar();
    field.focus({preventScroll:true});
    panel.scrollIntoView({block:'center'});
  };
  field.onchange=drawMunicipalCalendar;
  function add(batch){
    const input=$(batch?'batchHolidays':'holiday'),err=batch?'batchError':'dayError';
    if(!activeCity)return put(err,'Escolha uma cidade com UF.');
    try{
      const dates=parseLocalDates(input.value),original=days[activeCity]||[];
      const additions=dates.filter(d=>operation.cal(d));
      if(!additions.length)return put(err,'As datas já são dias não úteis neste cenário.');
      // Uma data automática retirada volta a ser automática, sem duplicar na lista manual.
      const automatic=calendarFor(activeCity,[],[],operation.painel);
      const combined=new Set([...original,...additions].filter(d=>automatic(d)));
      if(combined.size>500)return put(err,'Inclua até 500 datas por cidade.');
      days[activeCity]=Array.from(combined).sort();
      if(plan.excluded?.[activeCity])plan.excluded[activeCity]=plan.excluded[activeCity].filter(d=>!additions.includes(d));
      input.value='';
      update();
      const n=additions.length;
      put(err,(n===1?'Uma data adicionada.':n+' datas adicionadas.')+(n!==dates.length?' Dias já não úteis foram ignorados.':''));
    }catch(e){put(err,e.message)}
  }
  $('addDay').onclick=()=>add(false);
  $('acceptDays').onclick=()=>add(true);
  $('holiday').oninput=()=>put('dayError','');
  $('batchHolidays').oninput=()=>put('batchError','');
}
function drawMunicipalCalendar(){
  const cal=operation?.cal,field=$('localYear'),list=$('localList');
  const start=operation?.date,from=+start?.slice(0,4);
  const last=current?.rows.at(-1)?.iso||start;
  const to=+last?.slice(0,4);
  $('method').hidden=!cal||!from;
  if(!cal||!from||!to){
    list.replaceChildren();field.replaceChildren();field.dataset.period='';
    put('coverage','Escolha a cidade e a liberação para conferir o calendário.');
    put('localHint','');return;
  }
  const record=cal.record(start,last);
  put('method',record.summary+' Conferir');
  if(!$('calendar').open)return;
  put('coverage',activeCity+' · '+record.summary);
  if(field.dataset.period!==from+'-'+to){
    const y=+field.value;
    field.replaceChildren(...Array.from({length:to-from+1},(_,k)=>new Option(String(from+k),String(from+k))));
    field.value=String(y>=from&&y<=to?y:from);field.dataset.period=from+'-'+to;
  }
  const rows=cal.entries(field.value);
  const render=row=>{
    const item=document.createElement('div'),label=document.createElement('div'),date=document.createElement('b'),link=document.createElement('a');
    const wd=new Date(row.iso).getUTCDay(),weekend=wd===0||wd===6;
    item.className='localEntry';
    date.textContent=br(row.iso.slice(5))+' · '+(row.approved?'Incluída':row.excluded?'Retirada':row.optional?'A confirmar':row.kind+(row.projected?' · projeção':''));
    if(row.optional&&!row.approved)date.className='unconfirmed';
    link.textContent=row.source;link.href=row.url;link.rel='noopener noreferrer';link.target='_blank';
    label.append(date,link);item.append(label);
    if(!weekend){
      const b=document.createElement('button');
      b.type='button';
      b.textContent=row.approved?'Retirar':row.excluded?'Restaurar':row.optional?'Incluir':'Retirar';
      b.setAttribute('aria-label',b.textContent+' '+br(row.iso));
      b.onclick=()=>{
        if(row.optional||row.approved){
          const d=new Set(days[activeCity]||[]);
          if(d.has(row.iso))d.delete(row.iso);else d.add(row.iso);
          if(d.size>500)return put('dayError','Inclua até 500 datas por cidade.');
          days[activeCity]=[...d].sort();
        }else{
          plan.excluded??={};
          const set=new Set(plan.excluded[activeCity]||[]);
          if(set.has(row.iso))set.delete(row.iso);else set.add(row.iso);
          plan.excluded[activeCity]=[...set].sort();
        }
        put('dayError','');put('batchError','');
        update();
        field.focus({preventScroll:true});
      };
      item.append(b);
    }
    return item;
  };
  list.replaceChildren(...rows.map(render));
  const hints=[];
  if(!cal.hasLocalFor(field.value))hints.push('Sem datas municipais automáticas neste ano.');
  if(rows.some(d=>d.optional&&!d.approved))hints.push('Datas a confirmar só entram no cálculo quando você as inclui.');
  if(rows.some(d=>d.projected))hints.push('Projeções repetem regras ou datas anteriores. Confira se houve transferência.');
  put('localHint',hints.join(' '));
}
