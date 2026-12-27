// Recado da administração: pop-up quando recado.json está ligado, espera outra janela fechar, aparece uma vez por recado e volta quando o texto muda.
// É a única janela que abre sozinha na entrada; conceito do dia e panorama só abrem por clique.
const { chromium } = require('playwright'), assert = require('node:assert/strict')
;(async () => {
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5216'
  const { marketSlot } = await import('../src/marketPopup.js')
  // Segunda-feira, 9h28 de Brasília: horário de edição do panorama, que mesmo assim não abre sozinho.
  const instant = new Date('2026-11-09T12:28:00Z'), slot = marketSlot(instant.getTime())
  assert.ok(slot, 'a fixture deve cair no horário de exibição do panorama')
  const b = await chromium.launch(require('./smoke-launch.cjs')())
  try {
    for (const width of [390, 1280]) {
      const ctx = await b.newContext({ viewport: { width, height: 800 }, serviceWorkers: 'block' }), p = await ctx.newPage(), errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false })) // o recado não aparece para navegador automatizado
      await p.clock.install({ time: instant })
      await ctx.route('**/*', (r) => r.request().url().startsWith(base) ? r.continue() : r.abort())
      let file = { ativo: true, nivel: 'urgente', titulo: 'Manutenção hoje', texto: 'O painel fica fora do ar das 18h às 19h.\nObrigado.' }
      await ctx.route('**/recado.json*', (r) => r.fulfill({ json: file }))
      await p.goto(base + '/#resumo')
      const d = p.getByRole('dialog', { name: 'Manutenção hoje' }); await d.waitFor()
      assert.equal(await p.locator('dialog:modal').count(), 1, 'na entrada, só o recado abre')
      const caixa = await d.boundingBox()
      assert.ok(caixa.x >= 0 && caixa.x + caixa.width <= width && caixa.y >= 0 && caixa.y + caixa.height <= 800, 'recado cabe na tela')
      const borda = () => p.locator('dialog.recado').evaluate((el) => { const s = getComputedStyle(el); return [s.borderTopColor, s.borderTopWidth, s.borderRadius, s.backgroundColor] })
      const urgente = await borda()
      assert.deepEqual(urgente.slice(1, 3), ['3px', '12px'], 'recado mantém a moldura'); assert.notEqual(urgente[3], 'rgba(0, 0, 0, 0)')
      assert.match(await d.innerText(), /urgente da administração[\s\S]*18h às 19h\.\nObrigado\./i)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await d.getByRole('button', { name: 'Entendi' }).click(); await d.waitFor({ state: 'detached' })
      // mesmo recado: não volta ao reabrir
      await p.reload(); await p.locator('.market-table').waitFor()
      await p.waitForTimeout(1500)
      assert.equal(await p.locator('dialog.recado').count(), 0, 'recado já visto não volta')
      assert.equal(await p.locator('dialog:modal').count(), 0, 'segunda visita sem pop-up')
      // recado novo (texto mudou) chega sem recarregar, na próxima leitura (relê a cada minuto)
      file = { ...file, nivel: 'info', titulo: 'Novo indicador', texto: 'A aba Setores ganhou o preço do alumínio.' }
      await p.clock.fastForward('01:05')
      await p.evaluate(() => window.dispatchEvent(new Event('focus')))
      const n = p.getByRole('dialog', { name: 'Novo indicador' }); await n.waitFor({ timeout: 10000 })
      assert.match(await n.innerText(), /^Recado da administração/i)
      assert.notEqual((await borda())[0], urgente[0], 'recado comum e urgente têm cores diferentes')
      await p.keyboard.press('Escape'); await n.waitFor({ state: 'detached' })
      // chega com o Panorama aberto: espera a pessoa fechar, sem se sobrepor
      await p.locator('.panorama-trigger').click()
      const panorama = p.locator('dialog.market-popup'); await p.waitForFunction(() => document.querySelector('dialog.market-popup')?.open)
      file = { ...file, titulo: 'Recado em espera', texto: 'Só depois do Panorama.' }
      const lido = p.waitForResponse('**/recado.json*')
      await p.clock.fastForward('01:05')
      await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await lido
      await p.clock.runFor(3000); await p.waitForTimeout(300)
      assert.equal(await p.locator('dialog.recado').count(), 0, 'recado não se sobrepõe ao Panorama')
      await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog.market-popup')?.open)
      assert.equal(await panorama.evaluate((el) => el.open), false)
      await p.clock.runFor(1500)
      const e = p.getByRole('dialog', { name: 'Recado em espera' }); await e.waitFor()
      await e.getByRole('button', { name: 'Entendi' }).click(); await e.waitFor({ state: 'detached' })
      // desligado: nada aparece, nem com armazenamento limpo (equivale a aparelho novo)
      file = { ativo: false, titulo: 'x', texto: 'y' }
      await p.evaluate(() => localStorage.clear()); await p.reload(); await p.locator('.market-table').waitFor()
      await p.waitForTimeout(1500)
      assert.equal(await p.locator('dialog.recado').count(), 0, 'recado desligado não aparece')
      assert.equal(await p.locator('dialog:modal').count(), 0, 'aparelho novo entra sem nenhuma janela')
      assert.deepEqual(errors, [])
      await ctx.close()
      console.log(width + ' PASS recado da administração: aparece uma vez, recado novo sem recarregar, espera o Panorama fechar, desligado não aparece')

      // Entrada nova em dia útil, em horário de edição do panorama: só o recado aparece.
      const queue = await b.newContext({ viewport: { width, height: 800 }, timezoneId: 'Asia/Tokyo', serviceWorkers: 'block' })
      await queue.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
      await queue.route('**/*', (r) => r.request().url().startsWith(base) ? r.continue() : r.abort())
      await queue.route('**/recado.json*', (r) => r.fulfill({ json: { ativo: true, titulo: 'Recado na fila', texto: 'Aguarde a leitura dos demais conteúdos.' } }))
      const page = await queue.newPage(), queueErrors = []
      page.on('pageerror', (e) => queueErrors.push(e.message))
      await page.clock.install({ time: instant })
      await page.goto(base + '/#resumo')
      // Conceito do dia e panorama ficam nos botões do Mercado e não entram na fila.
      await page.clock.runFor(1500)
      const only = page.getByRole('dialog', { name: 'Recado na fila' }); await only.waitFor()
      assert.equal(await page.locator('dialog:modal').count(), 1, 'não há sobreposição')
      await page.keyboard.press('Escape')
      await page.clock.runFor(5000)
      assert.equal(await page.locator('dialog:modal').count(), 0, 'nada mais abre sozinho')
      assert.equal(await page.locator('dialog.conceito-diario').count(), 0, 'conceito do dia não abre sozinho')
      assert.equal(await page.locator('dialog.market-popup').evaluate((el) => el.open), false, 'panorama não abre sozinho')
      await page.reload(); await page.locator('.market-table').waitFor()
      await page.clock.runFor(5000)
      assert.equal(await page.locator('dialog:modal').count(), 0, 'a recarga não repete o recado')
      assert.deepEqual(queueErrors, [])
      await queue.close()
      console.log(width + ' PASS entrada em dia útil: só o recado; conceito e panorama não abrem sozinhos; nada se repete')
    }
  } finally { await b.close() }
})().catch((e) => { console.error(e); process.exit(1) })
