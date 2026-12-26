/* global giroGrossName, giroTotalPaid, calendarFor, embedded, giroAmountAt, giroAnnual, giroCalendarNote, giroDuration, giroFacts, giroFeeLabels, giroLimit, giroMonth, giroPct, giroPctCents, giroSpecialKeys, goalText, renderExecutive */
(()=>{
  'use strict';
  const el=(tag,cls,text)=>{
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text!=null)e.textContent=text;
    return e;
  };
  const num=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const amount=n=>num.format(+n);
  const brl=n=>'R$ '+amount(n);
  // A apresentação recebe o fluxo pronto. Arredondar só o texto preserva os centavos.
  const pct=n=>giroPct(n,true);
  const rate=n=>giroPct(n);
  const rateText=n=>rate(n).startsWith('<')?'inferior a 0,01%':'de '+rate(n);
  const precision='As taxas aparecem com duas casas decimais. O cálculo usa a precisão integral.';
  const contract='A base de juros é uma premissa. Prevalecem o contrato e o comprovante da operação.';
  const upfront='O total pago soma as parcelas e os encargos à vista, que reduzem o líquido recebido.';
  const financing='Custos à vista reduzem o líquido liberado. Custos financiados entram no saldo e nas parcelas.';
  const basisOf=v=>v.baseCode||v.state?.inputs?.[10]||v.base;
  const annualRate=v=>rate(giroAnnual(v.rate));
  const basisLabel=v=>({du:'Dias úteis',dc:'Dias corridos',mensal:'Mensal fixa'})[basisOf(v)]||v.base?.split(' · ')[0]||'—';
  const months=n=>+n===1?'1 mês':n+' meses';
  const shortDate=s=>String(s||'').split('-').reverse().join('/');
  const cents=row=>Math.round(row.payment*100);
  const titleOf=(v,i)=>String(v.name||'').trim()||'Cenário '+(i+1);
  function data(item,i){
    const s=item.s,facts=giroFacts(item),rep=facts.report,paid=rep.paid;
    const first=paid[0],last=paid.at(-1);
    const peak=facts.highest,variable=facts.variable;
    const limited=!!(+item.cap>0||item.exceptions?.length||s.capacity?.limits?.some(n=>n!=null));
    const tested=+item.cap>0||s.capacity?.limits?.some(n=>n!=null);
    const over=limited&&Array.isArray(s.capacity?.over)?new Set(s.capacity.over.map(n=>s.rows[n-1]?.iso?.slice(0,7)||n)).size:null;
    const cost=rep.costs;
    const count=paid.length,desc=count+(variable?' variáveis':count===1?' parcela':facts.rounding?' parcelas':' fixas');
    const name=titleOf(item,i);
    return {item,s,first,last,peak,paid,variable,limited,tested,over,cost,desc,name,facts,rep};
  }
  const valid=v=>!!v?.s?.rows?.length&&(v.painel||v.s.rows.length>(+v.grace||0))&&Number.isFinite(v.s.net)&&v.s.rows.every(r=>Number.isFinite(r.payment)&&r.payment>=0&&!(r.principal<0));
  const clean=args=>{
    const items=args.flat().filter(Boolean).slice(0,5);
    if(!items.every(valid))return [];
    return items; // ordem recebida, sem ordenar por custo
  };
  function opinion(d){
    const {item,s,peak,first,over}=d;
    let text='A empresa recebe '+brl(s.net)+' líquidos. ';
    if(item.inferred)text+='A taxa implícita é '+rateText(item.rate)+' ao mês. ';
    const groups=new Map();
    for(const row of d.paid)groups.set(cents(row),(groups.get(cents(row))||0)+1);
    if(d.rep.panel&&d.rep.prior.length){
      text+='Antes de amortizar o principal, a empresa paga '+brl(d.rep.priorPaid)+' em juros. ';
      text+=(d.rep.bullet?'O pagamento final é de '+brl(d.last.payment)+' em '+d.last.date:
        'A primeira parcela com amortização é de '+brl(d.rep.firstAmort.payment)+' em '+d.rep.firstAmort.date)+'. ';
    }else if(d.facts.combined){
      text+='O maior desembolso mensal é de '+brl(d.facts.monthly.total)+' em '+giroMonth(d.facts.monthly.month)+'. ';
    }else if(d.rep.panel&&d.facts.rounding){
      text+='São '+d.paid.length+' pagamentos a partir de '+first.date+', o primeiro de '+brl(first.payment)+'. ';
    }else if(groups.size<=3){
      const parts=Array.from(groups,([n,q])=>q+(q===1?' parcela':' parcelas')+' de '+brl(n/100));
      const chosen=parts.length>1?parts.slice(0,-1).join(', ')+' e '+parts.at(-1):parts[0];
      text+='O fluxo prevê '+chosen+', com início em '+first.date+'. ';
    }else{
      text+='A maior parcela é de '+brl(peak.payment)+' em '+peak.date+'. ';
    }
    text+='O custo total é de '+brl(s.cost)+'.';
    if(over!=null)text+=' '+cashStatus(d);
    if(d.facts.manual)text+=' Condições sujeitas à validação. '+d.facts.flags.join('. ')+'.';
    return text;
  }
  function cashStatus(d){
    if(d.over===null)return '';
    if(!d.tested)return 'Não há vencimentos nos meses indicados.';
    if(!d.over){
      const one=d.item.exceptions?.length===1&&d.item.exceptions[0];
      if(one&&one.annual){
        const ym=one.date.slice(5,7);
        const entries=d.s.rows.filter(r=>r.iso?.slice(5,7)===ym);
        if(entries.length){
          const sums=new Map();
          for(const r of entries)sums.set(r.iso.slice(0,7),(sums.get(r.iso.slice(0,7))||0)+r.payment);
          const name=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][+ym-1];
          return 'O fluxo respeita os limites informados. Em '+name+', o pagamento máximo é de '+brl(Math.max(...sums.values()))+'.';
        }
      }
      return 'O fluxo respeita os limites informados.';
    }
    return (d.over===1?'Há 1 mês acima do limite.':'Há '+d.over+' meses acima do limite.')+
      (d.s.capacity?.maxExcess>0?' Maior excesso de '+brl(d.s.capacity.maxExcess)+'.':'');
  }

  const dialog=el('dialog');
  dialog.id='presentGiro';
  dialog.setAttribute('aria-labelledby','presentGiroTitle');
  const wrap=el('div','prWrap'),head=el('div','prHead'),title=el('h2'),main=el('div','prContent');
  title.id='presentGiroTitle';
  const brand=el('div','prBrand','Capital de Giro');
  const exit=el('button','prExit','Sair'),full=el('button','prFull','Tela cheia'),pdf=el('button','prPDF','PDF resumido');
  const flowPDF=el('button','prFlowPDF','PDF com parcelas');
  pdf.title='Baixar resumo executivo em PDF';
  flowPDF.title='Baixar o resumo com todas as parcelas, ajustes e premissas de cálculo';
  const theme=el('button','prTheme');
  theme.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><g class="prSun"><circle cx="12" cy="12" r="4"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3"/></g><path class="prMoon" d="M21 14a9 9 0 0 1-11-11A9 9 0 1 0 21 14Z"/></svg>';
  theme.title='Alternar entre modo claro e escuro';
  theme.setAttribute('aria-label',theme.title);
  theme.onclick=()=>window.giroToggleTheme?.();
  for(const b of [exit,theme,full,pdf,flowPDF])b.type='button';
  exit.setAttribute('aria-label','Sair da apresentação');
  const tools=el('div','prTools'),heading=el('div','prHeading'),status=el('p','prStatus');
  status.setAttribute('role','status');
  tools.append(pdf,flowPDF,theme,full,exit);heading.append(brand,title);head.append(heading,tools);
  wrap.append(head,status,main);dialog.append(wrap);document.body.append(dialog);
  let startedFullscreen=false,active=[];
  function reflectScreen(){
    if(!document.fullscreenElement)startedFullscreen=false;
    full.hidden=!document.fullscreenEnabled||!document.documentElement.requestFullscreen||
      (!!document.fullscreenElement&&!startedFullscreen);
    full.textContent=startedFullscreen?'Reduzir':'Tela cheia';
  }
  async function shrink(){
    if(startedFullscreen&&document.fullscreenElement===document.documentElement){
      startedFullscreen=false;
      try{await document.exitFullscreen()}catch{ /* recurso opcional indisponível */ }
    }
  }
  full.onclick=async()=>{
    if(startedFullscreen){await shrink();reflectScreen();return}
    if(document.fullscreenElement)return;
    try{
      await document.documentElement.requestFullscreen();
      startedFullscreen=true;
      if(!dialog.open)await shrink();
      reflectScreen();
    }catch{full.hidden=true}
  };
  document.addEventListener('fullscreenchange',reflectScreen);
  exit.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    void shrink();
    active=[];
    main.replaceChildren();
  });
  function open(label,items){
    theme.hidden=typeof window.giroToggleTheme!=='function';
    active=items;
    dialog.dispatchEvent?.(new CustomEvent('giro:apresentar', { detail: items }));
    title.textContent=label;
    status.textContent='';
    dialog.classList.toggle('prCompare',items.length>1);
    reflectScreen();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    exit.focus({preventScroll:true});
    return true;
  }
  function metric(label,value,note){
    const cell=el('div','prMetric');
    cell.append(el('span','',label),el('strong','',value),el('span','prNote',note));
    return cell;
  }
  function group(label,values){
    const panel=el('section','prGroup'),list=el('dl');
    panel.append(el('h3','',label),list);
    for(const [k,v] of values){
      const row=el('div');
      row.append(el('dt','',k),el('dd','',v));list.append(row);
    }
    return panel;
  }
  const shiftsTerm=d=>!!(d.item.firstDue||d.s.earlyEnd||d.item.dates?.[d.s.rows.length]||d.s.dates?.[d.s.rows.length]);
  const disclaimer='Simulação ilustrativa. CET estimado com os custos informados. ';
  window.presentOperation=()=>{
    if(document.getElementById('open')?.disabled)return false;
    const item=window.getPresentationScenario?.();
    if(!valid(item))return false;
    const d=data(item,0),{s,first,peak,last,variable,rep}=d;
    const metrics=el('div','prMetrics');
    metrics.append(
      item.inferred?metric('Taxa implícita',rate(item.rate)+' a.m.','Base de juros · '+basisLabel(item)):
        metric('Valor líquido',brl(s.net),'Liberação em '+shortDate(item.date)),
      d.facts.combined?metric('Maior desembolso mensal',brl(d.facts.monthly.total),giroMonth(d.facts.monthly.month)+' · '+d.facts.monthly.count+(d.facts.monthly.count===1?' parcela':' parcelas')):
        metric(variable?'Maior parcela':d.facts.rounding?'Primeira parcela':'Valor por parcela',brl((variable?peak:first).payment),(variable?'Vencimento em ':'Primeira em ')+(variable?peak:first).date),
      metric('Total pago',brl(giroTotalPaid(s)),'CET de '+pct(s.cet)+' ao ano')
    );
    const rows=[
      [giroGrossName(item),brl(s.gross??item.amount)],
      ...(item.inferred?[['Liberação',shortDate(item.date)]]:[]),
      ...(shiftsTerm(d)&&rep.planned?[['Prazo contratado',rep.planned]]:[]),
      ...(rep.panel?[['Amortização',rep.system],['Periodicidade',rep.frequency]]:[]),
      ['Pagamentos',d.desc],
      ...(!item.inferred?[['Base de juros',basisLabel(item)]]:[]),
      ['Juros anuais equivalentes',annualRate(item)],
      ['Cidade',item.city||'—']
    ];
    if(d.facts.combined)rows.push([variable||d.facts.rounding?'Maior parcela':'Valor por parcela',brl(peak.payment)]);
    if(rep.panel&&variable)rows.push(['Último pagamento',brl(last.payment)]);
    const grid=el('div','prGrid');
    grid.append(group('Condições',rows),group('Custos e pagamentos',[
      ...Object.entries(giroFeeLabels).filter(([k])=>rep.fees[k]>0).map(([k,label])=>[label,brl(rep.fees[k])+(rep.funded?' · '+rep.timing(k):'')]),
      ['IOF',brl(s.tax.total)+(rep.funded&&s.tax.total?' · '+rep.timing('iof'):'')],
      ...(rep.funded?[['Saldo financiado',brl(rep.opening)],['Retido na liberação',brl(rep.withheld)]]:[]),
      ['CET estimado',pct(s.monthly)+' a.m. · '+pct(s.cet)+' a.a.']
    ]));
    const highlights=el('div','prHighlights');
    const lead=rep.bullet?'Pagamento final':'1ª com amortização';
    const next=rep.firstAmort;
    const payment=d.paid.find(r=>cents(r)>0)||first;
    const lines=[shiftsTerm(d)?['Prazo efetivo',d.facts.actual]:['Prazo total',d.facts.duration],['Carência',rep.graceDesc]];
    if(!item.inferred)lines.push(['Taxa mensal',rate(item.rate)]);
    if(item.inferred)lines.unshift(['Valor líquido',brl(s.net)]);
    if(rep.prior.length)lines.push(['Antes da amortização',brl(rep.priorPaid)]);
    if(s.capitalizedGrace>0)lines.push(['Juros incorporados ao saldo',brl(s.capitalizedGrace)]);
    lines.push(['Primeiro pagamento',brl(payment.payment)+' · '+payment.date]);
    if(next!==payment)lines.push([lead,brl(next.payment)+' · '+next.date]);
    lines.push(['Último vencimento',last.date]);
    highlights.append(group('Fluxo de caixa',lines),group('Composição do custo',[
      ['Juros totais',brl(s.interest)],['Custos operacionais',brl(d.cost)],['IOF',brl(s.tax.total)],
      ['Custo total',brl(s.cost)],['Total pago',brl(giroTotalPaid(s))]
    ]));
    const single=el('details','prDetails');
    single.append(el('summary','','Ver condições e encargos'),grid);
    main.replaceChildren(metrics,highlights);
    if(d.over!==null)main.append(el('p','prCash'+(d.over||!d.tested?' prOver':''),cashStatus(d)));
    if(d.facts.flags.length)main.append(el('p','prCash prOver',(d.facts.manual?'Sujeito à validação. ':'')+d.facts.flags.join(' · ')));
    if(d.limited){
      const details=el('details','prLimits');
      const list=[['Limite mensal',+item.cap?brl(item.cap):'—']];
      for(const k of giroSpecialKeys([item])){
        const limit=giroLimit(item,k),paid=giroAmountAt(d.facts.periods,k,item);
        list.push([giroMonth(k)+(k.length===2?' · anual¹':''),brl(limit)+' / '+(paid==null?'—':brl(paid))]);
      }
      for(const x of d.facts.periods){
        const limit=giroLimit(item,x.month);
        if(limit!=null&&x.total>limit)list.push(['Excesso em '+giroMonth(x.month),brl(x.total-limit)]);
      }
      details.append(el('summary','','Limites por mês'),group('Limite / maior pagamento no mês',list));
      if(item.exceptions?.some(x=>x.annual))details.append(el('p','prFoot','¹ Regra anual fora dos meses com limite específico.'));
      main.append(details);
    }
    main.append(single,el('p','prFoot',(d.facts.rounding?'As parcelas podem variar alguns centavos. ':'')+disclaimer+(rep.funded?financing:upfront)+' '+precision+' '+contract+' '+giroCalendarNote([item])));
    return open(d.name,[item]);
  };
  // A apresentação lê os mesmos objetos e as mesmas linhas da tabela e do PDF.
  // Dias editados, saldos e juros jamais são inferidos a partir de textos da tela.
  function board(items,block){
    const ds=items.map(data),[first]=ds;
    const same=read=>ds.every(d=>read(d)===read(first));
    const paidFrom=d=>d.paid.find(r=>cents(r)>0)||d.first;
    const shifted=ds.some(shiftsTerm);
    const duration=d=>shifted?d.facts.actual:d.facts.duration;
    const commonTerm=same(duration),commonRate=same(d=>rate(d.item.rate));
    const commonNet=same(d=>Math.round(d.s.net*100));
    const grace=d=>d.rep.graceMonths;
    const commonGrace=same(grace),sameDate=same(d=>d.item.date);
    const showGrace=commonGrace&&grace(first)>0&&!same(d=>!!d.item.payGrace)&&ds.every(d=>
      d.rep.panel&&!d.rep.bullet&&!d.facts.manual&&!d.s.earlyEnd&&!d.s.anticipated&&
      d.rep.prior.length===+d.item.grace);
    const gracePair=showGrace&&ds.length===2&&commonNet&&sameDate&&commonTerm&&
      !same(d=>d.rep.priorPaid)&&same(d=>d.s.gross)&&
      same(d=>d.rep.period)&&same(d=>d.rep.system)&&same(d=>d.item.rate)&&
      same(d=>d.rep.opening)&&same(d=>basisOf(d.item))&&same(d=>d.item.city)&&
      same(d=>d.rep.amort.map(r=>r.iso).join(','))&&!ds.some(d=>d.limited);
    const view=el('section','prBoard');
    const band=el('div','prBand'),left=el('div'),right=el('div','prNet');
    const conditions=[];
    if(first.item.prazo&&same(d=>Math.round(d.s.gross*100)))conditions.push(brl(first.s.gross)+(giroGrossName(...items)==='Valor bruto'?' brutos':' solicitados'));
    if(commonTerm)conditions.push(duration(first));
    if(commonGrace)conditions.push(grace(first)?months(grace(first))+' de carência':'Sem carência');
    if(commonRate)conditions.push(rate(first.item.rate)+' a.m.');
    left.append(el('strong','','Capital de Giro'),el('span','',conditions.join(' · ')||ds.length+(first.item.prazo?' prazos':' cenários')));
    band.append(left);
    if(commonNet){
      right.append(el('span','','Valor líquido para a empresa'),el('strong','',brl(first.s.net)));
      band.append(right);
    }
    const heading=showGrace?'Como a carência afeta o caixa':!commonTerm&&commonRate&&same(d=>d.rep.period)?'Como o prazo afeta o caixa':'Impacto no caixa';
    const cards=el('div','prCards prCards'+ds.length);
    view.append(band,el('h3','prQuestion',heading),cards);
    const varying=d=>d.facts.combined||d.facts.variable;
    const peak=ds.some(varying),anyPrior=ds.some(d=>d.rep.prior.length);
    const graceLabel=d=>!grace(d)?'Sem carência':!d.item.payGrace?'Juros capitalizados':
      d.rep.period===1?'Juros pagos mensalmente':'Juros a cada '+months(d.rep.period);
    for(const d of ds){
      const {rep,s,item,facts}=d,start=paidFrom(d);
      const card=el('section','prCard'),rows=el('dl');
      const add=(label,value)=>{
        const row=el('div');
        row.append(el('dt','',label),el('dd','',value));
        rows.append(row);
      };
      const names=[];
      if(!commonTerm)names.push(duration(d));
      if(showGrace)names.push(graceLabel(d));
      if(!commonGrace)names.push(grace(d)?months(grace(d))+' de carência':'Sem carência');
      if(!commonRate&&!item.prazo)names.push(rate(item.rate)+' a.m.');
      if(!names.length)names.push(rep.system+' · '+rep.frequency.toLowerCase());
      const major=showGrace?rep.priorPaid:peak?facts.monthly.total:start.payment;
      card.append(...(item.prazo&&!commonTerm&&!/ a [\d.,]+% a\.[am]\./.test(d.name)?[]:[el('span','prName',d.name)]),el('h4','',names.join(' · ')),
        el('span','prLegend',showGrace?'Durante a carência':peak?'Maior saída mensal':'Primeira parcela'),
        el('strong','prAmount',brl(major)),
        el('span','prBeginning','Primeiro pagamento em '+start.date));
      if(!commonRate&&item.prazo)add('Taxa mensal',rate(item.rate));
      if(!same(d=>d.rep.period))add('Periodicidade',rep.frequency);
      if(!commonNet)add('Valor líquido',brl(s.net));
      if(!sameDate)add('Liberação',shortDate(item.date));
      if(showGrace||anyPrior)add(rep.bullet?'Pagamento final':'1ª parcela com amortização',brl(rep.firstAmort.payment));
      if(!showGrace){
        if(anyPrior)add('Antes de amortizar',brl(rep.priorPaid));
        if(peak)add('Primeira parcela',brl(start.payment));
        add('Último vencimento',d.last.date);
        add('Custo total',brl(s.cost));
      }
      add('Total pago',brl(giroTotalPaid(s)));
      add('CET anual',pct(s.cet));
      card.append(rows);
      cards.append(card);
    }
    const summary=block.querySelector('.execSummary');
    if(gracePair){
      const early=ds.find(d=>d.item.payGrace),late=ds.find(d=>!d.item.payGrace);
      const delta=Math.round(early.s.cost*100)-Math.round(late.s.cost*100);
      const points=giroPctCents(early.s.cet)-giroPctCents(late.s.cet);
      const subject=/^Cenário /i.test(early.name)?'O '+early.name:'“'+early.name+'”';
      const headline=subject+(delta?(delta<0?' reduz':' aumenta')+' o custo em '+brl(Math.abs(delta)/100):' mantém o mesmo custo')+'.';
      const date=paidFrom(early).iso,other=paidFrom(late).iso;
      const lead=date<other?'A empresa começa a pagar '+giroDuration(date,other)+' antes':'O primeiro pagamento ocorre em '+paidFrom(early).date;
      const annual=points?(points>0?'sobe ':'cai ')+amount(Math.abs(points)/100)+(Math.abs(points)>100?' pontos percentuais':' ponto percentual'):'permanece em '+pct(early.s.cet);
      summary.replaceChildren(el('h3','',headline),el('p','',lead+' e o CET anual '+annual+'.'));
    }
    const callout=el('div','prCallout');
    callout.append(summary);
    view.append(callout);
    return view;
  }
  window.presentComparison=(...args)=>{
    const items=clean(args);
    if(items.length<2)return false;
    const block=el('div','prExecutive');
    const more=el('details','prDetails');
    more.append(el('summary','','Ver tabela, custos e encargos'),block);
    main.replaceChildren(more);
    renderExecutive(block,...items);
    main.prepend(board(items,block));
    const detailTable=block.querySelector('details');
    if(detailTable)detailTable.open=true;
    const reference=items[0];
    if(typeof goalText==='function'&&(reference.cap||reference.exceptions?.length)&&items.every(it=>it.cap===reference.cap&&JSON.stringify(it.exceptions||[])===JSON.stringify(reference.exceptions||[]))){
      block.prepend(el('p','goalNote',goalText(reference.cap,reference.exceptions)))
    }
    main.append(el('p','prFoot',disclaimer+giroCalendarNote(items)));
    block.append(el('p','prFoot',precision+' '+contract));
    return open(items.every(v=>v.prazo)?'Comparação':'Comparação de cenários',items);
  };

  // PDF vetorial com anexos conforme as condições, gerado localmente. A fonte padrão
  // Helvetica usa WinAnsi. Codificar o texto em hexadecimal evita interpretá-lo
  // como comandos de PDF e mantém os deslocamentos de byte exatos.
  const extra={'€':128,'“':147,'”':148,'‘':145,'’':146,'–':150,'—':151,'…':133,'•':149};
  function plain(input){
    return String(input??'').normalize('NFC').replace(/\s+/gu,' ').replace(/−/g,'-').trim();
  }
  function hex(s){
    let out='';
    for(const c of s){
      const k=c.codePointAt(0);
      out+=(extra[c]??(k<256?k:63)).toString(16).padStart(2,'0');
    }
    return out;
  }
  // Larguras das letras do alfabeto latino em milésimos de em, para alinhar
  // os valores monetários e ajustar nomes compridos sem recortar as células.
  const widths=[
    [667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500],
    [722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500]
  ];
  function length(s,bold,size){
    let w=0;
    for(const c of s.normalize('NFD').replace(/[\u0300-\u036f]/g,'')){
      const idx='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.indexOf(c);
      w+=idx>=0?widths[bold?1:0][idx]:' \u00a0.,·/!'.includes(c)?278:'()-:'.includes(c)?333:'%'.includes(c)?889:'—…'.includes(c)?1000:/[0-9$]/.test(c)?556:710;
    }
    return w*size/1000;
  }
  function lines(value,w,bold,size){
    const parts=[];
    let current='';
    for(let word of plain(value).replace(/R\$ (?=\d)/g,'R$\u00a0').replace(/% (?=a\.[ma]\.)/g,'%\u00a0').split(' ')){
      let next=(current?current+' ':'')+word;
      if(current&&length(next,bold,size)>w){parts.push(current);current=''}
      while(length(word,bold,size)>w){
        let n=1;
        while(n<word.length&&length(word.slice(0,n+1),bold,size)<=w)n++;
        parts.push(word.slice(0,n));word=word.slice(n);
      }
      current+=(current?' ':'')+word;
    }
    if(current)parts.push(current);
    return parts;
  }
  function buildPDF(items,source,detailed){
    const ds=items.map(data),multi=items.length>1,anyVariable=ds.some(d=>d.variable);
    const ink='10284C',blue='154EBC',soft='425B79',pale='EAF2FF',white='FFFFFF',line='D9E3F1';
    const pages=[],ops=[],W=595,H=842,L=30,R=W-L,B=R-L;
    const decimal=n=>Number(n.toFixed(3));
    const color=t=>t.match(/../g).map(x=>decimal(parseInt(x,16)/255)).join(' ')+' rg';
    const rect=(x,y,w,h,c)=>ops.push(color(c)+' '+[x,H-y-h,w,h].map(decimal).join(' ')+' re f');
    function text(v,x,y,size=10,bold=false,c=ink,w=B,right=false){
      const s=plain(v),actual=length(s,bold,size);
      const fit=Math.min(1,w/Math.max(actual,1)),xx=x-(right?actual*fit:0);
      ops.push('BT /F'+(bold?2:1)+' '+size+' Tf '+color(c)+' '+decimal(fit*100)+' Tz '+decimal(xx)+' '+decimal(H-y)+' Td <'+hex(s)+'> Tj ET');
    }
    const pageTitle=multi?(items.every(v=>v.prazo)?'Comparação':'Comparação de cenários'):ds[0].name;
    const now=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo'}).format(new Date());
    rect(0,0,W,86,ink);
    rect(L,21,4,12,'75B2FF');
    text('CAPITAL DE GIRO',L+12,31,10,true,'C1DCFF');
    text('Simulação em '+now,R,31,10,false,'D8E9FF',180,true);
    text(pageTitle,L,64,23,true,white,B);
    let intro=opinion(ds[0]);
    if(multi){
      const root=source?.querySelector('.execSummary');
      const paragraphs=Array.from(root?.querySelectorAll?.('p, li')||[]).map(x=>x.textContent.trim()).filter(Boolean);
      intro=paragraphs.join(' ')||root?.textContent||'Compare o valor líquido, a maior parcela e o custo total de cada alternativa.';
      const heading=root?.querySelector?.('h3')?.textContent;
      if(heading&&paragraphs.length&&!/^síntese comercial$/i.test(heading.trim()))intro=heading+(/[.!?]$/.test(heading)?' ':'. ')+intro;
    }
    const panelMode=ds.some(d=>d.rep.panel),hasFunding=ds.some(d=>d.rep.funded),withPrior=ds.some(d=>d.rep.interestCount);
    const rows=[],row=(label,fn,strong=false,optional=false)=>rows.push({label,fn,strong,optional});
    const section=label=>rows.push({label});
    row(giroGrossName(...items),d=>amount(d.s.gross??d.item.amount));
    row('Prazo total',d=>d.facts.duration);
    if(ds.some(d=>d.s.earlyEnd))row('Prazo contratado',d=>d.rep.panel?months(d.item.term):d.facts.duration);
    row('Carência',d=>d.rep.graceMonths?months(d.rep.graceMonths):'Sem carência');
    if(ds.some(d=>d.rep.panel&&d.rep.graceMonths))row('Juros na carência',d=>!d.rep.graceMonths?'—':d.item.payGrace?'Pagos':'Capitalizados');
    if(hasFunding)row('Custos operacionais',d=>amount(d.cost));
    for(const [key,label] of Object.entries(giroFeeLabels)){
      if(!ds.some(d=>d.rep.fees[key]>0))continue;
      row(label,d=>amount(d.rep.fees[key])+(d.rep.fees[key]&&d.item.financed?.[key]?' (F)':''),false,hasFunding);
    }
    row('IOF',d=>amount(d.s.tax.total)+(d.s.tax.total&&d.s.financeIof?' (F)':''));
    if(hasFunding){
      row('Saldo financiado',d=>amount(d.rep.opening));
      row('Retido na liberação',d=>amount(d.rep.withheld));
    }
    row('Regra do IOF',()=>multi?'PJ geral':'PJ geral · adicional de 0,38% e diária com teto de 365 dias');
    row('Valor líquido',d=>amount(d.s.net),true);
    section('Fluxo de pagamentos');
    row('Liberação',d=>shortDate(d.item.date));
    row('Cidade',d=>d.item.city||'—');
    const inferred=items.some(v=>v.inferred),allInferred=items.every(v=>v.inferred);
    row(allInferred?'Taxa implícita mensal':'Taxa mensal',d=>rate(d.item.rate)+(d.item.inferred&&!allInferred?' implícita':''),inferred);
    row('Juros anuais equivalentes',d=>annualRate(d.item));
    row('Base de juros',d=>basisLabel(d.item));
    if(panelMode){
      row('Amortização',d=>d.rep.system);
      row('Periodicidade',d=>d.rep.frequency);
    }
    if(ds.some(d=>d.s.capitalizedGrace>0))row('Juros já incorporados ao saldo',d=>amount(d.s.capitalizedGrace||0),false,true);
    row('Pagamentos',d=>panelMode?String(d.paid.length):d.desc);
    if(withPrior){
      row('Pagamentos com principal',d=>String(d.rep.amort.length));
      row('Pagamentos só de juros',d=>String(d.rep.interestCount));
      row('Total antes de amortizar',d=>amount(d.rep.priorPaid));
      row('1ª com amortização',d=>amount(d.rep.firstAmort.payment));
      row('Início da amortização',d=>d.rep.firstAmort.date);
    }
    row('Primeiro vencimento',d=>d.first.date);
    if(anyVariable||ds.some(d=>d.facts.rounding))row('Primeira parcela',d=>amount(d.first.payment));
    row(anyVariable||ds.some(d=>d.facts.rounding)?'Maior parcela':'Valor por parcela',d=>amount(d.peak.payment),true);
    if(anyVariable){
      row('Data da maior¹',d=>d.peak.date,false,true);
      if(panelMode)row('Último pagamento',d=>amount(d.last.payment),false,!ds.some(d=>d.rep.system==='SAC'||d.rep.bullet));
    }
    row('Último vencimento',d=>d.last.date);
    if(ds.some(d=>d.facts.combined)){
      row('Maior desembolso mensal',d=>amount(d.facts.monthly.total),true);
      row('Mês do pico',d=>shortDate(d.facts.monthly.month)+' ('+d.facts.monthly.count+'x)');
    }
    const special=giroSpecialKeys(items);
    const reviewed=ds.some(d=>d.facts.manual);
    const annual=items.some(v=>v.exceptions?.some(e=>e.annual));
    const rounding=ds.some(d=>d.facts.rounding);
    const annex=[];
    function limitRows(key,add){
      const isAnnual=key.length===2;
      const period=isAnnual?giroMonth(key):shortDate(key);
      add('Limite em '+period,d=>{
        const limit=giroLimit(d.item,key);
        return limit==null?'—':amount(limit);
      });
      add((isAnnual?'Máx. em ':'Pago em ')+period,d=>{
        const value=giroAmountAt(d.facts.periods,key,d.item);
        return value==null?'—':amount(value);
      });
    }
    if(ds.some(d=>d.limited)){
      row('Limite mensal',d=>+d.item.cap?amount(d.item.cap):'—');
      if(special.length<=2)for(const key of special)limitRows(key,row);
      else{
        row('Exceções no anexo',d=>String(d.item.exceptions?.length||0));
        for(const key of special)limitRows(key,(label,fn)=>annex.push({label,fn}));
      }
      row('Meses acima do limite',d=>!d.limited?'—':d.tested?d.over:'Sem análise',true);
      if(ds.some(d=>d.over))row('Maior excesso',d=>!d.tested||d.over==null?'—':amount(d.s.capacity.maxExcess||0));
    }
    if(ds.some(d=>d.facts.flags.length)){
      row('Ajustes',d=>d.facts.flags.length?d.facts.flags[0]+(d.facts.flags.length>1?' +':''):'—');
    }
    section('Custo e encargos');
    row('Juros totais',d=>amount(d.s.interest));
    row('Total pago',d=>amount(giroTotalPaid(d.s)));
    row('Custo total',d=>amount(d.s.cost),true);

    row('CET mensal',d=>pct(d.s.monthly));
    row('CET anual',d=>pct(d.s.cet),true);

    // A coluna de nomes só cresce com a folga das outras: nenhum valor fica mais apertado.
    const [menor,maior,corpo]=ds.length>=4?[126,150,10]:[146,162,10.5];
    const valor=multi?Math.max(...rows.flatMap(r=>r.fn?ds.map(d=>length(plain(r.fn(d)),r.strong,corpo)):[0])):0;
    const left=multi?Math.max(menor,Math.min(maior,B-ds.length*(valor+14))):238,cell=(B-left)/ds.length;
    const names=ds.map(d=>multi?d.name:'Valor ou condição');
    let nameSize=10.5,heads;
    do{heads=names.map(name=>lines(name,cell-14,true,nameSize));if(Math.max(...heads.map(q=>q.length))<=3||nameSize<=8.5)break;nameSize-=.5}while(nameSize>=8);
    const most=Math.max(...heads.map(q=>q.length)),headH=14+most*12;
    let size=11,body;
    do{body=lines(intro,B-28,false,size);if(body.length<=6||size<=9)break;size-=.5}while(size>=8.5);
    if(body.length>6){
      const shorter=plain(intro).match(/.*?[.!?](?=\s+[A-ZÀ-Ú]|$)/g)||[];
      let kept='';
      for(const sentence of shorter){if(lines(kept+sentence,B-28,false,size).length>6)break;kept+=sentence}
      body=lines(kept||'Confira a maior parcela e o custo total na tabela.',B-28,false,size);
    }
    const fullIntro=plain(intro);
    const addReview=reviewed&&!body.join(' ').includes('validação');
    if(addReview)body.push('As condições editadas e a economia dependem de validação. Confira os ajustes no anexo.');
    const introH=38+body.length*14;
    rect(L,102,B,introH,pale);rect(L,102,3,introH,blue);
    text(multi?'Síntese comercial':'Resumo da operação',L+14,120,11,true,blue);
    body.forEach((v,i)=>text(v,L+14,138+i*14,size,false,ink,B-28));
    let y=102+introH+14;
    rect(L,y,B,headH,ink);
    text('Valores em R$',L+8,y+headH/2+3.5,10,true,white,left-12);
    heads.forEach((ls,i)=>ls.forEach((v,j)=>text(v,L+left+cell*(i+1)-7,y+(headH-ls.length*12)/2+9+j*12,nameSize,true,white,cell-14,true)));
    y+=headH;
    const extraNotes=[];
    if(plain(body.join(' '))!==fullIntro)extraNotes.push(fullIntro);
    for(const d of ds){
      const edits=d.facts.full;
      if(!detailed&&(edits.length>1||edits.join(' ')!==d.facts.flags.join(' ')))extraNotes.push(d.name+' · '+edits.join('. ').replace(/[.]$/,'')+'.');
      if(!detailed&&d.item.extraDays?.length)extraNotes.push(d.name+' · Datas sem expediente incluídas na simulação — '+d.item.extraDays.map(shortDate).join(', ')+'.');
      if(!detailed&&d.item.excludedDays?.length)extraNotes.push(d.name+' · Datas locais retiradas do calendário — '+d.item.excludedDays.map(shortDate).join(', ')+'.');
    }
    // Com vários cenários, transfira itens secundários para o anexo em
    // vez de comprimir o texto da síntese e os valores principais.
    const maxRows=Math.floor((752-y)/14);
    function moveRow(index){
      if(index>=0)annex.unshift(...rows.splice(index,1));
    }
    for(let i=rows.length-1;i>=0&&rows.length>maxRows;i--)if(rows[i].optional)moveRow(i);
    if(rows.length>maxRows){
      for(const key of ['Ajustes','Regra do IOF','Maior excesso','Mês do pico','Limite mensal','Base de juros',
          'Cidade','Liberação','Pagamentos só de juros','Início da amortização','Último vencimento']){
        if(rows.length<=maxRows)break;
        moveRow(rows.findIndex(r=>r.label===key));
      }
    }
    const withAnnex=annex.length||extraNotes.length;
    const rowH=(752-y)/rows.length,fs=Math.min(ds.length>=4?10:10.5,rowH*.61);

    for(const entry of rows){
      const {label,fn,strong}=entry;
      const baseline=y+rowH/2+fs*.34;
      if(!fn){
        rect(L,y,B,rowH,'F1F5FB');
        text(label,L+8,baseline,fs+.4,true,ink);
      }else{
        if(strong)rect(L,y,B,rowH,pale);
        text(label,L+8,baseline,fs,strong,strong?blue:soft,left-12);
        ds.forEach((d,i)=>text(fn(d),L+left+cell*(i+1)-7,baseline,fs,strong,strong?blue:ink,cell-14,true));
      }
      y+=rowH;rect(L,y-.5,B,.5,line);
    }
    const notes=[
      hasFunding?'(F) indica custo financiado. '+financing:upfront,
      'O custo inclui juros, IOF, fee, tarifa e outras despesas. CET estimado. Simulação ilustrativa sujeita à análise de crédito.',
      giroCalendarNote(items),
      precision, contract+(multi?' IOF PJ geral: 0,38% e diária até 365 dias.':''),
      [anyVariable?'¹ Primeira ocorrência do maior valor.':'',rounding?'As parcelas podem variar alguns centavos.':'',
        annual?'A regra anual exclui meses com limite específico.':''].filter(Boolean).join(' '),
      [detailed?'Parcelas e premissas no anexo.':withAnnex?'Consulte o anexo para conferir as condições.':'',reviewed?'Confirme os ajustes e o enquadramento do IOF.':''].filter(Boolean).join(' ')
    ].filter(Boolean);
    notes.forEach((v,i)=>text(v,L,766+i*Math.min(13,62/Math.max(1,notes.length-1)),9,i===2,soft,B));
    const flush=()=>{pages.push(ops.join('\n')+'\n');ops.length=0};
    flush();
    const startAppendix=(heading='Condições da simulação',label='ANEXO',footer='')=>{
      if(ops.length)flush();
      rect(0,0,W,72,ink);
      text('CAPITAL DE GIRO / '+label,L,26,10,true,'C1DCFF',B-175);
      text('Simulação em '+now,R,26,10,false,'D8E9FF',165,true);
      text(heading,L,54,18,true,white,B);
      text('Pág. '+(pages.length+1),R,816,9,true,soft,75,true);
      text(footer||(annex.some(e=>e.label.startsWith('Limite em '))?'Valores em reais. O limite de um mês específico prevalece sobre o limite anual e o mensal.':'Simulação ilustrativa. Confira as condições antes da contratação.'),L,816,9,false,soft,B-75);
      y=94;
    };
    if(withAnnex){
      startAppendix();
      for(const note of extraNotes){
        for(const l of lines(note,B,false,10)){
          if(y+15>785)startAppendix();
          text(l,L,y+10,10,false,ink,B);y+=15;
        }
        y+=8;
      }
      const headTable=()=>{
        if(y+headH+60>790)startAppendix();
        rect(L,y,B,headH,ink);text('Valores em R$',L+8,y+headH/2+4,10,true,white,left-12);
        heads.forEach((ls,i)=>ls.forEach((v,j)=>text(v,L+left+cell*(i+1)-7,y+(headH-ls.length*12)/2+9+j*12,nameSize,true,white,cell-14,true)));
        y+=headH;
      };
      if(annex.length)headTable();
      annex.forEach(({label,fn},n)=>{
        if(n%2===0&&y+44>790){startAppendix();headTable()}
        if(n%2===0)rect(L,y,B,22,pale);
        text(label,L+8,y+14,10,n%2===0,ink,left-12);
        ds.forEach((d,i)=>text(fn(d),L+left+cell*(i+1)-7,y+14,10,false,ink,cell-14,true));
        y+=22;
      });
      flush();
    }
    // Leia os lançamentos finais, inclusive carência e centavos conciliados.
    // Não recalcule o empréstimo para exportar e não consulte outros cenários.
    function appendFlow(d,index){
      const {item,s,facts,last,rep}=d,grace=rep.panel?rep.prior.length:+item.grace||0,rows=s.rows;
      const manual=item.manual||s.manual||item.edits||{},dates=item.dates||s.dates||{};
      const locked=item.locked||item.edits||{},prefix=item.prefix||[];
      const label=multi?' / '+(index+1)+' DE '+ds.length:'';
      const footer=item.city+' · Liberação em '+shortDate(item.date)+' · Vencimento final em '+last.date;
      const start=part=>startAppendix(d.name,'ANEXO / '+part+label,footer);
      const moneySum=key=>amount(rows.reduce((sum,r)=>sum+Math.round(r[key]*100),0)/100);
      const number=r=>rep.panel?String(r.n):r.n<=grace?'C'+r.n:String(r.n-grace);
      const paymentInterest=r=>r.jurosPagos??r.interest;
      const interestCaption=rep.hasCarry?'Juros pagos':'Juros';
      const capitalized=rep.panel?s.capitalizedGrace||0:0;
      const interestSum=amount(rows.reduce((a,r)=>a+Math.round(paymentInterest(r)*100),0)/100);
      const widths=[27,57,57,28,29,63,68,69,71,66];
      const headings=['Nº','Prevista','Efetiva','DU','DC',interestCaption,'Principal','Parcela','Saldo','Base IOF'];
      const count=Math.ceil(rows.length/30),perPage=Math.ceil(rows.length/count);
      const rowHeight=Math.min(23,570/perPage);
      function tableRow(values,marks=[],header=false,total=false){
        let x=L;
        values.forEach((value,k)=>{
          x+=widths[k];
          const mark=marks[k]||'';
          text(value+mark,x-4,y+rowHeight/2+3.5,header?9:9.5,header||total||!!mark,
            header?white:mark||total?blue:ink,widths[k]-7,true);
        });
        y+=rowHeight;
      }
      for(let offset=0;offset<rows.length;offset+=perPage){
        const group=rows.slice(offset,offset+perPage);
        start('FLUXO DE PARCELAS');
        text(giroGrossName(item)+' de '+brl(s.gross??item.amount)+' · '+rate(item.rate)+' a.m. · '+rep.system+' · '+rep.frequency+' · '+d.paid.length+
          (d.paid.length===1?' pagamento':' pagamentos')+' · '+(rep.graceMonths?'Carência de '+months(rep.graceMonths):'Sem carência'),L,y,10.5,true,ink,B);
        text('Valores em reais. A data prevista passa ao próximo dia útil se não houver expediente.',L,y+17,10,false,soft,B);
        y+=29;
        rect(L,y,B,rowHeight,ink);
        tableRow(headings,[],true);
        for(const r of group){
          // Em versões anteriores os pagamentos travados ficavam junto das edições.
          const oldLock=!item.manual&&!s.manual&&r.n<=prefix.length;
          const edit=oldLock||manual[r.n]?.automatic?null:manual[r.n];
          const keep=locked[r.n]?.key==='payment'&&!locked[r.n].automatic&&edit?.key!=='payment';
          const marks=['',dates[r.n]?'*':'','', '', '',
            edit?.key==='interest'||edit?.interest!=null?'*':'',
            edit?.key==='principal'?'*':'',edit?.key==='payment'?'*':keep?'¹':''];
          const isGrace=rep.panel?r.principal===0:r.n<=grace;
          if(isGrace||r.n%2===0)rect(L,y,B,rowHeight,isGrace?pale:'F3F6FB');
          tableRow([number(r),shortDate(r.planned),r.date,r.du,r.dc,
            amount(paymentInterest(r)),amount(r.principal),amount(r.payment),amount(r.balance),amount(r.taxBase)],marks);
        }
        if(offset+group.length===rows.length){
          rect(L,y,B,rowHeight,pale);
          tableRow(['','Totais','','','',interestSum,moneySum('principal'),moneySum('payment'),
            amount(last.balance),moneySum('taxBase')],[],false,true);
        }
        rect(L,y,B,.6,line);
        text('DU e DC são dias úteis e corridos. A contagem exclui o início do período e inclui a data efetiva.',L,y+17,9.5,false,soft,B);
        const prefixNote=rep.panel?(rep.interestCount?'As linhas azuis mostram pagamentos só de juros. ':''):'C indica carência com juros incorporados ao saldo. ';
        text(prefixNote+'* Data ou valor fixado. ¹ Parcela mantida após edição.',L,y+32,9.5,false,soft,B);
        const capNote=capitalized?'O principal inclui '+brl(capitalized)+' de juros incorporados. Juros totais da operação de '+brl(s.interest)+'.':
          rep.panel?'A base do IOF reflete a amortização do valor financiado. O saldo já considera o pagamento.':
          'O saldo é o valor após o lançamento. O principal inclui os juros da carência. A base do IOF exclui esses juros.';
        text(capNote,L,y+47,9.5,false,soft,B);
      }
      // A memória permite validar o fluxo sem depender do armazenamento da aba.
      const memo=()=>start('PREMISSAS E AJUSTES');
      let topic='';
      function titleBlock(title,continuation=false){
        topic=title;
        if(y+64>792)memo();
        rect(L,y,B,22,pale);
        text(title+(continuation?' · continuação':''),L+8,y+15,11,true,blue,B-16);
        y+=29;
      }
      function paragraph(value){
        for(const l of lines(value,B,false,10)){
          if(y+14>792){memo();titleBlock(topic,true)}
          text(l,L,y+10,10,false,ink,B);
          y+=14;
        }
        y+=6;
      }
      memo();
      const net=(item.amountKind||item.state?.plan?.kind)==='net';
      const basis=basisOf(item);
      const exponent=({du:'dias úteis / 21',dc:'dias corridos / 30'})[basis]||item.base;
      const tax=s.tax;
      titleBlock('Condições da operação');
      const gross=brl(s.gross??item.amount);
      paragraph((net?'Valor líquido solicitado de '+brl(s.net)+' e valor bruto necessário de '+gross:
        giroGrossName(item)+' de '+gross+' e valor líquido de '+brl(s.net))+
        '. Retenções de '+brl(rep.withheld)+' na liberação. Saldo financiado de '+brl(rep.opening)+'.');
      const fees=Object.entries(giroFeeLabels).filter(([key])=>rep.fees[key]>0).map(([key,label])=>{
        const relative=key==='fee'&&item.feePct?rate(item.fee):key==='insurance'&&item.insurancePct?rate(item.insurancePct):'';
        return label+' de '+brl(rep.fees[key])+(relative?' ('+relative+' sobre o bruto)':'')+' · '+rep.timing(key).toLowerCase()+'.';
      });
      if(fees.length)paragraph(fees.join(' '));
      if(item.inferred)paragraph('Taxa implícita '+rateText(item.rate)+' ao mês sobre o saldo financiado em '+rep.amort.length+
        (rep.amort.length===1?' parcela de ':' parcelas de ')+brl(rep.firstAmort.payment)+'. O CET inclui os encargos.');
      const convention=({du:'252 dias úteis por ano e 21 por mês',dc:'12 meses de 30 dias corridos',mensal:'12 períodos mensais'})[basis];
      const formula=basis==='mensal'?'A taxa mensal fixa vale por período, independentemente dos dias.':
        'Taxa do período = (1 + taxa mensal em decimal) elevada a ('+exponent+') menos 1.';
      if(rep.panel){
        if(item.firstDue)paragraph('Primeira amortização informada para '+item.firstDue.split('-').reverse().join('/')+'. O primeiro vencimento manual pode alterar o prazo efetivo.');
        const graceTerms=rep.graceMonths?'Carência de '+months(rep.graceMonths)+
          (item.payGrace?' com pagamento de juros.':' com capitalização de juros.'):'Sem carência.';
        paragraph('Prazo contratado de '+months(item.term)+'. Prazo efetivo de '+facts.actual+'. Periodicidade '+rep.frequency.toLowerCase()+'. '+graceTerms+
          (rep.prior.length?' A empresa paga '+brl(rep.priorPaid)+' em juros antes da primeira amortização.':'')+
          (capitalized?' Os juros de '+s.graceDays+' '+(s.graceDays===1?'dia':'dias')+' incorporados ao saldo somam '+brl(capitalized)+'.':''));
        if(capitalized)paragraph('Do total de '+rows[0].dc+' dias até o primeiro pagamento, '+(rows[0].dc-s.graceDays)+
          ' entram nos juros da primeira parcela. Os demais geram os juros incorporados ao saldo.');
        for(const r of rows){
          if(r.jurosCarregados||r.jurosAnterioresPagos)paragraph('Parcela '+r.n+' · juros do período de '+brl(r.interest)+
            ', juros anteriores pagos de '+brl(r.jurosAnterioresPagos||0)+', juros pagos de '+brl(paymentInterest(r))+
            ' e juros pendentes de '+brl(r.jurosCarregados||0)+'.');
        }
      }
      paragraph('Sistema de amortização '+rep.system+'. '+(item.inferred?'':'Taxa mensal '+rateText(item.rate)+'. ')+formula+
        ' Os juros incidem sobre o saldo anterior. Juros anuais equivalentes '+rateText(giroAnnual(item.rate))+
        (convention?' para '+convention:'')+'. O CET usa o líquido e os pagamentos nas datas efetivas, com ano de 365 dias.');
      paragraph('Os vencimentos respeitam a periodicidade informada e os ajustes indicados. Os lançamentos são conciliados em centavos. A última parcela quita o saldo.');
      titleBlock('IOF estimado');
      const regime='Pessoa jurídica, regra geral';
      // O coeficiente diário é expresso em reais por R$ 100 mil para preservar
      // a alíquota legal sem exibir percentuais com mais de duas casas.
      paragraph(regime+'. Adicional de '+rate(.38)+' sobre o saldo financiado ('+brl(tax.extra)+'). '+
        'Por dia, '+brl(tax.rate/100)+' para cada R$ 100.000,00 de principal tributável. '+
        'Componente diário acumulado de '+brl(tax.daily)+'. IOF total de '+brl(tax.total)+(tax.total?' · '+rep.timing('iof').toLowerCase():'')+'.');
      paragraph('A base do IOF distribui o saldo financiado na proporção do principal amortizado, com arredondamento acumulado. O componente diário considera os dias corridos desde a liberação até cada pagamento, limitados a 365.');
      titleBlock('Ajustes e limites');
      paragraph((facts.full.length?facts.full.map(t=>t.replace(/[.]$/,'')).join('. ')+'. ':'')+
        (facts.manual?'Confirme as condições editadas. ':'')+
        (item.adapt?'Adequação automática ao caixa ativada. ':'Adequação automática ao caixa desativada. ')+
        (+item.cap?'Limite mensal de '+brl(item.cap)+'. ':'Sem limite mensal geral. ')+cashStatus(d));
      if(item.exceptions?.length)paragraph('O limite vale para a soma dos vencimentos do mês. A exceção de um mês específico prevalece sobre a anual e a mensal. Exceções · '+item.exceptions.map(e=>
        (e.annual?giroMonth(e.date.slice(5))+' de cada ano':giroMonth(e.date))+' · '+brl(e.value)).join(' / ')+'.');
      // Fatores antigos só determinam uma prestação livre. Valores travados já
      // constam na tabela. Evite expor números internos sem efeito no cálculo.
      const factors=[];
      for(let i=grace;i<prefix.length;i++){
        const key=locked[i+1]?.key;
        if(key!=='payment'&&key!=='principal')factors.push((i+1-grace)+'ª · '+String(prefix[i]).replace('.',','));
      }
      if(factors.length)paragraph('Fatores Price preservados antes da edição (saldo anterior dividido pelo fator). '+factors.join(' / ')+'.');
      titleBlock('Calendário de '+item.city);
      const extra=item.extraDays||[],excluded=item.excludedDays||[];
      const cal=item.cal||calendarFor(item.city,extra,excluded,!!item.painel);
      const record=item.calendarRecord||cal.record?.(item.date,last.iso)||{};
      const summary=record.summary||item.calendarNote||cal.summary?.(item.date,last.iso)||giroCalendarNote([item]);
      paragraph(summary+(record.projected&&!/projeç|projetad/i.test(summary)?' Há datas projetadas.':'')+
        (!cal(item.date)?' Liberação em dia não útil. Confirme a data.':''));
      if(record.sources?.length)paragraph('Referências utilizadas · '+record.sources.join(' / ')+'.');
      paragraph('Datas adicionais sem expediente · '+(extra.map(shortDate).join(', ')||'nenhuma')+'.');
      const removed=record.excluded?.length?record.excluded:excluded.map(shortDate);
      paragraph('Datas locais retiradas do calendário · '+(removed.join(', ')||'nenhuma')+'.');
      if(record.optional&&cal.entries){
        const pending=[];
        for(let year=+item.date.slice(0,4);year<=+last.iso.slice(0,4);year++){
          for(const day of cal.entries(year)){
            if(day.optional&&!day.approved&&!day.excluded&&day.iso>=item.date&&day.iso<=last.iso)pending.push(shortDate(day.iso));
          }
        }
        if(pending.length)paragraph('Sugestões locais não aplicadas ao cálculo · '+pending.join(', ')+'.');
      }
      if(record.dates?.length)paragraph('Referências estaduais e locais por ano · '+record.dates.join(' / ')+'.');
      // Congele a lista efetivamente usada, inclusive em anos projetados. O
      // leitor pode reconstruir todos os DU sem depender da base futura.
      const off=new Map();
      for(let time=Date.parse(item.date);time<=Date.parse(last.iso);time+=86400000){
        const day=new Date(time),wd=day.getUTCDay();
        if(wd===0||wd===6)continue;
        const iso=day.toISOString().slice(0,10),year=iso.slice(0,4);
        if(cal(iso))continue;
        if(!off.has(year))off.set(year,[]);
        off.get(year).push(shortDate(iso.slice(5)));
      }
      // Mantenha a lista anual reunida se a memória ultrapassar uma página.
      const years=[...off].map(([year,dates])=>year+' · '+dates.join(', ')+'.');
      const annualHeight=years.reduce((h,t)=>h+lines(t,B,false,10).length*14+6,34);
      if(y+annualHeight>792&&annualHeight<660){memo();titleBlock(topic,true)}
      paragraph('Dias sem expediente no período · sábados e domingos'+(off.size?', além das datas abaixo (dia/mês).':' apenas.'));
      for(const year of years)paragraph(year);
      flush();
    }
    if(detailed)ds.forEach(appendFlow);
    const objects=[
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(5+i*2)+' 0 R').join(' ')+'] >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
    ];
    pages.forEach((stream,i)=>objects.push(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>',
      '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'
    ));
    let output='%PDF-1.4\n',xref='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
    objects.forEach((body,i)=>{
      xref+=String(output.length).padStart(10,'0')+' 00000 n \n';
      output+=(i+1)+' 0 obj\n'+body+'\nendobj\n';
    });
    output+=xref+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+output.length+'\n%%EOF\n';
    return new Blob([output],{type:'application/pdf'});
  }
  function download(detailed,args){
    const items=clean(args.length?args:active);
    if(!items.length)return false;
    try{
      let source=null;
      if(items.length>1){
        source=el('div');
        renderExecutive(source,...items);
      }
      const url=URL.createObjectURL(buildPDF(items,source,detailed));
      const link=el('a');
      link.href=url;
      link.download='capital-de-giro-'+(items.length>1?'comparacao':'simulacao')+(detailed?'-com-parcelas':'')+'.pdf';
      link.hidden=true;
      (document.querySelector('dialog[open]#presentGiro')||document.body).append(link);
      try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
      return true;
    }catch{return false}
  }
  window.downloadGiroPDF=(...args)=>download(false,args);
  window.downloadGiroFlowPDF=(...args)=>download(true,args);
  function savePDF(method){
    // A prévia envia somente os cenários exibidos, inclusive na tentativa local.
    if(!dialog.open||!active.length)return;
    let sent=false;
    if(typeof embedded!=='undefined'&&embedded&&window.parent!==window){
      try{sent=window.parent[method](...active)}catch{ /* recurso opcional indisponível */ }
    }
    if(!sent)sent=window[method](...active);
    status.textContent=sent?'':'Não foi possível gerar o PDF. Tente novamente.';
  }
  pdf.onclick=()=>savePDF('downloadGiroPDF');
  flowPDF.onclick=()=>savePDF('downloadGiroFlowPDF');
})();
