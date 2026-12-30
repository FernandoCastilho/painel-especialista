import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {b3CollectionDecision,dadosHorariosDecision,saoPauloParts,FOCUS_CRON} from '../scripts/data-schedules.mjs'
import {collectFocus,preserveFocus} from '../scripts/focus-collector.mjs'
test('B3 closes listed derivatives on official holidays, not Sao Paulo or US-only holidays',()=>{
 for(const d of ['2026-02-16','2026-02-17','2026-11-02','2026-11-20','2026-12-24','2026-12-31'])assert.equal(b3CollectionDecision(d+'T15:00:00Z').run,false)
 for(const d of ['2026-07-09','2026-07-03','2026-11-26','2026-02-18'])assert.equal(b3CollectionDecision(d+'T15:00:00Z').run,true)
 assert.equal(b3CollectionDecision('2026-10-25T15:00:00Z').run,false)
 assert.equal(b3CollectionDecision('2028-01-04T15:00:00Z').run,false)
})
test('B3 respects Brazil civil date and deduplicates only completed same-hour checks',()=>{
 assert.equal(saoPauloParts('2026-10-27T01:30:00Z').date,'2026-10-26')
 assert.equal(b3CollectionDecision('2026-10-26T15:50:00Z','2026-10-26T15:17:00Z').run,false)
 assert.equal(b3CollectionDecision('2026-10-26T16:17:00Z','2026-10-26T15:17:00Z').run,true)
 assert.equal(b3CollectionDecision('2026-10-26T16:17:00Z').run,true)
})
test('weekly Focus cron at 09:00 Brazil on Monday and Tuesday (Monday holiday); hourly crons and coin workflow not duplicated',async()=>{
 assert.equal(FOCUS_CRON,'0 12 * * 1,2');const p=saoPauloParts('2026-11-02T12:00:00Z');assert.equal(p.weekday,'Mon');assert.equal(p.hour,'09');assert.equal(p.minute,'00');assert.equal(saoPauloParts('2026-11-03T12:00:00Z').weekday,'Tue')
 const y=await readFile(new URL('../../.github/workflows/pages.yml',import.meta.url),'utf8')
 const crons=[...y.matchAll(/- cron: '([^']+)'/g)].map(m=>m[1]);assert.deepEqual(crons,['0 11,18 * * 1-5','17 7-22 * * 1-5','0 12 * * 1,2']);assert.equal(new Set(crons).size,3)
 assert.match(y,/if: github.event.schedule == '0 12 \* \* 1,2'/)
 const deploy=y.split('\n  deploy:\n')[1];assert.ok(deploy)
 const regular=deploy.split('\n').filter(l=>l.includes("github.event.schedule != '0 12 * * 1,2'"));assert.equal(regular.length,42);assert.ok(regular.some(l=>l.includes('RADAR_REFRESH:') && l.includes("env.PAGES_REFRESH_DATA == 'true'")));assert.ok(regular.every(l=>l.includes("github.event.schedule != '0 11,18 * * 1-5'")))
 assert.match(deploy,/Consumir snapshot institucional confirmado[^\n]*\n\s+if: github.event.schedule != '0 11,18 \* \* 1-5' && \(github.event.schedule != '0 12 \* \* 1,2'\) && env\.PAGES_REFRESH_DATA == 'true'\n\s+run: node scripts\/sector-news-live\.mjs --snapshot/)
 const institutional=y.split('\n  institutional-news:\n')[1].split('\n  deploy:')[0]
 assert.match(institutional,/needs\.approve-source\.result == 'success'/)
 for(const cron of ['0 11,18 * * 1-5','0 12 * * 1,2'])assert.ok(institutional.includes(`github.event.schedule != '${cron}'`))
})
test('Focus failure/skip preserves actual publication date, values and quote timestamps',()=>{
 const prev={generatedAt:1,focusCheckedAt:2,focus:{date:'2026-10-23',rows:[{values:{2026:10}}]},stale:{focus:1}}
 const skipped=preserveFocus({generatedAt:3},prev,{skipped:true,checkedAt:3});assert.deepEqual(skipped.focus,prev.focus);assert.equal(skipped.focusCheckedAt,2);assert.equal(skipped.stale.focus,1)
 const failed=preserveFocus({},prev,{checkedAt:4,error:'HTTP503'});assert.deepEqual(failed.focus,prev.focus);assert.equal(failed.focusSchedule.error,'HTTP503');assert.equal(failed.focus.date,'2026-10-23')
})
test('Focus rejects missing rows and non-OK responses rather than replacing verified snapshot',async()=>{
 await assert.rejects(collectFocus({fetchImpl:async()=>({ok:false,status:503})}),/HTTP 503/)
 await assert.rejects(collectFocus({fetchImpl:async()=>({ok:true,json:async()=>({value:[]})})}),/incompleto/)
})
test('Focus complete response is deterministic and uses source dates, not an invented publication date',async()=>{
 const row={Data:'2026-10-23',DataReferencia:'2026',Mediana:10,Minimo:9,Maximo:11,numeroRespondentes:50}
 const row27={...row,DataReferencia:'2027'}
 const fetchImpl=async()=>({ok:true,json:async()=>({value:[row,row27]})})
 const a=await collectFocus({fetchImpl,now:Date.parse('2026-10-26T12:30:00Z')}),b=await collectFocus({fetchImpl,now:Date.parse('2026-10-26T12:31:00Z')})
 assert.deepEqual(a,b);assert.equal(a.rows.length,4);assert.equal(a.date,'2026-10-23');assert.equal(a.release,undefined)
 let count=0
 await assert.rejects(collectFocus({now:Date.parse('2026-10-26T12:30:00Z'),fetchImpl:async()=>({ok:true,json:async()=>({value:[row,row27].map((r,_,l)=>({...r,Data:(r===l[0]?++count:count)===2?'2026-10-22':r.Data}))})})}),/divergentes/)
 await assert.rejects(collectFocus({now:Date.parse('2026-10-26T12:30:00Z'),fetchImpl:async()=>({ok:true,json:async()=>({value:[{...row,Mediana:NaN},row27]})})}),/incompleto/)
 // falta um dos dois anos da tabela
 await assert.rejects(collectFocus({now:Date.parse('2026-10-26T12:30:00Z'),fetchImpl:async()=>({ok:true,json:async()=>({value:[row27]})})}),/incompleto/)
})
test('hourly triggers cover Brazil weekday hours 04:00-19:00 once each (quiet window 20:00-04:00) and weekly cannot cancel active deployment',async()=>{
 const y=await readFile(new URL('../../.github/workflows/pages.yml',import.meta.url),'utf8');assert.match(y,/cancel-in-progress: false/)
 const hours=[]
 for(let day=25;day<=31;day++)for(let hour=0;hour<24;hour++){
  const utc=new Date(Date.UTC(2026,9,day,hour,17)),weekday=utc.getUTCDay()
  if(hour>=7&&hour<=22&&weekday>=1&&weekday<=5){const p=saoPauloParts(utc);assert.ok(!['Sat','Sun'].includes(p.weekday));hours.push(p.date+'T'+p.hour)}
 }
 assert.equal(hours.length,80);assert.equal(new Set(hours).size,80)
})
test('Focus watch: tries 2 to 10 every 30 min (09:30–13:30 Brasília) on Monday/Tuesday until the week bulletin is published',async()=>{
 const {expectedFocusDate,focusWatchDecision,FOCUS_TENTATIVAS}=await import('../scripts/focus-collector.mjs')
 assert.equal(FOCUS_TENTATIVAS,10)
 assert.equal(expectedFocusDate('2026-11-03T11:47:00Z'),'2026-10-30')
 assert.equal(expectedFocusDate('2026-11-08T12:00:00Z'),'2026-10-30') // domingo ainda é a mesma semana
 assert.equal(expectedFocusDate('2026-12-28T12:00:00Z'),'2026-12-24') // sexta 25/12 feriado: coleta na quinta
 assert.equal(expectedFocusDate('2027-01-04T12:00:00Z'),'2026-12-31') // sexta 01/01 feriado: coleta na quinta
 const at=(iso,pub)=>focusWatchDecision(pub,Date.parse(iso))
 assert.deepEqual([at('2026-11-09T12:30:00Z','2026-10-30').run,at('2026-11-09T12:30:00Z','2026-10-30').attempt],[true,2]) // segunda 09:30, boletim de 06/11 ausente
 assert.equal(at('2026-11-09T16:30:00Z','2026-10-30').attempt,10) // 13:30
 assert.equal(at('2026-11-09T16:30:00Z','2026-10-30').run,true)
 assert.equal(at('2026-11-09T16:59:00Z','2026-10-30').run,true) // 10ª tentativa disparada com atraso
 assert.equal(at('2026-11-09T17:00:00Z','2026-10-30').run,false) // 14:00: passou da 10ª tentativa
 assert.equal(at('2026-11-09T12:40:00Z','2026-10-30').attempt,2) // cron atrasado 10 min continua na mesma tentativa
 assert.equal(at('2026-11-09T12:30:00Z','2026-11-06').run,false) // já publicado
 assert.equal(at('2026-11-03T12:30:00Z','2026-10-23').run,true) // terça após segunda feriado
 assert.equal(at('2026-11-11T12:00:00Z','2026-10-30').run,false) // quarta: fora
})

