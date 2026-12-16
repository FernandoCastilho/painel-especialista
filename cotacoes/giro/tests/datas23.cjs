const assert=require('node:assert/strict');
const {parseBR,display}=require('../dist/datas23.js');
for(const value of ['15/12/2026','15122026','15.12.2026','2026-12-15'])assert.equal(parseBR(value),'2026-12-15');
for(const value of ['29/02/2027','31/11/2027','00/02/2027','30/13/2027','02/29/2028','21/10/27','1234',''])assert.equal(parseBR(value),'');
assert.equal(parseBR('1/2/2027'),'2027-02-01');
assert.equal(display('2028-02-29'),'29/02/2028');
for(let i=0;i<366;i++){
  const day=new Date(Date.UTC(2028,0,i+1)).toISOString().slice(0,10);
  assert.equal(parseBR(display(day)),day);
}
console.log('Datas brasileiras · 366 dias, ano bissexto, digitação, colagem e rejeições OK.');
