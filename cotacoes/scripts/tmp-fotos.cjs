const { chromium } = require('playwright'), path = require('path')
const base = process.env.SMOKE_BASE_URL
;(async () => {
  const b = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome' })
  await Promise.all([[1366, 768, 'light'], [390, 844, 'dark'], [390, 844, 'light'], [1366, 768, 'dark']].map(async ([w, h, t]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 600 })
    await c.addInitScript((t) => { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', t) }, t)
    await c.route('**/*', (r) => new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort())
    const foto = async (nome, rota, prepara, alvo) => {
      const p = await c.newPage(); p.setDefaultTimeout(8000)
      try {
        await p.clock.setFixedTime(new Date('2026-12-25T02:30:00Z'))
        await p.goto(base + rota); await p.waitForTimeout(2500)
        const n = p.getByRole('button', { name: 'Entendi', exact: true }); if (await n.count()) await n.first().click()
        if (prepara) await prepara(p)
        if (alvo) await p.locator(alvo).first().evaluate((e) => e.scrollIntoView({ block: 'start' }))
        if (alvo) await p.evaluate(() => scrollBy(0, -90))
        await p.waitForTimeout(500)
        const larg = await p.evaluate(() => document.documentElement.scrollWidth)
        const buf = await p.screenshot({ type: 'jpeg', quality: 55 })
        console.log(`FOTO ${nome}-${w}-${t} larg=${larg} ` + buf.toString('base64'))
      } catch (e) { console.log(`ERRO ${nome}-${w}-${t} ${e.message.split('\n')[0]}`) }
      await p.close()
    }
    await foto('mercado', '/#resumo', null, '.fluxo-card')
    await foto('lampada', '/#resumo', async (p) => { await p.locator('.fluxo-card').scrollIntoViewIfNeeded(); await p.locator('.fluxo-card .lampada > button').first().click() })
    await foto('feriado', '/#resumo', null, '.holiday-notice')
    await foto('focus', '/#cenarios', async (p) => { await p.locator('.focus-exec-callout > summary').click() }, '.focus-exec-callout')
    await foto('setores', '/#setores/pasta/tic', null, '.lampada-quadro')
    await foto('estudo', '/#setores/topico/tic/0', null, '.lampada-quadro')
    await foto('panorama', '/#resumo', async (p) => { await p.getByRole('button', { name: /panorama/i }).first().click(); await p.locator('.mp-summary').evaluate((e) => e.scrollIntoView({ block: 'center' })) })
    await foto('bancos', '/#bancos', async (p) => { await p.locator('.banks-table tbody tr[data-metric] button').first().click() }, '.bank-history-analysis')
    await c.close()
  }))
  await b.close()
})()
