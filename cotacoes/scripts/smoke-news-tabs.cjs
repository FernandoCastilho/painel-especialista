const assert = require('node:assert/strict')
const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  try {
    const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5228'
    for (const width of [390, 1280, 1920]) {
      const page = await browser.newPage({ viewport: { width, height: 960 } })
      await page.goto(`${base}/#resumo`)
      const tabs = page.locator('.terminal-news').getByRole('tablist', { name: 'Notícias' })
      const first = tabs.getByRole('tab', { name: 'Moedas' })
      const last = tabs.getByRole('tab', { name: 'Escala 6x1' })
      await last.waitFor()
      const geometry = await tabs.evaluate(el => ({ rows: new Set([...el.querySelectorAll('[role=tab]')].map(b => Math.round(b.getBoundingClientRect().top))).size, client: el.clientWidth, scroll: el.scrollWidth, overflow: getComputedStyle(el).overflowX }))
      assert.equal(geometry.rows, 1, `abas em uma linha com ${width}px`)
      assert.equal(geometry.overflow, 'auto')
      if (width === 390) assert.ok(geometry.scroll > geometry.client, 'faixa estreita precisa rolar')
      await first.focus()
      await first.press('End')
      assert.equal(await last.getAttribute('aria-selected'), 'true')
      assert.ok(await last.evaluate(el => { const tab = el.getBoundingClientRect(), row = el.parentElement.getBoundingClientRect(); return tab.right <= row.right + 1 && tab.left >= row.left - 1 }), 'última aba visível após navegar pelo teclado')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      await page.close()
      console.log(`Abas de Notícias: ${width}px OK`)
    }
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
