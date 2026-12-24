const { chromium } = require('playwright'), assert = require('node:assert/strict')
const base = process.env.SMOKE_BASE_URL
;(async () => {
  const b = await chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome' })
  await Promise.all([[1366, 768, 'dark'], [390, 844, 'light'], [320, 640, 'dark']].map(async ([w, h, t]) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block', hasTouch: w < 600 })
    await c.addInitScript((t) => { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', t) }, t)
    await c.route('**/*', (r) => new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort())
    const tela = async (nome, rota, prepara) => {
      const p = await c.newPage(); p.setDefaultTimeout(10000)
      const foto = async (s) => { await p.waitForTimeout(300); console.log(`FOTO ${nome}${s}-${w}-${t} larg=${await p.evaluate(() => document.documentElement.scrollWidth)} ` + (await p.screenshot({ type: 'jpeg', quality: 55 })).toString('base64')) }
      try {
        await p.goto(base + rota); await p.waitForTimeout(1500)
        if (prepara) await prepara(p)
        const q = p.locator('.lampada-quadro').first(), s = q.locator('> summary')
        await q.waitFor(); await q.evaluate((e) => { e.scrollIntoView({ block: 'center' }) })
        assert.equal(await q.evaluate((e) => e.open), false, 'começa fechado')
        const texto = q.locator('p').first(); assert.equal(await texto.isVisible(), false)
        const cx = await s.boundingBox(); assert.ok(cx.height >= 44, 'alvo ' + cx.height)
        await foto('-fechado')
        await p.emulateMedia({ media: 'print' })
        console.log(`IMPRESSAO ${nome}-${w} altura do texto fechado ao imprimir: ${(await texto.boundingBox())?.height ?? 0}`)
        await p.emulateMedia({ media: 'screen' })
        if (w < 600) await s.tap(); else { await s.focus(); await p.keyboard.press('Enter') }
        assert.equal(await texto.isVisible(), true, 'abre'); await q.evaluate((e) => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -110) }); await foto('-aberto')
        console.log(`OK ${nome}-${w}-${t}`)
      } catch (e) { console.log(`ERRO ${nome}-${w}-${t} ${e.message.split('\n')[0]}`) }
      await p.close()
    }
    await tela('setores', '/#setores/pasta/tic')
    await tela('estudo', '/#setores/topico/tic/0')
    await tela('focus', '/#cenarios')
    await tela('bancos', '/#bancos', async (p) => { await p.locator('.banks-table tbody tr[data-metric] button').first().click(); await p.waitForTimeout(1500) })
    await c.close()
  }))
  await b.close()
})()
