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
 local={};({create,novaAba(){storage={}},aba:()=>storage,aparelho:()=>local,semAparelho(){local=null},encher(){cheio=true},slide(v){noSlide=v},porAba(v){storage=v},porAparelho(v){local=v}})`,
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
 assert.equal(msg(b),'Simulação de 26/12/2026. Liberação atualizada para hoje.');assert.equal(b.$('usarHoje').hidden,true);
 // As contas são as mesmas de quem digita tudo de novo com a data de hoje.
 const limpo=navegador('2027-01-04').create();
 limpo.val('date','2027-01-04');limpo.val('amount','700.000,00');
 assert.equal(resultado(b),resultado(limpo));
 // Até a primeira alteração, a tela diz de quando são os dados.
 assert.equal(msg(n.create()),'Simulação de 26/12/2026.');
 b.val('amount','710.000,00');assert.equal(msg(n.create()),'');
}
// 3. Data escolhida que já passou: fica como estava, avisa e oferece hoje.
{
 const n=navegador(),a=n.create();
 a.val('date','2026-12-30');a.val('amount','700.000,00');
 n.novaAba();n.dia('2027-01-04');
 const b=n.create();
 assert.equal(b.$('date').value,'2026-12-30');
 assert.equal(msg(b),'Simulação de 26/12/2026. A data da liberação já passou.');assert.equal(b.$('usarHoje').hidden,false);
 n.novaAba();const c=n.create(); // ainda avisa ao abrir de novo no mesmo dia
 assert.equal(msg(c),'Simulação de 26/12/2026. A data da liberação já passou.');assert.equal(c.$('usarHoje').hidden,false);
 c.click('usarHoje');
 assert.equal(c.$('date').value,'2027-01-04');assert.equal(c.$('usarHoje').hidden,true);
 assert.equal(msg(c),'Liberação atualizada para hoje.');
 c.click('undo');assert.equal(c.$('date').value,'2026-12-30');
}
// Data futura continua escolhida, sem aviso de vencida.
{
 const n=navegador(),a=n.create();a.val('date','2027-02-10');
 n.novaAba();n.dia('2027-01-04');const b=n.create();
 assert.equal(b.$('date').value,'2027-02-10');assert.equal(msg(b),'Simulação de 26/12/2026.');assert.equal(b.$('usarHoje').hidden,true);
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
for(const ruim of ['{',JSON.stringify({items:[],active:0}),JSON.stringify({dia:20261220,active:0,items:[{id:1,name:7,state:{inputs:Array(11).fill('1'),plan:{}}}]}),JSON.stringify({dia:{},items:'x'}),JSON.stringify({dia:'2026-12-20',active:0,items:[{id:1,name:'x',state:{inputs:Array(11).fill(null),plan:{exceptions:1,financed:3,prazos:7}}}]}),
 JSON.stringify({dia:'2026-12-20',active:0,items:[{id:1,name:'x',state:{inputs:Array(11).fill({}),plan:null}}]})]){
 const n=navegador();n.porAparelho({[LIVRO]:ruim});const a=n.create();
 a.click('newVisit');a.click('visitAccept');assert.ok(a.ctx.current,'abre e calcula');
}
// 10. Sem a cópia do aparelho, vale o de antes: guarda até fechar a aba.
{
 const n=navegador();n.semAparelho();const a=n.create();a.val('amount','300.000,00');
 assert.equal(a.$('scopeStorage').textContent,'Salvo até fechar a aba.');assert.equal(n.create().$('amount').value,'300.000,00');
}
// 11. Data escolhida continua escolhida mesmo que a tela seja aberta justo naquele dia.
{
 const n=navegador(),a=n.create();a.val('date','2026-12-30');
 n.novaAba();n.dia('2026-12-30');n.create();n.novaAba();n.dia('2027-01-04');
 const b=n.create();assert.equal(b.$('date').value,'2026-12-30');assert.equal(b.$('usarHoje').hidden,false);
}
// 12. A mudança da data é dita também quando a tela já tem outra pendência.
{
 const n=navegador(),a=n.create();a.val('date','2026-12-26');a.val('amount','');
 n.novaAba();n.dia('2027-01-04');
 assert.equal(msg(n.create()),'Rascunho incompleto. Simulação de 26/12/2026. Liberação atualizada para hoje.');
}
// 13. Mexer em outro campo ou copiar o cenário não esconde a data vencida; trocar a data, sim.
{
 const n=navegador(),a=n.create();a.val('date','2026-12-28');
 n.novaAba();n.dia('2027-01-04');const b=n.create();
 b.digitou();b.val('amount','800.000,00');assert.equal(b.$('usarHoje').hidden,false);assert.equal(msg(b),'A data da liberação já passou.');
 b.click('newScenario');assert.equal(b.$('usarHoje').hidden,false);
 b.val('date','2027-01-10');assert.equal(b.$('usarHoje').hidden,true);
}
// 14. Só a taxa exata, a parcela informada ou um feriado retirado já contam como simulação feita.
for(const [muda,confere] of [
 [t=>{t.ctx.plan.findRate=true;t.ctx.plan.installment='12.000,00'},t=>t.ctx.plan.installment==='12.000,00'],
 [t=>{t.ctx.plan.exactRate=1.504},t=>t.ctx.plan.exactRate===1.504],
 [t=>{t.ctx.plan.excluded={'Votorantim - SP':['2027-12-08']}},t=>!!t.ctx.plan.excluded]]){
 const n=navegador(),a=n.create();a.val('date','2026-12-26');muda(a);a.ctx.update();
 n.novaAba();n.dia('2027-01-04');const b=n.create();
 assert.ok(confere(b));assert.match(msg(b),/^Simulação de 26/);
}
// 15. Texto livre em qualquer campo não vai para o aparelho, nem um número longo no nome.
{
 const n=navegador(),a=n.create();
 // Valor vazio: a tela real mostra o erro no campo; aqui o motor nem é chamado.
 a.$('city').value='Padaria do João Ltda';a.$('fee').value='cliente João';Object.assign(a.ctx.plan,{findRate:true,installment:'João'});a.val('amount','');
 a.edit();a.$('scenarioName').value='Cenário 12345678000195';a.click('doneName');
 assert.equal(/João|12345678000195/.test(JSON.stringify(n.aparelho())),false);
 assert.equal(JSON.stringify(n.aba()).includes('Padaria do João'),true);
}
// 16. "Simulação de" é o dia da última alteração, mesmo com a aba aberta de um dia para o outro.
{
 const n=navegador(),a=n.create();a.val('amount','300.000,00');n.dia('2026-12-28');a.val('amount','310.000,00');
 n.novaAba();n.dia('2027-01-04');assert.match(msg(n.create()),/^Simulação de 28\/12\/2026/);
}
// 17. Sem espaço para gravar, a simulação antiga não volta como se fosse a última.
{
 const n=navegador(),a=n.create();a.val('amount','300.000,00');n.encher();a.val('amount','400.000,00');
 assert.equal(a.$('scopeStorage').textContent,'Salvo até fechar a aba.');assert.equal(n.aparelho()[LIVRO],undefined);
}
// 18. O slide de apresentação não lê nem grava a cópia do aparelho.
{
 const n=navegador(),a=n.create();a.val('amount','300.000,00');const antes=JSON.stringify(n.aparelho());
 n.novaAba();n.slide(true);const b=n.create();
 assert.equal(b.$('amount').value,'250.000,00');b.val('amount','111,00');assert.equal(JSON.stringify(n.aparelho()),antes);assert.deepEqual(Object.keys(n.aba()),[]);
}
// 19. O slide aberto noutro dia mostra os mesmos números da calculadora que ficou aberta.
{
 const n=navegador(),a=n.create();a.val('date','2026-12-26');a.val('amount','300.000,00');
 n.dia('2026-12-28');n.slide(true);const b=n.create();
 assert.equal(b.$('date').value,'2026-12-26');assert.equal(resultado(b),resultado(a));
}
// E vale também para quem ficou nos valores de exemplo: a data do slide é a da calculadora.
{
 const n=navegador(),a=n.create();a.val('date','2026-12-26');
 n.dia('2026-12-28');n.slide(true);const b=n.create();
 assert.equal(b.$('date').value,'2026-12-26');assert.equal(resultado(b),resultado(a));
}
// 20. Uma alteração feita por botão também encerra o aviso, e ele não volta depois de "Usar hoje".
{
 const n=navegador(),a=n.create();a.val('date','2026-12-20');
 n.novaAba();n.dia('2027-01-04');const b=n.create();b.click('usarHoje');b.ctx.update();assert.equal(msg(b),'');
 const c=navegador(),d=c.create();d.val('amount','300.000,00');c.novaAba();c.dia('2027-01-04');
 const e=c.create();assert.match(msg(e),/^Simulação de/);e.ctx.plan.system='sac';e.ctx.update();assert.equal(msg(e),'');
}
// 21. Recuperar o último valor válido traz a data antiga já com "Usar hoje".
{
 const n=navegador(),a=n.create();a.val('date','2026-12-28');a.$('date').value='';a.val('amount','');
 n.novaAba();n.dia('2027-01-04');const b=n.create();b.click('recoverScenario');
 assert.equal(b.$('date').value,'2026-12-28');assert.equal(b.$('usarHoje').hidden,false);
}
console.log('Memória entre visitas OK. Contas, datas, nomes, abas, limpeza e dado estragado.');
