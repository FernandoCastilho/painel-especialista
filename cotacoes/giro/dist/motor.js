/* global PainelGiro, fluxo, giroIOF, giroLayout, giroLedger, iofPJ */
// Simulação pelo bruto ou líquido, adequação ao caixa e busca inversa.
// O calendário, o IOF, os saldos, o custo e o CET finais vêm de fluxo.js.
(() => {
  'use strict';
  const error = msg => {throw new RangeError(msg)};
  const cents = x => Math.round(x*100);
  const money = x => cents(x)/100;
  const finite = x => Number.isFinite(x) && x>=0;
  const impossible = 'Não cabe nos limites desse prazo. Amplie o prazo, reduza o valor ou reveja os limites.';
  const manualConflict = 'O ajuste conflita com uma parcela editada. Revise o fluxo ou os limites.';
  const asMonth = row => row.iso.slice(0,7);
  const options = p => ({
    amountKind:'gross',rate:0,grace:0,fee:0,tariff:0,other:0,cap:0,base:'du',
    ...p,exceptions:p.exceptions||[],edits:p.edits||{},dates:p.dates||{},prefix:p.prefix||[]
  });
  function validate(p) {
    if(!finite(p.amount)||p.amount===0)error('Informe um valor positivo para a operação.');
    if(!finite(p.rate)||p.rate>20)error('Informe uma taxa de 0,00% a 20,00% ao mês.');
    if(p.painel===true){
      if(!Number.isInteger(p.term)||p.term<1||p.term>600)error('Informe um prazo de 1 a 600 meses.');
    }else{
      if(!Number.isInteger(p.months)||p.months<1||p.months>120)error('Informe de 1 a 120 parcelas inteiras.');
      if(!Number.isInteger(p.grace)||p.grace<0||p.grace>24)error('Use de 0 a 24 meses de carência.');
    }
    if(![p.fee,p.tariff,p.other].every(finite))error('Confira os custos informados.');
    if(!finite(p.cap)||p.exceptions.some(x=>!finite(x.value)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(x.date)))error('Confira o limite mensal e as exceções.');
  }
  function standard(p,a,edits=p.edits,template=false) {
    return fluxo(a,p.rate,p.months,p.grace,template?0:p.fee,template?0:p.tariff,template?0:p.other,
      p.date,p.cal,edits,p.base,p.dates,p.prefix,template);
  }
  function limitAt(p,row) {
    const ym=typeof row==='string'?row.slice(0,7):asMonth(row);
    const ex=p.exceptions.find(x=>!x.annual&&x.date===ym) ||
      p.exceptions.find(x=>x.annual&&x.date.slice(5)===ym.slice(5));
    return ex?ex.value:(p.cap||null);
  }
  function capacity(p,rows) {
    const limits=[],over=[],periods=[];
    let peak=0,maxExcess=0;
    for(const x of rows){
      const ym=asMonth(x), limit=limitAt(p,x);
      limits.push(limit);
      peak=Math.max(peak,x.payment);
      if(!periods.length||periods.at(-1).month!==ym)periods.push({month:ym,total:0,limit});
      const month=periods.at(-1);
      month.total=(cents(month.total)+cents(x.payment))/100;
      month.n=x.n;
    }
    for(const item of periods) {
      const excess=item.limit===null?0:(cents(item.total)-cents(item.limit))/100;
      if(excess>0.00001){over.push(item.n);maxExcess=Math.max(maxExcess,money(excess))}
    }
    const monthlyPeak=periods.reduce((best,x)=>x.total>best.total?x:best,{month:'',total:-1});
    return {limits,over,peak,maxExcess,periods,monthlyPeak};
  }
  // Os vencimentos ajustados podem cair no mesmo mês civil.
  function perMonth(rows,grace) {
    const counts=new Map();
    for(let i=grace;i<rows.length;i++){
      const key=asMonth(rows[i]);
      counts.set(key,(counts.get(key)||0)+1);
    }
    return counts;
  }
  function allowed(p,rows){
    return capacity(p,rows).over.length===0;
  }
  // Uma única sequência de datas por busca. Só os expoentes e os fatores
  // financeiros mudam entre os testes de taxa e as alternativas de prazo.
  function prepare(p,source) {
    const count=p.months+p.grace;
    const rows=source.slice(0,count).map(x=>{
      const exp=p.base==='du'?x.du/21:p.base==='dc'?x.dc/30:1;
      return {...x,rate:Math.expm1(Math.log1p(p.rate/100)*exp)};
    });
    const factors=Array(count+1).fill(0);
    for(let i=count-1;i>=p.grace;i--)factors[i]=(1+factors[i+1])/(1+rows[i].rate);
    for(let i=p.grace;i<p.prefix.length;i++)factors[i]=p.prefix[i];
    const charges=cents(p.fee+p.tariff+p.other);
    const curve=p.adapt?distribution(p,rows,factors):null;
    const strictDates=Object.keys(p.dates).length>0;
    const advanced=curve&&!Object.keys(p.edits).length&&!p.prefix.length
      ?anticipation(p,rows,factors):null;
    function price(a) {
      let edits=curve?curve(a):p.edits;
      let ledger=giroLedger(a,rows,factors,p.grace,edits,strictDates,
        p.base==='mensal'&&!Object.keys(edits).length&&!p.prefix.length), anticipated=false;
      if(advanced&&(ledger.invalid||capacity(p,rows).over.length)){
        const next=advanced(a);
        if(next){
          edits=next;
          ledger=giroLedger(a,rows,factors,p.grace,edits,strictDates,
            p.base==='mensal'&&!Object.keys(edits).length&&!p.prefix.length);
          anticipated=true;
        }
      }
      const net=(cents(a)-charges-cents(iofPJ(a,rows).total))/100;
      return {net,edits,invalid:ledger.invalid,gross:a,anticipated};
    }
    function target(){
      const wanted=cents(p.amount);
      let amount=wanted+(p.amountKind==='net'?charges:0);
      // O IOF depende das amortizações. Resolva o bruto em centavos,
      // sem calcular repetidamente calendário, feriados e CET.
      let lower=null,upper=null;
      for(let k=0;k<45;k++){
        const current=price(amount/100),delta=wanted-cents(current.net);
        const conflict=current.invalid || (curve&&capacity(p,rows).over.length
            ? Object.keys(p.edits).length?manualConflict:impossible
            : '');
        if(!conflict&&(p.amountKind!=='net'||delta===0)){
          if(current.net<=0)error('As despesas e o IOF consomem o valor liberado.');
          return current;
        }
        if(p.amountKind!=='net')error(conflict);
        // Com limites apertados, a transição entre parcelas uniformes e
        // antecipação muda o IOF. Evite saltar por cima do bruto viável.
        if(conflict && lower!==null&&amount>lower){
          upper=amount;
          if(upper-lower<=1)error(conflict);
        }else if(conflict){
          if(!delta)error(conflict);
          amount+=delta;
          continue;
        }else if(delta>0)lower=amount;
        else upper=amount;
        const estimate=amount+delta;
        if(lower!==null&&upper!==null&&(estimate<=lower||estimate>=upper)){
          if(upper-lower<=1){if(curve)error(impossible);break;}
          amount=Math.floor((lower+upper)/2);
        }else amount=estimate;
      }
      error('Não foi possível atingir o líquido exato com essas condições. Confira os valores.');
    }
    return {price,target,rows};
  }
  // Iguale as prestações livres em valor presente. Uma restrição ativa
  // fixa a prestação do mês e distribui a diferença por todo o prazo.
  function distribution(p,rows,factors){
    const slots=[],groups=new Map();
    let fixed=0,discount=1;
    const end=rows.length;
    for(let i=0;i<end;i++){
      const x=rows[i],e=p.edits[x.n];
      if(i<p.grace){discount/=1+x.rate;continue}
      const ym=asMonth(x);
      if(!groups.has(ym))groups.set(ym,{limit:limitAt(p,x),locked:0,free:0});
      const group=groups.get(ym);
      if(e&&e.interest!==undefined&&e.key!=='interest'){
        const principal=e.key==='payment'?e.value-e.interest:e.value;
        if(principal<0)error(manualConflict);
        group.locked+=principal+e.interest;
        fixed+=principal*discount;
      }else if(e?.key==='payment'){
        discount/=1+x.rate;
        fixed+=e.value*discount;group.locked+=e.value;
      }else if(e?.key==='principal'){
        fixed+=e.value*discount;
      }else if(i<end-1&&(e?.key==='interest'||i<p.prefix.length)){
        const multiplier=1+x.rate-1/factors[i];
        if(!(multiplier>0))error(manualConflict);
        discount/=multiplier;
      }else{
        if(e?.key==='interest')fixed-=e.value*discount;
        else discount/=1+x.rate;
        slots.push({n:x.n,discount,group});
        group.free++;
      }
    }
    for(const cell of slots){
      const group=cell.group;
      cell.limit=group.limit===null?Infinity:(group.limit-group.locked)/group.free;
      if(cell.limit<0)error(manualConflict);
    }
    const sorted=[...slots].sort((a,b)=>a.limit-b.limit);
    // Somar de trás para a frente evita cancelar descontos muito pequenos.
    let w=0;
    for(let k=sorted.length-1;k>=0;k--){w+=sorted[k].discount;sorted[k].weight=w}
    return a=>{
      let left=a-fixed,level=0;
      if(left<=0)error(manualConflict);
      for(const x of sorted){
        level=left/x.weight;
        if(level<=x.limit+1e-8)break;
        level=x.limit;
        left-=x.limit*x.discount;
      }
      // Sem restrições financeiras ativas, preserve as prestações e os
      // fatores calculados pela Price, inclusive em períodos irregulares.
      if(!Object.keys(p.edits).length&&!p.prefix.length&&level<=sorted[0].limit+1e-8&&left===a)return p.edits;
      const plan={...p.edits};
      for(const x of slots){
        if(x.n<end)plan[x.n]={key:'payment',value:Math.min(level,x.limit),automatic:true};
      }
      return plan;
    };
  }
  // A parcela de um mês restrito deve ao menos pagar seus juros. Determine
  // de trás para a frente o saldo máximo que ainda pode ser liquidado em cada
  // data. Se a distribuição nivelada falhar, amortize antes do mês restrito.
  // Não mova pagamentos manuais nem comprometa períodos já congelados.
  // Em uma mesma competência, as parcelas dividem o limite, mas seus juros
  // podem ser diferentes. O teto é mensal, não uma quota rígida por parcela.
  // Para um saldo final máximo M, a menor saída no mês liquida o excedente
  // já no primeiro vencimento e os juros remanescentes sobre o saldo menor.
  function anticipation(p,rows,factors) {
    const n=rows.length,months=[];
    for(let i=p.grace;i<n;i++){
      const ym=asMonth(rows[i]);
      if(months.at(-1)?.ym!==ym)months.push({ym,first:i,cap:limitAt(p,rows[i])??Infinity});
      months.at(-1).last=i;
    }
    function ceiling(balanced){
      let max=0;
      for(let j=months.length-1;j>=0;j--){
        const m=months[j];
        if(balanced)m.balancedAfter=max;
        else m.after=max;
        let rest=0;
        for(let i=m.first+1;i<=m.last;i++)rest+=rows[i].rate;
        const r=rows[m.first].rate,sum=r+rest;
        if(m.cap===Infinity)max=Infinity;
        else if(max===Infinity || (sum>0 && m.cap<=sum*max))
          max=sum?m.cap/sum:Infinity;
        else if(balanced&&m.last===n-1&&m.first<m.last){
          // Evite concentrar toda a quitação no primeiro vencimento do mês
          // quando é possível usar parcelas finais de valores semelhantes.
          const payment=m.cap/(m.last-m.first+1);
          max=0;
          for(let i=m.last;i>=m.first;i--)max=(max+payment)/(1+rows[i].rate);
        }else {
          const reserve=m.last===n-1&&m.first<m.last?0.01:0;
          max=Math.max(0,(m.cap+(1-rest)*max-rest*reserve)/(1+r));
        }
      }
      return max;
    }
    const max=ceiling(false),preferred=ceiling(true);
    return a=>{
      let balance=a;
      const edits={};
      for(let i=0;i<p.grace;i++)balance*=1+rows[i].rate;
      if(balance>max+1e-7)return null;
      const balanced=balance<=preferred+1e-7;
      for(const m of months){
        const after=balanced?m.balancedAfter:m.after;
        let remaining=m.cap;
        for(let i=m.first;i<=m.last&&i<n-1;i++){
          const interest=balance*rows[i].rate;
          const desired=Math.min(remaining/(m.last-i+1),balance/factors[i]);
          let next=balance-Math.max(0,desired-interest);
          if(i===m.last)next=Math.min(next,after);
          else {
            // Caso a divisão uniforme não cubra os juros das linhas
            // seguintes, procure a menor antecipação suficiente.
            let later=0;
            for(let k=i+2;k<=m.last;k++)later+=rows[k].rate;
            const required=x=>interest+balance-x+x*rows[i+1].rate+
              Math.max(0,x-after)+Math.min(x,after)*later;
            if(required(next)>remaining+1e-8){
              let fit=Math.min(balance,Math.max(0.01,after)),miss=next;
              if(required(fit)>remaining+1e-7)return null;
              for(let j=0;j<56;j++){
                const mid=(fit+miss)/2;
                if(required(mid)<=remaining)fit=mid;else miss=mid;
              }
              next=fit;
            }
          }
          const due=interest+(balance-next);
          if(due>remaining+1e-7||next<=0||next>balance+1e-7)return null;
          edits[i+1]={key:'payment',value:due,automatic:true};
          remaining-=due;
          balance=next;
        }
      }
      return edits;
    };
  }
  function finish(p,amount,s){
    s.gross=amount;
    s.capacity=capacity(p,s.rows);
    if(p.adapt&&s.capacity.over.length)error(Object.keys(p.edits).length?manualConflict:impossible);
    if(p.adapt){
      // Permite manter intactos os meses anteriores a uma data editada.
      let before=amount;
      for(const x of s.rows){
        if(x.n>p.grace&&x.payment>0&&!p.edits[x.n])s.factors[x.n-1]=before/x.payment;
        before=x.balance;
      }
      const last=Math.max(0,...Object.keys(p.edits).map(Number));
      s.nextPayment=last?s.rows[last]?.payment??null:null;
    }
    return s;
  }
  // Regra comercial de caixa, adicional à apuração financeira do Painel.
  // Propõe somente valores de parcela flexíveis. Os juros, o IOF e o CET
  // voltam a ser apurados pelo motor de Giro, inclusive no líquido-alvo.
  // As linhas travadas (carência, edições) vêm do fluxo reapurado: o IOF muda
  // os juros delas, e poucos centavos bastam para estourar o mês dividido.
  function panelPlan(p,s,opening,settled){
    const rows=s.rows;
    const fixed=Math.max(p.grace,...Object.keys(p.edits).map(Number));
    const failure=fixed>p.grace?manualConflict:impossible;
    if(fixed>=rows.length||p.system==='bullet')error(failure);
    const groups=[],used=new Map();
    for(const row of rows){
      const key=asMonth(row);
      if(row.n<=fixed){
        const paid=(used.get(key)||0)+cents(settled[row.n-1].payment);
        used.set(key,paid);
        const limit=limitAt(p,row);
        if(limit!==null&&paid>cents(limit))error(failure);
        continue;
      }
      if(groups.at(-1)?.key!==key){
        const cap=limitAt(p,row);
        groups.push({key,rows:[],cap:cap===null?Infinity:cents(cap)-(used.get(key)||0)});
      }
      groups.at(-1).rows.push(row);
    }
    const interest=(amount,row)=>Math.round(amount*row.rate*(1+Number.EPSILON));
    // Dado o maior saldo que o próximo mês aceita, obtenha o maior
    // saldo de entrada viável. Dois vencimentos num mês dividem o teto.
    let ceiling=Infinity;
    for(let i=groups.length-1;i>=0;i--){
      const group=groups[i],rr=group.rows;
      const after=i===groups.length-1?0:ceiling;
      group.after=after;
      if(!Number.isFinite(group.cap)){ceiling=Infinity;continue}
      const needed=(balance,ending)=>{
        let out=balance-ending+interest(balance,rr[0]);
        for(let k=1;k<rr.length;k++)out+=interest(ending,rr[k]);
        return out;
      };
      group.needed=needed;
      if(after===Infinity&&rr.every(r=>!r.rate)){ceiling=Infinity;continue}
      let lo=0,hi=Math.max(opening,1);
      while(lo<hi){
        const mid=Math.ceil((lo+hi)/2);
        if(needed(mid,Math.min(mid,after))<=group.cap)lo=mid;
        else hi=mid-1;
      }
      ceiling=lo;
    }
    // O IOF do fluxo antecipado é menor que o do fluxo de origem. O saldo
    // acima do teto só reprova a operação depois de reapurado com o plano.
    opening=Math.min(opening,ceiling);
    let balance=opening,anticipated=false;
    const edits={...p.edits};
    for(const group of groups){
      const rr=group.rows;
      const reference=cents(rr.at(-1).balance);
      let end=Math.min(reference,balance,group.after);
      if(end<reference)anticipated=true;
      if(group.needed&&group.needed(balance,end)>group.cap){
        let hi=Math.min(balance,group.after);
        if(group.needed(balance,hi)>group.cap)error(failure);
        while(end<hi){
          const mid=Math.floor((end+hi)/2);
          if(group.needed(balance,mid)<=group.cap)hi=mid;
          else end=mid+1;
        }
      }
      // Repartir o caixa sem ultrapassar o teto conjunto nem quitar
      // antes da última linha se o calendário concentrou duas parcelas.
      let available=group.cap;
      for(let j=0;j<rr.length;j++){
        const row=rr[j],due=interest(balance,row);
        let next=end;
        if(j<rr.length-1){
          const floor=Math.max(1,end);
          next=Math.max(floor,Math.min(balance,cents(row.balance)));
          const minimum=x=>{
            let value=balance-end+due+interest(x,rr[j+1]);
            for(let k=j+2;k<rr.length;k++)value+=interest(end,rr[k]);
            return value;
          };
          if(minimum(floor)>available)error(failure);
          let low=floor;
          while(low<next){
            const mid=Math.ceil((low+next)/2);
            if(minimum(mid)<=available)low=mid;
            else next=mid-1;
          }
        }
        const pay=balance-next+due;
        if(pay<due||pay>available||(!next&&row!==rows.at(-1)))error(failure);
        if(row!==rows.at(-1))edits[row.n]={key:'principal',value:(balance-next)/100,automatic:true};
        balance=next;
        available-=pay;
      }
    }
    return {edits,anticipated,opening};
  }
  function panelSolve(p,seed){
    const raw={...p,adapt:false};
    seed??=PainelGiro.solve(raw);
    if(!p.adapt||!seed.capacity.over.length)return seed;
    const locked=Math.max(p.grace,...Object.keys(p.edits).map(Number));
    if(locked>=seed.rows.length)error(manualConflict);
    const principal=s=>locked?cents(s.rows[locked-1].balance):cents(s.financedBalance)+cents(s.capitalizedGrace);
    // O plano muda o IOF, e o IOF muda o saldo que o plano amortiza.
    // Repita até os dois coincidirem.
    let source=seed,previous;
    for(let i=0;i<10;i++){
      const {edits,anticipated,opening}=panelPlan(p,seed,principal(source),source.rows);
      if(opening===previous)break;
      const priced=PainelGiro.solve({...raw,edits,seedGross:source.gross,seedBalance:source.financedBalance});
      if(!priced.capacity.over.length&&!priced.earlyEnd){
        priced.anticipated=anticipated;
        return priced;
      }
      previous=opening;source=priced;
    }
    error(Object.keys(p.edits).length?manualConflict:impossible);
  }
  // Conceber o cronograma mais longo uma só vez. Cada prefixo reutiliza
  // exatamente as datas do Painel, inclusive adiamentos de fim de mês.
  // A soma dos tetos trazidos a valor presente é apenas um filtro rápido.
  // Toda proposta aprovada passa pela apuração completa em centavos.
  function termFilter(p,first,step){
    const last=first+Math.floor((600-first)/step)*step;
    const horizon=PainelGiro.projection(giroLayout(p,last));
    const {dates,graceDates,nextUseful}=horizon;
    const from=Date.parse(p.date);
    const days=iso=>(Date.parse(iso)-from)/86400000;
    if(p.system==='bullet'){
      const shift=(iso,k)=>{
        const day=new Date(iso);
        const target=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+k,1));
        const end=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0));
        target.setUTCDate(Math.min(day.getUTCDate(),end.getUTCDate()));
        return target.toISOString().slice(0,10);
      };
      return term=>{
        const raw=p.firstDue||shift(p.date,term),due=nextUseful(raw);
        const start=p.period&&term>p.period?nextUseful(shift(raw,-p.period)):p.date;
        return p.amount*(1+p.rate/100)**((days(due)-days(start))/30)<=limitAt(p,due.slice(0,7))+.01;
      };
    }
    let prior=0;
    for(const due of graceDates){
      const lower=p.amount*Math.expm1(Math.log1p(p.rate/100)*(due.days-prior)/30);
      if(lower>limitAt(p,due.date.slice(0,7))+.01)return ()=>false;
      prior=due.days;
    }
    const log=Math.log1p(p.rate/100);
    const {needed,stuck}=leastBalance(p,horizon,prior);
    const opening=Math.max(0,needed*Math.exp(log*horizon.graceDays/30)-.01);
    let pv=0,month=graceDates.at(-1)?.date.slice(0,7)||'';
    // Dois juros da carência no mesmo mês também liberam a redistribuição.
    let coincidence=graceDates.some((d,i)=>i&&d.date.slice(0,7)===graceDates[i-1].date.slice(0,7));
    const growth=[];
    return term=>{
      const index=(term-first)/step,due=dates[index],key=due.date.slice(0,7);
      if(index>=stuck)return false;
      if(key!==month||!index)pv+=limitAt(p,key)/Math.pow(1+p.rate/100,(due.days-prior)/30);
      if(key===month)coincidence=true;
      month=key;
      // Sem redistribuição, a amortização SAC mais os juros do saldo
      // remanescente formam um piso para cada cobrança.
      if(p.system==='sac'&&!p.exceptions.length&&!coincidence){
        const days=due.days-(index?dates[index-1].days:prior+horizon.graceDays);
        growth.push(Math.expm1(log*days/30));
        const count=index+1;
        for(let k=0;k<count;k++){
          const min=opening/count+Math.max(0,opening*(count-k)/count-.01)*growth[k];
          if(min>p.cap+.02)return false;
        }
      }
      return pv+.02*(index+1)>=needed;
    };
  }
  // Piso do saldo a pagar e primeiro vencimento que trava o fluxo. No IOF
  // financiado e no valor líquido, o saldo também paga o imposto: quitar o
  // máximo em cada mês dá o menor IOF possível. O fluxo trava quando os juros
  // do mês, sozinhos, passam do limite. Sem esses dois cortes, centenas de
  // prazos inviáveis iriam à apuração completa.
  function leastBalance(p,{dates,graceDays},prior){
    const log=Math.log1p(p.rate/100)/30;
    const taxed=p.amountKind==='net'||!!p.financed?.iof;
    let needed=p.amount,stuck=Infinity;
    for(let round=0;round<(taxed?6:1);round++){
      const opening=needed*Math.exp(log*graceDays);
      let balance=opening,day=prior+graceDays,repaid=0,weighted=0,month='',start=0,interest=0;
      stuck=Infinity;
      for(const [index,due] of dates.entries()){
        const growth=Math.expm1(log*(due.days-day)),key=due.date.slice(0,7),limit=limitAt(p,key);
        day=due.days;
        if(key!==month){start=balance;interest=0}
        interest+=start*growth;
        if(interest>limit+.05){stuck=index;break}
        balance*=1+growth;
        if(key!==month)balance=Math.max(0,balance-limit);
        month=key;
        const paid=Math.max(repaid,needed*(1-balance/opening));
        weighted+=(paid-repaid)*Math.min(365,day);repaid=paid;
        if(!balance)break;
      }
      weighted+=(needed-repaid)*365;
      if(taxed)needed=p.amount+giroIOF(cents(needed),BigInt(Math.floor(weighted*100))).total-.02;
    }
    return {needed,stuck};
  }
  // Ofertas com teto são negociadas em passos de 0,01% a.m. A busca já
  // simula a taxa exibida para nunca arredondar a parcela acima do teto.
  // A taxa implícita de uma prestação contratada conserva a precisão integral.
  function rateUnderCap(offer){
    let best=offer(0);
    if(!best)error('Mesmo com juros zero, a parcela não cabe. Amplie o prazo ou reduza o valor.');
    let lo=0,hi=20*100+1;
    while(lo+1<hi){
      const mid=Math.floor((lo+hi)/2),ans=offer(mid/100);
      if(ans){lo=mid;best=ans}else hi=mid;
    }
    return best;
  }
  function reversePanel(p,mode){
    // Limites de caixa são verificados sobre o débito mensal inteiro,
    // incluindo os juros pagos na carência e os vencimentos coincidentes.
    const candidate=q=>{
      const standard=panelSolve({...q,adapt:false});
      let s=standard;
      if(s.capacity.over.length&&(q.exceptions.length||s.capacity.periods.length<s.rows.length)){
        s=panelSolve({...q,adapt:true},standard);
      }
      return s.capacity.over.length?null:{term:q.term,months:q.months,amount:q.amount,rate:q.rate,adapt:s!==standard,s};
    };
    const attempt=q=>{
      try{return candidate(q)}
      catch(e){if(e instanceof RangeError)return null;throw e}
    };
    if(mode==='term'){
      const bullet=p.system==='bullet', first=bullet?1:p.graceMonths+p.period,step=bullet?1:p.period;
      let possible=()=>true;
      try{possible=termFilter(p,first,step)}catch(e){if(!(e instanceof RangeError))throw e}
      for(let term=first;term<=600;term+=step){
        if(!possible(term))continue;
        const offer=attempt(giroLayout(p,term));
        if(offer)return offer;
      }
      error('Nenhum prazo até 600 meses atende ao limite. Reveja a taxa ou o valor.');
    }
    if(mode==='rate')return rateUnderCap(rate=>attempt({...p,rate}));
    let lo=0,hi=1e11+1,best=null;
    while(lo+1<hi){
      const mid=Math.floor((lo+hi)/2);
      let ans;
      try{ans=candidate({...p,amount:mid/100})}
      catch(e){
        if(!(e instanceof RangeError))throw e;
        // Valores muito baixos podem não cobrir as retenções iniciais.
        if(/CET|consomem|menores que o valor|líquido positivo/.test(e.message)){lo=mid;continue}
      }
      if(ans){lo=mid;best=ans}else hi=mid;
    }
    if(!best)error('Nenhum valor atende ao limite e às despesas informadas.');
    return best;
  }
  function solve(raw){
    const p=options(raw);
    validate(p);
    if(p.painel===true)return panelSolve(p);
    // Um teto uniforme não altera uma série Price normal. Apenas conferi-lo
    // evita inventar edições manuais onde nenhuma adequação é necessária.
    const gross=p.amountKind!=='net',amount=money(p.amount);
    if(gross&&!p.adapt)return finish(p,amount,standard(p,amount));
    const seed=standard(p,100000,{},true);
    const plain=!p.adapt||(!p.exceptions.length&&!Object.keys(p.edits).length&&!Object.keys(p.dates).length&&
      perMonth(seed.rows,p.grace).size===p.months);
    const model=prepare(plain?{...p,adapt:false}:p,seed.rows);
    const result=model.target();
    const s=standard(p,result.gross,result.edits);
    s.anticipated=result.anticipated;
    if(!gross&&cents(s.net)!==cents(amount))error('Confira o líquido e as despesas desta operação.');
    return finish(p,result.gross,s);
  }
  // Taxa de uma série de prestações iguais, pelo valor bruto do contrato.
  // O teto mensal de reverse() é outro problema: pode haver duas parcelas
  // na mesma competência e cada uma deve manter o valor informado.
  function rateFromPayment(raw,payment){
    const p=options({...raw,rate:0});
    validate(p);
    if(p.amountKind!=='gross')error('Use o valor bruto do contrato para calcular a taxa.');
    if(p.adapt||p.cap||p.exceptions.length||p.prefix.length||Object.keys(p.edits).length)
      error('Retire os limites e os ajustes de valores para calcular a taxa com parcelas fixas.');
    if(!finite(payment)||payment===0||money(payment)!==payment)
      error('Informe uma parcela positiva com até duas casas decimais.');
    if(money(p.amount)!==p.amount)error('Informe o valor do contrato com até duas casas decimais.');
    if(p.painel===true)return PainelGiro.rateFromPayment(p,payment);
    const amount=cents(p.amount),due=cents(payment),total=due*p.months;
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(total))error('Valores fora do intervalo de cálculo.');
    if(total<amount)error('A soma das parcelas é menor que o valor do contrato. A taxa seria negativa.');
    let rate=0;
    if(total>amount){
      // Os prazos contam desde a liberação, incluindo toda a carência.
      const rows=standard(p,p.amount,{},true).rows;
      let elapsed=0;
      const times=rows.map(x=>{
        elapsed+=p.base==='du'?x.du:p.base==='dc'?x.dc:1;
        return elapsed/(p.base==='du'?21:p.base==='dc'?30:1);
      }).slice(p.grace);
      // VP decrescente. Para juros pequenos, some os descontos com expm1
      // para preservar até um centavo de diferença em contratos grandes.
      const small=total<=2*amount,target=small?(total-amount)/due:amount/due;
      function residual(r){
        const log=Math.log1p(r/100);
        let sum=0;
        if(small){
          for(const t of times)sum+=Math.expm1(-t*log);
          return target+sum;
        }
        for(let i=times.length-1;i>=0;i--)sum+=Math.exp(-times[i]*log);
        return sum-target;
      }
      let lo=0,hi=20;
      const end=residual(hi),tol=16*Number.EPSILON*target;
      if(end>tol)error('A parcela informada exige uma taxa acima de 20,00% ao mês.');
      if(Math.abs(end)<=tol)rate=hi;
      else {
        for(let j=0;j<100;j++){
          const mid=(lo+hi)/2;
          if(mid===lo||mid===hi)break;
          const delta=residual(mid);
          if(delta===0){lo=hi=mid;break}
          if(delta>0)lo=mid;else hi=mid;
        }
        rate=(lo+hi)/2;
        if(times.length===1&&times[0]===1)rate=(due-amount)*100/amount;
      }
    }
    const match=s=>!s.interestFloor&&s.rows.slice(p.grace).every(x=>cents(x.payment)===due);
    const s=solve({...p,rate});
    if(match(s))return {rate,s};
    if(s.interestFloor)
      error('Não é possível manter a parcela fixa sem aumentar o saldo. Revise a parcela, o prazo ou os vencimentos.');
    // Em totais muito grandes, a soma acumulada da Price pode perder um
    // centavo. Tente apenas os números vizinhos à raiz em precisão dupla.
    for(let i=1;i<=8;i++)for(const sign of [-1,1]){
      const next=rate+sign*i*Number.EPSILON*rate;
      if(next<=0||next>20||next===rate)continue;
      const retry=solve({...p,rate:next});
      if(match(retry))return {rate:next,s:retry};
    }
    error('Não foi possível manter todas as parcelas iguais até os centavos. Confira o valor e o prazo.');
  }
  function reverse(raw,mode){
    if(!['rate','amount','term'].includes(mode))error('Escolha calcular prazo, taxa ou valor.');
    const p=options({...raw,edits:{},dates:{},prefix:[]});
    if(!finite(p.cap)||p.cap===0)error('Informe a parcela máxima.');
    if(p.painel===true){validate(p);return reversePanel(p,mode)}
    if(mode==='amount')p.amount=1;
    if(mode==='rate')p.rate=0;
    if(mode==='term')p.months=120;
    validate(p);
    const source=standard(p,100000,{},true).rows;
    // A coincidência de pagamentos pode surgir só em prazos maiores.
    // A política de distribuição considera sempre o calendário candidato.
    const candidate=q=>({...q,adapt:!!q.exceptions.length||
      perMonth(source.slice(0,q.months+q.grace),q.grace).size!==q.months});
    const result=q=>{
      const resolved=candidate(q),s=solve(resolved);
      if(s.capacity.over.length)error(impossible);
      return {amount:q.amount,rate:q.rate,months:q.months,adapt:resolved.adapt,s};
    };
    function fits(q){
      try{
        const spec=candidate(q),model=prepare(spec,source);
        model.target();
        return allowed(spec,model.rows);
      }catch(e){if(e instanceof RangeError)return false;throw e}
    }
    if(mode==='term'){
      // Com sazonalidade, compare em ordem. A viabilidade pode não ser
      // monotônica quando a última prestação muda de mês.
      for(let n=1;n<=120;n++){
        if(!p.exceptions.length&&n*p.cap+1e-8<p.amount)continue;
        const q={...p,months:n};
        if(fits(q))return result(q);
      }
      error('Não foi encontrado prazo até 120 parcelas com esse limite. Revise a taxa ou o valor.');
    }
    if(mode==='rate')return result(rateUnderCap(rate=>{
      const q={...p,rate};
      return fits(q)?q:null;
    }));
    // O valor máximo bruto é o valor presente de todos os pagamentos
    // admitidos. O teste final desconta custos, IOF e restrições sazonais.
    p.adapt=candidate(p).adapt;
    const model=prepare(p,source);
    let pv=0,d=1;
    let lastMonth='';
    for(const row of source){
      d/=1+row.rate;
      // Cota superior para a busca. O teste de viabilidade abaixo
      // distribui o limite entre todos os vencimentos da competência.
      if(row.n>p.grace&&lastMonth!==asMonth(row)){
        pv+=d*limitAt(p,row);
        lastMonth=asMonth(row);
      }
    }
    // Teste também o centavo seguinte ao piso teórico. O último
    // pagamento conciliado pode continuar exatamente no teto em centavos.
    // Na prestação mensal arredondada, o limite pode comportar até
    // meio centavo adicional por parcela antes do arredondamento.
    const slack=p.base==='mensal'&&p.rate>0&&!p.adapt?Math.ceil(p.months/2)+1:1;
    let max=Math.min(1e11,Math.floor(pv*100+1e-7)+slack);
    if(max>0){
      const can=g=>{
        try{
          const v=model.price(g/100);
          return !v.invalid&&allowed(p,model.rows);
        }catch(e){if(e instanceof RangeError)return false;throw e}
      };
      if(!can(max)){
        let lo=0,hi=max;
        if(max>1&&can(max-1))lo=max-1;
        while(lo+1<hi){
          const mid=Math.floor((lo+hi)/2);
          if(can(mid))lo=mid;else hi=mid;
        }
        max=lo;
      }
    }
    if(max<=0)error('Não há valor disponível para esse limite de parcela.');
    let value=max/100;
    if(p.amountKind==='net'){
      value=model.price(value).net;
    }
    if(value<=0)error('A parcela não cobre os custos. Aumente o limite ou o prazo.');
    return result({...p,amount:value});
  }
  globalThis.GiroMath={solve,reverse,rateFromPayment,limitAt:(p,ym)=>limitAt(options(p),ym),capacity:(p,rows)=>capacity(options(p),rows)};
})();
