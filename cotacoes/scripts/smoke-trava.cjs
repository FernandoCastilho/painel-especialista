// Verifica a tela de trava do painel ("Fredix está fora do ar").
// Roda no lugar dos smokes do painel quando `manutencao.json` tem travado=true:
// com a trava ligada, o App nunca monta, então os smokes normais não têm o que
// conferir — aqui a verificação é a própria tela de trava, não um pulo de testes.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')

const MENSAGEM = 'Fredix está fora do ar'
const out = process.env.SMOKE_TRAVA_QA_OUTPUT || 'qa-trava'

;(async () => {
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
  // O estado servido precisa ser travado: sem isso, este script não deveria rodar.
  const estado = await (await fetch(`${base}/manutencao.json`, { cache: 'no-store' })).json()
  assert.equal(estado.travado, true, 'manutencao.json servido precisa ter travado=true')
  assert.equal(estado.mensagem, MENSAGEM, 'mensagem da trava diferente do esperado: ' + JSON.stringify(estado.mensagem))
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  try {
    fs.mkdirSync(out, { recursive: true })
    for (const width of [1280, 390]) {
      for (const rota of ['/', '/#resumo']) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', hasTouch: width < 600 })
        const page = await context.newPage()
        const errors = []
        page.on('pageerror', e => errors.push(e.message))
        await page.goto(base + rota)
        const alerta = page.getByRole('alert')
        await alerta.waitFor()
        assert.ok((await alerta.innerText()).includes(MENSAGEM), 'tela de trava sem a mensagem: ' + rota)
        assert.equal(await page.locator('.topbar-tabs').count(), 0, 'App montado com a trava ligada: ' + rota)
        assert.deepEqual(errors, [], 'erros de página com a trava ligada: ' + rota)
        if (width === 1280 && rota === '/') await page.screenshot({ path: `${out}/trava-1280.png` })
        await context.close()
        console.log(`Tela de trava conferida em ${width}px ${rota}`)
      }
    }
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
