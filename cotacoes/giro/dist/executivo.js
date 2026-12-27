/* global GiroMath, calendarFor, giroAnnual, giroPct, giroPctCents */
/* exported giroMeses, giroPeak, giroSpecialKeys, giroTempoMedio, renderExecutive */
// Meses civis completos e dias restantes até o vencimento efetivo.
function giroDuration(start,end){
  const a=new Date(start), b=new Date(end);
  if(!(a<=b))return '—';
  let months=(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth();
  const anniversary=n=>{
    const y=a.getUTCFullYear(), m=a.getUTCMonth()+n;
    return Date.UTC(y,m,Math.min(a.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()));
  };
  if(anniversary(months)>+b)months--;
  const days=Math.round((+b-anniversary(months))/86400000);
  return [months?months+(months===1?' mês':' meses'):'',days||!months?days+(days===1?' dia':' dias'):''].filter(Boolean).join(' e ');
}

function giroPeriods(rows){
  const groups=new Map();
  for(const row of rows){
    const month=row.iso?.slice(0,7)||row.date.split('/').reverse().join('-').slice(0,7);
    const entry=groups.get(month)||{month,total:0,count:0};
    const cents=Math.round(row.payment*100);
    entry.total=(Math.round(entry.total*100)+cents)/100;
    if(cents>0)entry.count++;
    groups.set(month,entry);
  }
  return [...groups.values()];
}
function giroPeak(rows){
  return giroPeriods(rows).reduce((a,b)=>a.total>=b.total?a:b);
}
function giroMonth(key){
  const m=key.length===2?key:key.slice(5,7);
  return ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][+m-1]+(key.length>2?' de '+key.slice(0,4):'');
}
function giroCalendarNote(items){
  let unmapped=false,gaps=false,projection=false,manual=false;
  for(const v of items){
    if(!v.city||typeof calendarFor!=='function')continue;
    const cal=calendarFor(v.city,[],[],!!v.painel);
    if(v.calendarRecord?.projected)projection=true;
    if(v.excludedDays?.length||v.extraDays?.length)manual=true;
    if(cal.hasLocal===false)unmapped=true;
    if(cal.hasLocalFor&&v.date&&v.s?.rows?.length){
      const last=+v.s.rows.at(-1).iso?.slice(0,4),start=+v.date.slice(0,4);
      for(let y=start;y<=Math.min(start+51,last);y++)if(!cal.hasLocalFor(y)){gaps=true;break}
    }
  }
  const notice=unmapped?'Calendário parcial. Há cidade sem feriados locais cadastrados. ':gaps?'Calendário municipal parcial. Há anos sem cobertura local. ':'Calendário municipal parcial. ';
  return notice+(manual?'Há ajustes manuais. ':'')+(projection?'Confira projeções e feriados.':'Confirme feriados e datas futuras.');
}
function giroLimit(v,key){
  if(key.length!==2 && typeof globalThis.GiroMath?.limitAt==='function')return GiroMath.limitAt({cap:+v.cap||0,exceptions:v.exceptions||[]},key);
  // Uma regra anual é o padrão do mês. A linha datada contabiliza a exceção daquele ano.
  const specific=v.exceptions?.find(e=>!e.annual&&e.date===key);
  const annual=v.exceptions?.find(e=>e.annual&&e.date.slice(5,7)===key.slice(-2));
  return specific?.value??annual?.value??(+v.cap||null);
}
function giroSpecialKeys(items){
  return [...new Set(items.flatMap(v=>(v.exceptions||[]).map(e=>e.annual?e.date.slice(5,7):e.date)))].sort();
}
function giroAmountAt(periods,key,item){
  const found=periods.filter(p=>key.length===2?p.month.endsWith('-'+key)&&!item?.exceptions?.some(e=>!e.annual&&e.date===p.month):p.month===key);
  return found.length?Math.max(...found.map(p=>p.total)):null;
}
// As linhas de juros do Painel representam saídas de caixa. Na versão anterior,
// a carência capitalizada também gerava linhas, mas sem pagamento.
function giroReport(v){
  const s=v.s,rows=s.rows,panel=!!v.painel,grace=+v.grace||0;
  const paid=panel?rows:rows.slice(grace);
  const graceMonths=panel?(+v.graceMonths||0):grace;
  const months=n=>n+(n===1?' mês':' meses');
  const system=({price:'Price',sac:'SAC',bullet:'Bullet'})[v.system]||'Price';
  const bullet=system==='Bullet',period=panel?(v.period??1):1;
  const frequency=({0:'Única',1:'Mensal',2:'Bimestral',3:'Trimestral',4:'Quadrimestral',6:'Semestral'})[period]||months(period);
  // A edição pode antecipar principal na carência ou transferir juros
  // fora dela. Conte cada pagamento pelo principal efetivamente pago.
  const amort=panel?rows.filter(r=>r.principal>0):paid;
  const prior=panel?rows.slice(0,Math.max(0,rows.indexOf(amort[0]))):[];
  const interestCount=panel?rows.length-amort.length:0;
  const firstAmort=amort[0]||paid.at(-1);
  const priorPaid=prior.reduce((sum,r)=>sum+Math.round(r.payment*100),0)/100;
  const graceDesc=graceMonths?months(graceMonths)+(panel?(v.payGrace?' · juros pagos':' · capitalizada'):''):'Sem carência';
  const sum=keys=>keys.reduce((a,k)=>a+Math.round(fees[k]*100),0)/100;
  const fees={};
  for(const k of ['fee','tariff','insurance','registry','other'])fees[k]=s.fees?.[k]??s[k]??(+v[k]||0);
  const costs=s.costs??sum(Object.keys(fees));
  const financed=s.financedFees||0;
  const withheld=s.charges??(Math.round(100*(s.gross-s.net))/100);
  const opening=s.financedBalance??s.gross;
  const funded=financed>0||(s.financeIof&&s.tax.total>0);
  const timing=k=>(k==='iof'?s.financeIof:v.financed?.[k])?'Financiado':'À vista';
  const planned=panel&&v.term&&!s.earlyEnd?months(+v.term):'';
  const hasCarry=rows.some(r=>r.jurosCarregados||r.jurosAnterioresPagos);
  return {panel,paid,amort,interestCount,prior,priorPaid,graceMonths,graceDesc,system,bullet,period,
    frequency,firstAmort,fees,costs,financed,withheld,opening,funded,timing,planned,hasCarry};
}
// Um nome por valor, em toda tela e em todo material para o cliente.
// No modo Líquido o bruto é calculado, e não o que o cliente pediu.
const giroGrossName=(...items)=>items.some(v=>(v.amountKind||v.state?.plan?.kind)==='net')?'Valor bruto':'Valor solicitado';
const giroTotalPaid=s=>(Math.round(s.total*100)+Math.round((s.charges??s.gross-s.net)*100))/100;
// Quando o dinheiro volta, em meses de 365/12 dias, pelas datas reais.
// O prazo médio pesa só o principal devolvido em cada vencimento. O duration
// (de Macaulay) pesa a parcela inteira, a valor presente pela taxa da operação,
// com o mesmo desconto que o motor usa para calcular os juros.
function giroTempoMedio(v){
  const inicio=Date.parse(v.date),i=v.rate/100;
  let principal=0,devolvido=0,presente=0,recebido=0,fator=1;
  for(const r of v.s.rows){
    const dias=r.days??(Date.parse(r.iso)-inicio)/86400000,meses=dias*12/365;
    fator=v.painel?Math.exp(-Math.log1p(i)*dias/30):fator/(1+r.rate);
    const volta=Math.max(0,r.principal),hoje=r.payment*fator;
    principal+=volta;devolvido+=volta*meses;presente+=hoje;recebido+=hoje*meses;
  }
  return {medio:devolvido/principal,duration:recebido/presente};
}
const giroMeses=n=>Number.isFinite(n)?n.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+' meses':'—';
const giroFeeLabels={fee:'Fee',tariff:'Tarifa de contratação',registry:'Registro e avaliação',insurance:'Seguro prestamista',other:'Outros custos'};
// Uma única descrição das alterações serve à tela, à síntese e ao documento.
function giroFacts(v){
  const s=v.s,report=giroReport(v),grace=report.panel?0:+v.grace||0,rows=report.paid,last=rows.at(-1);
  const periods=giroPeriods(rows);
  const monthly=periods.reduce((a,b)=>a.total>=b.total?a:b);
  const highest=rows.reduce((a,b)=>Math.round(a.payment*100)>=Math.round(b.payment*100)?a:b);
  const different=Math.round(highest.payment*100)-Math.min(...rows.map(r=>Math.round(r.payment*100)));
  const edits=v.manual||s.manual||v.edits||{};
  const dates=v.dates||s.dates||{};
  const groups={interest:[],payment:[],principal:[],date:[]};
  for(const [n,e] of Object.entries(edits)){
    if(+n<=grace||+n>s.rows.length||e.automatic||(!v.manual&&!s.manual&&v.prefix?.length>=+n))continue;
    if(e.key==='interest'||e.interest!=null)groups.interest.push(+n-grace);
    if(e.key==='principal'||e.key==='payment')groups[e.key].push(+n-grace);
  }
  for(const n of Object.keys(dates))if(+n>grace&&+n<=s.rows.length)groups.date.push(+n-grace);
  const labels={interest:'Juros',payment:'Valor',principal:'Principal',date:'Vencimento'};
  const flags=[];
  const full=[];
  if(v.firstDue){
    const due='Primeira amortização prevista para '+v.firstDue.split('-').reverse().join('/');
    flags.push(due);full.push(due);
  }
  for(const [k,ids] of Object.entries(groups)){
    if(!ids.length)continue;
    const ranges=[];
    for(const n of ids){
      if(ranges.at(-1)?.[1]===n-1)ranges.at(-1)[1]=n;
      else ranges.push([n,n]);
    }
    const parts=ranges.map(([a,b])=>a===b?a+'ª':a+'ª a '+b+'ª');
    const describe=refs=>labels[k]+(ids.length===1?' da '+refs+' parcela':' · '+refs);
    flags.push(describe(parts.length<=2?parts.join(' e '):parts[0]+' e outras'));
    full.push(describe(parts.join(', ')));
  }
  if((v.edited||Object.keys(dates).length)&&!flags.length){flags.push('Fluxo editado');full.push('Fluxo editado')}
  if(report.hasCarry){flags.push('Juros transferidos');full.push('Parte dos juros foi transferida para o pagamento seguinte')}
  if(s.earlyEnd){flags.push('Quitação antecipada');full.push('O fluxo termina antes do prazo previsto')}
  const manual=flags.length>0;
  if(s.anticipated){flags.push('Amortização antecipada');full.push('Amortização antecipada para respeitar os limites')}
  if(s.interestFloor){flags.push('Cobertura de juros');full.push('Parcela ajustada para cobrir os juros do período')}
  const actual=giroDuration(v.date,last.iso||last.date.split('/').reverse().join('-'));
  const tolerance=report.panel&&report.system==='Price'&&!manual?2:1;
  return {report,duration:report.planned||actual,actual,periods,monthly,highest,
    variable:different>tolerance,rounding:different>0&&different<=tolerance,combined:periods.some(p=>p.count>1),manual,flags,full};
}

