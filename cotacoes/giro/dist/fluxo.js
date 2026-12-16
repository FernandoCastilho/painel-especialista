/* exported fluxo, giroAnnual, giroPct, recurringDueDates */
// Taxas em pontos percentuais. A exibição nunca alimenta o fluxo financeiro.
// Res. CMN 4.881, art. 4º, parágrafo único. No meio exato fica o centésimo par.
function giroPctCents(n){
  if(!Number.isFinite(n))return NaN;
  const negative=n<0, [mantissa,exp='0']=String(Math.abs(n)).split('e');
  const [whole,frac='']=mantissa.split('.');
  const digits=BigInt(whole+frac),scale=frac.length-Number(exp)-2;
  if(scale<=0)return Number(digits*10n**BigInt(-scale))*(negative?-1:1);
  const factor=10n**BigInt(scale),quotient=digits/factor,twice=(digits%factor)*2n;
  // A raiz numérica pode ficar alguns ULPs de um empate decimal exato.
  // A tolerância é relativa, limitada e exclusiva da formatação.
  const nearHalf=Math.abs(Number(twice-factor)/Number(factor))<=Math.min(1e-9,16*Number.EPSILON*Math.abs(n)*100);
  const increase=nearHalf?quotient%2n===1n:twice>factor;
  const rounded=Number(quotient+(increase?1n:0n));
  return negative&&rounded?-rounded:rounded;
}
const giroPctFormat=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false});
function giroPct(n,cet=false){
  if(!Number.isFinite(n))return '—';
  const shown=giroPctCents(n);
  if(!cet&&n>0&&!shown)return '< 0,01%';
  return giroPctFormat.format(shown/100)+'%';
}
// Inversa de monthlyRate do Painel (emprestimo.js). A taxa contratual
// equivale a 12 meses. Os dias reais e o ano de 365 dias pertencem ao CET.
function giroAnnual(rate){
  return Math.expm1(Math.log1p(rate/100)*12)*100;
}

// Os fatores são apurados sem arredondamentos intermediários. Em cada linha,
// os lançamentos em centavos partem do saldo e dos pagamentos acumulados.
// Assim a soma exibida coincide com o fluxo que alimenta IOF, CET e limites.
function giroLedger(amount,rows,factors,grace,edits,strictDates=false,levelMonthly=false) {
  const ct=v=>Math.round(v*100+1e-7);
  let balance=amount, posted=ct(amount), installment=null, preciseTotal=0, paid=0, invalid='', interestFloor=false;
  for(let i=0;i<rows.length;i++){
    const row=rows[i], n=i+1, last=n===rows.length, e=edits[n];
    const fixed=e?.key==='interest'?e.value:e?.interest;
    let interest=balance*row.rate, principal=0, payment=0;
    if(i<grace){
      balance+=interest;
      const next=ct(balance);
      interest=next-posted;
      posted=next;
    }else{
      const due=last?balance+interest:balance/factors[i];
      principal=last?balance:due-interest;
      if(fixed!==undefined)interest=fixed;
      // Ao preservar lançamentos anteriores, não capitalize novamente
      // diferenças de arredondamento que já foram conciliadas em centavos.
      if(e?.key==='payment')principal=(e.unrounded??e.value)-interest;
      if(e?.key==='principal')principal=e.value;
      if(principal<0){
        if(principal < -1e-7) {
          if(e||strictDates){
            invalid ||= 'A parcela do mês '+n+' não cobre os juros. Revise o vencimento, a parcela ou a carência.';
          }else interestFloor=true;
        }
        principal=0;
      }
      if(!last&&principal>=balance){
        invalid ||= 'A edição quitaria a dívida antes do prazo. Reduza o valor ou o prazo.';
        principal=balance;
      }
      row.unrounded=principal+interest;
      preciseTotal+=row.unrounded;
      balance-=principal;
      const next=last?0:ct(balance);
      principal=posted-next;
      // Juros e pagamentos fixados em reais são preservados exatamente.
      payment=fixed!==undefined||interest===0
        ?principal+ct(interest)
        :e?.key==='payment'&&!e.automatic?ct(e.value):ct(preciseTotal)-paid;
      // Price mensal regular. Conserve a mesma prestação em centavos ao longo
      // da série, como no exemplo da IN BCB 83. Preserve o saldo teórico e
      // concilie a diferença de arredondamento no juro contabilizado da linha.
      if(levelMonthly&&row.rate>0&&!interestFloor){
        if(installment===null)installment=ct(due);
        payment=installment;
      }
      if(payment<principal)payment=principal;
      if(payment<0||principal<0||next<0||next>posted||!Number.isSafeInteger(payment))
        invalid ||= 'O fluxo não pode ter pagamento negativo ou aumento do saldo após a carência.';
      interest=payment-principal;
      paid+=payment;
      posted=next;
    }
    if(!Number.isSafeInteger(posted)||!Number.isSafeInteger(paid)||!Number.isFinite(balance))
      throw new RangeError('Valores fora do intervalo de cálculo.');
    row.payment=payment/100;
    row.principal=principal/100;
    row.interest=interest/100;
    row.balance=posted/100;
  }
  return {total:paid/100,invalid,interestFloor};
}

