/* global activeCity, cash, giroFacts, giroMonth, put */
// Tela de simulação usa as mesmas datas e o mesmo agrupamento da apresentação.
window.refreshGiroSummary = function(s,p){
  const byId = id=>document.getElementById(id);
  const show = (id,value)=>{
    const el=byId(id);
    el.textContent=value || '';
    el.hidden=!value;
  };
  for(const id of ['peakInline','manualNotice','monthPeak'])show(id,'');
  // Custo longo ganha campo mais largo. O fee divide o campo com a unidade.
  // Vale também com aviso de erro, quando o valor precisa ser conferido.
  for(const id of ['iof','fee','tariff','registry','other']){
    const field=byId(id);
    field.closest('.expense').classList.toggle('longCost',field.value.length>(id==='fee'?9:11));
  }
  if(!s||!p){
    put('payLabel','Parcela');
    byId('peakRow').hidden=true;
    return;
  }
  const last=s.rows.at(-1);
  const facts=giroFacts({...p,s,manual:s.manual || {},dates:s.dates||p.dates});
  const {monthly,highest,variable,combined,duration,report}=facts;
  const first=report.firstAmort;
  put('payLabel',variable?'Primeira parcela':(combined?'Valor por parcela':'Parcela mensal')+(facts.rounding?' · até':''));
  if(report.panel){
    // Na carência com juros pagos, o destaque é a primeira prestação
    // com amortização. O vencimento dos juros aparece separadamente.
    const hasPrior=report.prior.length>0;
    const heading=report.bullet?'Pagamento final':hasPrior?'1ª com amortização':
      variable||facts.rounding?'Primeira parcela':report.period===1?'Parcela mensal':'Parcela '+report.frequency.toLowerCase();
    put('payLabel',heading);
    put('payment',cash(first.payment));
    put('graceTerm',report.graceDesc);
    if(hasPrior)show('peakInline',report.prior.length+' só de juros · '+cash(report.priorPaid)+' no total');
  }else if(facts.rounding)put('payment',cash(highest.payment));
  put('totalTerm',duration);
  put('duration','Prazo total de '+duration+' · Última em '+last.date);
  put('flowInfo',activeCity+' · '+(report.panel?report.system+' · '+report.frequency+' · ':'')+
    report.paid.length+(report.paid.length===1?' pagamento':' pagamentos')+' · '+duration+' · '+byId('base').selectedOptions[0].textContent);
  const lastRow=document.createElement('div');
  lastRow.className='row';
  const value=document.createElement('b');value.textContent=last.date;
  lastRow.append('Último vencimento',value);
  byId('schedule').querySelector('.row:nth-child(2)')?.after(lastRow);
  const monthText=monthly.month.slice(5,7)+'/'+monthly.month.slice(0,4);
  if(combined || variable){
    const highRow=byId('monthPeak');
    const strong=document.createElement('b');strong.textContent=cash(monthly.total);
    const desc=document.createElement('span');
    desc.textContent='Maior desembolso mensal · '+monthText;
    highRow.append(desc,strong);highRow.hidden=false;
    if(combined) {
      const text=document.createElement('small');
      const grouped=facts.periods.find(r=>r.count>1);
      text.textContent=monthly.count>1
        ? monthly.count+' vencimentos em '+giroMonth(monthly.month)+'.'
        : 'Em '+giroMonth(grouped.month)+', '+grouped.count+' vencimentos somam '+cash(grouped.total)+'.';
      highRow.append(text);
    }
    if(Math.round(monthly.total*100)>Math.round(first.payment*100)+1||combined)
      show('peakInline','Maior saída · '+monthText+' · '+cash(monthly.total));
  }
  if(!variable || !combined || Math.round(highest.payment*100)===Math.round(monthly.total*100))byId('peakRow').hidden=true;
  const notices=[];
  if(facts.manual)notices.push('Validar antes da contratação — '+facts.flags.slice(0,4).join(' · ')+'.');
  if(s.anticipated)notices.push('Amortização antecipada para respeitar os limites mensais.');
  if(s.interestFloor)notices.push('O fluxo foi ajustado para cobrir os juros do período.');
  show('manualNotice',notices.join(' '));
  if(p.cal?.summary)put('method',p.cal.summary(p.date,last.iso));
  if(p.cal?.descriptionFor)put('coverage',p.cal.descriptionFor(p.date,last.iso));
  byId('payment').classList.toggle('longMoney',byId('payment').textContent.length>13);
  byId('results27').classList.toggle('longMoney',s.total>=1e7);
};

