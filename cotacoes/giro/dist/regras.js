/* global $, GiroMath, all, cash, changes, current, dates, expanded, flowOverrides, fmt, fmtRate, giroPct, giroPctCents, hasLines, operation, painelRateMode, parse, plan, put, update, values */
/* exported drawPanelControls, drawPanelTable, finishPanel, setupGiroPanel */
// Parâmetros do Giro prefixado. As posições dos campos da v21 são estáveis.
// 'grace' e 'months' no motor são contagens de linhas. Os meses contratuais
// permanecem em 'graceMonths' e 'term' ao longo de toda a simulação.
function giroDefaultPlan(){
  return {painel:true,kind:'gross',system:'price',period:1,payGrace:false,
    firstDue:'',feePct:false,registry:'0,00',insurancePct:'0,00',financed:{},exceptions:[],adapt:false};
}
function giroLayout(p,term=p.term){
  if(!p.painel)return {...p,term,months:term-p.grace};
  const bullet=p.system==='bullet',g=bullet?0:p.graceMonths||0;
  const step=p.period??(bullet?0:1);
  if(!['price','sac','bullet'].includes(p.system))throw new Error('Confira o sistema de amortização.');
  if(!([1,2,3,4,6].includes(step)||(bullet&&step===0)))throw new Error('Confira a periodicidade.');
  if(!Number.isInteger(term)||term<1||term>600)throw new Error('Informe um prazo de 1 a 600 meses.');
  if(!Number.isInteger(g)||g<0||g>=term)throw new Error('A carência deve ser menor que o prazo total.');
  const span=term-g;
  if(!bullet&&span%step){
    const prev=term-span%step;
    const options=[prev,prev+step].filter(t=>t>g&&t<=600);
    throw new Error('O prazo após a carência deve ser múltiplo de '+step+' meses. Tente o prazo total de '+options.join(' ou ')+' meses.');
  }
  const payGrace=!bullet&&!!(g||p.firstDue)&&!!p.payGrace;
  let grace=bullet?(step?Math.ceil(term/step)-1:0):payGrace?Math.ceil(g/step):0;
  // Quando o primeiro vencimento é manual o Painel conta juros para trás
  // desde esse dia, com eventual período curto no começo.
  if(!bullet&&p.firstDue){
    if(!Number.isFinite(Date.parse(p.firstDue))||new Date(p.firstDue).toISOString().slice(0,10)!==p.firstDue||
       p.firstDue<=p.date||p.firstDue>'2150-12-31')throw new Error('A primeira amortização deve ser posterior à liberação e até 31/12/2150.');
    if(payGrace){
      grace=0;
      const anchor=new Date(p.firstDue);
      for(let i=1;i<=600;i++){
        const at=new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+1-i*step,0));
        at.setUTCDate(Math.min(anchor.getUTCDate(),at.getUTCDate()));
        if(at.toISOString().slice(0,10)<=p.date)break;
        grace++;
      }
    }
    if((Date.parse(p.firstDue)-Date.parse(p.date))/86400000>22000)throw new Error('A primeira amortização está além do período de simulação.');
  }
  return {...p,term,period:step,graceMonths:g,payGrace,months:bullet?1:span/step,grace};
}
// Só a apresentação do percentual usa duas casas. Uma edição explícita do
// campo passa a valer mesmo se o usuário repetir o percentual visível.
function giroFeeInput(value,settings){
  const exact=settings?.exactFeePct;
  return settings?.feePct&&Number.isFinite(exact)&&exact>=0&&exact<=100&&
    value===giroPctCents(exact)/100?exact:value;
}
function giroOperationFields(settings,inputs){
  const panel=settings.painel===true&&inputs[10]==='dc';
  const m=Number(inputs[3]),g=Number(inputs[2]);
  if(!panel)return {painel:false,months:m,grace:g,term:m+g,graceMonths:g,period:1,system:'price',payGrace:false,feePct:false,registry:0,insurancePct:0,financed:{}};
  const system=settings.system||'price',bullet=system==='bullet';
  const period=settings.period??(bullet?0:1);
  const val=x=>typeof x==='number'?x:parse(String(x||'0'));
  const f={painel:true,system,period,date:inputs[9],firstDue:bullet?'':settings.firstDue||'',term:settings.findRate?m*period+g:m,graceMonths:bullet?0:g,payGrace:!!settings.payGrace,
    registry:val(settings.registry),insurancePct:val(settings.insurancePct),feePct:!!settings.feePct,financed:{...settings.financed}};
  if(inputs[7]==='zero')f.financed.iof=false;
  if(!(f.registry>=0&&f.registry<=1e9))throw new Error('Confira a despesa com registro ou avaliação.');
  if(!(f.insurancePct>=0&&f.insurancePct<=100))throw new Error('Informe o seguro entre 0,00% e 100,00%.');
  if(f.feePct)f.fee=giroFeeInput(val(inputs[4]),settings);
  if(f.feePct&&!(f.fee<=100))throw new Error('Informe o fee entre 0,00% e 100,00%.');
  if(settings.findRate&&system!=='price')throw new Error('Para descobrir a taxa, use parcelas iguais no sistema Price.');
  return giroLayout(f);
}
if(typeof window!=='undefined')Object.assign(window,{giroDefaultPlan,giroOperationFields,giroLayout});