// Os índices n contam os meses desde a liberação, incluindo a carência.
function fluxo(a,r,m,g,f,t,o,date,calendar,edits={},basis='du',taxMode='pj',dates={},prefix=[],calendarOnly=false) {
  const fail = msg => { throw new RangeError(msg); };
  let charges=f+t+o, net=a-charges;
  if (![a,r,m,g,f,t,o,charges].every(Number.isFinite) || a<=0 || r<0 ||
      !Number.isInteger(m) || m<1 || m>120 || !Number.isInteger(g) || g<0 || g>24 ||
      f<0 || t<0 || o<0 || Math.round(charges*100)>=Math.round(a*100)) {
    fail('Confira valores, prazos e custos da operação.');
  }
  const start=Date.parse(date+'T00:00:00Z'), day=86400000;
  const iso=stamp=>new Date(stamp).toISOString().slice(0,10);
  if (!Number.isFinite(start) || iso(start)!==date) fail('Informe uma data de liberação válida.');
  if (date<'2025-07-17') fail('Informe uma data a partir de 17/07/2025.');
  if (typeof calendar!=='function' || !['du','dc','mensal'].includes(basis)) fail('Confira o calendário e a base de juros.');
  let lastEdit=0;
  for (const [key,edit] of Object.entries(edits)) {
    const n=Number(key);
    if (!Number.isInteger(n) || String(n)!==key || n<=g || n>m+g) fail('Só é possível editar parcelas após a carência e dentro do prazo.');
    if (!edit || !['interest','payment','principal'].includes(edit.key) ||
        (edit.unrounded!=null&&(!Number.isFinite(edit.unrounded)||edit.unrounded<0||Math.abs(edit.unrounded-edit.value)>.011))||
        !Number.isFinite(edit.value) || edit.value<0 || (edit.interest!==undefined&&(!Number.isFinite(edit.interest)||edit.interest<0))) fail('Informe um valor válido, igual ou maior que zero.');
    if (n===m+g && edit.key!=='interest') fail('Na última parcela, o principal quita o saldo. Edite os juros ou uma parcela anterior.');
    lastEdit=Math.max(lastEdit,n);
  }
  const [year,month,dom]=date.split('-').map(Number), rows=[];
  const overrides=new Map(), horizon=Date.UTC(year+13,month-1,dom);
  if(!dates||typeof dates!=='object'||Array.isArray(dates)) fail('Confira as datas das parcelas.');
  for(const [key,value] of Object.entries(dates)){
    const n=Number(key);
    if(!Number.isInteger(n)||String(n)!==key||n<1||n>m+g) fail('Vencimento fora do fluxo contratado.');
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Informe um vencimento válido.');
    const stamp=Date.parse(value+'T00:00:00Z');
    if(!Number.isFinite(stamp)||iso(stamp)!==value) fail('Informe um vencimento válido.');
    if(stamp<=start) fail('O vencimento deve ser posterior à liberação.');
    if(stamp>horizon) fail('O limite da simulação é de 13 anos após a liberação.');
    overrides.set(n,stamp);
  }
  let prev=start;
  for (let n=1;n<=m+g;n++) {
    const mo=month-1+n;
    const planned=overrides.get(n)??Date.UTC(year,mo,Math.min(dom,new Date(Date.UTC(year,mo+1,0)).getUTCDate()));
    let due=planned;
    while (!calendar(iso(due))) {
      due+=day;
      if (due-planned>62*day) fail('Confira o calendário. Não há vencimento útil próximo.');
    }
    if (due>horizon) fail('O limite da simulação é de 13 anos após a liberação.');
    if (due<=prev) fail('Após o ajuste para dia útil, cada vencimento deve ficar entre as datas anterior e seguinte, sem coincidências.');
    let du=0;
    for (let d=prev+day;d<=due;d+=day) if(calendar(iso(d))) du++;
    const dc=(due-prev)/day;
    const exponent=basis==='du'?du/21:basis==='dc'?dc/30:1;
    const rate=Math.expm1(Math.log1p(r/100)*exponent);
    const actual=iso(due);
    rows.push({n,iso:actual,planned:iso(planned),date:actual.split('-').reverse().join('/'),
      du,dc,rate,years:(due-start)/(365*day)});
    prev=due;
  }
  if(calendarOnly)return {rows};
  // Valor presente de uma unidade paga em cada vencimento remanescente.
  const factors=[...Array(rows.length+1)].fill(0);
  for(let i=rows.length-1;i>=g;i--) factors[i]=(1+factors[i+1])/(1+rows[i].rate);
  // Conserve os fatores Price anteriores à data editada. O cálculo das linhas
  // posteriores parte do saldo efetivo, sem criar lançamentos de ajuste.
  if(!Array.isArray(prefix)||prefix.length>=rows.length)fail('Confira o prazo do fluxo anterior.');
  for(let i=g;i<prefix.length;i++){
    if(!Number.isFinite(prefix[i])||prefix[i]<=0)fail('Confira os dados do fluxo anterior.');
    factors[i]=prefix[i];
  }
  const {total,invalid,interestFloor}=giroLedger(a,rows,factors,g,edits,overrides.size>0,
    basis==='mensal'&&!lastEdit&&!prefix.length);
  if(invalid)fail(invalid);
  const tax=iofPJ(a,rows,taxMode);
  charges=(Math.round(charges*100)+Math.round(tax.total*100))/100;
  net=(Math.round(a*100)-Math.round(charges*100))/100;
  if(net<=0)fail('O IOF e os custos devem ser menores que o valor bruto.');
  // Taxa interna de retorno com datas efetivas e ano de 365 dias.
  const paidCents=Math.round(total*100),netCents=Math.round(net*100);
  const flows=rows.filter(row=>row.payment>0);
  let annualLog,cet;
  if(paidCents===netCents)annualLog=cet=0;
  else if(flows.length===1){
    const gain=paidCents-netCents;
    annualLog=Math.log1p(gain/netCents)/flows[0].years;
    // Um fluxo a 365 dias tem taxa racional exata. Evita inverter um empate
    // de meio centésimo ao calcular a raiz com logaritmo e exponencial.
    cet=flows[0].years===1?gain*100/netCents:Math.expm1(annualLog)*100;
  }else{
    const small=paidCents<2*netCents;
    const residual=x=>{
      let sum=0,carry=0;
      for(const row of flows){
        const q=-x*row.years;
        const add=Math.round(row.payment*100)*(small?Math.expm1(q):Math.exp(q))-carry;
        const next=sum+add;
        carry=(next-sum)-add;
        sum=next;
      }
      return sum+(small?paidCents-netCents:-netCents);
    };
    let lo=0,hi=1;
    while(residual(hi)>0)hi*=2;
    for(let j=0;j<104;j++){
      const mid=(lo+hi)/2;
      if(mid===lo||mid===hi)break;
      if(residual(mid)>0)lo=mid;else hi=mid;
    }
    annualLog=(lo+hi)/2;
    cet=Math.expm1(annualLog)*100;
  }
  if(!Number.isFinite(cet))fail('O CET excede o intervalo da simulação. Confira valores e vencimentos.');
  const interest=(Math.round(total*100)-Math.round(a*100))/100;
  return {payment:rows[g].payment,nextPayment:lastEdit?rows[lastEdit]?.payment??null:null,
    total,rows,factors:factors.slice(0,rows.length),tax,charges,net,interest,interestFloor,cost:(Math.round(total*100)-Math.round(net*100))/100,paid:total,
    monthly:Math.expm1(annualLog/12)*100,cet};
}

