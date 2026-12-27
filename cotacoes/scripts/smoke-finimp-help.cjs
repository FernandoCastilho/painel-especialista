const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')

// Conversor da aba Mercado: dados sintéticos, sem depender da cotação publicada.
async function smokeConverter(browser, width, base, out) {
  const p = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: true, serviceWorkers: 'block' })
  const errors = [], now = Date.now()
  p.on('pageerror', error => errors.push(error.message))
  const quote = bid => ({ bid, ask: bid * 1.0001, high: bid * 1.01, low: bid * 0.99, pctChange: 0, timestamp: Math.floor(now / 1000) })
  const quotes = { USDBRL: quote(5), EURBRL: quote(5.586), JPYBRL: quote(0.035), USDCNH: quote(7.1), EURUSD: quote(1.1172) }
  await p.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/quotes.json')) return route.fulfill({ json: { generatedAt: now, quotes } })
    if (url.hostname === 'economia.awesomeapi.com.br') return route.fulfill({ json: quotes })
    if (url.origin === new URL(base).origin) return route.continue()
    return route.abort()
  })
  try {
    await p.goto(base + '/#resumo')
    const trigger = p.getByRole('button', { name: 'Paridade para a Finimp', exact: true })
    await trigger.waitFor()
    const { flagSvg } = await import('../src/flags.js')
    for (const [label, codes] of [['USD/BRL', ['USD', 'BRL']], ['EUR/BRL', ['EUR', 'BRL']], ['EUR/USD', ['EUR', 'USD']]]) {
      const card = p.getByRole('button', { name: new RegExp('^' + label + '(, (direto|cruzado))? .*abrir gráfico$') })
      const name = card.locator('.kpi-name')
      await name.waitFor()
      assert.equal((await name.textContent()).trim(), label, label + ': código do par visível, bandeira como apoio')
      assert.equal(await name.getAttribute('title'), label, label + ': par identificável ao passar o mouse')
      const expected = codes.map(code => flagSvg(code, 'width="16" height="11"'))
      const correct = await name.evaluate((element, flags) => {
        const rendered = [...element.querySelectorAll(':scope > .flag[aria-hidden="true"]')]
        return rendered.length === flags.length && rendered.every((item, i) => {
          const sample = document.createElement('template')
          sample.innerHTML = flags[i]
          const svg = item.querySelector('svg')
          const box = svg?.getBoundingClientRect()
          return !!box?.width && !!box.height && svg.isEqualNode(sample.content.firstElementChild)
        })
      }, expected)
      assert.equal(correct, true, label + ': bandeiras visíveis das duas moedas, na ordem do par')
    }
    // Centraliza o botão na tela: rolar só "se preciso" pode deixá-lo na borda de baixo, sob a barra fixa do celular.
    await trigger.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const geometry = await trigger.evaluate(async element => {
      const cell = element.closest('.kpi-cell')
      const label = cell.querySelector('.kpi-name')
      const animations = []
      for (let node = element; node; node = node.parentElement) {
        animations.push(...node.getAnimations().filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime)))
      }
      await Promise.allSettled(animations.map(a => a.finished))
      const helpBox = element.getBoundingClientRect()
      const labelBox = label.getBoundingClientRect()
      const style = getComputedStyle(element)
      const x = (helpBox.left + helpBox.right) / 2
      const y = (helpBox.top + helpBox.bottom) / 2
      return {
        cssW: parseFloat(style.width), cssH: parseFloat(style.height),
        width: helpBox.width, height: helpBox.height, left: helpBox.left, labelRight: labelBox.right,
        hittable: element.contains(document.elementFromPoint(x, y)),
        blocker: document.elementFromPoint(x, y)?.className?.toString() ?? null,
      }
    })
    const precision = 0.001 // apenas erro de arredondamento de coordenadas, não uma redução do alvo de 44 px.
    assert.ok(geometry.cssW >= 44 && geometry.cssH >= 44 && geometry.width >= 44 - precision && geometry.height >= 44 - precision,
      `ajuda mantém alvo de pelo menos 44 × 44 px (${width}px): ${JSON.stringify(geometry)}`)
    assert.ok(geometry.labelRight <= geometry.left + 1, 'bandeiras não invadem o botão de ajuda')
    assert.ok(geometry.hittable, `o alvo de ajuda recebe clique sem bloqueio de outro elemento (${width}px): ${JSON.stringify(geometry)}`)
    const market = p.locator('.kpi-cell').filter({ has: trigger }).locator('.kpi-value')
    assert.equal(await market.innerText(), '1,1172')
    assert.equal(await trigger.getAttribute('aria-haspopup'), 'dialog')
    await trigger.focus()
    assert.equal(await p.getByRole('dialog', { name: 'Paridade para a Finimp', exact: true }).count(), 0, 'foco sozinho não abre formulário')
    await p.keyboard.press('Enter')
    const dialog = p.getByRole('dialog', { name: 'Paridade para a Finimp', exact: true })
    await dialog.waitFor()
    assert.equal(await dialog.evaluate(el => el.matches(':modal')), true)
    assert.equal(await p.getByRole('tooltip').filter({ has: p.locator('input') }).count(), 0)
    assert.equal(await trigger.getAttribute('aria-controls'), await dialog.getAttribute('id'))
    const eur = dialog.getByRole('radio', { name: 'Pagamento em EUR, financiamento em USD', exact: true })
    const usd = dialog.getByRole('radio', { name: 'Pagamento em USD, financiamento em EUR', exact: true })
    assert.equal(await eur.evaluate(el => el.tagName), 'INPUT')
    assert.equal(await eur.evaluate(el => el === document.activeElement), true, 'Enter move foco ao rádio selecionado')
    await p.keyboard.press('ArrowRight'); assert.equal(await usd.isChecked(), true)
    await p.keyboard.press('ArrowRight'); assert.equal(await eur.isChecked(), true, 'seta dá a volta no grupo')
    await p.keyboard.press('ArrowLeft'); assert.equal(await usd.isChecked(), true)
    await p.keyboard.press('ArrowUp'); assert.equal(await eur.isChecked(), true)
    await p.keyboard.press('ArrowDown'); assert.equal(await usd.isChecked(), true)
    await p.keyboard.press('ArrowLeft'); assert.equal(await eur.isChecked(), true)
    await p.keyboard.press('Tab')
    let amount = dialog.getByRole('textbox', { name: 'Valor do pagamento (EUR)', exact: true })
    assert.equal(await amount.evaluate(el => el === document.activeElement), true, 'Tab entra no campo, sem ir ao IPCA')
    await amount.fill('100000')
    assert.match(await dialog.locator('.fin-result').innerText(), /113\.720,00/)
    assert.match(await dialog.innerText(), /\(\+0,02\).*1,1372/)
    assert.match(await dialog.innerText(), /\(−0,02\).*1,0972/)
    await p.keyboard.press('Shift+Tab')
    await p.keyboard.press('ArrowRight')
    assert.equal(await usd.isChecked(), true)
    assert.match(await dialog.locator('.fin-result').innerText(), /91\.141,09/)
    await p.keyboard.press('Tab')
    amount = dialog.getByRole('textbox', { name: 'Valor do pagamento (USD)', exact: true })
    assert.equal(await amount.evaluate(el => el === document.activeElement), true)
    await amount.fill('-1')
    assert.equal(await amount.getAttribute('aria-invalid'), 'true')
    assert.doesNotMatch(await dialog.locator('.fin-result').innerText(), /91\.141,09|113\.720,00/)
    await amount.fill('100000')
    const close = dialog.getByRole('button', { name: 'Fechar conversor', exact: true })
    await close.focus(); await p.keyboard.press('Tab')
    assert.equal(await usd.evaluate(el => el === document.activeElement), true, 'Tab final volta ao rádio marcado')
    await p.keyboard.press('Shift+Tab')
    assert.equal(await close.evaluate(el => el === document.activeElement), true)
    assert.equal(await trigger.evaluate(el => { el.focus(); return el === document.activeElement }), false, 'fundo inerte')
    const box = await dialog.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0 && box.y + box.height <= 900)
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await p.screenshot({ path: `${out}/converter-${width}.png` })
    await amount.focus(); await p.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' })
    assert.equal(await trigger.evaluate(el => el === document.activeElement), true, 'Escape do campo restaura foco')
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
    for (const method of ['button', 'outside', 'escape']) {
      await p.keyboard.press('Space'); await dialog.waitFor()
      assert.equal(await usd.evaluate(el => el === document.activeElement), true, 'reabertura preserva seleção e foco')
      assert.match(await dialog.locator('.fin-result').innerText(), /91\.141,09/)
      if (method === 'button') await close.click()
      else if (method === 'outside') await p.mouse.click(2, 2)
      else await p.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(await trigger.evaluate(el => el === document.activeElement), true, `${method} restaura foco`)
      assert.equal(await market.innerText(), '1,1172', 'cotação de mercado não recebe margem')
    }
    // Fechamento repetido não reabre o diálogo nem perde o foco.
    await p.keyboard.press('Escape')
    assert.equal(await trigger.evaluate(el => el === document.activeElement), true)
    // O alvo medido deve abrir a ajuda por toque real no celular ou clique no desktop.
    if (width <= 390) await trigger.tap()
    else await trigger.click()
    await dialog.waitFor()
    assert.equal(await dialog.evaluate(el => el.matches(':modal')), true)
    await close.click()
    await dialog.waitFor({ state: 'hidden' })
    assert.deepEqual(errors, [])
    console.log(`PASS conversor FINIMP: dialog, rádio nativo, Tab, Escape, reabertura, clique externo e margem 0,02 ${width}`)
  } finally { await p.close() }
}

