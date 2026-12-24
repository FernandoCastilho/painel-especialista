const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const launch = require('./smoke-launch.cjs')
const path = require('node:path')
const fs = require('node:fs')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5318'

;(async () => {
  const browser = await chromium.launch(launch())
  try {
    for (const mobile of [false, true]) {
      const page = await browser.newPage({ viewport: { width: mobile ? 390 : 1280, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' })
      if (process.env.PRACA_STATIC_DIST) {
        const root = path.resolve(process.env.PRACA_STATIC_DIST)
        const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }
        await page.route(new URL(base).origin + '/**', route => {
          const url = new URL(route.request().url())
          const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
          if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 })
          return route.fulfill({ path: file, contentType: types[path.extname(file)] })
        })
      }
      await page.goto(base + '/#calculadora/giro')
      const giro = page.frameLocator('iframe.giro-simulador')
      const field = giro.getByRole('combobox', { name: 'Praça do contrato', exact: true })
      // A praça fica em Condições, recolhida em uma linha desde 24/12/2026.
      const condicoes = giro.locator('#condicoes > summary')
      await condicoes.waitFor({ timeout: 5000 })
      assert.match(await condicoes.innerText(), /Votorantim - SP/)
      await condicoes.click()
      await field.waitFor({ timeout: 5000 })
      assert.equal(await field.inputValue(), 'Votorantim - SP')
      const data = giro.locator('#dateBR'), primeira = giro.locator('#paymentNote27')
      await data.fill('14/07/2028')
      await giro.locator('#firstDueBR').fill('15/08/2028')
      assert.match(await primeira.innerText(), /15\/08\/2028/)
      // O seletor é um datalist nativo. Verifique as sugestões reais do campo e
      // exercite a entrada por teclado e toque sem depender do menu do sistema.
      const opcoes = () => field.evaluate(el => Array.from(el.list.options, o => o.value))
      if (mobile) await field.tap()
      else await field.focus()
      await field.fill('soroc')
      assert.deepEqual(await opcoes(), ['Sorocaba - SP'])
      await field.fill((await opcoes())[0])
      await field.press('Tab')
      assert.equal(await field.inputValue(), 'Sorocaba - SP')
      assert.match(await primeira.innerText(), /16\/08\/2028/, 'feriado municipal da praça passa ao próximo dia útil')
      await field.fill('nao existe')
      assert.deepEqual(await opcoes(), [])
      assert.equal(await field.getAttribute('aria-invalid'), 'true')
      await giro.getByText('Escolha a cidade e a UF na lista.', { exact: true }).first().waitFor()
      assert.equal(await giro.locator('#payment').innerText(), '—')
      await field.fill('sao paulo')
      assert.ok((await opcoes()).includes('São Paulo - SP'), 'busca sem acentos')
      if (process.env.PRACA_SCREENSHOT && !mobile) await giro.locator('#simulationBox').screenshot({ path: process.env.PRACA_SCREENSHOT })
      await field.fill('Sorocaba - SP')
      await field.press('Tab')
      await page.reload()
      await condicoes.click()
      assert.equal(await field.inputValue(), 'Sorocaba - SP')
      assert.match(await primeira.innerText(), /16\/08\/2028/)
      await giro.locator('#simSettings > summary').click()
      await giro.locator('#reset').click()
      assert.equal(await field.inputValue(), 'Votorantim - SP')
      await page.close()
    }
    console.log('Busca da praça: teclado, toque, acentos, busca vazia, escolha persistida e limpeza OK')
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