test('Focus em atraso: atualização automática depois da divulgação busca o boletim, sem esperar o disparo semanal', async () => {
  const { focusDue, expectedFocusDate } = await import('../scripts/focus-collector.mjs')
  const at = iso => Date.parse(iso)
  // Segunda 16/11/2026: o boletim esperado é o de sexta 13/11. Antes das 08h25 de Brasília ainda não saiu.
  assert.equal(expectedFocusDate(at('2026-11-16T14:30:00Z')), '2026-11-13')
  assert.equal(focusDue('2026-11-06', at('2026-11-16T11:50:00Z')), false, 'segunda 08h50: antes das 09h00')
  assert.equal(focusDue('2026-11-06', at('2026-11-16T12:00:00Z')), true, 'segunda 09h00: coleta e o painel está na semana anterior')
  assert.equal(focusDue('2026-11-13', at('2026-11-16T12:00:00Z')), false, 'boletim da semana já no painel')
  assert.equal(focusDue('2026-12-18', at('2026-12-29T11:17:00Z')), false, 'terça 08h17: antes das 09h00')
  assert.equal(focusDue('2026-12-18', at('2026-12-29T12:00:00Z')), true, 'terça 09h00: busca')
  // Se segunda e terça passarem sem disparo, quarta em diante ainda busca.
  assert.equal(focusDue('2026-11-06', at('2026-11-18T15:00:00Z')), true)
  assert.equal(focusDue('2026-11-13', at('2026-11-20T15:00:00Z')), false)
  assert.equal(focusDue(null, at('2026-11-18T15:00:00Z')), true, 'sem Focus publicado')
  const macro = await readFile(new URL('../scripts/fetch-macro.mjs', import.meta.url), 'utf8')
  assert.match(macro, /const focusAtrasado = scheduled && focusDue\(previous\?\.focus\?\.date, now\.getTime\(\)\)/)
  assert.match(macro, /const coletaFocus = !scheduled \|\| focusAtrasado/)
  assert.match(macro, /if \(!coletaFocus\) \{ delete out\.stale\.focus; preserveFocus\(out, previous, \{ skipped: true \}\) \}/)
  const history = await readFile(new URL('../scripts/fetch-focus-history.mjs', import.meta.url), 'utf8')
  assert.match(history, /const atrasado = scheduled && !weekly && focusDue\(dataCompleta\(previous\?\.series, anosDe\(now\)\), now\)/)
  assert.match(history, /if \(scheduled && !weekly && !atrasado\) \{/)
})
test('Focus: data de publicação vem da página do boletim no Banco Central, nunca presumida',async()=>{
 const {focusPublication,keepPublication}=await import('../scripts/focus-collector.mjs')
 const page=(item)=>async(url)=>{assert.match(String(url),/sitebcb\/focus\/principal\?filtro=IdentificadorUrl%20eq%20'13112026'/);return {ok:true,json:async()=>({conteudo:item?[item]:[]})}}
 const item={data:'2026-11-16T11:25:00Z',DataReferencia:'2026-11-13T03:00:00Z'}
 assert.deepEqual(await focusPublication('2026-11-13',{fetchImpl:page(item)}),{release:'2026-11-16',link:'https://www.bcb.gov.br/publicacoes/focus/13112026'})
 // Publicado às 23h de Brasília: vale o dia de Brasília, não o dia UTC.
 assert.equal((await focusPublication('2026-11-13',{fetchImpl:page({...item,data:'2026-11-18T02:00:00Z'})})).release,'2026-11-17')
 assert.equal(await focusPublication('2026-11-13',{fetchImpl:page(null)}),null)
 assert.equal(await focusPublication('2026-11-13',{fetchImpl:page({...item,DataReferencia:'2026-11-06T03:00:00Z'})}),null,'boletim de outra semana')
 assert.equal(await focusPublication('2026-11-13',{fetchImpl:page({...item,data:'2026-11-12T11:25:00Z'})}),null,'publicação antes da coleta')
 assert.equal(await focusPublication('2026-11-13',{fetchImpl:page({...item,data:'2026-12-20T11:25:00Z'})}),null,'publicação distante demais')
 assert.equal(await focusPublication('2026-11-13',{fetchImpl:async()=>({ok:false,status:503})}),null)
 assert.equal(await focusPublication('2026-11-13',{fetchImpl:async()=>{throw new Error('rede')}}),null)
 const ok={date:'2026-11-13',release:'2026-11-16',link:'https://www.bcb.gov.br/publicacoes/focus/13112026'}
 assert.deepEqual(keepPublication({date:'2026-11-13',rows:[]},ok),{date:'2026-11-13',rows:[],release:ok.release,link:ok.link})
 assert.deepEqual(keepPublication({date:'2026-11-20',rows:[]},ok),{date:'2026-11-20',rows:[]},'semana nova não herda a data antiga')
 assert.deepEqual(keepPublication({date:'2026-11-13',rows:[]},{date:'2026-11-13',release:'2026-11-16'}),{date:'2026-11-13',rows:[]},'data presumida antiga (sem link) não é herdada')
 const src=await readFile(new URL('../src/Projecoes.jsx',import.meta.url),'utf8')
 assert.match(src,/const publicado = Boolean\(focus\?\.link && idadeProjecao\(focus\?\.release\)\)/)
 assert.match(src,/boletim publicado em \{date\(focus\.release\)\}/)
})

test('câmbio aberto só em dia de pregão da B3, das 9h05 às 18h de Brasília', async () => {
  const { fxSessionOpen } = await import('../scripts/data-schedules.mjs')
  const at = (iso) => fxSessionOpen(Date.parse(iso))
  assert.equal(at('2026-11-19T12:04:00Z'), false) // 9h04, antes da abertura
  assert.equal(at('2026-11-19T12:05:00Z'), true) // 9h05
  assert.equal(at('2026-11-19T21:00:00Z'), true) // 18h00
  assert.equal(at('2026-11-19T21:01:00Z'), false) // 18h01
  assert.equal(at('2026-11-20T15:00:00Z'), false) // Consciência Negra: feriado da B3
  assert.equal(at('2026-11-21T15:00:00Z'), false) // sábado
  assert.equal(at('2027-03-10T15:00:00Z'), true) // ano sem calendário conferido: dia útil segue aberto
})

test('bases a partir das 9h05 na segunda e na terça (Focus das 09:00); nos outros dias, 9h30',()=>{
 assert.equal(dadosHorariosDecision({ultimaColeta:'2026-11-08T12:00:00Z',now:Date.parse('2026-11-09T12:05:00Z')}).run,true) // segunda 9h05
 assert.equal(dadosHorariosDecision({ultimaColeta:'2026-11-08T12:00:00Z',now:Date.parse('2026-11-11T12:05:00Z')}).run,false) // quarta 9h05
 assert.equal(dadosHorariosDecision({ultimaColeta:'2026-11-08T12:00:00Z',now:Date.parse('2026-11-11T12:30:00Z')}).run,true) // quarta 9h30
})
test('a coleta semanal do Focus não conta como atualização das bases',async()=>{
 const y=await readFile(new URL('../../.github/workflows/pages.yml',import.meta.url),'utf8')
 const q=await readFile(new URL('../../.github/workflows/quotes.yml',import.meta.url),'utf8')
 assert.ok(y.includes(`run-name: \${{ github.event.schedule == '${FOCUS_CRON}' && 'Focus semanal' || '' }}`))
 assert.ok(q.includes(`select(.event != "push") | select(.displayTitle != "Focus semanal")`))
})
test('Focus parcial não passa por boletim novo: indicadores de datas diferentes mantêm o publicado e o vigia segue tentando',async()=>{
 const {focusCompleto,focusWatchDecision}=await import('../scripts/focus-collector.mjs')
 assert.equal(focusCompleto(['2026-12-24','2026-12-18','2026-12-18','2026-12-18'],4),null)
 assert.equal(focusCompleto(['2026-12-24','2026-12-24','2026-12-24'],4),null) // faltou um indicador
 assert.equal(focusCompleto([],4),null)
 assert.equal(focusCompleto(Array(4).fill('2026-12-24'),4),'2026-12-24')
 assert.equal(focusWatchDecision('2026-12-18',Date.parse('2026-12-29T12:30:00Z')).run,true) // terça 9h30, publicado antigo mantido
 const m=await readFile(new URL('../scripts/fetch-macro.mjs',import.meta.url),'utf8')
 assert.match(m,/const date = focusCompleto\(datas, Object\.keys\(names\)\.length\)/)
 assert.match(m,/out\.focus = date \? keepPublication/)
})
