/* global GiroMath, calendarFor, giroAnnual, giroPct, giroPctCents */
// Casos públicos com entrada igual a zero e hipóteses de contrato explicitadas.
// As taxas são pontos percentuais, sem arredondamento antes de gerar as parcelas.
const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
process.chdir(require('node:path').join(__dirname,'../dist'));
for(const n of ['estados','locais','referencias','calendar','fluxo','motor'])vm.runInThisContext(fs.readFileSync(n+'.js','utf8'));
const base={amountKind:'gross',amount:1290,months:4,grace:0,rate:1.99,date:'2026-12-15',cal:calendarFor('Votorantim - SP'),base:'mensal'};
const solve=p=>GiroMath.solve({...base,...p});
const inferred=(p,v)=>GiroMath.rateFromPayment({...base,...p},v);
// https://www.bcb.gov.br/pre/calculo/calc_financiamento/default.asp?frame=1
const pmt=solve({});
assert.deepEqual(pmt.rows.map(r=>r.payment),Array(4).fill(338.70));
assert.equal(pmt.total,1354.80);
assert.equal(giroPct(inferred({amount:750,months:10},86).rate),'2,57%');
assert.equal(GiroMath.reverse({...base,amount:2000,rate:1,cap:261.50},'term').months,8);
// IN BCB 83, art. 2º. Com IOF PJ geral fixo (19/12/2026), o líquido do bruto
// 1.080 cai para 970,38 (IOF 29,62); para líquido 1.000 o bruto sobe a 1.110,45.
// https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=83&tipo=Instru%C3%A7%C3%A3o+Normativa+BCB
{
 const s=solve({amountKind:'gross',amount:1080,rate:1,months:24,other:80});
 assert.equal(s.net,970.38);assert.equal(s.gross,1080);assert.equal(s.tax.total,29.62);
 assert.equal(s.total,1220.16);assert(s.rows.every(row=>row.payment===50.84));
 assert.equal(s.cost,249.78);assert.equal(s.paid,s.total);
 const n=solve({amountKind:'net',amount:1000,rate:1,months:24,other:80});
 assert.equal(n.net,1000);assert.equal(n.gross,1110.45);assert.equal(n.tax.total,30.45);
 assert.equal(n.total,1254.48);assert(n.rows.every(row=>row.payment===52.27));
 assert.equal(n.cost,254.48);assert.equal(n.paid,n.total);
 assert.equal(giroPct(giroAnnual(1,'mensal')),'12,68%');
}
const regular=solve({amount:250000,months:60,rate:0.62});
assert.equal(regular.payment,5002.36);
const sample=inferred({amount:250000,months:60},5000);
assert.equal(giroPct(sample.rate),'0,62%');
assert.equal(sample.s.payment,5000);assert.equal(sample.s.total,300000);
assert.equal(giroPct(giroAnnual(sample.rate,'mensal')),'7,68%');
const dated=inferred({amount:250000,months:60,base:'du',fee:1000,tariff:500},5000);
assert.equal(giroPct(dated.rate),'0,63%');
assert.equal(dated.s.tax.total,7851.24);
assert.equal(giroPct(dated.s.cet,true),'9,41%');
assert.equal(giroPct(dated.s.monthly,true),'0,75%');
assert.equal(dated.s.net,240648.76);assert.equal(dated.s.cost,59351.24);
const pv=dated.s.rows.reduce((s,r)=>s+r.payment/Math.pow(1+dated.s.cet/100,(Date.parse(r.iso)-Date.parse(base.date))/86400000/365),0);
assert(Math.abs(pv-dated.s.net)<1e-5);
for(const [v,want] of [[0,'0,00%'],[0.0001,'< 0,01%'],[18.225,'18,22%'],[18.235,'18,24%'],[18.2250000001,'18,23%'],[18.2349999999,'18,23%']])assert.equal(giroPct(v),want);
// CMN 4.881, art. 4º, parágrafo único. Exercite empates nas raízes e na apresentação.
for(let i=0;i<2000;i++){
 const cents=i+(i%2),odd=i*2+1,rate=odd/200;
 const a=solve({amount:20000,months:1,rate,dates:{1:'2027-12-15'}});
 // CET inclui o IOF PJ geral: confere pela equação do valor presente (365 dias).
 assert.ok(Math.abs(a.rows[0].payment/(1+a.cet/100)-a.net)<1e-6);
 assert.ok(a.cet>rate&&a.tax.rate===820);
 assert.equal(giroPctCents(inferred({amount:20000,months:1},20000+odd).rate),cents);
 const amount=(40000+odd)*20000/100, level=(20000+odd)**2/100;
 const b=solve({amount,months:2,rate,dates:{1:'2027-12-15',2:'2028-12-14'}});
 const pvB=b.rows.reduce((s,r)=>s+r.payment/Math.pow(1+b.cet/100,(Date.parse(r.iso)-Date.parse(base.date))/86400000/365),0);
 assert.ok(Math.abs(pvB-b.net)<1e-4);
 assert.equal(giroPctCents(inferred({amount,months:2},level).rate),cents);
}
console.log('Referências BCB, 8.000 arredondamentos e cenários do PDF OK.');
