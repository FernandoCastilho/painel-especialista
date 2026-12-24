// node tests/historico.cjs — o histórico real de ux.js com uma mudança recusada na Comparação.
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'visita.cjs'),'utf8'),end=source.indexOf('let n=0;const eq=');
assert.ok(end>0);
const create=vm.runInNewContext(source.slice(0,end)+'\ncreate',{require,__dirname,process,structuredClone,Intl,Date,console});
const {ctx,val,click,$}=create();
val('date','2026-12-15');val('rate','1,60');val('rate','1,70');
click('undo');assert.equal($('rate').value,'1,60');assert.equal($('redo').disabled,false);
const voltar=ctx.giroGuardarHistorico();
const valor=$('amount').value;$('amount').value='';ctx.update(); // tentativa
$('amount').value=valor;ctx.update();voltar(); // recusada e devolvida
assert.equal($('redo').disabled,false,'o Refazer continua');
let taxas=0;ctx.giroTaxaEmUso=()=>taxas++;
click('undo');assert.equal($('rate').value,'1,50','um clique basta');assert.equal(taxas,1);
click('redo');assert.equal($('rate').value,'1,60');click('redo');assert.equal($('rate').value,'1,70');
console.log('Histórico OK. Mudança recusada não deixa passo, Refazer preservado.');
