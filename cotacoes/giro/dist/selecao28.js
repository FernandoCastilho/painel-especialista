// Destaques locais para acompanhar uma parcela ou a mesma proposta nas tabelas.
// Nunca alteram a operação, as abas ou o conjunto de cenários em comparação.
(()=>{
  'use strict';
  const flow=document.getElementById('flow'), view=document.getElementById('executiveView');
  const options=document.getElementById('options');
  const draggingText=()=>window.getSelection()?.isCollapsed===false;
  const flowKey=()=>[window.getScenarioMeta()?.id,options.querySelector('input:checked')?.value].join('/');
  let rowKey='',number='',activeRow;
  function pointTo(row){
    if(row===activeRow)return;
    activeRow?.removeAttribute('aria-current');
    activeRow=row;
    activeRow?.setAttribute('aria-current','true');
    number=row?.dataset.index||'';
    rowKey=flowKey();
  }
  // Uma edição pode reconstruir o tbody. Restaurar apenas no mesmo cenário e prazo.
  const rowObserver=new MutationObserver(()=>{
    if(!number)return;
    const row=rowKey===flowKey()&&flow.querySelector('.flowBody:not([hidden]) tbody tr[data-index="'+number+'"]');
    pointTo(row||null);
  });
  for(const node of [document.getElementById('scenarioTabs'),options,flow.querySelector('tbody'),document.getElementById('termFlowPreview')]){
    rowObserver.observe(node,{childList:true});
  }
  options.addEventListener('change',e=>{if(e.target.name==='termChoice'&&rowKey!==flowKey())pointTo(null)});
  flow.addEventListener('click',e=>{
    const row=e.target.closest('tbody tr[data-index]');
    if(!row||e.target.closest('#editError')||(!e.target.closest('button,input')&&draggingText()))return;
    const editing=flow.querySelector('input.inlineValue');
    if(!editing||row.contains(editing))pointTo(row);
  });
  // Nas duas planilhas, as setas percorrem as linhas a partir da área de rolagem.
  // Tab, digitação e as setas nos campos de edição mantêm o comportamento original.
  flow.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.shiftKey||e.metaKey||!['ArrowDown','ArrowUp'].includes(e.key))return;
    if(!e.target.matches('.scroll,tbody th[scope=row]')||flow.querySelector('input.inlineValue'))return;
    const rows=Array.from(e.target.closest('.scroll').querySelectorAll('tbody tr[data-index]'));
    if(!rows.length)return;
    const i=rows.indexOf(activeRow),step=e.key==='ArrowDown'?1:-1;
    const next=rows[i<0?(step>0?0:rows.length-1):Math.min(rows.length-1,Math.max(0,i+step))];
    e.preventDefault();
    pointTo(next);
    const head=next.cells[0];
    head.tabIndex=-1;
    head.focus({preventScroll:true});
    head.scrollIntoView({block:'nearest',inline:'nearest'});
  });

  // A posição de uma proposta pode mudar ao recalcular o custo. Usar seu ID,
  // inclusive quando duas propostas têm o mesmo nome ou custo.
  const header='thead th[data-scenario-id]';
  let selected,hovered,focused;
  let columns=new Map();
  function paint(){
    for(const [id,cells] of columns){
      const active=id===selected,preview=id===hovered||id===focused;
      for(const cell of cells){
        cell.classList.toggle('columnPicked28',active);
        cell.classList.toggle('columnPeek28',preview);
        if(cell.tagName==='TH')cell.firstElementChild.setAttribute('aria-pressed',String(active));
      }
    }
  }
  function prepare(){
    columns=new Map();
    hovered=focused=undefined;
    for(const th of view.querySelectorAll(header)){
      const id=th.dataset.scenarioId;
      if(!columns.has(id))columns.set(id,[]);
      const cells=columns.get(id);
      for(const row of th.closest('table').rows)cells.push(row.cells[th.cellIndex]);
      if(!th.querySelector('.columnPick28')){
        const b=document.createElement('button');
        b.type='button';
        b.className='columnPick28';
        b.textContent=th.textContent;
        b.title='Realçar a coluna de '+th.textContent;
        th.replaceChildren(b);
      }
    }
    if(!columns.has(selected))selected=undefined;
    paint();
  }
  function columnAt(el){
    const cell=el?.closest?.('.execScroll td,'+header);
    if(!cell||!view.contains(cell))return;
    return cell.closest('table').tHead.rows[0].cells[cell.cellIndex]?.dataset.scenarioId;
  }
  new MutationObserver(prepare).observe(view,{childList:true});
  prepare();
  view.addEventListener('click',e=>{
    const id=columnAt(e.target);
    if(!id||(!e.target.closest('button')&&draggingText()))return;
    selected=id===selected?undefined:id;
    paint();
  });
  view.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch')return;
    const id=columnAt(e.target);
    if(hovered!==id){hovered=id;paint()}
  });
  view.addEventListener('pointerleave',()=>{hovered=undefined;paint()});
  view.addEventListener('focusin',e=>{
    focused=e.target.matches(':focus-visible')?columnAt(e.target):undefined;
    paint();
  });
  view.addEventListener('focusout',()=>{focused=undefined;paint()});
})();
