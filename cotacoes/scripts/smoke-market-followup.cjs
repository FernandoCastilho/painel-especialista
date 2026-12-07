const{chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs');(async()=>{const b=await chromium.launch(require('./smoke-launch.cjs')());const out=process.env.FOLLOWUP_QA_OUTPUT || 'qa-followup';fs.mkdirSync(out,{recursive:true});try{for(const width of[390,820,1440]){const p=await b.newPage({viewport:{width,height:1000},serviceWorkers:"block"});await p.goto((process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5213/')+'#resumo');const t=p.getByRole('button',{name:'Comparar moedas',exact:true});await t.waitFor();assert.equal(await p.locator('.market-secondary').count(),0);assert.equal(await p.locator('.share').count(),0);await t.click();const d=p.getByRole('dialog',{name:'Comparar moedas',exact:true});await d.getByRole('heading',{name:'Taxa entre duas moedas'}).waitFor();assert.equal(await d.locator('select.pair-sel').count(),2);await d.getByText('Detalhes ›',{exact:false}).first().count();await d.screenshot({path:`${out}/${width}-compare.png`});await p.keyboard.press('Escape');await t.evaluate(e=>new Promise((ok,no)=>{const t0=Date.now();(function f(){if(e===document.activeElement)ok();else if(Date.now()-t0>1500)no(new Error("foco não voltou ao botão"));else setTimeout(f,30)})()}));assert.equal(await p.locator('.calendar-trigger').count(),0);assert.equal(await p.getByRole('group',{name:'Período do minigráfico'}).count(),0);const row=p.locator('.market-table tbody').first().locator('.market-price');await row.click();const det=p.getByRole('dialog',{name:'detalhes da moeda',exact:true});await det.waitFor();assert.ok(await det.locator('input[type=date]').count()>=1);assert.equal(await det.getByRole('group',{name:'Período'}).count(),1);await det.screenshot({path:`${out}/${width}-detail.png`});
if(width===820){
  const help=det.getByRole('button',{name:'O que é: Gráfico de histórico',exact:true});
  const tip=det.getByRole('tooltip');
  const close=det.getByRole('button',{name:'Fechar detalhes',exact:true});
  await help.click();
  await tip.waitFor();
  await close.focus();
  await p.keyboard.press('Escape');
  await tip.waitFor({state:'hidden',timeout:5000});
  assert.equal(await det.isVisible(),true,'Escape fecha primeiro a ajuda fixada');
  await close.focus();
  await close.hover();
  await help.hover();
  await tip.waitFor();
  assert.equal(await close.evaluate(el=>el===document.activeElement),true,'o foco está no botão Fechar, não na ajuda sob o mouse');
}
await p.keyboard.press('Escape');
await det.waitFor({state:'hidden'});
assert.equal(await p.locator('tv-single-ticker').count(),0);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await p.screenshot({path:`${out}/${width}-page.png`,fullPage:true});console.log(width+' PASS no page calendar, dates inside chart, parity in modal, no share, no overflow');await p.close()}}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});



