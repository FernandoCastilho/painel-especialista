// Idade dos dados nos estudos de setor: selo no gráfico, aviso no topo, série coletada e calendário das fontes. Conteúdo real, sem rede externa.
const { chromium } = require('playwright')
const assert = require('node:assert/strict'), fs = require('node:fs')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.IDADE_QA_OUTPUT || 'workspace-qa/idade-setores'
;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  require('./smoke-theme-seed.cjs')(browser)
  try {
    for (const width of [390, 1280]) for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
      const erros = [], page = await ctx.newPage()
      page.on('pageerror', (e) => erros.push(e.message))
      await page.clock.setFixedTime(new Date('2026-12-27T15:00:00Z'))
      await ctx.route('**/*', (r) => {
        const url = new URL(r.request().url())
        if (url.origin !== new URL(base).origin) return r.abort()
        // Coleta fixa: o teste não pode mudar de resultado quando a fonte divulga.
        return url.pathname.endsWith('/setores.json') ? r.fulfill({ path: `${__dirname}/../test/fixtures/setores-2712.json` }) : r.continue()
      })
      // Data fixa: o selo depende do dia, e o teste não pode vencer com o calendário.
      await ctx.clock.setFixedTime(new Date('2026-12-27T15:00:00Z'))
      const foto = async (alvo, nome) => { await alvo.scrollIntoViewIfNeeded(); await alvo.screenshot({ path: `${out}/${nome}-${width}-${theme}.png` }) }
      const semEstouro = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), false, 'a página estourou a largura')

      // Cimento: o gráfico do IBGE chega a 2025 e o texto que ainda comenta 2024 fica avisado.
      await page.goto(`${base}/#setores/topico/construcao/3`)
      const grafico = page.locator('.study-chart').filter({ hasText: 'minerais não metálicos' }).last()
      await grafico.getByText('Em dia', { exact: true }).waitFor()
      assert.match(await grafico.innerText(), /Dado de 2025[\s\S]*2025\s*-0,2/)
      const aviso = page.locator('.idade-aviso')
      await aviso.locator('summary').click()
      assert.match(await aviso.innerText(), /2 dados antigos[\s\S]*Custo da construção[\s\S]*ainda comenta 2024/)
      await semEstouro(); await foto(aviso, 'cimento-aviso'); await foto(grafico, 'cimento-grafico')

      const fontes = page.locator('details').filter({ has: page.getByText('Quando cada fonte deste setor publica', { exact: true }) }).last()
      await fontes.locator('summary').click()
      await fontes.getByRole('row').nth(5).waitFor()
      assert.match(await fontes.innerText(), /IBGE[\s\S]*jan\/2002[\s\S]*07\/01\/2027/)
      // nenhuma palavra partida no meio: a coluna mais estreita ainda cabe "trimestral"
      assert.ok(await fontes.locator('td').evaluateAll((l) => Math.min(...l.map((td) => td.clientWidth))) >= 70)
      await semEstouro(); await foto(fontes, 'cimento-fontes')

      // Pet: associação sem coleta, o gráfico segue em 2024 e a tela diz que é antigo.
      await page.goto(`${base}/#setores/topico/pet/0`)
      const pet = page.locator('.study-chart').filter({ hasText: 'mercado pet' }).last()
      await pet.getByText('Dado antigo', { exact: true }).waitFor()
      assert.match(await pet.innerText(), /Dado de 2024\. A fonte já publicou 2025/)
      await semEstouro(); await foto(pet, 'pet-grafico')
      assert.deepEqual(erros, [])
      await ctx.close()
    }
    console.log('Idade dos dados de setor: tela conferida em 390 e 1280 px, claro e escuro')
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exit(1) })
