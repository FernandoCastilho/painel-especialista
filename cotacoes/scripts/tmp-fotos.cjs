const { chromium } = require('playwright')
const base = process.env.SMOKE_BASE_URL
;(async () => {
  const b = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome' })
  const c = await b.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' })
  await c.route('**/*', (r) => new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort())
  const p = await c.newPage(); p.setDefaultTimeout(8000)
  try {
    await p.goto(base + '/#apresentar')
    const g = p.locator('.apz-grupo', { has: p.locator('.apz-grupo-nome', { hasText: /^Bancos$/ }) }); await g.waitFor()
    if ((await g.getAttribute('open')) === null) await g.locator('summary').click()
    await g.locator('.apz-opcao', { hasText: 'Basileia' }).locator('input').check()
    const item = p.locator('.apz-item').last(), l = item.locator('.bank-history-analysis p').first()
    await l.waitFor(); console.log('OK slide: ' + JSON.stringify(await item.innerText()).slice(0, 700))
    await item.scrollIntoViewIfNeeded(); await p.waitForTimeout(500)
    console.log('FOTO slide larg=0 ' + (await item.screenshot({ type: 'jpeg', quality: 70 })).toString('base64'))
  } catch (e) { console.log('ERRO slide ' + e.message.split('\n')[0]) }
  await b.close()
})()