;(async()=>{
  const browser=await chromium.launch(require('./smoke-launch.cjs')()),base=process.env.SMOKE_BASE_URL||'http://127.0.0.1:8774',out=process.env.FINIMP_HELP_QA_OUTPUT||'workspace-qa/finimp-help'
  fs.mkdirSync(out,{recursive:true})
  try{for(const width of [390,820,1280]){
    const p=await browser.newPage({viewport:{width,height:900},hasTouch:true,serviceWorkers:'block'}),errors=[]
    p.on('pageerror',error=>errors.push(error.message))
    await p.goto(base+'/#calculadora/finimp')
    const section=p.locator('section.fi');await section.waitFor()
    // Measure the settled target, not fractional coordinates during the 260 ms
    // main entrance animation. Keep the strict 44 px minimum unchanged.
    await p.locator('main').evaluate(async el => {
      await Promise.all(el.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})))
    })
    assert.equal(await p.getByRole('dialog').count(),0)
    // Roteiro (21/11/2026): a tabela dos doze prazos fica recolhida depois do resultado; as ajudas dela aparecem ao abrir.
    await section.locator('details.fi-table-drawer > summary').click()
    assert.doesNotMatch(await section.innerText(),/A moeda apenas identifica|Flat cobrado|As mesmas condições|Calcula a taxa anual/)
    assert.equal(await section.locator('.fi-tac-status').innerText(),'TAC excluída.')
    for(const title of ['Moeda','Prazo e base de cálculo','Flat · Instituição 1','Flat · Instituição 2','TAC','Custo total · Instituição 1','Atingir meta']){
      const button=p.getByRole('button',{name:'Ajuda: '+title,exact:true})
      const buttonBox=await button.boundingBox()
      const size=await button.evaluate(el=>{const s=getComputedStyle(el);return {width:s.width,height:s.height,minWidth:s.minWidth,minHeight:s.minHeight}})
      assert.ok(buttonBox && buttonBox.width>=44&&buttonBox.height>=44,`área de ajuda com pelo menos 44px: ${title}, viewport ${width}, box ${JSON.stringify(buttonBox)}, CSS ${JSON.stringify(size)}`)
      if(width!==390){
        await button.hover()
        const preview=p.getByRole('tooltip');await preview.waitFor()
        assert.ok((await preview.innerText()).includes(title))
        const previewBox=await preview.boundingBox();assert.ok(previewBox.x>=0&&previewBox.x+previewBox.width<=width+1)
        await p.keyboard.press('Escape');await preview.waitFor({state:'hidden'})
      }
      if(width===390)await button.tap();else await button.click()
      const dialog=p.getByRole('dialog',{name:title,exact:true});await dialog.waitFor()
      assert.equal(await dialog.evaluate(el=>el.matches(':modal')),true)
      assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true)
      assert.equal(await p.locator('#fi-principal').evaluate(el=>{el.focus();return el===document.activeElement}),false,'página inerte recusa foco no formulário de fundo')
      const box=await dialog.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1&&box.y>=0&&box.y+box.height<=900)
      for(const key of ['Tab','Tab','Shift+Tab']){
        await p.keyboard.press(key)
        const focus=await dialog.evaluate(el=>({inside:el===document.activeElement||el.contains(document.activeElement),body:document.activeElement===document.body,modal:el.matches(':modal')}))
        assert.equal(focus.modal,true)
        assert.ok(focus.inside||focus.body,'Tab não alcança um controle do fundo')
        assert.equal(await section.locator(':focus').count(),0,'nenhum controle do formulário de fundo está focado')
        if(focus.body){
          await p.keyboard.press('Tab')
          assert.equal(await dialog.evaluate(el=>el===document.activeElement||el.contains(document.activeElement)),true,'Tab seguinte retorna do chrome do navegador à ajuda')
        }
      }
      await p.screenshot({path:`${out}/${title.replace(/[^\p{L}\d]/gu,'-')}-${width}.png`})
      await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'})
      assert.equal(await button.evaluate(el=>el===document.activeElement),true,'Escape devolve foco ao ?')
      assert.equal(await button.getAttribute('aria-expanded'),'false')
    }
    const moeda=p.getByRole('button',{name:'Ajuda: Moeda',exact:true})
    await moeda.focus();await p.keyboard.press('Enter');await p.getByRole('dialog',{name:'Moeda',exact:true}).getByRole('button',{name:'Fechar ajuda'}).click()
    assert.equal(await moeda.evaluate(el=>el===document.activeElement),true)
    await p.locator('#fi-principal').fill('100000');await p.locator('#fi-a-rate').fill('6');await p.locator('#fi-b-rate').fill('8')
    await p.locator('#fi-a-flat').fill('1,5');await p.locator('#fi-b-flat').fill('2')
    const row=section.locator('tbody tr').nth(5)
    assert.match(await row.locator('td').nth(1).innerText(),/1.500,00/)
    assert.match(await row.locator('td').nth(5).innerText(),/2.000,00/)
    assert.match(await row.locator('.fi-cost').nth(0).innerText(),/4.500,00/)
    assert.match(await row.locator('.fi-cost').nth(1).innerText(),/6.000,00/)
    await section.getByRole('checkbox').check();assert.equal(await section.locator('.fi-tac-status').innerText(),'TAC incluída.')
    await p.getByRole('button',{name:'Ajuda: TAC',exact:true}).click();assert.match(await p.getByRole('dialog',{name:'TAC',exact:true}).innerText(),/à vista e sem financiamento/)
    assert.match(await p.getByRole('dialog',{name:'TAC',exact:true}).innerText(),/sempre informada em reais/)
    await p.getByRole('dialog',{name:'TAC',exact:true}).getByRole('button',{name:'Fechar ajuda'}).click()
    await p.locator('#fi-a-tac').fill('1000');await p.locator('#fi-b-tac').fill('1000')
    await p.getByRole('button',{name:'Ajuda: Câmbio da TAC · USD',exact:true}).click()
    assert.match(await p.getByRole('dialog',{name:'Câmbio da TAC · USD',exact:true}).innerText(),/TAC em R\$ ÷ câmbio/)
    await p.keyboard.press('Escape')
    await p.locator('#fi-tac-fx').fill('5')
    assert.match(await row.locator('.fi-cost').first().innerText(),/4\.700,00/)
    assert.match(await row.locator('.fi-cost').nth(1).innerText(),/6\.200,00/)
    assert.equal(await p.locator('#fi-a-flat').inputValue(),'1,50')
    assert.equal(await p.locator('#fi-b-flat').inputValue(),'2,00')
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.deepEqual(errors,[])
    await p.screenshot({path:`${out}/page-${width}.png`,fullPage:true})
    await p.close();console.log(`PASS ajudas e flat editável nas duas instituições ${width}`)
    await smokeConverter(browser,width,base,out)
  }
    await smokeConverter(browser,320,base,out)
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)})