// Quando uma coluna tem o menor CET e outra o menor total pago, os dois números
// parecem se contradizer. O motivo só é dito quando os dados do caso o provam.
function giroPorQueCet(list,porPrazo){
  const cents=n=>Math.round(100*n),cet=x=>giroPctCents(x.s.cet),total=x=>cents(giroTotalPaid(x.s));
  const menor=ler=>list.reduce((m,x)=>ler(x)<ler(m)?x:m);
  const caro=menor(cet),leve=menor(total);
  if(!(cet(caro)<cet(leve)&&total(caro)>total(leve)))return null;
  const em=x=>porPrazo?'Em '+x.name:/^Cenário /i.test(x.name)?'No '+x.name:'Em “'+x.name+'”';
  const pergunta='Por que o CET é menor se o total pago é maior?';
  const [longo,curto]=[caro,leve].map(x=>giroTempoMedio(x.v).medio);
  // O motivo é o tempo só com crédito do mesmo tamanho e taxa igual ou menor.
  const juros=x=>cents(x.s.interest),taxa=x=>+x.v.rate;
  const mesmoValor=Math.abs(caro.gross-leve.gross)<=leve.gross*.01;
  if(!mesmoValor||taxa(caro)>taxa(leve)||juros(caro)<=juros(leve)||Math.round(longo*10)<=Math.round(curto*10))
    return [pergunta,'O total pago mostra quantos reais saem do caixa. O CET mostra quanto custa, por ano, o dinheiro que ainda está com o cliente.'];
  let texto=em(caro)+', o cliente fica mais tempo com o dinheiro: em média '+giroMeses(longo)+', contra '+giroMeses(curto)+'. Por isso paga mais juros em reais.';
  // Encargos cobrados uma vez pesam menos por mês quando o prazo médio cresce.
  const iof=x=>cents(x.s.tax.total),extras=x=>x.cost-juros(x)-iof(x);
  if(taxa(caro)<taxa(leve))texto+=' A taxa de juros também é menor.';
  else if(extras(caro)<extras(leve))texto+=' Os custos também são menores.';
  else if(iof(caro)>0&&(iof(caro)+extras(caro))/longo<(iof(leve)+extras(leve))/curto)
    texto+=extras(caro)?' Já o IOF e os custos, cobrados uma vez, se dividem por mais tempo e pesam menos no CET.':' Já o IOF, cobrado uma vez, se divide por mais tempo e pesa menos no CET.';
  return [pergunta,texto];
}
function renderExecutive(container,...items){
  const el=(tag,txt,cls)=>{
    const e=document.createElement(tag);
    if(txt!=null)e.textContent=String(txt);
    if(cls)e.className=cls;
    return e;
  };
  const formatter=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const num=n=>formatter.format(n);
  const cents=n=>Math.round(100*n);
  const brl=n=>'R$\u00a0'+num(Math.abs(n)/100);
  const pct=n=>giroPct(n,true);
  const rateFmt=n=>giroPct(n);
  const basis=v=>v.baseCode||v.state?.inputs?.[10]||v.base;
  const basisLabel=v=>({du:'Dias úteis',dc:'Dias corridos',mensal:'Mensal fixa'})[basis(v)]||v.base||'—';
  const months=n=>n+(n===1?' mês':' meses');
  const md=d=>d.slice(5,7);
  const rowMonth=row=>row.iso?.slice(0,7)||row.date.slice(6)+'-'+row.date.slice(3,5);
  const diff=(d,pp=false)=>d?(d<0?'−':'+')+num(Math.abs(d)/100)+(pp?' p.p.':''):'Igual';
  const signed=d=>d>0?'sobe '+brl(d):d<0?'cai '+brl(d):'não muda';
  const list=items.flat().filter(x=>x?.s?.rows?.length).slice(0,5).map((v,i)=>{
    const s=v.s,rows=s.rows,facts=giroFacts(v),report=facts.report,paid=report.paid;
    const peak=cents(facts.highest.payment);
    const firstMax=paid.find(x=>cents(x.payment)===peak);
    const counts=new Map();
    for(const r of paid){const key=cents(r.payment);counts.set(key,(counts.get(key)||0)+1)}
    const cap=+v.cap||0;
    const exceptions=(v.exceptions||[]).map(x=>[x.annual?md(x.date):x.date,cents(x.value)]).sort();
    const limits=s.capacity?.limits||[];
    const hasLimit=cap>0||exceptions.length>0||limits.some(x=>x!=null);
    const tested=!!(hasLimit&&Array.isArray(s.capacity?.over)&&(cap>0||limits.some(v=>v!=null)));
    const above=tested?[...new Set(s.capacity.over.map(n=>rows[n-1]?rowMonth(rows[n-1]):n))]:[];
    const key=hasLimit?JSON.stringify([cents(cap),exceptions,cap||exceptions.length?null:limits]):'';
    return {v,s,rows,paid,report,peak,firstMax,cap,hasLimit,tested,key,above,exceptions,facts,cash:cents(facts.monthly.total),
      name:String(v.name||'').trim()||'Cenário '+(i+1),
      cost:cents(s.cost),net:cents(s.net),gross:cents(s.gross??v.amount),term:facts.duration,
      special:facts.variable?paid.length-Math.max(...counts.values()):0,first:paid[0],last:paid.at(-1)};
  }); // ordem de criação, sem ordenar por custo
  if(list.length<2){container.replaceChildren(el('p','Crie um novo cenário para comparar.'));return}
  const [a,b]=list;
  // A tela junta o CET em uma linha, marca os menores valores e explica quando
  // CET e total apontam para lados diferentes. Apresentação e PDF não mudam.
  const naTela=container.id==='executiveView';
  const grossName=giroGrossName(...list.map(x=>x.v));
  const same=fn=>list.every(v=>fn(v)===fn(a));
  const combined=list.some(x=>x.facts.combined);
  const unequal=!same(x=>x.net),differentDate=!same(x=>x.v.date);
  const withLimit=list.some(x=>x.hasLimit);
  const shared=withLimit&&list.every(x=>x.tested)&&same(x=>x.key);
  const variable=list.some(x=>x.facts.variable);
  const panelMode=list.some(x=>x.report.panel),hasFunding=list.some(x=>x.report.funded);
  // Com prazos marcados, a linha é a mesma da tabela de prazos. A diferença de
  // centavos do arredondamento não pode parecer outra parcela.
  const primeira=list.every(x=>x.v.prazo&&!x.report.bullet)&&!variable&&!combined;
  const parcela=x=>primeira?cents(x.first.payment):x.peak;
  const label=primeira?'1ª parcela':variable||list.some(x=>x.facts.rounding)?'Maior parcela':'Valor por parcela';
  const mista=!same(x=>x.report.period);
  const varyingLabel=mista?(combined?'o maior desembolso mensal':'a maior parcela'):combined?'o pico mensal':variable?'a maior parcela':'a parcela';
  const comparable=!unequal&&!differentDate;
  // Um vencimento reprogramado pode manter 36 amortizações, mas deslocar
  // a quitação em vários meses. Comparar a duração real nas duas colunas.
  const shifted=list.some(x=>x.v.firstDue||x.s.earlyEnd||x.v.dates?.[x.rows.length]||x.s.dates?.[x.rows.length]);
  if(shifted)for(const x of list)x.term=x.facts.actual;
  const gracePair=panelMode&&list.length===2&&comparable&&!withLimit&&!a.facts.manual&&!b.facts.manual&&
    a.report.graceMonths>0&&a.report.graceMonths===b.report.graceMonths&&
    a.report.prior.length!==b.report.prior.length&&same(x=>x.gross)&&same(x=>x.term)&&same(x=>x.v.rate)&&
    same(x=>x.report.system)&&same(x=>x.report.period)&&same(x=>x.report.opening)&&same(x=>basis(x.v))&&
    same(x=>x.v.city)&&same(x=>x.report.amort.map(r=>r.iso).join(','))&&!a.report.bullet;
  const fits=list.filter(x=>x.tested&&!x.above.length);
  const capMonths=[...new Set(list.flatMap(x=>x.exceptions.map(y=>y[0])))].sort();
  const amountAt=(x,month)=>{
    const v=giroAmountAt(x.facts.periods,month,x.v);
    return v===null?null:cents(v);
  };
  const strMonth=giroMonth;
  // Prazos marcados na tabela se chamam pelo próprio prazo.
  const porPrazo=list.every(x=>x.v.prazo);
  // Com duas cotações do mesmo prazo, o nome traz a taxa e a frase fala em cotação.
  const repete=porPrazo&&list.some(x=>/ a [\d.,]+% a\.[am]\./.test(x.name));
  const varios=repete?' cotações':' prazos',cada=repete?'cada cotação':'cada prazo';
  const [oPrazo,doPrazo,aoPrazo]=repete?['a cotação de ','da cotação de ','à cotação de ']:['o prazo de ','do prazo de ','ao prazo de '];
  const subject=x=>porPrazo?oPrazo+x.name:/^Cenário /i.test(x.name)?'o '+x.name:'“'+x.name+'”';
  const from=x=>porPrazo?doPrazo+x.name:/^Cenário /i.test(x.name)?'do '+x.name:'de “'+x.name+'”';
  const to=x=>porPrazo?aoPrazo+x.name:/^Cenário /i.test(x.name)?'ao '+x.name:'a “'+x.name+'”';
  const vs=(x,y)=>x.cost===y.cost?'tem o mesmo custo que '+subject(y):
    'custa '+brl(x.cost-y.cost)+(x.cost>y.cost?' a mais':' a menos')+' que '+subject(y);
  function insight(){
    // Em contratos de parcelas iguais, mostre primeiro o que explica a taxa.
    if(list.length===2&&list.every(x=>x.v.inferred)&&!differentDate&&a.gross===b.gross&&
       a.paid.length===b.paid.length&&a.peak===b.peak&&!variable&&!withLimit){
      const n=a.paid.length;
      const sameDates=a.paid.every((r,i)=>r.iso===b.paid[i].iso);
      const base=x=>basisLabel(x.v).toLocaleLowerCase('pt-BR');
      const heading=(n===1?'Uma parcela de ':n+' parcelas de ')+brl(a.peak)+' nos dois cenários.';
      const desc=x=>x.name+' · '+rateFmt(x.v.rate)+' a.m. ('+base(x)+').';
      let detail=desc(a)+' '+desc(b);
      if(!sameDates)detail+=' Os vencimentos diferem.';
      const delta=cents(b.s.tax.total)-cents(a.s.tax.total);
      if(unequal&&same(x=>x.v.fee)&&same(x=>x.v.tariff)&&same(x=>x.v.other)&&
          a.net-b.net===delta)detail+=' A diferença de '+brl(delta)+' no líquido vem do IOF.';
      else if(unequal)detail+=' O valor líquido '+from(b)+' '+signed(b.net-a.net)+' em relação '+to(a)+'.';
      else detail+=' O valor líquido é o mesmo.';
      return [heading,detail];
    }
    if(gracePair){
      const [early,late]=a.report.prior.length?[a,b]:[b,a];
      const diff=early.cost-late.cost;
      const direction=diff<0?'reduz':diff>0?'aumenta':'mantém';
      const saving=diff?' em '+brl(diff):'';
      const where=x=>/^Cenário /i.test(x.name)?'No '+x.name:'Em “'+x.name+'”';
      const annual=giroPctCents(early.s.cet)===giroPctCents(late.s.cet)?'O CET anual é o mesmo.':
        'O CET anual passa de '+pct(late.s.cet)+' para '+pct(early.s.cet)+'.';
      return [where(early)+', a empresa paga '+brl(cents(early.report.priorPaid))+' durante a carência e '+
        direction+' o custo'+saving+'.',annual];
    }
    if(list.length===2&&comparable&&!withLimit&&a.report.bullet&&b.report.bullet&&
        !!a.report.period!==!!b.report.period&&same(x=>x.term)&&same(x=>x.v.rate)&&
        same(x=>x.report.opening)&&same(x=>x.last.iso)&&!a.facts.manual&&!b.facts.manual){
      const [split,single]=a.report.period?[a,b]:[b,a];
      const delta=cents(split.last.payment)-cents(single.last.payment);
      return ['Com juros periódicos, o pagamento final '+signed(delta)+'.',
        split.name+' prevê '+brl(cents(split.report.priorPaid))+' em juros antes da quitação. O custo total '+signed(split.cost-single.cost)+
        ' em relação '+to(single)+'.'];
    }
    if(unequal){
      const range=Math.max(...list.map(x=>x.net))-Math.min(...list.map(x=>x.net));
      // Quando o líquido quase não muda (até 2%), o custo é a diferença que pesa
      // e vem primeiro. Acima disso, o crédito é outro e o líquido abre a frase.
      const delta=b.cost-a.cost,proximo=range<=Math.max(...list.map(x=>x.net))*.02;
      const quem=porPrazo?oPrazo[0].toUpperCase()+oPrazo.slice(1)+b.name:/^Cenário /i.test(b.name)?'O '+b.name:'“'+b.name+'”';
      if(list.length===2&&proximo&&Math.abs(delta)>range){
        const saida=x=>primeira?cents(x.first.payment):x.cash,peak=saida(b)-saida(a);
        return [quem+' '+vs(b,a)+
          (peak?' e '+varyingLabel+' '+signed(peak):'')+'.',
          'O valor líquido '+from(b)+' é '+brl(range)+(b.net>a.net?' maior':' menor')+'.'+
          (porPrazo?'':' Para comparar custos em condições equivalentes, use o mesmo valor líquido.')];
      }
      const custos=list.map(x=>x.cost),abre=Math.max(...custos)-Math.min(...custos);
      const saidas=list.map(x=>primeira?cents(x.first.payment):x.cash);
      // Com a mesma taxa, os extremos são o menor e o maior prazo. Com taxa
      // própria em algum deles, nomear o prazo em que cada extremo ocorre.
      const faixa=v=>{
        const min=v.indexOf(Math.min(...v)),max=v.indexOf(Math.max(...v)),fim=list.length-1;
        if(v[min]===v[max])return ' é de '+brl(v[0])+' em todos os prazos';
        const [a,b]=min===fim&&max===0?[max,min]:[min,max];
        return ' vai de '+brl(v[a])+' em '+list[a].name+' a '+brl(v[b])+' em '+list[b].name;
      };
      if(porPrazo&&list.length>2&&proximo&&abre>range)return [
        'O custo total'+faixa(custos)+'.',
        varyingLabel[0].toUpperCase()+varyingLabel.slice(1)+faixa(saidas)+'. O valor líquido varia até '+brl(range)+' entre '+(repete?'as cotações':'os prazos')+'.'];
      if(list.length>2&&proximo&&abre>range)return ['O custo total vai de '+brl(Math.min(...custos))+' a '+brl(Math.max(...custos))+'.',
        'O valor líquido muda até '+brl(range)+'. Para comparar custos em condições equivalentes, use o mesmo valor líquido.'];
      return [list.length===2?quem+' libera '+brl(range)+(b.net>a.net?' a mais':' a menos')+' que '+subject(a)+'.':
        'A diferença entre o maior e o menor valor líquido é de '+brl(range)+'.',
        (list.length===2?'O custo total '+signed(b.cost-a.cost)+'. '+(panelMode?'O maior desembolso mensal '+signed(b.cash-a.cash)+'. ':''):'')+
        'Para comparar custos em condições equivalentes, use o mesmo valor líquido.'];
    }
    if(differentDate)return ['As datas de liberação são diferentes.','Confira quando o dinheiro entra no caixa e quando vence a primeira parcela de cada proposta.'];
    if(withLimit&&list.some(x=>x.hasLimit&&!x.tested))return ['Há limites fora do período de pagamento.','Confira os meses informados antes de comparar a capacidade de pagamento.'];
    if(withLimit&&!shared)return ['Os limites de caixa variam entre os cenários.','Use os mesmos limites para comparar quais propostas atendem ao caixa.'];
    if(shared){
      if(!fits.length){
        const least=Math.min(...list.map(x=>x.above.length));
        if(list.length===2&&a.above.length!==b.above.length){
          const [better,other]=a.above.length<b.above.length?[a,b]:[b,a];
          return ['Nenhuma proposta atende a todos os limites.', better.name+' reduz de '+other.above.length+' para '+better.above.length+' o número de meses acima do limite e '+vs(better,other)+'.'];
        }
        return ['Todas as propostas ultrapassam os limites informados.',
          'Em cada proposta, os pagamentos ultrapassam os limites em pelo menos '+months(least)+'. Veja os meses nos detalhes.'];
      }
      const nomes=fits.map(x=>x.name).join(', ');
      const detalhe=fits.map(x=>x.name+': custo de '+brl(x.cost)+', maior parcela de '+brl(x.peak)+'.').join(' ');
      return [fits.length===1?'Só '+subject(fits[0])+' respeita os limites informados.':fits.length+(porPrazo?varios:' cenários')+' respeitam os limites informados: '+nomes+'.',detalhe];
    }
    if(list.length===2){
      const cost=b.cost-a.cost,peak=b.cash-a.cash;
      const differentTerm=b.term!==a.term;
      const intro=differentTerm?'O prazo passa de '+a.term+' para '+b.term:'Com o mesmo prazo';
      const lead=intro+(differentTerm?' e ':', ')+(peak?varyingLabel+' '+signed(peak):'o custo total '+signed(cost))+'.';
      let text='Na mudança '+from(a)+' para '+subject(b)+', '+(peak?'o custo total '+signed(cost):varyingLabel+' não muda')+'.';
      if(combined){
        const heavy=b.cash>=a.cash?b:a;
        text+=' O pico '+from(heavy)+' é de '+brl(heavy.cash)+' em '+strMonth(heavy.facts.monthly.month)+'.';
      }else if(variable&&peak!==0)text+=' A maior parcela '+from(b)+' é de '+brl(b.peak)+' em '+b.firstMax.date+'.';
      else if(a.report.graceMonths!==b.report.graceMonths)text+=' A primeira parcela '+from(b)+' vence em '+b.first.date+'.';
      else if(giroPctCents(b.s.cet)!==giroPctCents(a.s.cet))text+=' O CET anual passa de '+pct(a.s.cet)+' para '+pct(b.s.cet)+'.';
      if(!cost&&!peak&&!differentTerm&&!combined){
        if(giroPctCents(a.s.cet)!==giroPctCents(b.s.cet))return ['Mesmo prazo, mesma parcela máxima e mesmo custo.','O CET anual passa de '+pct(a.s.cet)+' em '+a.name+' para '+pct(b.s.cet)+' em '+b.name+'.'];
        return ['O custo e a maior parcela são iguais.','Os dois cenários têm prazo de '+a.term+' e CET anual de '+pct(a.s.cet)+'.'];
      }
      return [lead,text];
    }
    const custos=list.map(x=>x.cost),picos=list.map(x=>x.cash);
    if(Math.max(...custos)===Math.min(...custos)&&Math.max(...picos)===Math.min(...picos))
      return ['Os custos e os maiores desembolsos mensais são iguais.',porPrazo?'Confira o CET anual de '+cada+'.':'Confira o prazo e o CET anual de cada cenário.'];
    return [list.length+(porPrazo?varios+' lado a lado.':' cenários lado a lado, na ordem de criação.'),
      'O custo total vai de '+brl(Math.min(...custos))+' a '+brl(Math.max(...custos))+
      ' e o maior desembolso mensal, de '+brl(Math.min(...picos))+' a '+brl(Math.max(...picos))+
      (porPrazo?'. Confira parcela, total e CET de '+cada+'.':'. Confira prazo, parcela, total e CET de cada cenário.')];
  }
  const panel=el('div',null,'execPanel execN'+list.length);
  const focus=el('section',null,'execDelta'),summary=el('div',null,'execSummary');
  const [title,copy]=insight();
  // Efeito no caixa em bullet points: título e cada frase viram um item.
  const bullets=el('ul',null,'execBullets');
  const frases=[title,...String(copy).split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú0-9“])/).filter(Boolean)];
  // Com taxa ou periodicidade próprias, o efeito não é só do prazo.
  if(porPrazo){
    const muda=[!same(x=>+x.v.rate)&&'a taxa',mista&&'a periodicidade'].filter(Boolean);
    const verbo=muda.length>1?'mudam ':'muda ';
    if(muda.length)frases.push((same(x=>x.v.term)?'O prazo é o mesmo. '+verbo[0].toUpperCase()+verbo.slice(1):'Além do prazo, '+verbo)+muda.join(' e ')+'.');
  }
  for(const frase of frases)bullets.append(el('li',frase.replace(/(a\.[am]\.)\./g,'$1')));
  summary.append(bullets);
  const revised=list.filter(x=>x.facts.manual);
  if(revised.length){
    const notes=revised.map(x=>x.name+' · '+x.facts.flags.slice(0,2).join(', ')+(x.facts.flags.length>2?' e outros ajustes':''));
    summary.append(el('p','Valores e eventual economia sujeitos à validação. '+notes.join('. ')+'.','execReview'));
  }
  const common=[];
  const panelOnly=list.every(x=>x.report.panel);
  if(panelOnly){
    if(same(x=>x.gross))common.push(brl(a.gross)+(grossName==='Valor bruto'?' brutos':' solicitados'));
    else if(!unequal)common.push(brl(a.net)+' líquidos');
    if(same(x=>x.v.rate)&&same(x=>basis(x.v)))common.push(rateFmt(a.v.rate)+' a.m.');
    if(same(x=>x.term))common.push(a.term);
    if(same(x=>x.report.graceMonths)&&a.report.graceMonths)common.push(months(a.report.graceMonths)+' de carência');
  }
  const porque=naTela&&giroPorQueCet(list,porPrazo);
  if(porque){
    const nota=el('p',null,'execPorque');
    nota.append(el('b',porque[0]),' '+porque[1]);summary.append(nota);
  }
  if(common.length)panel.append(el('p',common.join('  ·  '),'execCommon'));
  focus.append(el('div','Efeito no caixa','execOver'),summary);
  panel.append(focus);
  const tag=(value,note,badge=false)=>{
    if(!note)return value;
    const cell=el('span',value);
    cell.append(el('small',note,badge?'execMark':'execMeta'));
    return cell;
  };
  const tables=[];
  function table(title,lines){
    const wrap=el('div',null,'execScroll'),t=el('table');
    wrap.setAttribute('tabindex','0');
    wrap.setAttribute('role','region');
    wrap.setAttribute('aria-label',title);
    t.setAttribute('aria-label',title+' em reais e percentuais');
    const thead=el('thead'),head=el('tr'),body=el('tbody');
    const col=el('th','Valores em R$');col.scope='col';head.append(col);
    for(const x of list){
      const h=el('th',x.name);h.scope='col';
      if(x.v.id!=null)h.setAttribute('data-scenario-id',String(x.v.id));
      head.append(h);
    }
    thead.append(head);
    for(const [key,read,cls] of lines){
      const row=el('tr',null,cls),th=el('th',key);th.scope='row';row.append(th);
      for(const x of list){
        const td=el('td');td.append(read(x));row.append(td);
      }
      body.append(row);
    }
    t.append(thead,body);wrap.append(t);tables.push(wrap);return wrap;
  }
  function labelMonth(k){
    const month=strMonth(k);
    return (k.length===2?'Máx. em '+month:month[0].toUpperCase()+month.slice(1));
  }
  const exceptionLine=k=>[labelMonth(k),x=>{const n=amountAt(x,k);return n===null?'—':num(n/100)}];
  const main=[['Valor líquido',x=>num(x.net/100)]];
  if(!same(x=>x.gross))main.unshift([grossName,x=>num(x.gross/100)]);
  if(shifted||!porPrazo&&(!panelOnly||!same(x=>x.term)))main.push([shifted?'Prazo efetivo':'Prazo total',x=>x.term]);
  if(list.some(x=>x.report.graceMonths)&&(!panelOnly||!same(x=>x.report.graceDesc)))main.push(['Carência',x=>x.report.graceDesc]);
  if(panelMode){
    if(!same(x=>x.report.system)||a.report.system!=='Price')main.push(['Amortização',x=>x.report.system]);
    if(!same(x=>x.report.frequency)||a.report.period!==1)main.push(['Periodicidade',x=>x.report.frequency]);
    if(list.some(x=>x.report.prior.length)){
      main.push(['Juros antes da amortização',x=>x.report.prior.length?num(x.report.priorPaid):'—']);
      main.push(['1ª com amortização',x=>tag(num(x.report.firstAmort.payment),x.report.firstAmort.date)]);
    }
    main.push(['Pagamentos',x=>String(x.paid.length)]);
    if(list.some(x=>x.report.interestCount))main.push(['Só de juros',x=>String(x.report.interestCount)]);
  }
  if(list.some(x=>x.v.inferred)||!same(x=>+x.v.rate)||!same(x=>basis(x.v)))main.push(['Taxa mensal',x=>rateFmt(x.v.rate)]);
  main.push([label,x=>num(parcela(x)/100),'execKey']);
  if(combined)main.push(['Maior desembolso mensal',x=>tag(num(x.cash/100),x.facts.monthly.month.split('-').reverse().join('/')+(x.facts.monthly.count>1?' · '+x.facts.monthly.count+' parcelas':'')),'execKey']);
  if(list.some(x=>x.facts.flags.length))main.push(['Ajustes',x=>x.facts.flags.join(' · ')||'—']);
  if(!panelMode&&list.some(x=>x.term!==months(x.rows.length)&&Object.keys(x.v.dates||x.s.dates||{}).length))main.push(['Parcelas',x=>String(x.paid.length)]);
  if(panelMode&&!same(x=>x.first.iso))main.push(['Primeiro vencimento',x=>x.first.date]);
  if(!same(x=>x.last.iso))main.push(['Último vencimento',x=>x.last.date]);
  const showEnds=list.some(x=>x.report.system==='SAC'||x.report.bullet&&x.report.period);
  if(showEnds||list.some(x=>x.special&&cents(x.first.payment)!==x.peak))main.push(['1ª parcela',x=>num(x.first.payment)]);
  if(showEnds)main.push(['Último pagamento',x=>num(x.last.payment)]);
  if(capMonths.length===1)main.push(exceptionLine(capMonths[0]));
  if(withLimit)main.push(['Meses acima do limite',x=>x.tested?(x.above.length?String(x.above.length):tag('0','Dentro do limite',true)):'Sem análise']);
  const graceView=gracePair&&a.report.period===1&&a.report.system==='Price'&&panelOnly;
  if(graceView){
    main.length=0;
    main.push(
      ['Juros na carência',x=>x.report.prior.length?'Pagos mensalmente':'Capitalizados'],
      ['Valor líquido',x=>num(x.net/100)],
      ['Primeiro pagamento',x=>x.first.date],
      ['Valor do primeiro pagamento',x=>num(x.first.payment)],
      ['Total durante a carência',x=>num(x.report.priorPaid)],
      ['1ª parcela com amortização',x=>num(x.report.firstAmort.payment)]
    );
  }
  // Visto verde no menor valor mostrado. Em empate, todos os iguais recebem.
  function visto(x,ler,nome,...texto){
    const cell=el('span');
    if(ler(x)===Math.min(...list.map(ler))){
      const check=el('span','✓','execCheck');
      check.setAttribute('role','img');
      check.setAttribute('aria-label',nome);
      check.title=nome;
      cell.append(check,' ');
    }
    cell.append(...texto);
    return cell;
  }
  main.push(['Juros totais',x=>num(x.s.interest)],
    ['Custo total',x=>visto(x,y=>y.cost,'menor custo total',num(x.cost/100)),'execKey']);
  if(naTela)main.push(['Total pago',x=>visto(x,y=>cents(giroTotalPaid(y.s)),'menor total pago',num(giroTotalPaid(x.s))),'execKey'],
    ['CET a.a. (a.m.)',x=>visto(x,y=>giroPctCents(y.s.cet),'menor CET',el('span',pct(x.s.cet),'cetAno'),' ',el('small','('+pct(x.s.monthly)+')','cetMes')),'execCet']);
  else main.push(['Total pago',x=>num(giroTotalPaid(x.s)),'execKey'],['CET anual',x=>pct(x.s.cet)]);
  if(list.length>2)panel.append(el('p','Deslize para ver '+(repete?'as ':'os ')+list.length+(porPrazo?varios+'.':' cenários, na ordem de criação.'),'execHint'));
  panel.append(table('Comparação de cenários',main));
  function aboveDates(x){
    if(!x.tested)return 'Sem análise';
    if(!x.above.length)return 'Nenhum';
    const date=k=>typeof k==='string'?k.slice(5)+'/'+k.slice(0,4):String(k);
    const ix=k=>typeof k==='string'?Number(k.slice(0,4))*12+Number(md(k)):NaN;
    const runs=[];
    for(const k of x.above){
      if(runs.length&&ix(k)===ix(runs.at(-1)[1])+1)runs.at(-1)[1]=k;
      else runs.push([k,k]);
    }
    return runs.map(([a,b])=>a===b?date(a):date(a)+' a '+date(b)).join(', ');
  }
  const more=el('details');
  const details=[
    [grossName,x=>num(x.gross/100)],
    ['Liberação',x=>x.v.date?.split('-').reverse().join('/')||'—'],
    ['Cidade',x=>x.v.city||'—'],
    ['Primeiro vencimento',x=>x.first.date],
    ['Primeira parcela',x=>num(x.first.payment)],
    ['Último vencimento',x=>x.last.date],
    ['Nº de parcelas',x=>String(x.paid.length)],
    ['Taxa mensal',x=>rateFmt(x.v.rate)],
    ['Juros anuais equivalentes',x=>['du','dc','mensal'].includes(basis(x.v))?rateFmt(giroAnnual(x.v.rate)):'—'],
    ['Base de juros',x=>basisLabel(x.v)]
  ];
  if(panelMode)details.push(['Amortização',x=>x.report.system],['Periodicidade',x=>x.report.frequency],['Carência',x=>x.report.graceDesc],['1ª com amortização',x=>x.report.firstAmort.date],
    ['Prazo contratado',x=>x.report.panel?months(x.v.term):x.term],['Prazo efetivo',x=>x.facts.actual],['Amortizações no fluxo',x=>String(x.report.amort.length)],
    ['Último pagamento',x=>num(x.last.payment)],['Juros incorporados ao saldo',x=>num(x.s.capitalizedGrace||0)]);
  if(variable)details.push(['1º vencimento da maior parcela',x=>x.firstMax.date]);
  if(withLimit){
    details.push(['Limite mensal',x=>x.cap>0?num(x.cap):'—']);
    for(const k of capMonths){
      details.push(['Limite em '+strMonth(k),x=>{
        const limit=giroLimit(x.v,k);
        return limit==null?'—':num(limit);
      }]);
      if(capMonths.length>1)details.push(exceptionLine(k));
    }
    details.push(['Meses acima do limite',aboveDates],
      ['Maior excesso',x=>x.tested?num(x.s.capacity.maxExcess||0):'—']);
  }
  details.push(['Juros totais',x=>num(x.s.interest)]);
  for(const [key,title] of Object.entries(giroFeeLabels)){
    if(list.some(x=>x.report.fees[key]>0))details.push([title,x=>tag(num(x.report.fees[key]),hasFunding&&x.report.fees[key]?x.report.timing(key):'')]);
  }
  if(hasFunding)details.push(['Saldo financiado',x=>num(x.report.opening)],['Retido na liberação',x=>num(x.report.withheld)]);
  details.push(['IOF',x=>tag(num(x.s.tax.total),hasFunding&&x.s.tax.total?x.report.timing('iof'):'')],['Regra de IOF',()=>'PJ geral · adicional de 0,38% e diária com teto de 365 dias'],['Soma das parcelas',x=>num(x.s.total)],...(naTela?[]:[['CET mensal',x=>pct(x.s.monthly)]]));
  if(list.some(x=>x.facts.flags.length))details.push(['Ajustes detalhados',x=>x.facts.full.join(' · ')||'—']);
  if(list.some(x=>x.v.excludedDays?.length))details.push(['Datas locais retiradas',x=>x.v.excludedDays?.map(d=>d.split('-').reverse().join('/')).join(', ')||'—']);
  if(list.some(x=>x.v.extraDays?.length))details.push(['Datas adicionais',x=>x.v.extraDays?.map(d=>d.split('-').reverse().join('/')).join(', ')||'—']);
  more.append(el('summary','Ver detalhes'),el('h4','Variações em relação '+to(a)),table('Variações',[
    [label,x=>x===a?'—':diff(parcela(x)-parcela(a))],
    ...(combined?[['Pico mensal',x=>x===a?'—':diff(x.cash-a.cash)]]:[]),
    ['Juros',x=>x===a?'—':diff(cents(x.s.interest)-cents(a.s.interest))],
    ['Custo total',x=>x===a?'—':diff(x.cost-a.cost)],
    ['CET anual',x=>x===a?'—':diff(giroPctCents(x.s.cet)-giroPctCents(a.s.cet),true)]
  ]),el('h4','Condições e encargos'),table('Condições e encargos',details),
    el('p','O custo total reúne juros, despesas operacionais e IOF. O total pago soma as parcelas e os encargos à vista. Encargos à vista reduzem o líquido. Encargos financiados integram as parcelas. Variações de CET em pontos percentuais (p.p.).','execFoot'));
  if(capMonths.some(k=>k.length===2))more.append(el('p','Quando um mês tem um limite específico, ele prevalece e fica fora da linha anual.','execFoot'));
  if(container.querySelector('.execPanel details[open]'))more.open=true;
  if(list.some(x=>x.facts.rounding))panel.append(el('p','Pode haver diferenças de centavos entre parcelas. A soma considera cada pagamento.','execFoot'));
  panel.append(more,el('p','Simulação ilustrativa. CET estimado com os custos informados. '+giroCalendarNote(list.map(x=>x.v)),'execFoot'));
  container.replaceChildren(panel);
  // A rolagem horizontal usa uma área própria. Na vertical, os nomes
  // acompanham a janela do diálogo sem criar uma segunda barra de rolagem.
  const dialog=container.closest?.('dialog');
  if(dialog){
    if(!dialog.dataset.pinnedColumns){
      dialog.dataset.pinnedColumns='1';
      const pin=()=>{
        if(!dialog.open)return;
        const top=dialog.getBoundingClientRect().top+dialog.clientTop;
        const anchor=Math.max(top,dialog.querySelector('.prHead')?.getBoundingClientRect().bottom||0);
        for(const table of dialog.querySelectorAll('.execScroll table')){
          const rect=table.getBoundingClientRect(), head=table.tHead;
          if(!rect.height||!head)continue;
          const offset=Math.max(0,Math.min(anchor-rect.top,rect.height-head.offsetHeight));
          head.style.setProperty('--pin',Math.round(offset)+'px');
        }
      };
      dialog.addEventListener('scroll',pin,{passive:true});
      window.addEventListener('resize',pin,{passive:true});
      dialog.addEventListener('toggle',pin,true);
    }
  }
  // A rolagem lateral acompanha os cenários nas três tabelas.
  let position=0;
  for(const wrap of tables){
    wrap.addEventListener('scroll',()=>{
      if(wrap.scrollLeft===position||wrap.clientWidth===0)return;
      position=wrap.scrollLeft;
      for(const other of tables)if(other!==wrap)other.scrollLeft=position;
    },{passive:true});
  }
  more.addEventListener('toggle',()=>{if(more.open)for(const wrap of tables)wrap.scrollLeft=position});
}
