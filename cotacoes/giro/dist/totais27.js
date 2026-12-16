/* global $, cash, current, giroPct, giroReport, operation, plan, put */
// Os quadros 02 e 03 leem o fluxo já calculado, inclusive no modo de taxa inversa.
(()=>{
  const cents=value=>Math.round(value*100);
  function equivalent(id,show,value){
    $(id).hidden=!show;
    put(id,show?cash(value):'');
  }
  function paymentNote(s,report){
    const date=report.firstAmort.date;
    if(plan.findRate)return report.amort.length+' × '+cash(s.payment)+' · '+date;
    if(report.bullet)return 'Quitação em '+date;
    const prior=report.prior.filter(r=>r.payment>0).length;
    if(prior)return 'Após '+prior+(prior===1?' parcela':' parcelas')+' de juros · '+date;
    const n=report.paid.filter(r=>r.payment>0).length;
    return n===1?'Vencimento em '+date:'1ª de '+n+' · '+date;
  }

  window.refreshTotals27=()=>{
    const s=current,p=operation;
    if(!s||!p){
      for(const id of ['expenseTotal','expenseUpfront','expenseFinanced','totalPaid27','annualCet27',
        'costInterest27','costTax27','costOther27','shareInterest27','shareTax27','shareOther27','graceCost27'])put(id,'—');
      put('totalsLive','');
      put('paymentNote27','');
      put('totalPaidNote27','');
      equivalent('feeInReais',false);
      equivalent('insuranceInReais',false);
      $('graceCostLine27').hidden=true;
      return;
    }
    const report=giroReport({...p,s});
    const upfront=cents(report.withheld);
    const financed=cents(report.financed)+(s.financeIof?cents(s.tax.total):0);
    put('expenseUpfront',cash(upfront/100));
    put('expenseFinanced',cash(financed/100));
    put('expenseTotal',cash((upfront+financed)/100));
    equivalent('feeInReais',p.painel&&p.feePct,report.fees.fee);
    equivalent('insuranceInReais',p.painel&&p.insurancePct>0,report.fees.insurance);

    // O fluxo já inclui as despesas financiadas. Só as retenções entram à parte.
    put('totalPaid27',cash((cents(s.total)+upfront)/100));
    put('totalsLive','Total pago '+cash((cents(s.total)+upfront)/100)+'. Valor líquido '+cash(s.net)+'.');
    put('totalPaidNote27',upfront?'Inclui '+cash(upfront/100)+' à vista':'Soma dos pagamentos');
    put('paymentNote27',paymentNote(s,report));
    put('annualCet27',giroPct(s.cet,true));
    const cost=cents(s.cost);
    for(const [key,value] of [['Interest',s.interest],['Tax',s.tax.total],['Other',report.costs]]){
      put('cost'+key+'27',cash(value));
      put('share'+key+'27',giroPct(cost?100*cents(value)/cost:0,true));
    }
    // Nas demais bases a carência aparece em linhas sem pagamento.
    const grace=s.capitalizedGrace??s.rows.slice(0,p.grace).reduce((v,r)=>v+cents(r.interest),0)/100;
    // O primeiro período pode exceder 30 dias mesmo sem carência contratual.
    const showGrace=grace>0;
    $('graceCostLine27').hidden=!showGrace;
    put('graceCost27',showGrace?cash(grace):'');
  };
  window.refreshTotals27();
})();
