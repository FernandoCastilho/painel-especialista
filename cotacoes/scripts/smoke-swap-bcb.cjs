// Card "BCB · Leilões de swap cambial" retirado em 14/12/2026 (pedido de Fernando).
// Este passo continua no CI porque o arquivo de workflow não pode ser editado pela integração;
// ele agora confere a ausência do card no Resumo.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const base = process.env.SMOKE_BASE_URL || process.env.SMOKE_BASE || 'http://127.0.0.1:8768'
;(async () => {
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  await page.goto(`${base}/#resumo`)
  await page.waitForTimeout(1500)
  assert.equal(await page.locator('.swap-aviso').count(), 0, 'card de leilões de swap retirado')
  assert.doesNotMatch(await page.locator('body').innerText(), /Leilões de swap cambial/)
  await browser.close()
  console.log('smoke-swap-bcb: card ausente ok')
})().catch((e) => { console.error(e); process.exitCode = 1 })
