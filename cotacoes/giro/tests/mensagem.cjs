// node tests/mensagem.cjs — dados fictícios. Texto do WhatsApp conferido contra o motor.
/* global calendarFor, giroLayout, GiroMath, giroPct */
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
globalThis.window=globalThis;
globalThis.cash=n=>'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
for(const nome of ['estados','locais','referencias','calendar','fluxo','motor','regras','painel','executivo'])
  vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../dist',nome+'.js'),'utf8'),{filename:nome+'.js'});
// As funções do e-mail e da mensagem leem os mesmos nomes da tela.
for(const nome of ['giroFacts','giroReport','giroTotalPaid','giroGrossName'])globalThis[nome]=vm.runInThisContext(nome);
const {giroMensagemZap}=require('../dist/pacote2.js');
const city='Sorocaba - SP',cal=calendarFor(city,[],[],true);
const brl=n=>'R$\u00a0'+n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function caso(extra={}){
  const v=giroLayout({painel:true,name:'Empresa Fictícia',system:'price',term:36,graceMonths:0,period:1,amountKind:'gross',rate:1.5,amount:250000,
    date:'2026-12-16',base:'dc',city,cal,fee:1000,tariff:500,other:0,edits:{},dates:{},cap:0,exceptions:[],prefix:[],...extra});
  const s=GiroMath.solve(v),texto=giroMensagemZap({...v,s});
  assert.doesNotMatch(texto,/undefined|NaN|Infinity|Empresa Fictícia|R\$ /);
  // Total pago: parcelas mais o que foi descontado do valor solicitado na liberação.
  const cents=n=>Math.round(n*100),total=(cents(s.rows.reduce((a,r)=>a+cents(r.payment),0)/100)+cents(s.gross)-cents(s.net))/100;
  assert.ok(texto.includes('Total pago: '+brl(total)),texto);
  assert.ok(texto.includes('Valor líquido: '+brl(s.net)+', com liberação em 16/12/2026'));
  assert.ok(texto.includes('Taxa: '+giroPct(v.rate)+' a.m.')&&texto.includes('(CET): '+giroPct(s.cet,true)+' a.a.'));
  assert.match(texto,/Simulação, sem valor de proposta/);
  return {s,texto,linha:nome=>texto.split('\n').find(l=>l.startsWith(nome))};
}
const em=r=>brl(r.payment)+' em '+r.date;
const price=caso();
assert.equal(price.linha('Prazo'),'Prazo: 36 meses, parcelas mensais (Price)');
assert.equal(price.linha('Primeira parcela'),'Primeira parcela: '+em(price.s.rows[0]));
assert.match(price.linha('Total pago'),/ de encargos descontados na liberação\)$/);
assert.equal(price.linha('Valor solicitado'),'Valor solicitado: '+brl(250000));
const sac=caso({system:'sac',period:3});
assert.match(sac.linha('Prazo'),/parcelas trimestrais \(SAC\)/);assert.equal(sac.linha('Última parcela'),'Última parcela: '+em(sac.s.rows.at(-1)));
const unico=caso({system:'bullet',period:0});
assert.match(unico.linha('Prazo'),/principal e juros no final/);assert.equal(unico.linha('Pagamento único'),'Pagamento único: '+em(unico.s.rows.at(-1)));
const bullet=caso({system:'bullet',period:3});
assert.equal(bullet.linha('Primeiro pagamento'),'Primeiro pagamento, só de juros: '+em(bullet.s.rows[0]));
assert.equal(bullet.linha('Pagamento final'),'Pagamento final: '+em(bullet.s.rows.at(-1)));
const zero=caso({system:'bullet',period:3,rate:0});
assert.equal(zero.linha('Pagamento final'),'Pagamento final: '+em(zero.s.rows.at(-1)));assert.equal(zero.linha('Primeira parcela'),undefined);
const paga=caso({graceMonths:6,payGrace:true});
assert.match(paga.linha('Prazo'),/36 meses no total, sendo 6 de carência$/);
assert.equal(paga.linha('Primeiro pagamento'),'Primeiro pagamento, só de juros: '+em(paga.s.rows[0]));
assert.equal(paga.linha('Primeira parcela com amortização'),'Primeira parcela com amortização: '+em(paga.s.rows[6]));
const somada=caso({graceMonths:6});assert.match(somada.linha('Prazo'),/com juros somados ao saldo$/);
const liquido=caso({amountKind:'net',amount:250000});
assert.equal(liquido.linha('Valor bruto'),'Valor bruto: '+brl(liquido.s.gross));assert.ok(liquido.texto.includes('Valor líquido: '+brl(250000)));
const financiado=caso({financed:{iof:true,fee:true,tariff:true}});assert.doesNotMatch(financiado.linha('Total pago'),/descontados/);
const editado=caso({edits:{1:{key:'payment',value:15000}}});assert.match(editado.texto,/Condições com ajustes, sujeitas a validação/);
console.log('Mensagem do WhatsApp OK. Price, SAC, Bullet, carência, líquido, encargos à vista e financiados.');
