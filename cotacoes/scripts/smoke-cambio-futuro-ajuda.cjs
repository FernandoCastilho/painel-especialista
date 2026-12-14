// Câmbio futuro (pedido de 27/11/2026): "?" ao lado do título com a explicação e o vídeo do YouTube embutido.
// Confere que a ajuda abre, cabe na tela e traz o vídeo; registra se o YouTube carregou o player (depende da rede do CI).
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.CF_AJUDA_QA_OUTPUT || 'cf-ajuda-qa'

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  require('./smoke-theme-seed.cjs')(browser)
  const report = []
  try {
    for (const [width, height] of [[1366, 768], [390, 844]]) for (const theme of ['light', 'dark']) {
      const page = await (await browser.newContext({ viewport: { width, height }, colorScheme: theme, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage()
      await page.goto(`${base}/#calculadora/cambio-futuro`)
      await page.locator('#cf-f-title').waitFor()
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
      const operacao = page.locator('[aria-labelledby="cf-f-op"]')
      const mesa = page.locator('[aria-labelledby="cf-f-mesa"]')
      const resultado = page.locator('[aria-labelledby="cf-f-tabela"]')
      await operacao.waitFor()
      const [esquerda, direita, abaixo] = await Promise.all([operacao.boundingBox(), mesa.boundingBox(), resultado.boundingBox()])
      assert.ok(await operacao.evaluate(el => el.parentElement.classList.contains('cf-f-entrada') &&
        el.parentElement.querySelector('[aria-labelledby="cf-f-mesa"]')), 'Passos 1 e 2 precisam estar no mesmo quadro')
      assert.ok(abaixo.y >= Math.max(esquerda.y + esquerda.height, direita.y + direita.height) - 1, 'Resultados abaixo de todo o quadro')
      if (width >= 900) {
        assert.ok(Math.abs(esquerda.y - direita.y) <= 1 && esquerda.x + esquerda.width <= direita.x + 1, 'Desktop: operação à esquerda e cotação à direita')
      } else {
        assert.ok(Math.abs(esquerda.x - direita.x) <= 1 && esquerda.y + esquerda.height <= direita.y + 1, 'Celular: cotação abaixo da operação')
      }
      assert.ok(direita.x >= 0 && direita.x + direita.width <= width + 1, 'Cotação sem transbordar a tela')
      await operacao.getByLabel('Valor em USD', { exact: true }).fill('100.000,00')
      await mesa.getByLabel('Spot (R$/USD)', { exact: true }).fill('5,916')
      assert.match(await mesa.locator('#cf-f-valor-brl').textContent(), /591\.600,00/, 'Layout preserva o cálculo do valor em reais')
      await page.screenshot({ path: path.join(out, `quadro-${width}-${theme}.png`) })
      console.log(`${width}px/${theme}: layout e recálculo OK`)
      if (theme === 'dark' || process.env.CF_LAYOUT_ONLY === '1') {
        await page.close()
        continue
      }
      const help = page.getByRole('button', { name: 'Ajuda: O que é câmbio futuro' })
      assert.equal(await help.count(), 1, `${width}px: "?" ao lado do título`)
      await help.click()
      const dialog = page.getByRole('dialog', { name: 'O que é câmbio futuro' })
      await dialog.waitFor()
      const frame = dialog.locator('iframe')
      assert.match(await frame.getAttribute('src'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/xJr3uf1CXSo$/)
      const box = await dialog.boundingBox(), video = await frame.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1, `${width}px: ajuda dentro da tela ${JSON.stringify(box)}`)
      assert.ok(Math.abs(video.width / video.height - 16 / 9) < 0.05, `${width}px: vídeo em 16:9 ${JSON.stringify(video)}`)
      await frame.scrollIntoViewIfNeeded()
      // O player é de outro site: só registra o que aparece, sem reprovar por falta de rede.
      let player = 'não carregou'
      try {
        const yt = await (await frame.elementHandle()).contentFrame()
        await yt.waitForLoadState('domcontentloaded', { timeout: 15000 })
        await page.waitForTimeout(3000)
        const t = (await yt.locator('body').innerText({ timeout: 5000 })).replace(/\s+/g, ' ').trim()
        player = /indispon|unavailable|não está disponível|desativad|disabled/i.test(t) ? `bloqueado: ${t.slice(0, 160)}` : `ok: ${t.slice(0, 120)}`
      } catch (error) { player = `não carregou: ${error.message.split('\n')[0]}` }
      report.push({ width, player })
      console.log(`${width}px player: ${player}`)
      await page.screenshot({ path: path.join(out, `ajuda-${width}.png`) })
      await page.close()
    }
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2))
    await browser.close()
  }
})().catch(error => { console.error(error); process.exit(1) })
