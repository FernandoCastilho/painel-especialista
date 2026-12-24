/* global $, GiroMath, activeCity, cash, current, days, fmt, giroPct, operation, parse, plan, put, q, selected, update, values */
/* exported assessCash, normalizeRateInput, setupBudget */
const monthLabels=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const readRate=value=>/^(?:\d+(?:[,.]\d{1,6})?|0[,.]0{6}\d{1,10})$/.test(value.trim())?Number(value.trim().replace(',','.')):NaN;
// Duas casas só na exibição. No campo numérico o sinal de desigualdade não
// cabe, por isso taxas abaixo da resolução também recebem um aviso no formulário.
const fmtRate=n=>giroPct(n,true).replace('%','');
function effectiveRate(input,settings){
 const exact=settings?.exactRate;
 if(!Number.isFinite(exact)||exact<0||exact>20||!Number.isFinite(input))return input;
 if(input===exact||input===readRate(fmtRate(exact)))return exact;
 // Uma simulação anterior podia ter gravado a taxa cheia e um campo de 6 casas.
 const previous=exact.toLocaleString('pt-BR',{maximumFractionDigits:exact>0&&exact<.000001?16:6});
 return input===readRate(previous)?exact:input;
}
function normalizeRateInput(){
 const field=$('rate'),n=effectiveRate(readRate(field.value),plan);
 if(!(n>=0&&n<=20))return;
 field.value=fmtRate(n);
 if(readRate(field.value)!==n)plan.exactRate=n;
 else delete plan.exactRate;
}
const assessCash=(rows,cap,exceptions)=>GiroMath.capacity({cap,exceptions:exceptions||[]},rows);
const byMonth=ex=>ex.annual?'Todo mês de '+monthLabels[+ex.date.slice(5)-1].toLowerCase():monthLabels[+ex.date.slice(5)-1]+' de '+ex.date.slice(0,4);
function goalText(cap,ex=[]){
 const entries=ex.map(t=>byMonth(t)+' · '+cash(t.value));
 return [(cap?'Até '+cash(cap)+' por mês':'Limites de caixa'),...entries.slice(0,3),...(entries.length>3?['e mais '+(entries.length-3)]:[])].join('   /   ').replaceAll('R$ ','R$\u00a0');
}
function closeLimits(){
 $('exceptionForm').hidden=true;$('addException').hidden=false;
 $('exceptionValue').value='';put('limitError','');
}
function setupBudget(){
 for(const [id,kind] of [['byNet','net'],['byGross','gross']])$(id).onclick=()=>{plan.kind=kind;update()};
 $('detach').onclick=()=>{plan.adapt=false;update()};
 $('clearCap').onclick=()=>{$('cap').value='';if(!plan.exceptions.length)plan.adapt=false;update()};
 monthLabels.forEach((label,i)=>$('monthName').add(new Option(label,String(i+1).padStart(2,'0'))));
 $('periodMode').onchange=()=>{
   const mode=$('periodMode').value;
   $('toMonth').hidden=mode!=='span';$('oneMonth').hidden=mode==='annual';$('annualMonth').hidden=mode!=='annual';
 };
 $('addException').onclick=()=>{
   const first=current?.rows.find(r=>r.payment>0)?.iso.slice(0,7)||$('date').value.slice(0,7);
   $('exceptionMonth').value=first;$('monthName').value=first.slice(5);$('exceptionEnd').value=first;
   $('exceptionForm').hidden=false;$('addException').hidden=true;
   $('periodMode').onchange();$('periodMode').focus({preventScroll:true})
 };
 $('cancelException').onclick=closeLimits;
 $('addLimit').onclick=()=>{
   const value=parse($('exceptionValue').value),mode=$('periodMode').value,annual=mode==='annual';
   const ym=annual?$('date').value.slice(0,4)+'-'+$('monthName').value:$('exceptionMonth').value;
   const end=mode==='span'?$('exceptionEnd').value:ym;
   const fail=msg=>put('limitError',msg);
   if(!Number.isFinite(value)||value<0||value>1e9)return fail('Informe o limite em reais, inclusive zero.');
   if(!ym||!end||end<ym||ym.length!==7||end.length!==7)return fail('Confira o mês inicial e o final.');
   const pack=[];
   let key=ym;
   const maxSpan=operation?.painel?600:144;
   while(key<=end&&pack.length<=maxSpan){
     pack.push({date:key,annual,value});
     const m=Number(key.slice(5));key=(Number(key.slice(0,4))+(m===12?1:0))+'-'+String(m%12+1).padStart(2,'0')
   }
   if(pack.length>maxSpan)return fail('O período deve ter até '+maxSpan+' meses.');
   if(!annual&&current&&!current.rows.some(x=>x.iso.slice(0,7)>=ym&&x.iso.slice(0,7)<=end))return fail('Escolha um mês dentro do fluxo da operação.');
   const entries=plan.exceptions.filter(x=>!pack.some(y=>x.annual===y.annual&&(annual?x.date.slice(5)===y.date.slice(5):x.date===y.date)));
   plan.exceptions=[...entries,...pack].sort((a,b)=>a.date.localeCompare(b.date));closeLimits();update()
 };
 $('exceptionValue').onkeydown=e=>{if(e.key==='Enter')$('addLimit').click()};
 $('budget').ontoggle=refreshBudget;
}
// Vencimento em fim de semana ou feriado passa para o dia útil seguinte e pode
// cair no mesmo mês da próxima parcela.
function sameMonth(point){
 const due=current.rows.filter(r=>r.payment>0&&r.iso.slice(0,7)===point.iso.slice(0,7)).map(r=>r.date.slice(0,5));
 return due.length<2?'.':', quando vencem '+due.length+' parcelas ('+due.slice(0,-1).join(', ')+' e '+due.at(-1)+'). O limite vale para a soma delas.';
}
// O "R$" acompanha o número quando o aviso quebra de linha.
const joinMoney=text=>text.replace(/R\$ /g,'R$\u00a0');
let budgetStamp='',limitStamp='',budgetTimer;
function refreshBudget(){
 const net=plan.kind==='net',exc=plan.exceptions;
 $('byNet').setAttribute('aria-pressed',net);$('byGross').setAttribute('aria-pressed',!net);
 q('label[for="amount"]').textContent=net?'Valor líquido desejado':'Valor bruto da operação';
 const c=operation.cap,enabled=c>0||exc.length>0;
 put('budgetNote',[c>0?cash(c):'',exc.length?exc.length+(exc.length===1?' exceção':' exceções'):''].filter(Boolean).join(' · ')||'Opcional');
 $('clearCap').hidden=!$('cap').value;
 const stamp=JSON.stringify(exc);
 if(stamp!==limitStamp){
   limitStamp=stamp;
   $('exceptionList').replaceChildren(...exc.map((x,i)=>{
     const row=document.createElement('div'),b=document.createElement('button'),label=document.createElement('span');
     label.textContent=byMonth(x)+' · '+cash(x.value);b.textContent='×';b.setAttribute('aria-label','Remover limite de '+byMonth(x));
     b.onclick=()=>{plan.exceptions.splice(i,1);if(!plan.exceptions.length)plan.adapt=false;update()};
     row.append(label,b);return row
   }))
 }
 const fit=$('cashFit'),result=$('capResults'),alert=$('capAlert'),wrap=$('adaptWrap'),adjust=$('adaptPlan');
 fit.hidden=!enabled||!current;result.hidden=!enabled&&!plan.adapt;
 const over=current?.capacity?.over||[],tooMany=over.length;
 const warning=$('quickError');
 warning.hidden=!!current;
 if(!current){
   put('quickReason',$('error').textContent);
   $('detach').hidden=!plan.adapt;
   $('error').hidden=true;
 }else $('error').hidden=false;
 if(current&&enabled){
   const point=current.rows[over[0]-1];
   const summary=tooMany?(tooMany===1?'1 mês acima do limite':tooMany+' meses acima do limite'):'Dentro dos limites informados';
   const detail=tooMany?'Primeiro excesso em '+point.iso.slice(5,7)+'/'+point.iso.slice(0,4)+sameMonth(point)+' Maior excesso de '+cash(current.capacity.maxExcess)+'.':'';
   const hasTarget=current.capacity.limits.some(v=>v!=null);
   const msg=hasTarget?summary:'Nenhum vencimento nos meses indicados';
   fit.className=alert.className=tooMany?'exceeds':'fits';
   fit.textContent=msg+(plan.adapt?' · Fluxo ajustado':'');alert.textContent=joinMoney(msg+(detail?'. '+detail:''));
   $('capAlert').title=goalText(c,exc)
 }else{alert.textContent=enabled?$('error').textContent:''}
 if(!$('budget').open){budgetStamp='';clearTimeout(budgetTimer);return}
 const key=JSON.stringify([operation,activeCity,days[activeCity],!!current,plan]);
 if(budgetStamp===key)return;
 budgetStamp=key;clearTimeout(budgetTimer);
 const alts=$('alternatives');
 wrap.hidden=true;$('reverseWrap').hidden=true;alts.replaceChildren();
 if(plan.adapt){
   wrap.hidden=false;adjust.hidden=false;adjust.disabled=false;adjust.textContent='Voltar ao fluxo sem ajuste';
   adjust.onclick=()=>{plan.adapt=false;update()};
   put('adaptNote',current?.anticipated?'O fluxo antecipa amortizações para respeitar os meses com menor limite.':'Os limites foram considerados desde a primeira parcela.');
 }
 if(!enabled||!current)return;
 const seasonal=!!exc.length||current.rows.some((r,i)=>i&&r.iso.slice(0,7)===current.rows[i-1].iso.slice(0,7));
 if(seasonal&&!plan.adapt&&tooMany){
   wrap.hidden=false;adjust.hidden=false;adjust.disabled=false;
   adjust.textContent='Criar cenário ajustado';
   try{
     const s=GiroMath.solve({...operation,adapt:true});
     const delta=Math.round(s.cost*100)-Math.round(current.cost*100);
     put('adaptNote',joinMoney((s.anticipated?'Com antecipação de principal. ':'')+'Maior desembolso mensal de '+cash(s.capacity.monthlyPeak.total)+'. '+(delta?('Custo '+(delta<0?'menor':'maior')+' em '+cash(Math.abs(delta)/100)+'.'):'Mesmo custo total.')));
     adjust.onclick=()=>{
       const state=structuredClone(values());
       state.plan.adapt=true;
       for(const k of ['changes','dates','prefixes'])if(state[k][selected])state[k][JSON.stringify([...JSON.parse(selected),'adapt'])]=structuredClone(state[k][selected]);
       window.cloneGiro(state,'Fluxo distribuído conforme os limites.')
     }
   }catch(e){adjust.hidden=true;put('adaptNote',e.message)}
 }
 if(!(c>0))return;
 $('reverseWrap').hidden=false;
 const hasManual=Object.keys(operation.edits||{}).length||Object.keys(operation.dates||{}).length;
 // As três buscas refazem a operação dezenas de vezes. O resultado principal
 // aparece antes, e a digitação seguinte cancela o que ainda não começou.
 const rows=['term','rate','amount'].map(mode=>{
   const title={term:'Prazo mínimo',rate:'Taxa máxima estimada',amount:net?'Líquido estimado':'Bruto estimado'}[mode];
   const row=document.createElement('div'),info=document.createElement('div'),label=document.createElement('span'),value=document.createElement('b');
   label.textContent=title;value.textContent='Calculando…';
   info.append(label,value);row.append(info);
   return {mode,title,row,info,value};
 });
 alts.append(...rows.map(x=>x.row));
 const next=()=>{
   const item=rows.shift();
   if(!item)return;
   suggestLimit(operation,item);
   budgetTimer=setTimeout(next);
 };
 budgetTimer=setTimeout(next,250);
 put('altInfo','Cada opção altera uma condição. O limite considera a soma dos pagamentos de cada mês. A taxa sugerida usa passos de 0,01% ao mês para respeitar o limite.'+(hasManual?' As alternativas usam o calendário padrão, sem edições manuais.':''))
}
function suggestLimit(p,{mode,title,row,info,value}){
 try{
   const ans=GiroMath.reverse(p,mode);
   const term=p.painel
     ?ans.term+(ans.term===1?' mês':' meses')+(p.graceMonths?' com carência':'')
     :ans.months+'×'+(p.grace?' + '+p.grace+' de carência':'');
   value.textContent=mode==='term'?term:mode==='rate'?giroPct(ans.rate)+' a.m.':cash(ans.amount);
   if(mode==='term'&&p.painel&&ans.term>60){
     const notice=document.createElement('small');
     notice.textContent='Acima dos 60 meses de referência.';
     info.append(notice);
   }
   const create=document.createElement('button');create.textContent='+ Cenário';
   create.setAttribute('aria-label','Criar cenário com '+title.toLowerCase());
   create.title='Maior desembolso mensal de '+cash(ans.s.capacity.monthlyPeak.total)+' · Custo de '+cash(ans.s.cost);
   create.onclick=()=>{
     const state=structuredClone(values());
     state.inputs[0]=fmt(ans.amount);state.inputs[1]=fmtRate(ans.rate);state.inputs[3]=String(p.painel?ans.term:ans.months);
     if(mode==='rate')delete state.plan.rateUnit;
     state.plan.exactRate=ans.rate;
     state.changes={};state.dates={};state.prefixes={};state.plan.adapt=ans.adapt;
     window.cloneGiro(state,'Novo cenário · '+title.toLowerCase())
   };
   row.append(create);
 }catch(e){value.className='noFit';value.textContent=e.message}
}
