// Synthetic regression fixtures, not a validation of live provider prices.
const { chromium } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
;(async () => {
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8772'
  const out = process.env.INTRADAY_QA_OUTPUT || 'intraday-qa'
  fs.mkdirSync(out, { recursive: true })
  const now = Date.parse('2026-11-09T14:40:00Z'), first = Date.parse('2026-11-09T10:00:16Z'), generatedAt = Date.parse('2026-11-09T11:20:16Z')
  const b = await chromium.launch(require('./smoke-launch.cjs')())
  const results = []
  try {
    for (const width of [390, 1280]) {
      const context = await b.newContext({ viewport: { width, height: 1000 }, timezoneId: width === 390 ? 'Asia/Tokyo' : 'UTC', serviceWorkers: 'block', reducedMotion: 'reduce' })
      const page = await context.newPage(), errors = []
      page.on('pageerror', e => errors.push(e.message))
      await page.clock.install({ time: now })
      let fresh = false, failed = false, testarLacunas = false
      await context.route('**/*', route => {
        const u = new URL(route.request().url()), name = u.pathname.split('/').pop()
        if (name === 'intraday.json') {
          if (failed) return route.fulfill({ status: 503, body: 'offline fixture' })
          const points = testarLacunas ? [[now-25*60000, 5.5031], [now-20*60000, 5.5030], [now-5*60000, 5.4930], [now, 5.4931]]
            : fresh ? [[first, 5.5031], [now, 5.4931]] : [[first, 5.5031]]
          return route.fulfill({ json: { generatedAt: fresh ? now : generatedAt, source: 'Fixture sintética', series: Object.fromEntries(['USD', 'EUR', 'JPY', 'CNH'].map(c => [c, { points }])) } })
        }
        if (name === 'fx-noticias.json') return route.fulfill({ json: { moedas: { USD: { dias: {
          '2026-11-09': { itens: [
            { t: now - 60000, title: 'Manchete sintética da bandeira', source: 'Fonte de teste', link: 'https://exemplo.test/manchete-dolar' },
            { t: now - 120000, semHora: true, title: 'Notícia sem hora confirmada', source: 'Fonte de teste', link: 'https://exemplo.test/sem-hora' },
          ] },
        } } } } })
        if (name === 'quotes.json') return route.fulfill({ json: { generatedAt, quotes: Object.fromEntries(Object.entries({ USDBRL: 5.5031, EURBRL: 6.16, JPYBRL: .0348, USDCNH: 6.67 }).map(([p, bid]) => [p, { bid: String(bid), ask: String(bid * 1.001), high: String(bid * 1.01), low: String(bid * .99), varBid: '0', pctChange: '0', timestamp: String(first / 1000) }])) } })
        if (u.origin === base) return route.continue()
        return route.abort()
      })
      await page.goto(base + '/#resumo')
      const table = page.getByRole('table', { name: 'Câmbio em reais · últimas referências disponíveis' })
      await table.locator('tbody').first().locator('.market-price').click()
      const detail = page.getByRole('dialog', { name: 'detalhes da moeda', exact: true })
      await detail.waitFor()
      await detail.getByRole('button', { name: 'Dia (intraday)', exact: true }).click()
      await detail.getByText(/Uma única amostra disponível/).waitFor()
      assert.equal(await detail.locator('article.chart header .pct').count(), 0)
      assert.match(await detail.innerText(), /mais de 10 minutos/)
      assert.match(await detail.innerText(), /coleta está atrasada/)
      assert.match(await detail.innerText(), /07:00/)
      assert.equal(await detail.locator('details.table, .fx-perto, .fx-legend').count(), 0)
      assert.equal(await detail.getByText(/Arquivo gerado em|Da primeira amostra/).count(), 0)
      assert.match(await detail.locator('.fx-quote-rail').innerText(), /5,5031/)
      assert.equal(await detail.evaluate(el => el.scrollWidth > el.clientWidth + 1), false)
      await detail.evaluate(el => { const note = document.createElement('p'); note.textContent = 'QA · DADOS SINTÉTICOS'; el.prepend(note) })
      await detail.screenshot({ animations: 'disabled', path: `${out}/${width}-single-sample.png` })
      await page.keyboard.press('Escape')
      await detail.waitFor({ state: 'hidden' })
      await page.getByRole('button', { name: 'Comparar moedas', exact: true }).click()
      const staleCompare = page.getByRole('dialog', { name: 'Comparar moedas', exact: true })
      await staleCompare.waitFor()
      await staleCompare.getByText(/USD:.*mais de 10 minutos/).waitFor()
      const oldSource = await staleCompare.locator('.terminal-chart-source').innerText()
      assert.match(oldSource, /USD:.*última amostra em.*EUR:.*última amostra em/)
      await staleCompare.getByRole('button', { name: 'EUR', exact: true }).click()
      assert.match(await staleCompare.innerText(), /mais de 10 minutos/)
      assert.match(await staleCompare.innerText(), /coleta está atrasada/)
      assert.equal(await staleCompare.locator('.sec-head h3 .pct').count(), 0)
      assert.match(await staleCompare.locator('.terminal-chart-source').innerText(), /última amostra em.*arquivo gerado em/)
      await staleCompare.screenshot({ animations: 'disabled', path: `${out}/${width}-comparison-stale.png` })
      await page.keyboard.press('Escape')
      await staleCompare.waitFor({ state: 'hidden' })
      await table.locator('tbody').first().locator('.market-price').click()
      await detail.waitFor()
      fresh = true
      // A shared response may fill the cache after a poll. Cross two polling boundaries.
      await page.clock.runFor(121000)
      await detail.locator('article.chart header .pct').waitFor()
      const grafico = detail.locator('.plot svg[role="img"]'), rail = detail.locator('.fx-quote-rail')
      const box = await grafico.boundingBox(), railBox = await rail.boundingBox()
      assert.ok(railBox.y + railBox.height <= box.y + 1, 'cotação fixa, acima da área de arrastar')
      const manchete = detail.getByRole('link', { name: 'Manchete sintética da bandeira', exact: true })
      assert.equal(await manchete.count(), 0, 'sem notícia até escolher a bandeira')
      const bandeira = detail.locator('button.fx-dot.news').first()
      assert.equal(await detail.locator('button.fx-dot').count(), 1, 'só a manchete com hora real recebe bandeira')
      assert.match(await bandeira.getAttribute('aria-label'), /11:39/)
      await bandeira.click()
      await manchete.waitFor()
      const balao = detail.getByRole('region', { name: 'Notícia da bandeirinha' })
      assert.equal(await balao.locator('time').innerText(), '11:39')
      assert.equal(await manchete.getAttribute('href'), 'https://exemplo.test/manchete-dolar')
      assert.match(await balao.innerText(), /não comprova a causa/)
      await detail.getByRole('button', { name: 'Fechar notícia', exact: true }).click()
      assert.equal(await manchete.count(), 0)
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.65)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.65, { steps: 8 })
      assert.equal(await detail.locator('.plot .tip').count(), 0, 'sem balão em cima do cursor')
      assert.match(await rail.innerText(), /Cotação/)
      assert.equal(await grafico.locator('.sel-band').count(), 1, 'a seleção continua funcionando')
      await page.mouse.up()
      assert.equal(await detail.locator('.sel-panel, details.table, .fx-perto, .fx-legend').count(), 0)
      const sim = detail.locator('.fx-sim')
      const amount = sim.getByRole('textbox', { name: 'Valor em USD' })
      assert.match(await amount.inputValue(), /^100\.000(?:,00)?$/)
      assert.ok(await sim.evaluate(el => {
        const svg = el.closest('.plot').querySelector('svg[role="img"]')
        return el.getBoundingClientRect().top >= svg.getBoundingClientRect().bottom - 1
      }), 'simulador abaixo do gráfico, conferido no mesmo instante')
      const result = sim.locator('.fx-sim-res')
      assert.match(await result.innerText(), /Pagando no trecho selecionado: R\$\s*1 k a menos/)
      await sim.getByRole('radio', { name: 'Vou receber' }).click()
      assert.match(await result.innerText(), /Recebendo no trecho selecionado: R\$\s*1 k a menos/)
      await amount.fill('200.000')
      assert.match(await result.innerText(), /Recebendo no trecho selecionado: R\$\s*2 k a menos/)
      await bandeira.click()
      await manchete.waitFor()
      await detail.getByRole('button', { name: 'Fechar notícia', exact: true }).click()
      await grafico.press('Escape')
      assert.match(await detail.locator('article.chart header .pct').innerText(), /-0,18%/)
      assert.equal(await detail.getByText(/mais de 10 minutos/).count(), 0)
      failed = true
      // A shared response may fill the cache after a poll. Cross two polling boundaries.
      await page.clock.runFor(121000)
      await detail.getByText(/Não foi possível atualizar. Mantida a última série/).waitFor()
      assert.equal(await detail.getByText(/Ver tabela/).count(), 0)
      assert.match(await detail.locator('.fx-quote-rail').innerText(), /5,4931/)
      failed = false
      // A shared response may fill the cache after a poll. Cross two polling boundaries.
      await page.clock.runFor(121000)
      await detail.getByText(/Não foi possível atualizar. Mantida a última série/).waitFor({ state: 'detached' })
      await page.keyboard.press('Escape')
      await detail.waitFor({ state: 'hidden' })
      await page.getByRole('button', { name: 'Comparar moedas', exact: true }).click()
      const compare = page.getByRole('dialog', { name: 'Comparar moedas', exact: true })
      await compare.waitFor()
      await compare.getByRole('button', { name: 'EUR', exact: true }).click()
      await compare.locator('.resumo-chart svg[tabindex]').waitFor()
      assert.match(await compare.locator('.terminal-chart-source').innerText(), /USD:.*última amostra em.*EUR:.*última amostra em/)
      assert.match(await compare.locator('.terminal-chart-source').innerText(), /última amostra em.*arquivo gerado em/)
      await page.keyboard.press('Escape')
      await compare.waitFor({ state: 'hidden' })
      testarLacunas = true
      await table.locator('tbody').first().locator('.market-price').click()
      await detail.waitFor()
      await page.clock.runFor(121000)
      await detail.getByRole('button', { name: 'Escala por 5 min', exact: true }).click()
      const ligacaoLacuna = detail.locator('path.fx-lacuna-5min')
      await ligacaoLacuna.waitFor()
      assert.equal(await ligacaoLacuna.evaluate(node => getComputedStyle(node).strokeDasharray), 'none')
      assert.equal(await ligacaoLacuna.getAttribute('stroke-linecap'), 'round')
      assert.equal(await ligacaoLacuna.getAttribute('stroke-width'), '1.2')
      assert.equal(await detail.locator('.fx-ponto-5min').count(), 4, 'sem pontos fabricados na lacuna')
      assert.equal((await ligacaoLacuna.getAttribute('d')).match(/M/g)?.length, 1, 'uma única ponte para a lacuna')
      await detail.getByText(/Linha fina: sem cotações coletadas/).waitFor()
      const cabecalhoSemSobreposicao = await detail.locator('.fx-lacunas-nota').evaluate(note => {
        const chart = note.closest('.chart-fullscreen')
        const button = chart.querySelector('.btn-expand').getBoundingClientRect()
        return [note, note.previousElementSibling].every(el => {
          const box = el.getBoundingClientRect()
          return box.right <= button.left || box.top >= button.bottom
        })
      })
      assert.equal(cabecalhoSemSobreposicao, true, 'a legenda e a cotação não ficam sob o botão de maximizar')
      await detail.screenshot({ animations: 'disabled', path: `${out}/${width}-continuous-line.png` })
      await page.keyboard.press('Escape')
      await detail.waitFor({ state: 'hidden' })
      assert.deepEqual(errors, [])
      results.push({ width, timezone: width === 390 ? 'Asia/Tokyo' : 'UTC', passed: true, syntheticFixtures: true, errors, checks: ['single sample without zero return', 'sample vs file timestamp', 'source and collection age', 'recovery', 'network failure retention', 'Escape and repeated dialogs', 'comparison timestamps', 'no dialog overflow', 'only selected flag shows news', 'quote rail above drag area', 'compact USD detail with editable simulator and no table'] })
      await context.close()
    }
    fs.writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 2))
    console.log(JSON.stringify(results, null, 2))
  } finally { await b.close() }
})().catch(e => {
  const out = process.env.INTRADAY_QA_OUTPUT || 'intraday-qa'
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(`${out}/failure.txt`, e.stack || String(e))
  console.error(e)
  process.exit(1)
})
