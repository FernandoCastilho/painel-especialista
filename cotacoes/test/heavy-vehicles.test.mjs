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

test('ANFAVEA: edições 486 e 487, contagens mensais de ônibus no fim do texto, iguais ao arquivo oficial',async()=>{
 const cases=[[486,'2026-10',[9900,2100,11400,1700,321,1400]],[487,'2026-11',[8400,1800,11100,1400,311,1400]]]
 for(const [edition,period,current] of cases){
  const fixture=await readFile(new URL(`./fixtures/heavy-overview-${edition}.txt`,import.meta.url),'utf8')
  const d=parseHeavyOverview(fixture,{sourceUrl:`https://www.anfavea.com.br/cartas/carta${edition}.pdf`,now:Date.parse('2026-12-29T15:00:00-03:00')})
  assert.equal(d.period,period);assert.equal(d.edition,edition);assert.deepEqual(d.indicators.map(i=>i.current.value),current)
 }
 const fixture487=await readFile(new URL('./fixtures/heavy-overview-487.txt',import.meta.url),'utf8')
 const d487=parseHeavyOverview(fixture487,{sourceUrl:'https://www.anfavea.com.br/cartas/carta487.pdf',now:Date.parse('2026-12-29T15:00:00-03:00')})
 assert.equal(d487.indicators[4].previousMonth.value,321);assert.equal(d487.indicators[4].yearToDate.value,4200)
 assert.equal(d487.indicators[5].previousYear.value,1300);assert.equal(d487.indicators[5].monthPct,1.7);assert.equal(d487.indicators[5].yearPct,9);assert.equal(d487.indicators[5].ytdPct,-11.9)
 assert.throws(()=>parseHeavyOverview(fixture487.replace('\n311\n','\n911\n'),{sourceUrl:'https://www.anfavea.com.br/cartas/carta487.pdf',now:Date.parse('2026-12-29T15:00:00-03:00')}),/incompatível/)
})