// Crédito novo de principal definido. Decreto 6.306, arts. 7º, 8º § 5º, 9º e 45.
// O Simples exige declaração. A diária zero pode manter o adicional.
// Centavos e coeficientes em décimos de milionésimo. Como no Painel, arredonde
// uma vez sobre a soma e reconcilie o detalhamento com o imposto cobrado.
function giroIOF(cents,weighted,mode){
 if(!['pj','simples','adicional','zero'].includes(mode))throw new RangeError('Confira o enquadramento do IOF.');
 const reduced=mode==='simples' && cents<=3000000;
 const rate=mode==='zero'||mode==='adicional'?0:reduced?274:820;
 const fixed=mode==='zero'?0n:BigInt(cents)*38000n;
 const roundTax=units=>Number((units+5000000n)/10000000n);
 const extra=roundTax(fixed),total=roundTax(fixed+weighted*BigInt(rate));
 return {extra:extra/100,daily:(total-extra)/100,total:total/100,rate,reduced};
}
function iofPJ(amount,rows,mode){
 const cents=Math.round(amount*100);
 const base=rows.reduce((sum,x)=>sum+Math.max(0,Math.round(x.principal*100)),0);
 if(!base)throw new RangeError('Confira as amortizações do principal.');
 let days=0,acc=0,allocated=0,weighted=0n;
 for(const row of rows){
   days+=row.dc;
   acc+=Math.max(0,Math.round(row.principal*100));
   // Apure a parcela tributável em centavos. Com juros capitalizados,
   // repartir o principal original pode exigir arredondar meio centavo.
   const next=base===cents?acc:Number((BigInt(cents)*BigInt(acc)+BigInt(Math.floor(base/2)))/BigInt(base));
   row.taxBase=(next-allocated)/100;
   row.taxDays=Math.min(365,days);
   weighted+=BigInt(next-allocated)*BigInt(row.taxDays);
   allocated=next;
 }
 return giroIOF(cents,weighted,mode);
}
// Cada mês parte do dia escolhido, antes do ajuste bancário de cada vencimento.
function recurringDueDates(iso,first,total,previous={},step=1) {
  if (!Number.isInteger(first)||!Number.isInteger(total)||first<1||first>total||total>600||![1,2,3,4,6].includes(step))
    throw new RangeError('Confira o prazo e a carência.');
  if (typeof iso!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(iso))
    throw new RangeError('Informe uma data válida.');
  const anchor=new Date(iso+'T00:00:00Z');
  if (!Number.isFinite(anchor.getTime())||anchor.toISOString().slice(0,10)!==iso)
    throw new RangeError('Informe uma data válida.');
  const result={...previous}, day=anchor.getUTCDate();
  for (let n=first;n<=total;n++) {
    const end=new Date(anchor);
    end.setUTCMonth(anchor.getUTCMonth()+(n-first)*step+1,0);
    end.setUTCDate(Math.min(day,end.getUTCDate()));
    if (end.getUTCFullYear()>9999) throw new RangeError('Confira o ano de vencimento.');
    result[n]=end.toISOString().slice(0,10);
  }
  return result;
}
