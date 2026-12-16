/* global cadastroGiro, calendarioAnual, estados, locais, moveis, origensLocais */
/* exported calendarFor */
function easter(y){
 const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
 const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),v=h+l-7*m+114;
 return Date.UTC(y,Math.floor(v/31)-1,v%31+1)
}
const national=['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'];
const br=d=>d.split('-').reverse().join('/');
// Feriados bancários nacionais, calendário FEBRABAN de 2026.
// https://feriadosbancarios.febraban.org.br/  •  https://feriadosbancarios.febraban.org.br/Municipais/Listar
// Datas regionais, pontuais ou contratadas são tratadas separadamente.
function calendarFor(city,extra=[],excluded=[],painel=false){
 const registry=typeof cadastroGiro==='undefined'?null:cadastroGiro, bank=registry?.rows[city]||{};
 const state=city.slice(-2),isDF=state==='DF';
 const yearly=calendarioAnual[city]||{},fixed=locais[city]||[],mobile=moveis[city]||[];
 const approved=new Set(extra),ignored=new Set(excluded),years=new Map(),cache=new Map();
 const region=estados[state]||[],stateRefs=registry?.states[state]||{};
 const ref=(index,label)=>registry?.sources[index]||[label||'Calendário municipal','https://github.com/phsa7/feriados-municipais-br'];
 const dynamic=registry?.dynamic[city];
 function yearData(y){
   if(years.has(y))return years.get(y);
   const base=easter(y),md=n=>new Date(base+n*86400000).toISOString().slice(5,10);
   const common=new Set(national.concat([-48,-47,-2,60].map(md)));
   if(painel)common.add('12-31');
   const rows=new Map(),local=new Set();
   const add=(date,kind,index,projected=false,optional=false)=>{
     if(!date||common.has(date)||rows.has(date))return;
     if(painel&&city==='Maringá - PR'&&date==='08-15')optional=true;
     const iso=y+'-'+date;
     if(new Date(iso+'T00:00:00Z').toISOString().slice(0,10)!==iso)return;
     if(!optional&&(kind==='Municipal'||isDF))local.add(date);
     const [source,url]=ref(index,origensLocais[city]);
     rows.set(date,{iso,kind,source,url,projected,optional,excluded:ignored.has(iso),approved:approved.has(iso)});
   };
   const stateLabel=isDF?'Distrital':'Estadual';
   for(const d of region)add(d,stateLabel,stateRefs[d],y>2026);
   for(const n of moveis[state]||[])add(md(n),stateLabel,stateRefs.movel,y>2026);
   const put=(d,j,projected=false,optional=false)=>add(d,'Municipal',j,projected,optional);
   for(const [d,j] of bank[y]||[])put(d,j);
   for(const d of yearly[y]||[])put(d);
   if(['Paulínia - SP','Vale do Anari - RO','Brejo Alegre - SP'].includes(city)&&y>=2026)put(md(68),dynamic,y>2027);
   for(const n of mobile)put(md(n),dynamic,y!==2026);
   for(const [d,j] of bank.fixa||[])if(y>=2026)put(d,j,true);
   for(const d of fixed)put(d,undefined,y!==2026);
   if(y>=2026)for(const [d,j] of bank.sugestao||[])put(d,j,false,true);
   if(y===2026)for(const [d,j] of bank.sugestao2026||[])put(d,j,false,true);
   if(painel&&city==='Barueri - SP'&&!common.has('03-26')){
     const iso=y+'-03-26';
     local.add('03-26');
     rows.set('03-26',{iso,kind:'Municipal',source:'Calendário do Painel · Barueri',
       url:'https://github.com/FernandoCastilho/painel-especialista/blob/2d96b206761ae18a107194194c9b1da422969af0/cotacoes/src/holidays.js',
       projected:true,optional:false,excluded:ignored.has(iso),approved:approved.has(iso)});
   }
   const obj={common,rows,local};
   years.set(y,obj);
   return obj;
 }
 function off(iso){
   if(cache.has(iso))return cache.get(iso);
   const y=+iso.slice(0,4),md=iso.slice(5),data=yearData(y),d=data.rows.get(md);
   // Nem uma exclusão local pode reabrir um fim de semana ou um feriado nacional.
   const why=data.common.has(md)?'Feriado bancário ou móvel':
    approved.has(iso)?'Data adicional':
    d&&!d.excluded&&!d.optional?'Feriado '+d.kind.toLowerCase():
    [0,6].includes(new Date(iso+'T00:00:00Z').getUTCDay())?'Fim de semana':'';
   cache.set(iso,why);
   return why;
 }
 const fn=iso=>!off(iso);
 const yr=x=>Number.parseInt(String(x||'').slice(0,4),10)||new Date().getUTCFullYear();
 fn.reason=off;
 fn.hasLocalFor=date=>yearData(yr(date)).local.size>0;
 fn.hasLocal=!!(fixed.length||isDF||Object.keys(yearly).length||Object.keys(bank).some(k=>!k.startsWith('sugestao'))||mobile.some(n=>![-2,60,-47,-48].includes(n)));
 fn.entries=y=>[...yearData(yr(y)).rows.values()].sort((a,b)=>a.iso.localeCompare(b.iso));
 fn.custom=iso=>approved.has(iso);
 const recorded=new Map();
 fn.record=(start,end)=>{
   const a=yr(start),b=Math.min(a+61,Math.max(a,yr(end||a))),key=a+'-'+b;
   if(recorded.has(key))return recorded.get(key);
   const sources=new Set(),dates=[],gaps=[],annual=[],projectedYears=[];
   const period=a===b?a:a+'–'+b;
   let projected=false,optional=false;
   for(let y=a;y<=b;y++){
     const rows=fn.entries(y),local=rows.filter(d=>(isDF||d.kind==='Municipal')&&!d.optional);
     if(!local.length)gaps.push(y);
     else if(local.every(x=>x.projected))projectedYears.push(y);
     else annual.push(y);
     const labels=[];
     for(const row of rows){
       if(row.optional){if(!row.approved)optional=true;continue}
       if(row.excluded)continue;
       const dd=br(row.iso.slice(5));
       if(row.projected)projected=true;
       labels.push(dd+' '+row.kind.toLowerCase()+(row.projected?' (projeção)':''));
       sources.add(row.source);
     }
     if(labels.length)dates.push(y+' · '+labels.join(', '));
   }
   const range=list=>list.length>1&&list.at(-1)-list[0]===list.length-1?list[0]+'–'+list.at(-1):list.join(', ');
   let summary;
   if(!annual.length&&!projectedYears.length)summary='Sem datas municipais automáticas em '+period+'.';
   else if(gaps.length)summary='Calendário local parcial. Faltam referências para '+range(gaps)+'.';
   else if(projectedYears.length)summary='Calendário local parcial. Projeções para '+range(projectedYears)+'.';
   else summary=(isDF?'Calendário distrital parcial. ':'Calendário municipal parcial. ')+'Confira as datas de '+period+'.';
   if(optional)summary+=' Há datas a confirmar.';
   const result={summary,sources:[...sources],dates,excluded:[...ignored].sort().map(br),projected,annual,projectedYears,gaps,optional};
   recorded.set(key,result);
   return result;
 };
 fn.summary=(a,b)=>fn.record(a,b).summary;
 fn.descriptionFor=(a,b)=>fn.summary(a,b)+' As datas locais são referências. Confira o calendário da instituição.';
 Object.defineProperty(fn,'description',{get:()=>fn.descriptionFor()});
 return fn;
}
