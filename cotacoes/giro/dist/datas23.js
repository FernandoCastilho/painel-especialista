/* global $, module, plan, q, update */
// A tela usa dia/mês/ano independentemente do idioma do aparelho. O motor,
// o histórico, os cenários e o seletor nativo continuam usando datas ISO.
(function() {
  function display(iso) {
    return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : '';
  }
  function parseBR(value) {
    const clean=value.trim();
    const match=clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/)||clean.match(/^(\d{2})(\d{2})(\d{4})$/);
    const iso=match?[match[3],match[2].padStart(2,'0'),match[1].padStart(2,'0')].join('-'):clean;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||!Number.isFinite(Date.parse(iso)))return '';
    return new Date(iso).toISOString().slice(0,10)===iso?iso:'';
  }
  if(typeof document==='undefined') { module.exports={display,parseBR};return }
  const refreshers=[];
  function enhancedDate(id,title) {
    const original=$(id),wrap=original.closest('.box'),field=document.createElement('input');
    const cal=document.createElement('button');
    field.id=id+'BR';field.type='text';field.autocomplete='off';field.inputMode='numeric';
    field.placeholder='DD/MM/AAAA';field.maxLength=10;
    field.setAttribute('aria-label',title+' em dia, mês e ano');
    cal.type='button';cal.className='datePick';cal.title='Abrir calendário de '+title.toLowerCase();
    cal.setAttribute('aria-label',cal.title);
    cal.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M7 3v4m10-4v4M7 14h1m3 0h1m3 0h1m-9 3h1m3 0h1"/></svg>';
    original.classList.add('dateSource');original.setAttribute('aria-hidden','true');original.tabIndex=-1;
    const label=q('label[for="'+id+'"]');
    label.addEventListener('click',event=>{event.preventDefault();field.focus()});
    wrap.classList.add('dateWrap');
    original.before(field,cal);
    let writing=false,invalid='';
    function refresh(force=false) {
      if(!writing&&document.activeElement!==field){
        if(force||original.value||id==='holiday'||(id==='firstDue'&&plan.firstDue!=='invalid'))invalid='';
        field.value=invalid||display(original.value);
      }
      const issue=original.getAttribute('aria-invalid')==='true'||(id==='firstDue'&&!$('firstError').hidden);
      field.setAttribute('aria-invalid',String(issue));
      const help=id==='firstDue'?'firstHint firstError':id==='holiday'?'dayError':original.getAttribute('aria-describedby');
      if(help)field.setAttribute('aria-describedby',help);else field.removeAttribute('aria-describedby');
    }
    refreshers.push(refresh);
    cal.onclick=()=>{
      try{original.showPicker()}catch{original.focus();original.click()}
    };
    const listen=id==='firstDue'?'change':'input';
    original.addEventListener(listen,()=>{if(!writing){invalid='';refresh(true)}});
    field.onfocus=()=>field.select();
    field.oninput=event=>{
      const v=field.value;
      if(event.inputType==='insertText'&&/^\d[\d/]*$/.test(v)&&field.selectionStart===v.length){
        const digits=v.replaceAll('/','');
        if(digits.length<=8)field.value=[digits.slice(0,2),digits.slice(2,4),digits.slice(4,8)].filter(Boolean).join('/');
      }
      const iso=parseBR(field.value);
      invalid=!iso?field.value:'';
      if(iso===original.value && (id!=='firstDue'||!invalid&&plan.firstDue===iso))return;
      original.value=iso;
      writing=true;
      try {
        if(id==='firstDue'&&invalid){
          plan.firstDue='invalid';update()
        }else original.dispatchEvent(new Event(listen,{bubbles:true}));
      } finally {writing=false}
    };
    field.onblur=()=>{if(original.value)field.value=display(original.value);refresh()};
    field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();field.blur()}};
    refresh();
  }
  enhancedDate('date','Liberação');
  enhancedDate('firstDue','Primeira amortização');
  enhancedDate('holiday','Dia não útil adicional');
  window.refreshGiroDates=()=>{for(const refresh of refreshers)refresh()};
})();
