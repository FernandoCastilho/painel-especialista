const { chromium } = require('playwright')
const { mkdir } = require('node:fs/promises')
const assert = require('node:assert/strict')
const path = require('node:path')

;(async () => {
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
  const out = process.env.INTRADAY_QA_OUTPUT || '/tmp/qa-radar-impactos'
  await mkdir(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  try {
    for (const width of [390, 1280]) {
      const p = await browser.newPage({ viewport: { width, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
      const errors = []
      p.on('pageerror', e => errors.push(e.message))
      await p.clock.install({ time: new Date('2026-12-03T13:00:00Z') })
      await p.route('**/*', route => {
        const u = new URL(route.request().url())
        return u.origin === base ? route.continue() : route.abort()
      })
      await p.goto(base + '/#resumo/radar')
      const radar = p.getByRole('region', { name: 'Radar | Possíveis impactos no Brasil', exact: true })
      await radar.getByRole('link', { name: 'Relatório oficial USDA' }).waitFor()
      assert.match(await radar.innerText(), /O que aconteceu:/)
      assert.match(await radar.innerText(), /10\/11\/2026/)
      assert.match(await radar.innerText(), /sem coleta automática/)
      assert.equal(await radar.evaluate(el => el.scrollWidth > el.clientWidth + 1), false)
      await radar.screenshot({ path: path.join(out, `radar-brasil-${width}.png`) })
      await p.goto(base + '/#cenarios/commodities/oferta-demanda')
      const grains = p.getByRole('region', { name: 'Estimativas de oferta e demanda de grãos', exact: true })
      const usda = grains.locator('summary').filter({ hasText: /USDA/ })
      const conab = grains.locator('summary').filter({ hasText: /Conab/ })
      await usda.click()
      await conab.click()
      await grains.getByRole('link', { name: /Ver boletim oficial de Conab/ }).waitFor()
      assert.match(await grains.innerText(), /milhões de toneladas/)
      assert.match(await grains.innerText(), /atualizado editorialmente/)
      assert.equal(await grains.evaluate(el => el.scrollWidth > el.clientWidth + 1), false)
      await grains.screenshot({ path: path.join(out, `oferta-demanda-${width}.png`) })
      assert.deepEqual(errors, [])
      await p.close()
      console.log('PASS Radar e Commodities: fontes, datas, links e layout em ' + width + 'px')
    }
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
