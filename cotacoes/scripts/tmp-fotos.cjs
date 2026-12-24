const { chromium } = require('playwright')
const base = process.env.SMOKE_BASE_URL
;(async () => {
  const b = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome' })
  const c = await b.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' })
  await c.route('**/*', (r) => new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort())
  const p = await c.newPage(); p.setDefaultTimeout(10000)
  const marca = async (g, o) => { const x = p.locator('.apz-grupo', { has: p.locator('.apz-grupo-nome', { hasText: new RegExp(`^${g}$`) }) }); await x.waitFor(); if ((await x.getAttribute('open')) === null) await x.locator('summary').click(); await x.locator('.apz-opcao', { hasText: o }).locator('input').check() }
  try {
    await p.goto(base + '/#apresentar')
    await marca('Calculadoras', 'Conta Garantida')
    const d = p.locator('.apz-item').last().locator('.cg-iof-drawer'); await d.waitFor({ state: 'attached' })
    const ver = () => d.evaluate((e) => [e.open, getComputedStyle(e).display].join(' '))
    console.log('OK gaveta com a regra nova: ' + await ver())
    await p.addStyleTag({ content: '.sl-corpo details:not([open]):not(.bank-history-analysis > .lampada-quadro) { display: none; }' })
    console.log('OK gaveta com a regra antiga: ' + await ver())
  } catch (e) { console.log('ERRO gaveta ' + e.message.split('\n')[0]) }
  await b.close()
})()
