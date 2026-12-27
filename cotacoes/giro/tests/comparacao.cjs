/* global GiroMath, calendarFor, giroAnnual, giroLayout, giroPct, giroTempoMedio, renderExecutive */
process.chdir(require('node:path').join(__dirname,'../dist'));
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert');
class Elem{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.textContent='';this.className=''}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this[k]=v}
 addEventListener(k,f){this.events[k]=f}
 querySelector(){return null}
 byClass(cls){return this.className.split(' ').includes(cls)?this:this.children.filter(x=>x?.byClass).map(x=>x.byClass(cls)).find(x=>x)}
 str(){return [this.textContent,...this.children.map(x=>x?.str?x.str():x)].join(' ').trim()}
}
globalThis.document={createElement:t=>new Elem(t)};
for(const f of ['estados','locais','referencias','calendar','fluxo','motor','regras','painel','executivo'])vm.runInThisContext(fs.readFileSync(f+'.js','utf8'),{filename:f});
const city='Votorantim - SP',cal=calendarFor(city,[]);
let id=0;
const init={amount:250000,amountKind:'net',rate:1.5,months:48,grace:0,fee:1000,tariff:500,other:0,date:'2026-12-15',cal,base:'du',city,edits:{},dates:{},prefix:[],cap:8000,exceptions:[{date:'2027-03',annual:true,value:5000}],adapt:false};
function create(data){
 const v={name:'Cenário '+(++id),...init,...data};v.s=GiroMath.solve(v);return v;
}
const choices=[create({months:36}),create(),create({months:45,grace:3}),create({adapt:true})];
let renders=0;
function show(args,print=false){
 const t=new Elem('div');
 const before=JSON.stringify(args);
 renderExecutive(t,...args);
 assert.equal(JSON.stringify(args),before);
 const summary=t.byClass('execSummary').str();
 const sorted=args; // ordem de criação, sem ordenar por custo (19/12/2026)
 const table=t.byClass('execScroll').children[0];
 assert.deepEqual(table.children[0].children[0].children.slice(1).map(n=>n.textContent),sorted.map(x=>x.name));
 if(print)console.log(summary);
 assert.ok(!/[N]aN|undefined|[object Object]{1}\.\.\.|null|Infinity/.test(t.str()));
 for(const x of args)assert.ok(t.str().includes(x.name));
 renders++;return [t.str(),summary]
}
const [example,summary]=show(choices,true);
console.log(example);
// IOF diário e adicional formam um único imposto antes do arredondamento.
assert.deepEqual([choices[3].s.cost,choices[1].s.cost],[115093.35,114461.38]);
assert.ok(summary.includes('Só o Cenário 4 respeita os limites informados')&&summary.includes('115.093,35'));
assert.ok(!/menor custo|recomend/i.test(summary));
// Check verde só no menor custo (21/12/2026) e efeito no caixa em bullets.
assert.equal((example.match(/✓/g)||[]).length,1);
const plain={exceptions:[],cap:0};
id=0;
const regular=[create({...plain,months:36}),create(plain),create({...plain,grace:3,months:45})];
const [tie]=show([regular[0],regular[0]]);
assert.equal((tie.match(/✓/g)||[]).length,2);
const fee=create({...plain,fee:2000});
const named=create({name:'Nome com <script> e caracteres & "especiais"'});
const diffLiq=create({amountKind:'gross'});
const invalid=create({cap:5000});
const legacy=create({...plain,months:12});
delete legacy.s.capacity;delete legacy.s.gross;delete legacy.cap;delete legacy.exceptions;
const rows=[...choices,...regular,fee,diffLiq,named,invalid,legacy];
for(const [a,b] of [[regular[0],regular[1]],[regular[1],fee],[choices[0],diffLiq],[choices[0],choices[1]],[choices[0],invalid],[choices[0],named],[legacy,regular[0]],[legacy,choices[0]]])show([a,b],true);
for(const a of rows)for(const b of rows)for(const c of rows){show([a,b,c])}
const infer=base=>{
 const initRate={...plain,amountKind:'gross',base,months:60,fee:0,tariff:0,inferred:true};
 const v=create(initRate);
 Object.assign(v,GiroMath.rateFromPayment(v,5000));
 return v;
};
const monthly=infer('mensal'),du=infer('du'),dc=infer('dc');
const [compareRates,commercial]=show([monthly,du]);
assert(commercial.includes('0,62% a.m.')&&commercial.includes('0,63% a.m.'));
assert(compareRates.includes('Juros anuais equivalentes')&&compareRates.includes('CET anual'));
assert(compareRates.includes(giroPct(giroAnnual(monthly.rate,'mensal'))));
assert(compareRates.includes(giroPct(giroAnnual(du.rate,'du'))));
const [annualDC]=show([dc,du]);
assert(annualDC.includes(giroPct(giroAnnual(dc.rate,'dc'))));
assert(!/\d+,\d{3,}%/.test(compareRates+annualDC));
const [under]=show([create({...plain,rate:.001}),create({...plain,rate:0})]);
assert(under.includes('< 0,01%')&&under.includes('0,00%'));
const panel=opts=>create({...plain,city:'Sorocaba - SP',cal:calendarFor('Sorocaba - SP',[],[],true),base:'dc',amountKind:'gross',
  ...giroLayout({painel:true,term:36,graceMonths:6,period:1,system:'price',...opts})});
