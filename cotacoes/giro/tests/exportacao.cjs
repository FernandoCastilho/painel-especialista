/* global GiroMath, calendarFor, downloadGiroFlowPDF, downloadGiroPDF, giroLayout, giroPct, giroReport, presentComparison, presentOperation */
// node tests/exportacao.cjs — dados fictícios. Lê os textos vetoriais de cada
// página em memória para verificar o que foi gravado no PDF, sem dependências.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
process.chdir(require('node:path').join(__dirname,'../dist'));
let file,filename,downloads=0,pages=0,entries=0;
class Elem {
  constructor(tag){Object.assign(this,{tag,children:[],textContent:'',className:'',events:{},classList:{toggle(){}}})}
  append(...args){this.children.push(...args)}
  prepend(...args){this.children.unshift(...args)}
  replaceChildren(...args){this.children=args}
  setAttribute(key,value){this[key]=value}
  addEventListener(key,fn){this.events[key]=fn}
  focus(){}
  showModal(){this.open=true}
  close(){this.open=false;this.events.close?.()}
  click(){if(this.tag==='a'){filename=this.download;downloads++}else this.onclick()}
  remove(){}
  querySelectorAll(sel){const tags=sel.split(',').map(x=>x.trim());const out=[];const walk=n=>{for(const c of n.children||[]){if(tags.includes(c?.tag))out.push(c);walk(c||{})}};walk(this);return out}
  querySelector(sel){
    if(!sel.startsWith('.'))return this.querySelectorAll(sel)[0];
    if(this.className.split(' ').includes(sel.slice(1)))return this;
    for(const c of this.children){const match=c?.querySelector?.(sel);if(match)return match}
  }
}
globalThis.document={body:new Elem('body'),createElement:tag=>new Elem(tag),
  getElementById:()=>null,querySelector:()=>null,addEventListener(){}};
