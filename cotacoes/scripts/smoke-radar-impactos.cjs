const { chromium } = require('playwright')
const { mkdir } = require('node:fs/promises')
const assert = require('node:assert/strict')
const path = require('node:path')

;(async () => {
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
  const out = process.env.INTRADAY_QA_OUTPUT || '/tmp/qa-radar-impactos'
  await mkdir(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  require('./smoke-theme-seed.cjs')(browser)
  try {
    for (const width of [375, 1366]) {
      for (const colorScheme of ['light', 'dark']) {
        const p = await browser.newPage({ colorScheme, viewport: { width, height: 1000 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
        const errors = []
        p.on('pageerror', e => errors.push(e.message))
        await p.clock.install({ time: new Date('2026-12-03T13:00:00Z') })
        await p.route('**/*', route => {
          const u = new URL(route.request().url())
          return u.origin === base ? route.continue() : route.abort()
        })
        await p.goto(base + '/#resumo')
        const tabs = p.getByRole('tablist', { name: 'Notícias', exact: true })
        // O App monta só depois do fetch assíncrono da trava (manutencao.json):
        // aguardar a primeira aba antes de ler, senão allTextContents volta [].
        await tabs.getByRole('tab').first().waitFor()
        assert.deepEqual((await tabs.getByRole('tab').allTextContents()).slice(0, 2), ['Moedas', 'Radar'])
        await tabs.getByRole('tab', { name: 'Radar', exact: true }).click()
        const radar = p.getByRole('region', { name: 'Possíveis impactos no Brasil', exact: true })
        await radar.getByRole('link', { name: 'Relatório oficial USDA' }).waitFor()
        assert.match(await radar.innerText(), /141 milhões/)
        assert.match(await radar.innerText(), /123,5 milhões/)
        assert.match(await radar.innerText(), /Possível impacto/)
        assert.equal(await tabs.getByRole('tab', { name: 'Radar', exact: true }).getAttribute('aria-selected'), 'true')
        assert.match(await radar.innerText(), /10\/11\/2026/)
        assert.equal(await radar.evaluate(el => el.scrollWidth > el.clientWidth + 1), false)
        const article = radar.getByRole('article')
        assert.equal(await article.count(), 1)
        assert.equal(await article.getByRole('heading', { level: 3 }).count(), 1)
        assert.equal(await article.getByRole('heading', { name: 'Possível impacto' }).count(), 1)
        assert.equal(await article.getByRole('link').evaluate(el => el.getBoundingClientRect().height >= 44), true)
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
        assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), colorScheme)
        await radar.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }))
        await radar.screenshot({ path: path.join(out, `radar-brasil-${width}-${colorScheme}.png`) })
        await tabs.getByRole('tab', { name: 'Moedas', exact: true }).click()
        await radar.waitFor({ state: 'detached' })
        await p.goto(base + '/#resumo/radar')
        await radar.waitFor()
        assert.equal(await tabs.getByRole('tab', { name: 'Radar', exact: true }).getAttribute('aria-selected'), 'true')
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
        await grains.screenshot({ path: path.join(out, `oferta-demanda-${width}-${colorScheme}.png`) })
        let radarErrorHits = 0
        await p.route(url => url.origin === base && url.pathname.endsWith('/radar-impactos-brasil.json'), route => {
          radarErrorHits++
          return route.fulfill({ json: { status: 'erro', items: [] } })
        })
        await p.goto(base + '/#resumo/radar')
        await p.reload()
        await radar.getByText('Não foi possível atualizar o Radar. Nenhum resumo disponível.').waitFor()
        assert.ok(radarErrorHits > 0, 'O teste interceptou o arquivo do Radar, incluindo o parâmetro de cache')
        assert.equal(await radar.getByRole('article').count(), 0)
        assert.deepEqual(errors, [])
        await p.close()
        console.log('PASS Radar e Commodities: fontes, datas, links e layout em ' + width + 'px · ' + colorScheme)
      }
    }
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