const capitalized=panel({}),paid=panel({payGrace:true});
const [graceComparison,memo]=show([capitalized,paid]);
for(const t of ['6.880,79','22.752,23','22,68%','22,91%'])assert(memo.includes(t),memo);
for(const t of ['6 meses','1ª com amortização','11.437,10','10.449,34','36 meses'])assert(graceComparison.includes(t),t);
const sac=panel({system:'sac',period:3,feePct:true,fee:1,insurancePct:.5,registry:300,financed:{registry:true,iof:true}}),
  bullet=panel({system:'bullet',period:6}),one=panel({system:'bullet',period:0});
const [funding]=show([sac,bullet,one,regular[0]]);
for(const t of ['SAC','Bullet','Trimestral','Semestral','Única','Saldo financiado','2.500,00','1.250,00','Registro e avaliação'])assert(funding.includes(t),t);
const [bulletView,bulletText]=show([bullet,one]);
assert(bulletView.includes('Último pagamento')&&bulletView.includes('1ª parcela'));
assert(bulletText.includes('juros periódicos')&&bulletText.includes('pagamento final'));
assert(funding.includes('SAC')&&funding.includes('Último pagamento'));
for(const x of [paid,capitalized,sac,bullet,one])for(const y of [capitalized,sac,bullet,one,monthly])show([x,y]);
console.log('Comparações verificadas',renders);

// No celular, a ordem é a de criação, sem ordenar por custo (19/12/2026).
globalThis.matchMedia=()=>({matches:true});
const mobile=new Elem('div'),unsorted=[choices[3],choices[1],choices[2],choices[0]].map((x,i)=>({...x,id:i+10}));
renderExecutive(mobile,...unsorted);
const ranked=unsorted;
const tables=[];
function visit(node){
 if(node?.tag==='table')tables.push(node);
 for(const child of node?.children||[])visit(child);
}
visit(mobile);
assert.equal(tables.length,3);
for(const table of tables){
 const headers=table.children[0].children[0].children.slice(1);
 assert.deepEqual(headers.map(h=>h.textContent),ranked.map(x=>x.name));
 assert.deepEqual(headers.map(h=>h['data-scenario-id']),ranked.map(x=>String(x.id)));
}
assert.ok(mobile.str().includes('Variações em relação ao '+ranked[0].name));
const costRow=tables[1].children[1].children.find(row=>row.children[0].textContent==='Custo total');
assert.equal(costRow.children[1].str(),'—');
assert.ok(costRow.children.slice(2).every(cell=>/^[+−]|Igual/.test(cell.str())));