globalThis.window=globalThis;
globalThis.matchMedia=()=>({matches:true});
URL.createObjectURL=blob=>{file=blob;return 'blob:test'};
globalThis.setTimeout=()=>{};
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','regras','painel','executivo','present']){
  vm.runInThisContext(fs.readFileSync(f+'.js','utf8'),{filename:f+'.js'});
}
const dialog=document.body.children[0],summary=dialog.querySelector('.prPDF'),flow=dialog.querySelector('.prFlowPDF');
const brDate=s=>s.split('-').reverse().join('/');
const fmt=n=>n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const cents=n=>Math.round(n*100);
function scenario(name,inputs={}){
  const v={name,amount:250000,amountKind:'net',rate:1.5,months:48,grace:0,fee:1000,tariff:500,other:125.25,
    city:'Votorantim - SP',date:'2026-12-15',base:'du',extraDays:[],excludedDays:[],
    edits:{},dates:{},prefix:[],cap:0,exceptions:[],adapt:false,...inputs};
  const cal=calendarFor(v.city,v.extraDays,v.excludedDays,!!v.painel);
  const s=GiroMath.solve({...v,cal,edits:v.locked||v.edits});
  return {...v,baseCode:v.base,manual:v.edits,s,
    calendarRecord:v.calendarRecord||cal.record(v.date,s.rows.at(-1).iso)};
}
async function read(detailed){
  assert.equal(file.type,'application/pdf');
  assert.equal(filename.endsWith('-com-parcelas.pdf'),detailed);
  const raw=await file.text();
  const data=[...raw.matchAll(/\nstream\n([\s\S]*?)\nendstream/g)].map(match=>{
    const cells=[...match[1].matchAll(/ ([0-9.]+) Td <([a-f0-9]*)> Tj ET/g)];
    const text=cells.map(a=>Buffer.from(a[2],'hex').toString('latin1'));
    if(text[0].includes('FLUXO DE PARCELAS')){
      const footer=cells.filter(a=>Number(a[1])===26);
      assert.equal(footer.length,2);
      assert.ok(cells.every(a=>Number(a[1])===26||Number(a[1])>=46),'Separação do rodapé');
    }
    return text;
  });
  assert.ok(raw.startsWith('%PDF-1.4')&&raw.endsWith('%%EOF\n'));
  assert.ok(data.length&&raw.includes('/Count '+data.length+' /Kids'));
  const all=data.flat().join(' ');
  assert.doesNotMatch(all,/NaN|Infinity|undefined|Cenário oculto|Fonte oculta/);
  assert.ok(/O total pago soma as parcelas e os encargos à vista|Custos à vista reduzem o líquido/.test(all)&&data[0].includes('Juros anuais equivalentes'));
  assert.ok(all.includes('duas casas decimais')&&all.includes('precisão integral')&&all.includes('contrato e o comprovante'));
  for(const m of all.matchAll(/[0-9.,]+%/g))assert.match(m[0],/^[0-9.]+,[0-9]{2}%$/,'Percentual com duas casas decimais');
  assert.equal(all.includes('FLUXO DE PARCELAS'),detailed);
  assert.equal(all.includes('PREMISSAS E AJUSTES'),detailed);
  assert.ok(!data[0].includes('Base IOF')&&data[0].includes('CET anual'));
  pages+=data.length;
  return {data,all};
}
function verifyFlow(doc,v){
  const carry=v.s.rows.some(x=>x.jurosCarregados);
  const flowPages=doc.data.filter(c=>c[0].includes('FLUXO DE PARCELAS')&&c[2]===v.name);
  assert.equal(flowPages.length,Math.ceil(v.s.rows.length/30));
  const cells=flowPages.flatMap(page=>{
    const i=page.indexOf('Nº');
    assert.deepEqual(page.slice(i,i+10),['Nº','Prevista','Efetiva','DU','DC',carry?'Juros pagos':'Juros','Principal','Parcela','Saldo','Base IOF']);
    const end=page.findIndex(t=>t.startsWith('DU e DC são dias'));
    return page.slice(i+10,end);
  });
  assert.equal(cells.length,(v.s.rows.length+1)*10);
  // Reconstrua os dias úteis só com o anexo, sem consultar calendarFor.
  const memo=doc.data.filter(c=>c[0].includes('PREMISSAS E AJUSTES')&&c[2]===v.name).flat().join(' ');
  // Referência independente da função usada na tela e no PDF.
  const annual=giroPct(((1+v.rate/100)**12-1)*100);
  if(v.baseCode==='dc')assert.ok(memo.includes('12 meses de 30 dias corridos')&&memo.includes('ano de 365 dias'));
  if(v.s.capitalizedGrace>0)assert.ok(doc.all.includes('Juros já incorporados ao saldo')&&memo.includes(fmt(v.s.capitalizedGrace)));
  assert.ok(doc.data[0].includes(annual));
  assert.ok(memo.includes('Juros anuais equivalentes '+(annual.startsWith('<')?'inferior a 0,01%':'de '+annual)));
  const calendar=memo.split('Dias sem expediente no período')[1];
  assert.ok(calendar&&calendar.includes('sábados e domingos'));
  const off=new Set();
  for(const [,year,days] of calendar.matchAll(/(\d{4}) · ([0-9, /]+)\./g)){
    for(const dm of days.split(', '))off.add(year+'-'+dm.split('/').reverse().join('-'));
  }
  let previous=Date.parse(v.date);
  const flags=[];
  const gross=v.s.financedBalance??v.s.gross;
  let interest=cents(v.s.capitalizedGrace||0),balance=cents(gross)+interest,paid=0,taxBase=0;
  for(const [i,r] of v.s.rows.entries()){
    const row=cells.slice(i*10,i*10+10);
    flags.push(row);
    const expected=[v.painel?String(r.n):r.n<=v.grace?'C'+r.n:String(r.n-v.grace),brDate(r.planned),r.date,String(r.du),String(r.dc),
      ...[r.jurosPagos??r.interest,r.principal,r.payment,r.balance,r.taxBase].map(fmt)];
    assert.deepEqual(row.map(t=>t.replace(/[*¹]$/,'')),expected);
    const due=Date.parse(row[2].split('/').reverse().join('-'));
    let du=0;
    while(previous<due){
      previous+=86400000;
      const day=new Date(previous);
      if(day.getUTCDay()%6&&!off.has(day.toISOString().slice(0,10)))du++;
    }
    assert.equal(du,Number(row[3]),'DU em '+row[2]);
    balance+=cents(r.jurosPagos??r.interest)-cents(r.payment);
    assert.equal(balance,cents(r.balance));
    paid+=cents(r.payment);interest+=cents(r.interest);taxBase+=cents(r.taxBase);
    entries++;
  }
  assert.equal(balance,0);assert.equal(paid,cents(v.s.total));assert.equal(interest,cents(v.s.interest));
  assert.equal(taxBase,cents(gross));
  assert.deepEqual(cells.slice(-3),[fmt(v.s.total),'0,00',fmt(gross)]);
  return flags;
}
function panel(name,extra={}){
  return scenario(name,giroLayout({painel:true,system:'price',period:1,term:36,graceMonths:6,
    payGrace:false,city:'Sorocaba - SP',amountKind:'gross',base:'dc',other:0,...extra}));
}
(async()=>{
  const base=scenario('Base',{grace:2});
  const edits={3:{key:'interest',value:0},4:{key:'principal',value:4000,interest:1000},5:{key:'payment',value:10000}};
  const adjusted=scenario('Fluxo editado',{grace:2,edits,dates:{1:'2027-01-16',6:'2027-06-16'},
    locked:{...edits,3:{key:'payment',value:base.s.rows[2].payment,interest:0}},
    prefix:base.s.factors.slice(0,3),extraDays:['2027-06-16'],excludedDays:['2027-12-08'],
    calendarRecord:{summary:'Cobertura parcial.',projected:true,sources:['Fonte de teste'],
      dates:['Feriado regional de teste'],excluded:['08/12/2027']}});
  const hidden=scenario('Cenário oculto',{calendarRecord:{sources:['Fonte oculta']}});
  const max=scenario('Período máximo',{months:120,grace:24,base:'dc',
    exceptions:Array.from({length:144},(_,i)=>({date:new Date(Date.UTC(2027,i,1)).toISOString().slice(0,7),value:10000+i}))});
  const monthly=scenario('Mensal fixa',{months:1,base:'mensal',amountKind:'gross',amount:30000});
  const adapted=scenario('Com limite',{city:'Abaré - BA',adapt:true,cap:8000,exceptions:[{date:'2027-03',annual:true,value:5000}]});
  window.giroBook={items:[base,hidden,adjusted,max,monthly,adapted]};
  window.getPresentationScenario=()=>adjusted;
  assert.ok(presentOperation());
  summary.click();await read(false);
  flow.click();const detailed=await read(true),flags=verifyFlow(detailed,adjusted);
  assert.equal(flags[0][1],'16/01/2027*');assert.equal(flags[5][1],'16/06/2027*');
  assert.equal(flags[5][2],'17/06/2027');assert.equal(flags[2][5],'0,00*');
  assert.match(flags[2][7],/¹$/);assert.equal(flags[3][6],'4.000,00*');
  assert.equal(flags[3][5],'1.000,00*');assert.equal(flags[4][7],'10.000,00*');
  for(const t of ['Fonte de teste','Feriado regional de teste','08/12/2027','Há datas projetadas',
    'dias úteis / 21','125,25','R$ 8,20 para cada R$ 100.000,00','0,38%',fmt(adjusted.s.tax.extra),fmt(adjusted.s.tax.daily)])assert.ok(detailed.all.includes(t),t);
  dialog.close();assert.equal(downloadGiroFlowPDF(),false);
  assert.ok(downloadGiroPDF(base));assert.equal((await read(false)).data.length,1);
  const chosen=[adjusted,max,monthly,adapted];
  const before=JSON.stringify(chosen);
  assert.ok(presentComparison(...chosen));
  window.embedded=true;
  let received;
  window.parent={downloadGiroFlowPDF(...args){received=args;return downloadGiroFlowPDF(...args)}};
  const byCost=chosen; // ordem de criação, sem ordenar por custo (19/12/2026)
  flow.click();assert.deepEqual(received,byCost);
  const combo=await read(true);
  const firstPage=combo.data[0],costAt=firstPage.indexOf('Custo total');
  assert.ok(costAt>0);
  assert.deepEqual(firstPage.slice(costAt+1,costAt+5),byCost.map(v=>fmt(v.s.cost)));
  assert.deepEqual([...new Set(combo.data.filter(col=>col[0].includes('FLUXO DE PARCELAS')).map(col=>col[2]))],byCost.map(v=>v.name));
  for(const v of chosen)verifyFlow(combo,v);
  assert.equal(JSON.stringify(chosen),before);
  assert.ok(combo.all.includes('Sugestões locais não aplicadas ao cálculo'));
  assert.ok(combo.all.includes('19/07/2027'));
  for(const t of ['dias corridos / 30','taxa mensal fixa vale por período','R$ 8,20 para cada R$ 100.000,00','Adicional de 0,38%','Adequação automática ao caixa ativada','12/2038'])assert.ok(combo.all.includes(t),t);
  assert.doesNotMatch(combo.all,/IOF zero|R\$ 2,74|isenção/i);
  window.parent={};summary.click();await read(false);
  dialog.close();
  // Só os textos são arredondados. A operação e o fluxo preservam a taxa original.
  // Teste uma prestação comum e juros positivos inferiores a uma milionésima.
  for(const [amount,months,due] of [[250000,60,5000],[999999999.99,100,10000000]]){
    const v=scenario('Parcelas iguais',{amount,months,amountKind:'gross',base:'mensal',inferred:true});
    const cal=calendarFor(v.city,[],[],!!v.painel);
    Object.assign(v,GiroMath.rateFromPayment({...v,cal},due));
    window.getPresentationScenario=()=>v;
    assert.ok(presentOperation());
    assert.equal(dialog.querySelector('.prMetric').children[0].textContent,'Taxa implícita');
    flow.click();
    const exact=await read(true);
    verifyFlow(exact,v);
    const note=exact.data.filter(c=>c[0].includes('PREMISSAS E AJUSTES')).flat().join(' ');
    const label=amount===250000?'0,62%':'< 0,01%';
    const term=amount===250000?'de 0,62%':'inferior a 0,01%';
    assert.ok(note.includes('Taxa implícita '+term+' ao mês'));
    assert.equal(dialog.querySelector('.prMetric').children[1].textContent,label+' a.m.');
    assert.ok(exact.data[0].includes('Taxa implícita mensal'));
    assert.ok(exact.data[0].includes(label));
    assert.ok(v.rate>0&&v.rate<.62);
    assert.equal(v.s.rows[0].payment,due);
    dialog.close();
  }
  // A síntese das duas propostas e os valores da tabela obedecem à mesma apresentação.
  const duo=['mensal','du'].map((base,index)=>{
    const v=scenario('Cenário '+(index+1),{months:60,amountKind:'gross',other:0,base,inferred:true});
    Object.assign(v,GiroMath.rateFromPayment({...v,cal:calendarFor(v.city)},5000));
    return v;
  });
  assert.ok(presentComparison(...duo));
  flow.click();const fixed=await read(true);
  for(const v of duo)verifyFlow(fixed,v);
  assert.ok(fixed.all.includes('0,62%')&&fixed.all.includes('0,63%'));
  assert.equal(duo[0].s.total,300000);assert.equal(duo[1].s.total,300000);
  dialog.close();
  // A taxa digitada também segue o arredondamento ao centésimo par.
  const tie=scenario('Taxa digitada',{base:'dc',rate:1.225,months:12});
  window.getPresentationScenario=()=>tie;
  assert.ok(presentOperation());
  const rateInput=tie.rate;
  flow.click();
  const print=await read(true);
  verifyFlow(print,tie);
  assert.ok(print.all.includes('Taxa mensal de 1,22%'));
  assert.equal(tie.rate,rateInput);
  dialog.close();
  const bad=structuredClone(base);bad.s.rows[2].payment=-1;
  assert.equal(downloadGiroFlowPDF(bad),false);assert.equal(downloadGiroPDF(bad),false);
  assert.equal(downloads,9);
  const pair=[panel('Cenário 1'),panel('Cenário 2',{payGrace:true})];
  assert.equal(pair[0].s.rows.length,30);
  assert.equal(pair[1].s.rows.length,36);
  assert.equal(pair[0].s.cost,102793.81);
  assert.equal(pair[1].s.cost,95913.02);
  assert.ok(presentComparison(...pair));
  flow.click();
  const paired=await read(true);
  const titlesAt=paired.data[0].indexOf('Valores em R$');
  assert.deepEqual(paired.data[0].slice(titlesAt+1,titlesAt+3),['Cenário 1','Cenário 2']); // ordem de criação
  for(const item of pair)verifyFlow(paired,item);
  for(const str of ['6 meses','6.880,79','Pagos','Capitalizados','36 meses','11.437,10','10.449,34','CET anual','Total pago'])assert.ok(paired.all.includes(str),str);
  dialog.close();
  // Cinco prazos marcados na Comparação, com taxa e periodicidade próprias, em uma página só.
  const prazos=[[12,1.5,1],[24,1.5,1],[36,1.5,1],[48,1.7,3],[60,1.8,6]].map(([term,rate,period])=>
    panel(term+' meses',{graceMonths:0,term,rate,period,prazo:true}));
  assert.ok(presentComparison(...prazos));
  summary.click();const resumoPrazos=await read(false);
  assert.equal(resumoPrazos.data.length,1);
  flow.click();const fluxoPrazos=await read(true);
  const capa=fluxoPrazos.data[0],de=label=>{const i=capa.indexOf(label);assert.ok(i>0,label);return capa.slice(i+1,i+6)};
  assert.ok(capa.includes('Comparação'));
  assert.deepEqual(de('Valores em R$'),prazos.map(v=>v.name));
  assert.deepEqual(de('Taxa mensal'),prazos.map(v=>giroPct(v.rate)));
  assert.deepEqual(de('Periodicidade'),['Mensal','Mensal','Mensal','Trimestral','Semestral']);
  assert.deepEqual(de('Custo total'),prazos.map(v=>fmt(v.s.cost)));
  assert.deepEqual(de('Total pago'),prazos.map(v=>fmt((cents(v.s.total)+cents(v.s.gross)-cents(v.s.net))/100)));
  assert.deepEqual(de('Regra do IOF'),Array(5).fill('PJ geral'));
  assert.ok(fluxoPrazos.all.includes('IOF PJ geral: 0,38% e diária até 365 dias.'));
  for(const v of prazos)verifyFlow(fluxoPrazos,v);
  dialog.close();
  const more=[
    panel('SAC',{system:'sac',period:3,fee:1,feePct:true,insurancePct:.50,registry:250.55,financed:{fee:true,registry:true,iof:true,insurance:true}}),
    panel('Bullet trimestral',{system:'bullet',period:3}),
    panel('Bullet final',{system:'bullet',period:0}),
    panel('Juros transferidos',{edits:{2:{key:'payment',value:2000,carry:true}}})
  ];
  assert.equal(giroReport(more[3]).interestCount,1);
  assert.equal(giroReport(more[3]).amort.length,29);
  for(const it of more){
    window.getPresentationScenario=()=>it;
    assert.ok(presentOperation());
    flow.click();verifyFlow(await read(true),it);
    dialog.close();
  }
  assert.ok(presentComparison(...more));
  flow.click();
  const options=await read(true);
  for(const item of more)verifyFlow(options,item);
  for(const str of ['2.500,00 (F)','1.250,00 (F)','250,55 (F)','Saldo financiado','Retido na liberação','SAC','Bullet','Juros pagos','juros pendentes','1,00% sobre o bruto','Trimestral'])assert.ok(options.all.includes(str),str);
  dialog.close();
  // O IOF e a carência capitalizada alteram o saldo, sem dupla contagem nas prestações.
  const byPayment=panel('Taxa pela parcela',{term:60,graceMonths:0,feePct:true,fee:.5,
      insurancePct:.1,financed:{fee:true,iof:true,insurance:true},inferred:true});
  Object.assign(byPayment,GiroMath.rateFromPayment({...byPayment,cal:calendarFor(byPayment.city,[],[],true)},5500));
  assert.ok(downloadGiroFlowPDF(byPayment));
  const inferred=await read(true);
  verifyFlow(inferred,byPayment);
  assert.ok(inferred.all.includes('Taxa implícita mensal')&&inferred.all.includes('5.500,00'));
  assert.equal(byPayment.s.total,330000);
  const wide=panel('Prazos longos',{system:'bullet',period:0,term:600,rate:0});
  assert.ok(downloadGiroFlowPDF(wide));
  verifyFlow(await read(true),wide);
  const early=panel('Quitação',{payGrace:true,edits:{1:{key:'payment',value:253875.96}}});
  assert.equal(early.s.rows.length,1);
  assert.equal(early.s.earlyEnd.number,1);
  assert.equal(giroReport(early).prior.length,0);
  assert.ok(downloadGiroFlowPDF(early));
  verifyFlow(await read(true),early);
  const exemption=panel('IOF PJ geral',{amount:100000});
  assert.ok(downloadGiroFlowPDF(exemption));
  const withExtra=await read(true);
  verifyFlow(withExtra,exemption);
  assert.ok(withExtra.all.includes('R$ 8,20 para cada R$ 100.000,00'));
  assert.ok(withExtra.all.includes('Adicional de 0,38%'));
  assert.ok(withExtra.all.includes('IOF total de R$ '+fmt(exemption.s.tax.total)));
  assert.ok(exemption.s.tax.daily>0&&exemption.s.tax.rate===820);
  assert.doesNotMatch(withExtra.all,/IOF zero|Isenção|Diária zero/i);
  console.log('Exportação OK ·',downloads,'PDFs,',pages,'páginas,',entries,'linhas conferidas com carência, ajustes, limites, calendário e seleção.');
})().catch(e=>{console.error(e);process.exitCode=1});
