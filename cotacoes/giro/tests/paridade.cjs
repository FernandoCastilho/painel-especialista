// Compara o novo Giro e o motor compartilhado do Painel nas condições em comum.
// Valores fictícios, sem dados do usuário. Execute com node giro/tests/paridade.cjs.
/* global calendarFor, giroLayout, GiroMath, giroPct */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

for (const name of ['estados','locais','referencias','calendar','fluxo','motor','painel','regras']) {
  const file = path.join(__dirname, '../dist', name + '.js');
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), {filename: file});
}
const cents = amount => Math.round(amount*100);
const cities = {
  BR:'Nacional - BR', SP:'São Paulo - SP', CPS:'Campinas - SP', SOR:'Sorocaba - SP',
  BAR:'Barueri - SP', MG:'Belo Horizonte - MG', PR:'Curitiba - PR',
  LDA:'Londrina - PR', MGA:'Maringá - PR', CVL:'Cascavel - PR'
};
const terms = [
  // Prazo, carência, periodicidade, sistema e juros pagos na carência
  [36,0,1,'price',false], [48,6,1,'price',true], [24,3,3,'sac',true],
  [36,4,4,'price',false], [24,6,6,'sac',false], [60,0,1,'sac',false],
  [12,0,0,'bullet',false], [36,0,3,'bullet',false], [12,0,2,'price',false]
];
function addMonths(start, n) {
  const date = new Date(start);
  const due = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1+n,0));
  due.setUTCDate(Math.min(due.getUTCDate(),date.getUTCDate()));
  return due.toISOString().slice(0,10);
}
async function check() {
  const {giroConta} = await import('../../src/giroConta.js');
  const {isBusinessDayAll, paymentCalendars} = await import('../../src/holidays.js');
  const {pracaCalendars} = await import('../../src/pracaContrato.js');
  let cases = 0, rows = 0;
  for (const [key,city] of Object.entries(cities)) {
    const cal = calendarFor(city,[],[],true);
    const calendars = pracaCalendars(key), payment = paymentCalendars(calendars);
    for (let day=0; day<2200; day++) {
      const iso = new Date(Date.UTC(2026,0,1+day)).toISOString().slice(0,10);
      assert.equal(cal(iso),isBusinessDayAll(iso,payment),city+' · '+iso);
    }
    for (const [term,graceMonths,period,system,payGrace] of terms)
    for (const date of ['2026-12-16','2026-12-31','2027-01-25','2027-02-28'])
    for (const [amount,rate,financeIof] of [[250000,1.5,false],[23032.44,1.1352,true],[255772.53,0,false]]) {
      const label = [city, date, term, system, period, graceMonths, amount, rate].join(' · ');
      const fee = 265.21, tariff = 565.11;
      const bullet = system === 'bullet';
      const ref = giroConta({
        value:amount, n:bullet?1:(term-graceMonths)/period, rate, system, start:date,
        firstDue:addMonths(date,bullet?term:graceMonths+period), fees:fee, financedFees:tariff,
        financeIof, calendars, periodicidade:period, jurosNaCarencia:payGrace
      });
      assert.ok(ref.ok,label+' · '+ref.error);
      const op = giroLayout({
        amount, amountKind:'gross', fee, tariff, financed:{tariff:true,iof:financeIof},
        rate, term, system, period, graceMonths, payGrace, taxMode:'pj', base:'dc', painel:true, cal, date
      });
      const result = GiroMath.solve(op);
      assert.deepEqual(
        [result.net,result.cost,result.interest,result.tax.total,result.capitalizedGrace,result.total],
        [ref.net,ref.cost,ref.interest,ref.iof,ref.capitalizedGrace,ref.paid],label);
      assert.equal(giroPct(result.cet,true),giroPct(ref.cet*100,true),label);
      assert.equal(result.rows.length,ref.rows.length,label);
      let pv = 0;
      result.rows.forEach((r,i)=>{
        const old = ref.rows[i];
        assert.deepEqual([r.iso,r.payment,r.principal,r.interest,r.balance,cents(r.taxBase)],
          [old.date,old.payment,old.amortization,old.interest,old.balance,cents(old.originalAmortization)],label);
        const days = (Date.parse(r.iso)-Date.parse(date))/86400000;
        pv += r.payment/(1+result.cet/100)**(days/365);
      });
      assert.ok(Math.abs(pv-result.net)<0.001,label+' · CET incompatível com o líquido');
      cases++;
      rows += result.rows.length;
    }
  }
  console.log('Paridade com o Painel · '+cases+' operações, '+rows+' parcelas e '+Object.keys(cities).length+' praças.');
}
check().catch(error=>{console.error(error);process.exitCode=1;});