// Contraste Efeito no caixa: bullets herdam a cor do bloco (claro e escuro), nunca branco fixo.
const cssExec=fs.readFileSync('executivo.css','utf8'),cssCen=fs.readFileSync('cenarios23.css','utf8');
assert.ok(/\.execBullets\{[^}]*color:inherit/.test(cssExec),'bullets devem herdar a cor');
assert.ok(!/\.execBullets\{[^}]*color:#f5f8ff/.test(cssExec),'bullets sem branco fixo');
assert.ok(cssCen.includes(':is(.execBullets,.execBullets li){color:inherit}'),'cenários: bullets herdam cor do bloco claro');
console.log('Contraste bullets Efeito no caixa verificado');
// Duas cotações de 36 meses: a frase fala em cotação e não diz que o prazo mudou.
{
  const painel={...init,painel:true,base:'dc',amount:1e6,amountKind:'gross',graceMonths:0,system:'price',period:1,fee:0,tariff:0,other:0,registry:0,insurancePct:0,financed:{},taxMode:'pj',cap:0,exceptions:[]};
  const cotar=(term,rate,name)=>{const op=giroLayout({...painel,rate},term),v={...op,name,prazo:true,term};v.s=GiroMath.solve(op);return v};
  const ler=itens=>{const t=new Elem('div');renderExecutive(t,itens);return t.byClass('execSummary').str()};
  const duas=ler([cotar(36,1.5,'36 meses a 1,50% a.m.'),cotar(36,1.7,'36 meses a 1,70% a.m.')]);
  assert.match(duas,/A cotação de 36 meses a 1,70% a\.m\. custa R\$\s[\d.,]+ a mais que a cotação de 36 meses a 1,50% a\.m\./);
  assert.match(duas,/O prazo é o mesmo\. Muda a taxa\./);assert.doesNotMatch(duas,/Além do prazo|a\.m\.\./);
  const tres=ler([cotar(36,1.5,'36 meses a 1,50% a.m.'),cotar(36,1.7,'36 meses a 1,70% a.m.'),cotar(48,1.5,'48 meses')]);
  assert.match(tres,/Além do prazo, muda a taxa/);assert.doesNotMatch(tres,/a\.m\.\.|undefined/);
  assert.match(ler([cotar(36,1.5,'36 meses'),cotar(48,1.5,'48 meses')]),/O prazo de 48 meses/);
  console.log('Duas cotações do mesmo prazo OK.');
}
// Na tela (27/12/2026): CET em uma linha, três vistos e a frase quando CET e total discordam.
{
  const painel={...init,painel:true,base:'dc',city:'Sorocaba - SP',cal:calendarFor('Sorocaba - SP',[],[],true),amount:1e6,amountKind:'gross',graceMonths:0,system:'price',fee:0,tariff:0,other:0,registry:0,insurancePct:0,financed:{},taxMode:'pj',cap:0,exceptions:[]};
  const criar=(name,o={})=>{const op=giroLayout({...painel,period:1,rate:1.5,...o},o.term||36),v={...op,name,term:o.term||36};v.s=GiroMath.solve(op);return v};
  const tela=(...itens)=>{const t=new Elem('div');t.id='executiveView';renderExecutive(t,...itens);return t};
  const linhas=t=>{const tb=t.byClass('execScroll').children[0];return Object.fromEntries(tb.children[1].children.map(r=>[r.children[0].textContent,r.children.slice(1).map(c=>c.str().replace(/\s+/g,' ').trim())]))};
  const mensal=criar('Mensal'),tri=criar('Trimestral',{period:3}),t=tela(mensal,tri),l=linhas(t);
  assert.deepEqual(Object.keys(l).slice(-3),['Custo total','Total pago','CET a.a. (a.m.)']);assert.ok(!('CET anual' in l));
  const cet=x=>giroPct(x.s.cet,true)+' ('+giroPct(x.s.monthly,true)+')';
  assert.deepEqual(l['CET a.a. (a.m.)'],[cet(mensal),'✓ '+cet(tri)]);
  assert.deepEqual(l['Total pago'].map(v=>v.startsWith('✓ ')),[true,false]);
  assert.deepEqual(l['Custo total'].map(v=>v.startsWith('✓ ')),[true,false]);
  const nomes=[],ver=n=>{if(n?.className==='execCheck')nomes.push([n.role,n['aria-label']]);for(const c of n?.children||[])ver(c)};ver(t);
  assert.deepEqual(nomes,[['img','menor custo total'],['img','menor total pago'],['img','menor CET']]);
  assert.ok(!t.str().includes('CET mensal'),'o CET ao mês não se repete nos detalhes');
  // A frase usa o prazo médio do caso e só culpa o IOF quando a taxa é a mesma.
  const frase=x=>x.byClass('execPorque')?.str().replace(/ +/g,' ')||'';
  assert.match(frase(t),/Por que o CET é menor se o total pago é maior\? Em “Trimestral”, o cliente fica mais tempo com o dinheiro: em média 2\d,\d meses, contra 2\d,\d meses\. Por isso paga mais juros em reais\. Já o IOF, cobrado uma vez, se divide por mais tempo e pesa menos no CET\./);
  assert.match(frase(tela(criar('Cenário 1',{tariff:3000}),criar('Cenário 2',{tariff:3000,term:48}))),/No Cenário 2, .*Já o IOF e os custos, cobrados uma vez/);
  assert.match(frase(tela(mensal,criar('Longo',{term:48,rate:1.4}))),/A taxa de juros também é menor\./);
  // Sem prova do motivo, a frase só explica o que cada número mede.
  const outro=frase(tela(mensal,criar('Maior',{amount:2e6,rate:1.4})));
  assert.match(outro,/O total pago mostra quantos reais saem do caixa/);assert.doesNotMatch(outro,/mais tempo|IOF/);
  // Taxa maior ou custo menor na opção de CET menor: a frase não culpa só o tempo nem divide custo que não existe.
  const taxaMaior=frase(tela(criar('A',{rate:2}),criar('B',{fee:80000})));
  assert.match(taxaMaior,/O total pago mostra/);assert.doesNotMatch(taxaMaior,/Por isso|se divide/);
  const semCusto=frase(tela(criar('A'),criar('B',{term:35,fee:5000})));
  assert.match(semCusto,/Por isso paga mais juros em reais\. Os custos também são menores\.$/);
  // Varredura: sempre que a frase dá um motivo, os dados do caso o sustentam.
  let motivos=0;
  const lote=[];for(const rate of [1.2,1.5,2])for(const term of [12,24,36,48])for(const period of [1,3])for(const o of [{},{fee:20000},{tariff:3000,financed:{iof:true}},{system:'sac'},{system:'bullet',period:0},{graceMonths:6,payGrace:true},{graceMonths:6}])lote.push(criar(['x',rate,term,period,JSON.stringify(o)].join(' '),{rate,term,period,...o}));
  for(let i=0;i<lote.length;i++)for(let k=1;k<lote.length;k+=11){
    const y=lote[(i+k)%lote.length],x=lote[i],f=frase(tela(x,y));if(!f)continue;
    const [m,n]=x.s.cet<y.s.cet?[x,y]:[y,x],pago=v=>v.s.total+(v.s.gross-v.s.net);
    assert(m.s.cet<n.s.cet&&pago(m)>pago(n),'só quando CET e total discordam');
    if(!f.includes('Por isso'))continue;
    motivos++;assert(m.rate<=n.rate&&m.s.interest>n.s.interest&&giroTempoMedio(m).medio>giroTempoMedio(n).medio);
    if(f.includes('se divid'))assert(m.rate===n.rate&&m.s.cost-m.s.interest>0&&(m.s.cost-m.s.interest)/giroTempoMedio(m).medio<(n.s.cost-n.s.interest)/giroTempoMedio(n).medio);
    if(f.includes('custos também'))assert(m.s.cost-m.s.interest-m.s.tax.total<n.s.cost-n.s.interest-n.s.tax.total);
  }
  assert(motivos>50,'casos com motivo: '+motivos);
  // Quando os dois números apontam para a mesma opção, ou empatam, não há frase.
  assert.equal(frase(tela(mensal,criar('Caro',{rate:1.9}))),'');
  const igual=tela(mensal,criar('Igual'));assert.equal(frase(igual),'');
  assert.deepEqual(linhas(igual)['CET a.a. (a.m.)'].map(v=>v.startsWith('✓ ')),[true,true],'empate marca os dois');
  // Apresentação e PDF usam a mesma função fora da tela e continuam como estavam.
  const fora=new Elem('div');renderExecutive(fora,mensal,tri);const f=linhas(fora);
  assert.deepEqual(f['CET anual'],[mensal,tri].map(x=>giroPct(x.s.cet,true)));assert.ok(!f['Total pago'].join().includes('✓'));
  assert.equal(frase(fora),'');assert.ok(fora.str().includes('CET mensal'));
  assert.doesNotMatch(t.str(),/vencedor|recomend|melhor|mais barat/i);
  console.log('CET em uma linha, vistos e frase do CET OK.');
}
