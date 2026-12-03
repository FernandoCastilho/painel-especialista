const { chromium } = require('playwright')
const assert = require('node:assert/strict')
;(async () => {
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) })
  const values = { PIB: [1.84, 1.00, 0.90], IPCA: [3.80, 5.12, 5.19], Selic: [10.50, 13, 13], Câmbio: [5.50, 5.50, 5.50] }
  const series = Object.fromEntries(Object.entries(values).map(([key, [first, prior, current]]) => [key, { 2027: Array.from({ length: 52 }, (_, i) => ({
    d: new Date(Date.parse('2025-12-05') + i * 7 * 864e5).toISOString().slice(0, 10),
    v: i === 51 ? current : i === 50 ? prior : first,
  })) }]))
  const macro = { generatedAt: Date.now(), focus: { date: '2026-11-27', release: '2026-11-30', link: 'https://www.bcb.gov.br/publicacoes/focus/27112026',
    rows: Object.entries(values).map(([label, [, , median]]) => ({ label, values: { 2026: { median }, 2027: { median } } })),
  } }
  try {
    for (const width of [390, 1366]) {
      let fixture = macro
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' })
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.pathname.endsWith('/macro.json')) return route.fulfill({ json: fixture })
        if (url.pathname.endsWith('/focus-history.json')) return route.fulfill({ json: { series, anos: ['2026','2027'] } })
        if (url.origin === new URL(base).origin) return route.continue()
        return route.abort()
      })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', e => errors.push(e.message))
      await page.goto(base + '/#cenarios')
      const block = page.getByRole('region', { name: 'Focus · leitura executiva' })
      const details = block.locator('details.focus-exec-callout')
      const toggle = details.locator(':scope > summary')
      const ano = label => block.getByRole('button', { name: label, exact: true })
      await block.getByText('Semana · 2026.', { exact: true }).waitFor()
      assert.equal(await ano('2026').getAttribute('aria-pressed'), 'true', '2026 é o padrão em qualquer largura')
      assert.equal(await details.evaluate(el => el.open), true)
      const touchTarget = await toggle.evaluate(async el => {
        const main = el.closest('main')
        const read = () => ({ height: el.getBoundingClientRect().height, offsetHeight: el.offsetHeight, minHeight: getComputedStyle(el).minHeight })
        const before = read()
        await Promise.allSettled((main?.getAnimations() ?? []).map(animation => animation.finished))
        return { before, after: read() }
      })
      console.log('Controle Focus em ' + width + 'px: ' + JSON.stringify(touchTarget))
      assert.ok(touchTarget.after.height >= 44, 'área clicável estável inferior a 44px: ' + JSON.stringify(touchTarget))
      await toggle.focus()
      await toggle.press('Enter')
      await block.getByText('Semana · 2026.', { exact: true }).waitFor({ state: 'hidden' })
      assert.equal(await details.evaluate(el => el.open), false)
      await toggle.press('Space')
      await ano('2027').click()
      await block.getByText(/52 observações semanais/).waitFor()
      assert.match(await block.innerText(), /5,19%/)
      assert.match(await block.innerText(), /\+1,39 p\.p\./)
      assert.match(await block.innerText(), /−0,94 p\.p\./)
      assert.match(await block.innerText(), /Divulgado em 30\/11\/2026/)
      assert.ok(await block.evaluate(el => !!(el.compareDocumentPosition(document.querySelector('.scenario-table')) & Node.DOCUMENT_POSITION_FOLLOWING)))
      assert.ok(await block.evaluate(el => el.scrollWidth <= el.clientWidth + 2), 'resumo sem rolagem horizontal')
      await block.getByText('Leitura cruzada · 03/12/2026', { exact: true }).click()
      await block.getByText(/IBGE divulgou o dado em 02\/12/).waitFor()
      assert.ok(await block.evaluate(el => el.scrollWidth <= el.clientWidth + 2), 'leitura detalhada sem rolagem horizontal')
      await block.getByRole('button', { name: '2026', exact: true }).click()
      await block.getByText(/52 semanas alinhadas ao boletim/).waitFor()
      assert.equal(await block.getByRole('button', { name: '2026', exact: true }).getAttribute('aria-pressed'), 'true')
      await ano('2027').click()
      await page.reload()
      await block.getByText('Semana · 2026.', { exact: true }).waitFor()
      assert.equal(await ano('2026').getAttribute('aria-pressed'), 'true', 'a abertura nova volta para 2026')
      fixture = { ...macro, focus: { ...macro.focus, rows: macro.focus.rows.map(row => ({ ...row, values: { 2027: row.values[2027] } })) } }
      await page.reload()
      await block.getByText('O boletim atual não traz projeções para 2026.', { exact: false }).waitFor()
      assert.equal(await ano('2026').getAttribute('aria-pressed'), 'true', 'sem números de 2026, anuncia ausência em vez de trocar o ano')
      await ano('2027').click()
      await block.getByText(/52 observações semanais/).waitFor()
      assert.deepEqual(errors, [])
      await context.close()
      console.log(`Focus executivo aprovado em ${width}px`)
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
