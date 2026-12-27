// Lembrar a simulação entre visitas: usa o DOM e o motor reais do teste de visita,
// com a cópia da aba, a cópia do aparelho e o dia controlados aqui.
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'visita.cjs'),'utf8');
const end=source.indexOf('let n=0;const eq=');
assert.ok(end>0,'Confira a inicialização do teste de visita');
function navegador(dia='2026-12-26'){
 let agora=dia;
 class Dia extends Date{constructor(...a){if(a.length)super(...a);else super(agora+'T15:00:00Z')}}
 const n=vm.runInNewContext(source.slice(0,end)+`
 local={};({create,novaAba(){storage={}},aba:()=>storage,aparelho:()=>local,semAparelho(){local=null},porAba(v){storage=v},porAparelho(v){local=v}})`,
 {require,__dirname,process,structuredClone,Intl,Date:Dia,console});
 return {...n,dia(d){agora=d}}
}
const LIVRO='giro.book.v3',lido=n=>JSON.parse(n.aparelho()[LIVRO]);
const msg=t=>t.$('scenarioMessage').textContent;
const resultado=t=>{const s=t.ctx.current;return JSON.stringify([s.payment,s.total,s.cost,s.tax.total,s.net,s.cet,s.monthly,s.rows])};

// 1. Fechar a aba e abrir de novo, no mesmo dia: tudo volta e as contas são idênticas.
{
 const n=navegador(),a=n.create();
 a.val('date','2026-12-26');a.val('amount','2.500.000,00');a.val('months','48');a.val('grace','6');a.val('rate','1,75');a.val('fee','1.000,00');a.val('city','Sorocaba - SP');
 Object.assign(a.ctx.plan,{system:'sac',payGrace:true,insurancePct:'0,30',financed:{iof:true}});a.ctx.update();
 a.click('newScenario');a.val('months','24');
 assert.equal(a.$('scopeStorage').textContent,'Salvo neste aparelho.');
 const contas=[resultado(a)];a.tab(0);contas.push(resultado(a));
 n.novaAba();
 const b=n.create();
 assert.equal(b.book.items.length,2);assert.equal(b.$('amount').value,'2.500.000,00');
 assert.equal(b.$('months').value,'48');assert.equal(b.$('city').value,'Sorocaba - SP');assert.equal(b.ctx.plan.system,'sac');
 assert.equal(resultado(b),contas[1]);b.tab(1);assert.equal(b.$('months').value,'24');assert.equal(resultado(b),contas[0]);
 assert.equal(b.$('usarHoje').hidden,true);
}
// 2. Outro dia: a data que era "hoje" acompanha o dia, com aviso que sai ao digitar.
{
 const n=navegador(),a=n.create();
 a.val('date','2026-12-26');a.val('amount','700.000,00');
 n.novaAba();n.dia('2027-01-04');
 const b=n.create();
 assert.equal(b.$('amount').value,'700.000,00');assert.equal(b.$('date').value,'2027-01-04');
 assert.equal(msg(b),'Dados de 26/12/2026. Liberação atualizada para hoje.');assert.equal(b.$('usarHoje').hidden,true);
 // As contas são as mesmas de quem digita tudo de novo com a data de hoje.
 const limpo=navegador('2027-01-04').create();
 limpo.val('date','2027-01-04');limpo.val('amount','700.000,00');
 assert.equal(resultado(b),resultado(limpo));
 // Recarregar no mesmo dia não repete o aviso.
 assert.equal(msg(n.create()),'');
}
// 3. Data escolhida que já passou: fica como estava, avisa e oferece hoje.
{
 const n=navegador(),a=n.create();
 a.val('date','2026-12-30');a.val('amount','700.000,00');
 n.novaAba();n.dia('2027-01-04');
 const b=n.create();
 assert.equal(b.$('date').value,'2026-12-30');
 assert.equal(msg(b),'Dados de 26/12/2026. A data da liberação já passou.');assert.equal(b.$('usarHoje').hidden,false);
 n.novaAba();const c=n.create(); // ainda avisa ao abrir de novo no mesmo dia
 assert.equal(msg(c),'A data da liberação já passou.');assert.equal(c.$('usarHoje').hidden,false);
 c.click('usarHoje');
 assert.equal(c.$('date').value,'2027-01-04');assert.equal(c.$('usarHoje').hidden,true);
 assert.equal(msg(c),'Liberação atualizada para hoje.');
 c.click('undo');assert.equal(c.$('date').value,'2026-12-30');
}
// Data futura continua escolhida, sem aviso de vencida.
{
 const n=navegador(),a=n.create();a.val('date','2027-02-10');
 n.novaAba();n.dia('2027-01-04');const b=n.create();
 assert.equal(b.$('date').value,'2027-02-10');assert.equal(msg(b),'Dados de 26/12/2026.');assert.equal(b.$('usarHoje').hidden,true);
}
// 4. Com primeira amortização ou parcela ajustada, a data não muda sozinha.
for(const ajuste of [t=>{t.ctx.plan.firstDue='2027-02-15'},t=>{t.ctx.changes={k:{2:{key:'payment',value:50000}}}}]){
 const n=navegador(),a=n.create();a.val('date','2026-12-26');ajuste(a);a.ctx.update();const antes=resultado(a);
 n.novaAba();n.dia('2027-01-04');const b=n.create();
 assert.equal(b.$('date').value,'2026-12-26');assert.equal(resultado(b),antes);assert.equal(b.$('usarHoje').hidden,false);
}
// 5. Quem não mexeu em nada começa do zero, sem aviso.
{
 const n=navegador();n.create().val('date','2026-12-26');n.novaAba();n.dia('2027-01-04');const b=n.create();
 assert.equal(b.$('date').value,'2027-01-04');assert.equal(msg(b),'');
}
// 6. O nome digitado não vai para a cópia do aparelho; na aba ele continua.
{
 const n=navegador(),a=n.create();
 a.click('newScenario');a.edit();a.$('scenarioName').value='Padaria do João';a.click('doneName');a.val('amount','300.000,00');
 assert.equal(JSON.stringify(n.aparelho()).includes('Padaria'),false);assert.equal(JSON.stringify(n.aba()).includes('Padaria'),true);
 assert.deepEqual(Array.from(lido(n).items,it=>it.name),['Cenário 1','Cenário 2']);
 assert.equal(n.create().book.items[1].name,'Padaria do João');
 n.novaAba();assert.equal(n.create().book.items[1].name,'Cenário 2');
}
// 7. Nova visita apaga também a cópia do aparelho.
{
 const n=navegador(),a=n.create();a.val('amount','987.654,00');a.click('newVisit');a.click('visitAccept');
 assert.equal(JSON.stringify([n.aba(),n.aparelho()]).includes('987.654'),false);
 n.novaAba();assert.equal(n.create().$('amount').value,'250.000,00');
}
// 8. Duas abas abertas não se misturam: cada uma recarrega a própria simulação.
{
 const n=navegador(),a=n.create();a.val('amount','100.000,00');const abaA=n.aba();
 n.novaAba();const b=n.create();b.val('amount','900.000,00');
 n.porAba(abaA);assert.equal(n.create().$('amount').value,'100.000,00');
}
// 9. Dado estragado não impede a calculadora de abrir.
for(const ruim of ['{',JSON.stringify({items:[],active:0}),JSON.stringify({dia:'2026-12-20',active:0,items:[{id:1,name:'x',state:{inputs:Array(11).fill(null),plan:{exceptions:1,financed:3,prazos:7}}}]}),
 JSON.stringify({dia:'2026-12-20',active:0,items:[{id:1,name:'x',state:{inputs:Array(11).fill({}),plan:null}}]})]){
 const n=navegador();n.porAparelho({[LIVRO]:ruim});const a=n.create();
 a.click('newVisit');a.click('visitAccept');assert.ok(a.ctx.current,'abre e calcula');
}
// 10. Sem a cópia do aparelho, vale o de antes: guarda até fechar a aba.
{
 const n=navegador();n.semAparelho();const a=n.create();a.val('amount','300.000,00');
 assert.equal(a.$('scopeStorage').textContent,'Salvo até fechar a aba.');assert.equal(n.create().$('amount').value,'300.000,00');
}
console.log('Memória entre visitas OK. Contas, datas, nomes, abas, limpeza e dado estragado.');
