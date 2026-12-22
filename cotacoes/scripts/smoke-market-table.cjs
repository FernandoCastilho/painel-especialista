// Fixture synthetic values only; no provider feed or prices are certified by this smoke.
const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch(require('./smoke-launch.cjs')()),base=process.env.SMOKE_BASE_URL||'http://127.0.0.1:8768',out=process.env.TABLE_QA_OUTPUT||'table-qa';fs.mkdirSync(out,{recursive:true});const results=[]
 const crossFixture = {
  USDBRL: {bid:'5.1',ask:'5.12',high:'5.2',low:'5',pctChange:'2',varBid:'.10'},
  USDCNH: {bid:'6.86',ask:'6.93',high:'7',low:'6.8',pctChange:'-2',varBid:'-.14'},
 }
 try{for(const width of [390,820,1440]){
 const ctx=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));let mode='ok';const day=864e5,now=new Date(Date.now()-3*36e5).getUTCDate()===1?Date.now()+day:Date.now();await p.clock.install({time:now});const brt=new Date(now-3*36e5),iso=(d)=>d.toISOString().slice(0,10),yearEnd=iso(new Date(Date.UTC(brt.getUTCFullYear(),0,0))),monthEnd=iso(new Date(Date.UTC(brt.getUTCFullYear(),brt.getUTCMonth(),0))),lastDay=iso(new Date(now-day-3*36e5)),br=(d)=>d.split('-').reverse().join('/') // datas relativas a hoje: a série precisa terminar a até 7 dias do fim para o acumulado ser calculado (no dia 1º o mês ainda não tem dia fechado, então o relógio da página vai para o dia 2; em janeiro, fim do ano e do mês coincidem e este teste não vale)
 await ctx.route('**/*',route=>{
  const u=new URL(route.request().url()),name=u.pathname.split('/').pop()
  if(name==='intraday.json')return mode==='ok'?route.fulfill({json:{generatedAt:now,series:Object.fromEntries(['USD','EUR','JPY','CNH'].map(c=>[c,{points:[[now-600000,5],[now-300000,5.1],[now,5.2]]}]))}}):route.abort()
  if(name==='macro.json')return route.fulfill({json:{generatedAt:now,cdi:[[now-day,12]],selic:[[now-day,12]],sofr:[[now-day,4]],ptax:Object.fromEntries(['USD','EUR','JPY'].map(c=>[c,{sell:c==='JPY'?.03491:5.03,date:'2026-10-23',kind:'Fechamento PTAX'}])),ptaxHist:{}}})
  if(name==='history.json')return route.fulfill({json:{generatedAt:now,source:'AwesomeAPI',series:Object.fromEntries(['USD','EUR','JPY','CNH'].map(c=>[c,{source:c,points:[[yearEnd,4],[monthEnd,5],[lastDay,5.5]].map(([d,bid])=>({t:Date.parse(d+'T20:00Z'),bid}))}]))}})
  if(u.hostname==='economia.awesomeapi.com.br'){
   if(mode!=='ok'&&mode!=='rejected')return route.abort()
   const timestamp=String(Math.floor(now/1000))
   const rows={
    USDBRL:{bid:'5.4511',ask:'5.46',high:'6',low:'5',pctChange:'0.51',varBid:'.0277'},
    EURBRL:{bid:'5.4511',ask:'5.46',high:'6',low:'5',pctChange:'-0.52',varBid:'-.0284'},
    JPYBRL:{bid:'.03355',ask:'.0336',high:'.034',low:'.033',pctChange:'0.51',varBid:'.00002'},
    USDCNH:{bid:'5.4511',ask:'5.46',high:'6',low:'5',pctChange:'0.51',varBid:'.0277'},
    ...(width===390?crossFixture:{}),
   }
   if(mode==='rejected')rows.USDBRL={...rows.USDBRL,bid:'54',ask:'54.01',high:'55',low:'53'}
   return route.fulfill({json:Object.fromEntries(Object.entries(rows).map(([pair,q])=>[pair,{...q,timestamp}]))})
  }
  if(u.hostname==='api.frankfurter.dev')return mode==='reserve'?route.fulfill({json:{date:new Date(now-day).toISOString().slice(0,10),rates:{BRL:u.searchParams.get('base')==='JPY'?.035:u.searchParams.get('base')==='CNY'?.8:5.12}}}):route.abort()
  if(u.origin===base)return route.continue();return route.abort()
 })
 await p.goto(base+'/#resumo');const table=p.getByRole('table',{name:'Câmbio em reais · últimas referências disponíveis'});await table.waitFor();await table.getByText('5,4511',{exact:true}).first().waitFor()
 const variation = p.getByRole('group', { name: 'Variação percentual do câmbio' })
 const dailyVariation = variation.getByRole('button', { name: 'Dia', exact: true })
 const monthlyVariation = variation.getByRole('button', { name: 'Mês', exact: true })
 await dailyVariation.waitFor({ timeout: 5000 })
 assert.equal(await dailyVariation.getAttribute('aria-pressed'), 'true')
 await table.getByText('+37,50%', { exact: true }).first().waitFor()
 await p.evaluate(() => document.fonts.ready)
 const percentages = table.locator('.market-variation-value')
 const initial = await percentages.allTextContents()
 const still = () => table.evaluate(el => {
  const origin = el.getBoundingClientRect()
  return [...el.querySelectorAll('thead, tbody th, tbody td:not(:has(.market-variation-value))')].map(cell => {
   const { x, y, width, height } = cell.getBoundingClientRect()
   return [x - origin.x, y - origin.y, width, height]
  })
 })
 const animations = () => table.evaluate(el => el.getAnimations({ subtree: true }).map(({ effect }) => ({
  target: effect.target.className, duration: effect.getTiming().duration, delay: effect.getTiming().delay,
 })))
 const price = table.locator('.market-price').first()
 const tableWrap = p.locator('.market-table-wrap')
 if (width === 390) {
  const percentBox = await percentages.first().boundingBox()
  const wrapBox = await tableWrap.boundingBox()
  assert.ok(percentBox.x + percentBox.width <= wrapBox.x + wrapBox.width, 'Variação visível sem rolagem lateral no celular')
 }
 const fixed = await still()
 const priceText = await price.innerText()
 assert.deepEqual(await animations(), [], 'a abertura da tabela não dispara a onda')
 await monthlyVariation.press('Enter')
 assert.equal(await monthlyVariation.getAttribute('aria-pressed'), 'true')
 assert.deepEqual(await percentages.allTextContents(), Array(4).fill('+10,00%'))
 assert.deepEqual(await animations(), [0, 40, 80, 120].map(delay => ({ target: 'market-variation-value', duration: 300, delay })))
 const afterSwitch = await still()
 assert.equal(afterSwitch.length, fixed.length)
 assert.ok(afterSwitch.every((rect, i) => rect.every((coordinate, j) => Math.abs(coordinate - fixed[i][j]) < .1)),
  'cotações, cabeçalho e demais células ficam no lugar, descontado o arredondamento subpixel')
 assert.equal(await price.innerText(), priceText)
 await dailyVariation.click()
 assert.deepEqual(await percentages.allTextContents(), initial)
 await p.emulateMedia({ reducedMotion: 'reduce' })
 await monthlyVariation.click()
 assert.deepEqual(await percentages.allTextContents(), Array(4).fill('+10,00%'))
 assert.deepEqual(await animations(), [], 'com movimento reduzido, os números novos entram direto')
 await dailyVariation.click()
 await p.emulateMedia({ reducedMotion: 'no-preference' })
 if(width<1000)await p.locator('.clocks-tools > summary').click();const info=p.getByRole('button',{name:'Informações e avisos gerais',exact:true});const box=await info.boundingBox();assert.ok(Math.round(box.width)>=44&&Math.round(box.height)>=44);assert.equal(await p.locator('.info-notice-dialog').isVisible(),false);await info.click();const notice=p.getByRole('dialog',{name:'Informações e avisos gerais',exact:true});await notice.waitFor();assert.match(await notice.innerText(),/As simulações são hipotéticas/);assert.match(await notice.innerText(),/observadas as responsabilidades previstas na legislação aplicável/);assert.match(await notice.innerText(),/Para cotações reais, consulte a tesouraria do seu banco/);await notice.screenshot({path:out+'/'+width+'-info.png'});await p.keyboard.press('Tab');assert.equal(await notice.evaluate(e=>e.contains(document.activeElement)),true);await p.keyboard.press('Escape');await notice.waitFor({state:'hidden'});await info.evaluate(e=>new Promise((ok,no)=>{const t0=Date.now();(function f(){if(e===document.activeElement)ok();else if(Date.now()-t0>1500)no(new Error("foco não voltou ao botão"));else setTimeout(f,30)})()}));await p.keyboard.press('Space');await notice.waitFor();await notice.getByRole('button',{name:'Fechar',exact:true}).click();await notice.waitFor({state:'hidden'});await info.evaluate(e=>new Promise((ok,no)=>{const t0=Date.now();(function f(){if(e===document.activeElement)ok();else if(Date.now()-t0>1500)no(new Error("foco não voltou ao botão"));else setTimeout(f,30)})()}));
 const panels=await p.locator('.terminal-quotes,.terminal-chart').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height}}));if(width>=1000){assert.ok(panels[1].x>panels[0].x);assert.ok(Math.abs(panels[1].y-panels[0].y)<2);assert.ok(Math.abs(panels[0].width/(panels[0].width+panels[1].width)-.54)<.02)}else assert.ok(panels[1].y>=panels[0].y+panels[0].height-2);
 assert.equal(await table.locator('tbody').count(),4);assert.equal(await table.locator('thead th').count(),6);assert.equal(await table.locator('.market-meta').count(),0);assert.doesNotMatch(await table.innerText(),/AwesomeAPI|BCB|Referência da fonte/);for(const row of await table.locator('tbody').all()){await row.getByText('+37,50%',{exact:true}).waitFor()}assert.match(await table.locator('.market-ptax').nth(2).innerText(),/^0,03491\s+fechamento \d{2}\/\d{2}$/);assert.match(await table.locator('.market-ptax').nth(3).innerText(),/referência cruzada|sem PTAX/);for(const kind of await table.locator('.ptax-kind').all()){assert.ok(await kind.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&getComputedStyle(e).whiteSpace==='normal'),'subrótulo PTAX cortado: '+await kind.innerText())}await p.getByRole('button',{name:'Informações e avisos gerais',exact:true}).click();await p.locator('dialog.info-notice-dialog[open]').waitFor();assert.match(await p.locator('dialog.info-notice-dialog[open] .avisos-body').innerText(),new RegExp(`${br(monthEnd)} → ${br(lastDay)}`));await p.keyboard.press('Escape');await p.locator('dialog.info-notice-dialog[open]').waitFor({state:'detached'});assert.equal(await info.evaluate(e=>!e.closest('footer')&&e.getBoundingClientRect().top<120),true);const wrap=p.locator('.market-table-wrap');await wrap.focus();await p.keyboard.press('End');await wrap.evaluate(e=>e.scrollLeft=e.scrollWidth);assert.ok(await wrap.evaluate(e=>e.scrollLeft>0||e.scrollWidth===e.clientWidth));await wrap.evaluate(e=>e.scrollLeft=0);assert.match(await p.getByRole('heading',{name:/Mercado hoje/,level:2}).innerText(),/Mercado hoje/i)
 const nav=p.getByRole('navigation',{name:/Navegação principal|Seções/}).getByRole('button',{name:/^Mercado( hoje)?$/});await nav.waitFor();assert.equal(await nav.evaluate(e=>e.scrollWidth<=e.clientWidth),true)
 assert.match(await table.locator('tbody').first().innerText(),width===390?/\+0,1000/:/\+0,0277/);assert.match(await table.locator('tbody').nth(2).innerText(),/0,03355/)
 const cnh=table.locator('tbody').nth(3).locator('td');
 assert.equal(await cnh.nth(2).innerText(),width===390?'+0,0289':'0,0000')
 assert.equal(await cnh.nth(1).innerText(),width===390?'+4,08%':'0,00%')
 if(width<650){await wrap.evaluate(e=>e.scrollLeft=e.scrollWidth);await table.getByRole('columnheader',{name:'PTAX de venda em reais por unidade'}).waitFor();await wrap.screenshot({path:out+'/'+width+'-right-columns.png'});await wrap.evaluate(e=>e.scrollLeft=0)};const bounds=await table.locator('.market-open').evaluateAll(es=>es.map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})));assert.ok(bounds.every(x=>Math.round(x.height)>=44&&Math.round(x.width)>=44))
 const quoteButtons = table.locator('tbody.market-record:not(.market-cds) .market-open')
 assert.equal(await quoteButtons.count(),4)
 for(const row of await quoteButtons.all()){
   assert.equal(await row.locator('b img.flag, b svg.flag, b .flag').count(),1)
   assert.match(await row.locator('time').innerText(),/^\d{2}\/\d{2}\s\d{2}:\d{2}$/)
   assert.match(await row.innerText(),/\/(BRL)/);assert.doesNotMatch(await row.innerText(),/Dólar americano|Euro|Iene|Yuan|Referência/)
 }
 for(const [index]of ['Dólar americano','Euro','Iene japonês','Yuan'].entries()){
  await table.locator('tbody').nth(index).locator('.market-price').click();const modal=p.getByRole('dialog',{name:'detalhes da moeda'});await modal.waitFor();await modal.screenshot({path:`${out}/${width}-${index}-modal.png`});assert.match(await modal.innerText(),new RegExp(index===0?'USD':index===1?'EUR':index===2?'JPY':'CNH'));await p.keyboard.press('Escape');await modal.waitFor({state:'hidden'})
 }
 assert.equal(await p.getByRole('heading',{name:'Demais',exact:true}).count(),0);
 
 const button=table.getByRole('button',{name:'Dólar americano: abrir gráfico'});for(const key of ['Enter','Space']){await button.focus();await p.keyboard.press(key);const modal=p.getByRole('dialog',{name:'detalhes da moeda'});await modal.waitFor();await p.keyboard.press('Escape');await modal.waitFor({state:'hidden'});await button.evaluate(e=>new Promise((ok,no)=>{const t0=Date.now();(function f(){if(e===document.activeElement)ok();else if(Date.now()-t0>1500)no(new Error("foco não voltou ao botão"));else setTimeout(f,30)})()}))}
 await p.locator('.terminal-news').waitFor();
 await p.locator('.market-terminal').evaluate(el=>{const note=document.createElement('p');note.textContent='PRÉVIA LOCAL · DADOS FICTÍCIOS DE TESTE';note.style.cssText='margin:0;padding:8px 12px;background:#fff3cd;color:#241b00;font:600 13px sans-serif';el.prepend(note)});
 const exportHeight=Math.ceil(await p.locator('.market-terminal').evaluate(el=>el.getBoundingClientRect().height))+200;await p.setViewportSize({width,height:exportHeight});await p.locator('.market-terminal').screenshot({path:out+'/'+width+'-terminal.png'});await p.setViewportSize({width,height:1000});await table.screenshot({path:`${out}/${width}-table.png`});await p.screenshot({path:`${out}/${width}-page.png`,fullPage:true});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
 await p.getByRole('button',{name:'Comparar moedas'}).click();const cmp=p.getByRole('dialog',{name:'Comparar moedas'});await cmp.waitFor();await cmp.locator('.pair-tile').getByRole('button',{name:/Detalhes/}).click();const parity=p.getByRole('dialog',{name:'detalhes da moeda'});await parity.waitFor();await p.keyboard.press('Escape');await parity.waitFor({state:'hidden'});if(await cmp.isVisible())await p.keyboard.press('Escape');assert.match(await p.locator('.terminal-news').innerText(),/manchetes/i);
 await p.getByRole('navigation',{name:/Navegação principal|Seções/}).getByRole('button',{name:'Juros',exact:true}).click();await p.waitForURL('**/#juros');await p.goBack();await table.waitFor();await p.goForward();await p.waitForURL('**/#juros')
 mode='rejected';await p.goto(base+'/#resumo');await table.waitFor();const usdPrice=await table.locator('tbody').first().locator('.market-price').innerText();await p.getByRole('button',{name:'Atualizar cotações agora',exact:true}).click();await table.locator('tbody').first().getByText('Última válida',{exact:false}).waitFor();assert.equal(await table.locator('tbody').first().locator('.market-price').innerText(),usdPrice);assert.match(await table.locator('tbody').first().getByRole('button').getAttribute('aria-label'),/Última cotação válida de /);assert.equal(await table.locator('tbody').nth(1).getByText('Última válida',{exact:false}).count(),0);assert.match(await table.locator('tbody').nth(3).innerText(),/Última válida/);assert.doesNotMatch(await table.locator('tbody').first().locator('.market-price').innerText(),/^54/);await table.screenshot({path:out+'/'+width+'-rejected.png'});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);mode='ok';await p.clock.fastForward(61000);await p.getByRole('button',{name:'Atualizar cotações agora',exact:true}).click();await table.locator('tbody').first().getByText('Última válida',{exact:false}).waitFor({state:'detached'});await p.clock.fastForward(61000);
 mode='error';await p.goto(base+'/#resumo');await p.getByRole('button',{name:'Atualizar cotações agora',exact:true}).click();await p.getByText('Falha ao atualizar as cotações',{exact:false}).first().waitFor();await table.screenshot({path:out+'/'+width+'-stale.png'});
 for(const state of ['reserve','error']){mode=state;await p.goto(base+'/#resumo');await p.reload();await table.waitFor();await p.waitForTimeout(250);if(width<1000)await p.locator('.clocks-tools > summary').click();await p.getByRole('button',{name:'Informações e avisos gerais',exact:true}).click();await p.locator('dialog.info-notice-dialog[open]').waitFor();if(state==='reserve'){await table.locator('tbody').first().getByText('Reserva diária',{exact:true}).waitFor();assert.match(await table.locator('tbody').first().locator('time').innerText(),/^\d{2}\/\d{2}$/);assert.match(await table.locator('tbody').nth(3).locator('.market-state').innerText(),/Reserva diária · CNY\/BRL/);await p.locator('dialog.info-notice-dialog[open] .avisos-body').getByText('Referência diária de reserva',{exact:false}).first().waitFor({state:'attached'});assert.equal(await p.locator('.market-table:not(.oil-eia-table) .market-values td:nth-child(3).pct').count(),0);assert.match(await p.locator('dialog.info-notice-dialog[open] .avisos-body').textContent(),/CNY\/BRL/)}else await p.locator('dialog.info-notice-dialog[open] .avisos-body').getByText('Cotação indisponível',{exact:false}).first().waitFor({state:'attached'});await p.keyboard.press('Escape');await p.locator('dialog.info-notice-dialog[open]').waitFor({state:'detached'});await table.screenshot({path:`${out}/${width}-${state}.png`});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
 assert.deepEqual(errors,[]);results.push({width,passed:true,bounds,errors,checks:['4 semantic rows','source-only absolute delta','CNH absolute and percent from the same base','JPY 5 decimals','4 row clicks','Enter and Space','Escape focus restore','back forward','reserve and error','no overflow']});await ctx.close()
 }fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2))}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
