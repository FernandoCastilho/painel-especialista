/* global $, activeEdit, all, cash, current, expanded, frame, giroReport, labelContractRate, openFieldGroups, operation, plan, put, q, update */
// A mesma operação alimenta os quadros. Abertura e foco são independentes.
(()=>{
  const sim=$('simulationBox'), pricing=$('termsBox'), ledger=$('flow'), scenes=$('scenarioDialog');
  const guide=$('compareStart'),comparison=q('#scenarioDialog .compareBody');

  const costs=$('advCosts'),results=$('results27');
  const splitControls=all('#advCosts [data-pay]');
  for(const select of splitControls){
    select.addEventListener('change',()=>{
      const check=$(select.dataset.pay);
      check.checked=select.value==='1';
      check.dispatchEvent(new Event('change',{bubbles:true}));
    });
  }
  const ready=()=>!!current&&!$('open').disabled;
  const head=panel=>panel.querySelector('.panelHead');
  const focusPanel=(panel,always=false)=>{
    head(panel).focus({preventScroll:true});
    const box=panel.getBoundingClientRect(),mast=$('mast');
    const top=getComputedStyle(mast).position==='sticky'?mast.offsetHeight:0;
    if(always||box.top<top||box.bottom>innerHeight)
      panel.scrollIntoView({block:'start',behavior:'instant'});
  };
  function revealIssue(){
    sim.open=true;
    const bad=q('#terms [aria-invalid=true]:not(.dateSource)')||q('#terms .inputIssue:not([hidden])')||q('#error');
    openFieldGroups(bad);
    bad.focus({preventScroll:true});bad.scrollIntoView({block:'center'});
  }
  const permit=panel=>{
    if(!window.giroFinishFlowEdit())return false;
    if(!ready()&&(panel===ledger||panel===pricing)){revealIssue();return false}
    return true
  };
  function align(panel){
    if(panel===scenes)window.syncInlineComparison();
    if(panel===ledger)$('open').setAttribute('aria-expanded',String(panel.open));
    if(panel===pricing&&panel.open&&expanded)update();
  }
  window.giroOpenPanel=id=>{
    const panel=$(id);
    if(!permit(panel))return;
    const closed=!panel.open;
    panel.open=true;
    if(panel===ledger&&closed)panel.querySelector('.flowBody:not([hidden]) .scroll').scrollTop=0;
    if(panel===scenes)window.syncInlineComparison();
    focusPanel(panel,true);
  };
  window.giroGoHome=()=>{
    sim.open=true;
    head(sim).focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  };
  for(const panel of [sim,costs,results,pricing,ledger,scenes]){
    let requested=false;
    head(panel).addEventListener('click',e=>{
      if(e.defaultPrevented)return;
      if(!panel.open&&!permit(panel)){e.preventDefault();return}
      // Não rolar ao recalcular, alternar condições ou abrir por código.
      requested=!panel.open;
    });
    panel.addEventListener('toggle',()=>{
      align(panel);
      if(requested&&panel.open)requestAnimationFrame(()=>{if(panel.open)focusPanel(panel)});
      requested=false;
    });
  }
  // Uma data com escopo pendente precisa ser confirmada ou cancelada antes
  // de mudar de cenário, recalcular, apresentar ou editar o restante do formulário.
  function protectEdit(e){
    if(!activeEdit||ledger.contains(e.target)||!e.target.closest('button,input,select,summary,textarea,label'))return;
    if(!window.giroFinishFlowEdit()){e.preventDefault();e.stopImmediatePropagation()}
  }
  document.addEventListener('pointerdown',protectEdit,true);
  document.addEventListener('click',protectEdit,true);
  document.addEventListener('focusin',e=>{
    if(activeEdit&&!ledger.contains(e.target)&&e.target.closest('input,select,textarea'))window.giroFinishFlowEdit()
  });
  $('individualView').onclick=()=>{$('viewPrefs').open=false;window.presentOperation()};
  $('simSettings').addEventListener('toggle',()=>{
    const options=$('simSettings');
    if(options.open)return;
    const bad=options.querySelector('[aria-invalid=true],.inputIssue:not([hidden])');
    if(bad){openFieldGroups(bad);bad.focus()}
  });
  $('makeSecond').onclick=()=>window.giroOpenPanel('termsBox');
  $('copyForCompare').onclick=()=>{
    if(!ready()){revealIssue();return}
    $('newScenario').click();window.giroGoHome()
  };
  $('newScenario').addEventListener('click',()=>{if(!sim.open)sim.open=true});
  $('scenarioTabs').addEventListener('click',e=>{
    if(e.target.closest('.scenarioTab button:first-child'))sim.open=true
  });
  // Lado a lado, Encargos e a composição do custo começam abertos, como no BNDES (28/12/2026).
  window.giroTresColunas=()=>!!window.matchMedia?.('(min-width:1152px)').matches;
  window.resetGiroPanels=()=>{
    window.giroClearTerms?.();
    sim.open=results.open=pricing.open=true;
    costs.open=$('composicao').open=window.giroTresColunas();
    $('condicoes').open=$('simSettings').open=ledger.open=scenes.open=$('operationSummary').open=false;
    window.scrollTo({top:0,behavior:'instant'});
  };
  // Modo de prévia usa o mesmo conjunto de simulações da aba.
  for(const button of all('.modes button'))button.addEventListener('click',()=>{
    $('showOperation').hidden=!!frame
  });

  function overview(){
    const ok=ready(),can=window.canCompareGiro();
    guide.hidden=can;comparison.hidden=!can;
    $('copyForCompare').disabled=$('makeSecond').disabled=!ok;
    put('compareGuide',ok?'Marque dois ou mais prazos, ou crie outro cenário.':'Revise os campos da simulação para criar outro cenário.');
    pricing.classList.toggle('needsInput',!ok);
    if(!ok){ledger.open=false;sim.open=true}
  }
  window.refreshGiroOverview=overview;
  function refresh(){
    const ok=!!current, op=operation;
    window.refreshGiroDates?.();
    $('individualView').hidden=!ok||!window.canCompareGiro();
    $('priorCash').hidden=true;
    $('payBlock').hidden=!op?.painel||op.system==='bullet';
    $('payGrace').disabled=!(+op?.graceMonths>0||plan.firstDue);
    if($('payGrace').disabled)$('payGrace').checked=false;
    $('open').setAttribute('aria-expanded',String(ledger.open));
    const inverse=$('inverseRate');
    inverse.hidden=!plan.findRate||!ok;
    inverse.textContent=inverse.hidden?'':'Taxa da operação · '+labelContractRate(op.rate);
    const helper=$('paymentWarnings');
    const note=q('#schedule .sub')?.textContent;
    helper.hidden=!note;helper.textContent=note||'';
    $('retainedNote').hidden=!(ok&&op.painel&&current.financedBalance!==current.gross);
    if(ok) {
      const report=giroReport({...op,s:current});
      const first=report.firstAmort||current.rows.at(-1);
      const n=report.amort.length;
      if(report.prior.length){
        $('priorCash').hidden=false;
        put('priorValue',cash(report.priorPaid));
        $('priorCash').querySelector('span').textContent=report.bullet?'Juros antes da quitação':'Juros antes de amortizar';
      }
      if(op.painel&&op.payGrace&&op.graceMonths&&op.system!=='bullet'&&!current.earlyEnd){
        put('duration',op.term+' meses · '+n+(n===1?' parcela':' parcelas')+' · 1ª amortização em '+first.date);
      }
      if(!plan.findRate && op.painel && op.period===1 && !op.grace && op.system!=='bullet')put('payLabel','Primeira parcela');
    }
    $('terms').classList.toggle('hasGrace',!$('payBlock').hidden);
    $('chargeNote').title='Custos operacionais e IOF';
    $('termUnit').title=$('termLabel').textContent;
    const termsLabel=op?.painel&&!plan.findRate?'Prazo':'Nº de parcelas';
    const label=q('label[for="amount"]');
    if(!plan.findRate)label.textContent=plan.kind==='net'?'Valor líquido':'Valor solicitado';
    $('amount').title=plan.kind==='net'?'Valor líquido':'Valor solicitado';
    if($('termLabel').textContent!==termsLabel)put('termLabel',termsLabel);
    for(const select of splitControls){
      const check=$(select.dataset.pay);
      select.disabled=check.disabled;
      select.value=check.checked?'1':'0';
      select.classList.toggle('financed',check.checked);
    }
    $('balanceBlock').hidden=!ok;
    put('funded',ok?cash(current.financedBalance??current.gross):'—');
    window.refreshOperation27?.();
    window.refreshTotals27?.();
  }
  window.refreshGiroLayout=refresh;refresh();overview();
})();
