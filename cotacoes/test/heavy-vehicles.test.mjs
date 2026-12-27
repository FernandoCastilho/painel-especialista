import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {latestCarta,parseHeavyOverview,refreshHeavy} from '../scripts/heavy-vehicles-lib.mjs'
import {normalizeHeavy} from '../src/heavyVehicles.js'
import {SETORES,parseSetor} from '../src/insumos.js'
import {TEMAS,relevanteTema} from '../scripts/temas-lib.mjs'
import {indexSearchData,searchDocuments} from '../src/globalSearch.js'
const text=await readFile(new URL('./fixtures/heavy-overview.txt',import.meta.url),'utf8'),now=Date.parse('2026-11-04T15:00:00Z'),sourceUrl='https://www.anfavea.com.br/cartas/carta485.pdf'
const parsed=()=>parseHeavyOverview(text,{sourceUrl,now})
test('ANFAVEA: referência, seis séries e ordem visual das variações conferidas na página 3',()=>{const d=parsed();assert.equal(d.period,'2026-09');assert.equal(d.edition,485);assert.equal(d.indicators.length,6);assert.equal(d.indicators[0].current.value,10200);assert.equal(d.indicators[4].current.value,354);assert.equal(d.indicators[4].current.rounding,0);assert.equal(d.indicators[0].current.rounding,100);assert.equal(d.indicators[2].monthPct,-1.3);assert.equal(d.indicators[2].yearPct,15);assert.equal(d.indicators[5].monthPct,-23.3);assert.equal(d.indicators[5].yearPct,-48.9)})
test('ANFAVEA: formato incompleto, número incoerente, data futura e origem inválida falham fechados',()=>{assert.throws(()=>parseHeavyOverview(text.replace('10,2mil','50,2mil'),{sourceUrl,now}),/incompatível/);assert.throws(()=>parseHeavyOverview(text.slice(0,300),{sourceUrl,now}));assert.throws(()=>parseHeavyOverview(text,{sourceUrl,now:1}),/futura/);assert.throws(()=>normalizeHeavy({...parsed(),sourceUrl:'javascript:alert(1)'}));assert.throws(()=>normalizeHeavy({...parsed(),indicators:Array(6).fill(parsed().indicators[0])}),/Cobertura/)})
test('ANFAVEA: seleção do PDF é restrita ao domínio oficial',()=>{assert.equal(latestCarta('<a href="'+sourceUrl+'">Outubro</a><a href="https://evil.test/carta999.pdf">x</a>'),sourceUrl);assert.throws(()=>latestCarta('sem carta'))})
test('ANFAVEA: falha preserva contagens e data válida; sem histórico permanece indisponível',async()=>{const previous=parsed(),failed=await refreshHeavy({previous,now:now+90000000,fetchImpl:async()=>({ok:false,status:503})});assert.equal(failed.generatedAt,now);assert.deepEqual(failed.indicators,previous.indicators);assert.ok(failed.stale);assert.equal(failed.checkedAt,now+90000000);const missing=await refreshHeavy({fetchImpl:async()=>{throw new Error('rede')}});assert.equal(missing.generatedAt,null);assert.equal(missing.status,'unavailable');assert.deepEqual(missing.indicators,[])})
test('ANFAVEA: TTL, mesmo PDF e nova extração têm relógios separados',async()=>{const previous=parsed();assert.equal(await refreshHeavy({previous,now:now+1,fetchImpl:()=>{throw new Error('não consultar')}}),previous);const buf=Buffer.from('%PDF-fixture'),sha256=createHash('sha256').update(buf).digest('hex');const fetchImpl=async ()=>({ok:true,text:async()=>'<a href="'+sourceUrl+'">x</a>',arrayBuffer:async()=>buf});const same=await refreshHeavy({previous:{...previous,sha256},now:now+90000000,fetchImpl,extractPdf:()=>{throw new Error('não extrair')}});assert.equal(same.generatedAt,now);assert.equal(same.checkedAt,now+90000000);const fresh=await refreshHeavy({now,fetchImpl,extractPdf:()=>({text,page:3})});assert.equal(fresh.period,'2026-09');assert.equal(fresh.generatedAt,now)})
test('Pesados: setor, filtro econômico e busca cobrem o novo assunto',()=>{assert.equal(parseSetor('veiculos-pesados'),'veiculos-pesados');assert.equal(SETORES.find(s=>s.id==='veiculos-pesados').grupo,'Produção e consumo');const tema=TEMAS.find(t=>t.id==='veiculos-pesados');assert.ok(relevanteTema(tema,'Anfavea: produção de caminhões cresce'));assert.ok(!relevanteTema(tema,'Acidente com ônibus em rodovia deixa feridos'));assert.ok(!relevanteTema(tema,'Produção de automóveis cresce'));const docs=indexSearchData('heavy-vehicles.json',parsed(),'setores/veiculos-pesados','Veículos pesados ANFAVEA').docs;assert.ok(searchDocuments(docs,'CAMINHOES').length);assert.ok(docs.every(d=>d.route==='setores/veiculos-pesados'))})

test('ANFAVEA: precisão de milhares e edição são explícitas',()=>{const fine=parseHeavyOverview(text.replace('10,2mil','10,20mil'),{sourceUrl,now});assert.equal(fine.indicators[0].current.rounding,10);assert.throws(()=>parseHeavyOverview(text.replace('OUT 2026','XYZ 2026'),{sourceUrl,now}),/Edição/);assert.throws(()=>parseHeavyOverview(text.replace('354','3.54'),{sourceUrl,now}),/inteira/)})

test('ANFAVEA: edições 486 e 487, com contagens de ônibus soltas no fim da página, voltam ao lugar certo',async()=>{
 const ler=async n=>parseHeavyOverview(await readFile(new URL(`./fixtures/heavy-overview-${n}.txt`,import.meta.url),'utf8'),{sourceUrl:`https://www.anfavea.com.br/cartas/carta${n}.pdf`,now:Date.parse('2026-12-27T12:00:00Z')})
 const de=(d,s,m)=>{const i=d.indicators.find(x=>x.segment===s&&x.metric===m);return [i.current,i.previousMonth,i.previousYear,i.yearToDate,i.previousYearToDate].map(x=>x.value)}
 const out=await ler(486),nov=await ler(487)
 assert.equal(out.period,'2026-10');assert.equal(nov.period,'2026-11')
 assert.deepEqual(de(out,'onibus','exportacao'),[321,354,434,3800,5700]);assert.deepEqual(de(out,'onibus','producao'),[1400,1400,2100,22800,26200])
 assert.deepEqual(de(nov,'onibus','exportacao'),[311,321,398,4200,6100]);assert.deepEqual(de(nov,'onibus','producao'),[1400,1400,1300,24200,27500])
 // o mês anterior de novembro é o outubro da edição passada
 for(const s of ['caminhoes','onibus'])for(const m of ['emplacamento','exportacao','producao'])assert.equal(de(nov,s,m)[1],de(out,s,m)[0],s+' '+m)
})
test('ANFAVEA: contagem solta que não bate com a variação não é adivinhada',async()=>{
 const t=await readFile(new URL('./fixtures/heavy-overview-487.txt',import.meta.url),'utf8')
 assert.throws(()=>parseHeavyOverview(t.replace('3 1 1','4 1 1'),{sourceUrl,now:Date.parse('2026-12-27T12:00:00Z')}),/incompatível/)
})
