/* global $, effectiveRate, fmtRate, giroAnnual, giroPct, giroPctCents, plan, q, readRate, update */
// A taxa do motor e dos cenários continua mensal. A unidade de entrada
// usa a equivalência em 12 meses do Painel, independente da base de dias.
(()=>{
  'use strict';
  const monthly=$('rate'),unit=$('rateUnit'),guarantee=$('guarantee');
  const label=q('#rateBox label'),hint=$('ratePrecision');
  const defaultGuarantee=guarantee.options[0].value;
  const annual=document.createElement('input');
  annual.id='annualRate';
  annual.type='text';
  annual.inputMode='decimal';
  annual.autocomplete='off';
  annual.setAttribute('aria-describedby','ratePrecision');
  monthly.after(annual);

  // Só uma edição de fato substitui a taxa original. Exibir outra unidade
  // ou sair do campo nunca reconverte o percentual mostrado com duas casas.
  const asMonthly=n=>Math.expm1(Math.log1p(n/100)/12)*100;
  const accepted=n=>n>=0&&n<=20;
  let writing=false;
  annual.onfocus=()=>annual.select();
  annual.oninput=()=>{
    const rate=asMonthly(readRate(annual.value));
    delete plan.exactRate;
    if(accepted(rate)){
      delete plan.annualDraft;
      monthly.value=fmtRate(rate);
      if(readRate(monthly.value)!==rate)plan.exactRate=rate;
    }else{
      // Invalida o fluxo inteiro, inclusive a comparação, mas conserva
      // a digitação incompleta ao recarregar ou voltar ao cenário.
      monthly.value='';
      plan.annualDraft=annual.value;
    }
    writing=true;
    try{update()}finally{writing=false}
  };
  annual.onblur=()=>refresh();
  annual.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();annual.blur()}};
  unit.onchange=()=>{
    if(unit.value==='aa')plan.rateUnit='aa';
    else{delete plan.rateUnit;delete plan.annualDraft}
    update();
  };
  guarantee.onchange=()=>{
    if(guarantee.value===defaultGuarantee)delete plan.guarantee;
    else plan.guarantee=guarantee.value;
    update();
  };

  function refresh(){
    guarantee.value=plan.guarantee??defaultGuarantee;
    if(guarantee.selectedIndex<0)guarantee.value=defaultGuarantee;
    const yearly=plan.rateUnit==='aa';
    unit.value=yearly?'aa':'am';
    monthly.hidden=yearly;
    annual.hidden=!yearly;
    label.htmlFor=yearly?annual.id:monthly.id;
    annual.removeAttribute('aria-invalid');
    annual.setAttribute('aria-describedby','ratePrecision');
    if(!yearly||plan.findRate)return;

    const rate=effectiveRate(readRate(monthly.value),plan);
    const valid=accepted(rate),value=giroAnnual(rate);
    if(!writing)annual.value=valid?fmtRate(value):plan.annualDraft??'';
    hint.hidden=!valid;
    if(!valid){
      const note=$('rateIssue');
      if(note){
        note.textContent=Number.isFinite(readRate(annual.value))
          ?'Informe uma taxa anual equivalente a até 20,00% ao mês.'
          :'Informe a taxa anual com até seis casas decimais.';
        annual.setAttribute('aria-describedby','ratePrecision rateIssue');
      }
      // O atalho para corrigir a simulação deve focar o campo visível.
      monthly.removeAttribute('aria-invalid');
      annual.setAttribute('aria-invalid','true');
      hint.textContent='';
      return;
    }
    const small=value>0&&giroPctCents(value)===0;
    hint.textContent=(small?'Taxa anual abaixo de 0,01%. ':'')+
      'Equivale a '+giroPct(rate)+' a.m. em 12 meses.';
  }
  window.refreshOperation27=refresh;
  refresh();
})();
