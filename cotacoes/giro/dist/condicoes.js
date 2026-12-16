/* global $, apply, cash, changes, clearCalendarInput, current, drawMunicipalCalendar, effectiveRate, fmt, fmtRate, giroPct, giroPctCents, normalizeRateInput, operation, parse, plan, put, q, readRate, update, values */
/* exported drawContract, restoreControls, setupContract */
// A parcela contratada é uma obrigação fixa, diferente do teto de caixa.
function restoreControls(){
  normalizeRateInput();
  $('contractPayment').value=plan.installment||'';
  if(typeof clearCalendarInput==='function')clearCalendarInput();
}
// A taxa inversa recebe o número de prestações amortizantes. No Giro pré
// o prazo do modo direto já inclui a carência e usa meses de calendário.
function painelRateMode(){
  return plan.painel===true&&$('base').value==='dc';
}
// A parcela da prévia já está em centavos. Inferir a taxa a partir dela e
// gravá-la sobre a original, sem edição, alteraria o fluxo em alguns centavos.
// A referência fica no próprio cenário, inclusive ao recarregar ou desfazer.
function inverseSignature({inputs,plan:p,days,changes,dates}){
  return JSON.stringify([inputs[0],...inputs.slice(2),p.installment,p.period,p.firstDue,p.payGrace,
    p.feePct,p.exactFeePct,p.financed,p.insurancePct,p.registry,p.excluded,days,changes,dates]);
}
function clearContractMode(p){
  delete p.findRate;delete p.previousKind;delete p.installment;delete p.paymentOrigin;
}
function useContractRate(){
  if(!plan.findRate)return;
  if(painelRateMode()){
    const installments=Number($('months').value);
    const total=installments*(Number(plan.period)||1)+Number($('grace').value);
    if(Number.isInteger(installments)&&installments>0&&Number.isInteger(total))$('months').value=String(total);
  }
  if(current){
    plan.exactRate=operation.rate;
    $('rate').value=fmtRate(operation.rate);
    plan.kind='gross';
  }else{
    plan.kind=plan.previousKind||'gross';
    if(!Number.isFinite(readRate($('rate').value)))$('rate').value='1,50';
  }
  clearContractMode(plan);
}
// Nas datas remarcadas, o modo taxa conserva a parcela e o modo
// direto conserva o principal da linha. Guardar os dois fluxos.
function cloneFixedRate(term){
  if(!plan.findRate||!current||!painelRateMode()||!Object.keys(operation.dates||{}).length||typeof window.cloneGiro!=='function')return false;
  const state=structuredClone(values());
  state.inputs[1]=fmtRate(operation.rate);
  state.inputs[3]=String(term??operation.term);
  Object.assign(state.plan,{kind:'gross',exactRate:operation.rate});
  clearContractMode(state.plan);
  window.cloneGiro(state,'Taxa fixada em novo cenário. Nas datas alteradas, o principal é mantido e a parcela pode mudar.');
  return true;
}
function setupContract(){
  const input=$('contractPayment');
  input.onfocus=()=>input.select();
  input.oninput=()=>{plan.installment=input.value;update()};
  input.onblur=()=>{
    const amount=parse(input.value);
    if(Number.isFinite(amount))input.value=plan.installment=fmt(amount);
    update();
  };
  $('solveRate').onclick=()=>{
    if(plan.findRate||$('solveRate').disabled)return;
    const state=structuredClone(values());
    const separate=(painelRateMode()&&!!Object.keys(operation?.dates||{}).length)||state.plan.adapt||state.plan.exceptions.length||state.inputs[11]?.trim()||Object.keys(state.changes).length;
    state.plan={...state.plan,findRate:true,previousKind:plan.kind,kind:'gross',adapt:false,exceptions:[],
      installment:(plan.kind==='gross'&&current&&!separate?fmt(current.payment):'')};
    if(painelRateMode()){
      const count=(Number(state.inputs[3])-Number(state.inputs[2]))/(Number(plan.period)||1);
      state.inputs[3]=Number.isInteger(count)&&count>0?String(count):'';
      if(plan.kind==='net'&&current){
        state.inputs[0]=fmt(current.gross);
        state.plan.previousKind='gross';
        if(!separate)state.plan.installment=fmt(current.payment);
      }
    }
    state.changes={};state.inputs[11]='';
    // Uma taxa implícita usa o fluxo inteiro. As datas escolhidas são preservadas.
    for(const [id,x] of Object.entries(state.prefixes||{}))state.prefixes[id]=x.repeat?{repeat:x.repeat}:{};
    if(separate&&current&&typeof window.cloneGiro==='function'){
      window.cloneGiro(state,'Nova simulação de parcelas iguais. O cenário anterior foi mantido.');
    }else{
      if(!separate)state.plan.paymentOrigin={kind:plan.kind,amount:$('amount').value,term:$('months').value,
        signature:inverseSignature(state)};
      apply(state);
    }
    input.focus();
  };
  $('solvePayment').onclick=()=>{
    if(!plan.findRate)return;
    const origin=plan.paymentOrigin;
    if(origin&&origin.signature===inverseSignature(values())){
      // A taxa original e sua precisão seguem no campo oculto e em plan.exactRate.
      plan.kind=origin.kind;
      $('amount').value=origin.amount;
      $('months').value=origin.term;
      clearContractMode(plan);
    }else{
      if(cloneFixedRate())return;
      useContractRate();
    }
    update();
  };
  $('fixContractRate').onclick=()=>{
    if(!cloneFixedRate()){useContractRate();update()}
    q('.scroll').focus({preventScroll:true});
  };
}
function labelContractRate(r){return giroPct(r)+' a.m.'}
function drawContract(){
  const inverse=!!plan.findRate;
  const extra=$('contractExtra');
  if(extra)extra.hidden=true;
  const precision=$('ratePrecision');
  const rate=inverse?operation?.rate:effectiveRate(readRate($('rate').value),plan);
  const rounded=rate>=0&&rate<=20&&readRate(fmtRate(rate))!==rate;
  precision.hidden=inverse||!rounded;
  precision.textContent=precision.hidden?'':giroPctCents(rate)===0?
    'Taxa positiva abaixo de 0,01% a.m. O cálculo mantém a taxa original.':
    'A taxa aparece arredondada. O cálculo mantém a taxa original.';
  $('solvePayment').setAttribute('aria-pressed',!inverse);
  $('solveRate').setAttribute('aria-pressed',inverse);
  $('rateBox').hidden=$('amountKind').hidden=$('budget').hidden=inverse;
  $('contractBox').hidden=$('grossTag').hidden=$('contractHelp').hidden=$('fixContractRate').hidden=!inverse;
  $('terms').classList.toggle('infer',inverse);
  $('payment').classList.toggle('rateResult',inverse);
  const requiresPrice=painelRateMode()&&(plan.system||'price')!=='price';
  $('solveRate').disabled=!inverse&&(requiresPrice||(!current&&(!!plan.adapt||!!plan.exceptions?.length||!!$('cap').value||!!Object.keys(changes).length)));
  if(!inverse&&requiresPrice){
    $('contractHelp').hidden=false;
    put('contractHelp','Para descobrir a taxa com prestações iguais, use a Tabela Price.');
  }
  put('auxLabel',inverse?'Parcela':'Taxa mensal');
  const help=$('flowHelp');
  if(!help.dataset.normal)help.dataset.normal=help.textContent;
  help.textContent=inverse?'Edite um vencimento para recalcular a taxa das parcelas iguais. Para mudar juros, principal ou parcela, fixe a taxa primeiro.':help.dataset.normal;
  if(inverse){
    q('label[for="amount"]').textContent='Valor do contrato';
    put('payLabel','Taxa da operação');
    const r=current?operation.rate:0;
    put('payment',!current?'—':labelContractRate(r));
    put('stickyRate',current?cash(current.payment):'—');
    if(current){
      const base={du:'dias úteis',dc:'dias corridos',mensal:'mensal fixa'}[operation.base];
      const funded=operation.painel&&(current.financedFees||current.financeIof);
      const gracePaid=operation.painel&&operation.grace>0;
      put('contractHelp',(gracePaid?'Conte só as parcelas com amortização. ':'')+'IOF e tarifas entram no CET.');
      if(extra){
        extra.hidden=false;
        extra.textContent='Base de juros · '+base+'. '+(funded?'O saldo inclui os custos financiados. ':'')+(rounded?'O cálculo usa a taxa sem arredondamento.':'');
      }
    }else put('contractHelp','Use o valor bruto e parcelas iguais. IOF e tarifas entram no CET.');
  }
  if(typeof drawMunicipalCalendar==='function')drawMunicipalCalendar();
}