// Acessórios de interface. Nenhuma simulação é persistida fora desta aba.
const panelCosts=['fee','tariff','other','iof','insurance','registry'];
const panelPeriods={0:'Pagamento único',1:'Mensal',2:'Bimestral',3:'Trimestral',4:'Quadrimestral',6:'Semestral'};
const panelNames={price:'Price',sac:'SAC',bullet:'Bullet'};
const finControl=k=>$('fin'+k[0].toUpperCase()+k.slice(1));
function setupGiroPanel(){
  $('panelCopy').onclick=()=>{
    const v=structuredClone(values());
    const preserve=v.plan.findRate;
    v.plan={...giroDefaultPlan(),...v.plan,painel:true};
    if(!preserve)v.inputs[3]=String(+v.inputs[3]+Number(v.inputs[2]));
    v.inputs[10]='dc';
    const adjusted=hasLines(v.changes)||hasLines(v.dates);
    if(+v.inputs[2]&&adjusted){
      for(const group of ['changes','dates'])for(const key of Object.keys(v[group])){
        v[group][key]=Object.fromEntries(Object.entries(v[group][key]).filter(([idx])=>+idx>+v.inputs[2]).map(([idx,edit])=>[+idx-v.inputs[2],edit]));
      }
    }
    v.prefixes={};
    window.cloneGiro(v,'Cópia com as regras do Painel.'+(adjusted?' Confira as parcelas editadas.':''));
  };
  $('system').onchange=()=>{
    const system=$('system').value;
    if(system==='bullet'){
      plan.savedGrace=$('grace').value;
      plan.previousPeriod=plan.period;
      $('grace').value='0';plan.period=0;
    }else if(plan.system==='bullet'){
      $('grace').value=plan.savedGrace||'0';
      plan.period=plan.previousPeriod||1;
    }
    plan.system=system;update();
  };
  $('period').onchange=()=>{plan.period=Number($('period').value);update()};
  $('firstDue').onchange=()=>{plan.firstDue=$('firstDue').value;update()};
  $('clearFirst').onclick=()=>{plan.firstDue='';update()};
  $('payGrace').onchange=()=>{plan.payGrace=$('payGrace').checked;update()};
  const feeField=$('fee');
  feeField.oninput=()=>{delete plan.exactFeePct;update()};
  $('feeUnit').setAttribute('aria-describedby','feeHint');
  $('feeHint').dataset.normal=$('feeHint').textContent;
  $('feeUnit').onchange=()=>{
    const to=$('feeUnit').value==='percent';
    if(!!plan.feePct===to)return;
    const fee=giroFeeInput(parse(feeField.value),plan);
    if(fee>0&&(!current||(to&&fee>current.gross))){
      $('feeUnit').value=plan.feePct?'percent':'real';
      put('feeHint',!current?'Confira a simulação antes de converter o fee.':'O fee excede 100,00% do valor bruto. Mantenha o valor em reais.');
      return;
    }
    delete plan.exactFeePct;
    if(fee>0&&to){
      const exact=fee*100/current.gross;
      feeField.value=fmtRate(exact);
      if(parse(feeField.value)!==exact)plan.exactFeePct=exact;
    }else if(fee>0)feeField.value=fmt(current.fee);
    plan.feePct=to;
    update();
  };
  for(const name of ['insurancePct','registry']){
    const el=$(name);
    el.onfocus=()=>el.select();
    el.oninput=()=>{plan[name]=el.value;update()};
    el.onblur=()=>{
      const n=parse(el.value||'0');
      if(Number.isFinite(n))plan[name]=el.value=fmt(n);
      update();
    };
  }
  for(const k of panelCosts)finControl(k).onchange=()=>{
    plan.financed={...plan.financed,[k]:finControl(k).checked};update()
  };
  // Trocar a base conserva o horizonte do fluxo, em vez de acrescentar a carência duas vezes.
  $('base').oninput=()=>{
    if(plan.painel&&!plan.findRate&&operation){
      if(operation.painel&&$('base').value!=='dc'&&operation.months>0)$('months').value=String(operation.months);
      if(!operation.painel&&$('base').value==='dc'&&operation.term>0)$('months').value=String(operation.term);
    }
    update();
  };
}
function drawPanelControls(){
  const panel=painelRateMode(),system=plan.system||'price',bullet=panel&&system==='bullet',g=+$('grace').value;
  const total=panel&&!plan.findRate;
  $('oldBase').hidden=!!plan.painel;
  $('termsPanel').hidden=!panel;
  $('graceBlock').hidden=bullet;
  $('inputPair').classList.toggle('bullet',bullet);
  put('termLabel',total?'Prazo total':'Número de parcelas');
  put('termUnit',total?'meses':panel&&plan.period>1?'parcelas':'mensais');
  put('graceLabel',panel?'Carência':'Carência adicional');
  $('system').value=system;
  $('system').disabled=!!plan.findRate;
  $('singlePay').hidden=$('singlePay').disabled=!bullet;
  $('period').value=String(plan.period??1);
  put('periodLabel',bullet?'Pagamento dos juros':'Periodicidade');
  $('firstGroup').hidden=bullet;
  if($('firstDue').value!==(plan.firstDue||''))$('firstDue').value=plan.firstDue||'';
  $('clearFirst').hidden=!plan.firstDue;
  $('payBlock').hidden=bullet||!(g>0||plan.firstDue);
  $('payGrace').checked=!!plan.payGrace;
  put('systemNote',panelNames[system]+' · '+(panelPeriods[plan.period??1]||''));
  const method=bullet?'O principal vence no fim do prazo.':system==='sac'?'A amortização é constante. A parcela varia com os juros do período.':'As parcelas são niveladas, com possíveis diferenças de centavos.';
  put('systemHelp',method+(bullet||!g?'':plan.payGrace?' Durante a carência, pagam-se apenas os juros.':' Na carência, os juros são incorporados ao saldo.')+(plan.findRate?' Volte a Calcular parcela para alterar a amortização.':''));
  $('extendedFees').hidden=$('feeUnit').hidden=$('feeHint').hidden=!panel;
  $('feeMoney').hidden=panel;
  $('feeUnit').value=plan.feePct?'percent':'real';
  for(const key of ['registry','insurancePct']){
    const str=String(plan[key]??'0,00');
    if($(key).value!==str)$(key).value=str;
  }
  for(const el of all('#advCosts .finLine'))el.hidden=!panel;
  for(const k of panelCosts){
    const node=finControl(k);
    node.disabled=k==='iof'&&$('taxMode').value==='zero';
    node.checked=!node.disabled&&!!plan.financed?.[k];
  }
  const busy=plan.painel&&(hasLines(changes)||hasLines(dates));
  const block=busy||panel&&(plan.firstDue||system!=='price'||plan.period!==1||(g>0&&plan.payGrace)||plan.feePct||
    parse(plan.insurancePct||'0')!==0||parse(plan.registry||'0')!==0||Object.values(plan.financed||{}).some(Boolean));
  $('base').disabled=!!block;
  $('baseHint').hidden=!block;
  put('baseHint',busy?'Para trocar a base de juros, restaure as parcelas editadas.':block?'As demais bases aceitam Price mensal, primeiro vencimento automático, juros incorporados na carência, custos em reais e pagamento à vista.':'');
}
function finishPanel(){
  const s=current,p=operation;
  const precision=s&&p.feePct&&p.fee!==parse($('fee').value)?
    'Fee de '+cash(s.fee)+'. O percentual aparece arredondado. O cálculo mantém o percentual exato. ':'';
  put('feeHint',precision+$('feeHint').dataset.normal);
  $('balanceBlock').hidden=!(s&&p.painel&&s.financedBalance!==s.gross);
  put('funded',s&&p.painel?cash(s.financedBalance):'');
  if(!s||!p.painel)return;
  const last=s.rows.at(-1);
  if(p.firstDue&&!s.earlyEnd){
    const first=s.rows.find(row=>row.principal>0)||last;
    put('duration',p.months+(p.months===1?' parcela':' parcelas')+' · 1ª amortização em '+first.date+' · Última em '+last.date);
  }else if(s.earlyEnd){
    put('duration','Quitação antecipada em '+last.date+' · '+s.rows.length+' pagamentos.');
  }else if(p.system==='bullet'){
    put('duration',p.period&&p.grace?p.grace+' pagamentos de juros e quitação em '+last.date+'.':'Pagamento único em '+last.date+'.');
  }else{
    put('duration',p.term+(p.term===1?' mês':' meses')+' · '+p.months+(p.months===1?' parcela':' parcelas')+
       (p.graceMonths?(p.payGrace?' após juros pagos na carência':' após a carência'):'')+' · '+(p.grace?'1ª amortização':'1º vencimento')+' em '+(s.rows[p.grace]||last).date);
  }
}
function drawPanelTable(s,p,view){
  const terms=[...new Set([...(expanded?Array.from({length:49},(_,i)=>i+12):[12,24,36,48,60]),p.term])].sort((x,y)=>x-y);
  const bullet=p.system==='bullet';
  const extra=view.count?' * Ajustes mantidos nas posições que existem em cada prazo.':'';
  put('basis',panelNames[p.system]+' · '+panelPeriods[p.period]+' · '+giroPct(p.rate)+' a.m. Valores em reais. '+(p.graceMonths?'A carência está incluída nos prazos. ':'')+'O valor '+(plan.kind==='net'?'líquido':'bruto')+' é mantido.'+extra);
  const labels=['Prazo total',bullet?'Quitação':p.grace?'1ª com amortização':'1ª parcela','Custo total','IOF','Soma das parcelas','CET a.m.','CET a.a.'];
  const box=$('options'),x=box.scrollLeft,y=box.scrollTop;
  const rows=terms.map(term=>{
    const here=term===p.term;
    let op,c,v=view;
    try{
      op=here?p:giroLayout(p,term);
      if(here)c=s;
      else{
        v=flowOverrides('',op.months,op.grace,view.origin);
        c=GiroMath.solve({...op,edits:v.edits,dates:v.due,prefix:[]});
      }
    }catch{
      const msg=term<=p.graceMonths?'Prazo menor ou igual à carência':!bullet&&(term-p.graceMonths)%p.period?'Incompatível com a periodicidade':plan.adapt?'Incompatível com os limites':'Confira datas, valores e encargos';
      return '<tr><td>'+term+' meses</td><td colspan="6">'+msg+'</td></tr>';
    }
    const n=c.earlyEnd?c.rows.length:op.months;
    const count=bullet?(op.grace?op.grace+' de juros + final':'Única'):n+(n===1?' parcela':' parcelas');
    const high=c.capacity.monthlyPeak.total;
    const tolerance=op.system==='price'&&!v.count?2:1;
    return '<tr data-term="'+term+'" class="'+(here?'selected':'')+'"><th scope="row"><button aria-label="Simular '+term+' meses" aria-pressed="'+here+'">'+term+' meses'+(v.count?' *':'')+'</button><small class="termPeak">'+count+'</small></th>'+
       [fmt(c.payment)+(Math.round(high*100)>Math.round(c.payment*100)+tolerance?'<small class="termPeak">Máx. mensal '+fmt(high)+'</small>':''),fmt(c.cost),fmt(c.tax.total),fmt(c.total),giroPct(c.monthly,true),giroPct(c.cet,true)].map(v=>'<td>'+v+'</td>').join('')+'</tr>';
  });
  box.innerHTML='<table aria-label="Prazos e custos em reais"><thead><tr>'+labels.map(l=>'<th scope="col">'+l+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
  box.scrollLeft=x;box.scrollTop=y;
}
