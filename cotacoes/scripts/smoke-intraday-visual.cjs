// Visual do gráfico intraday do dólar com um dia sintético (não valida preços reais):
// horas redondas no eixo sem encavalar, texto com cerca de 12 px na tela (também ampliado)
// e lacuna da escala de 5 minutos sem tracejado. Capturas no claro e no escuro, celular e tela grande.
const { chromium } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
;(async () => {
  const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8772'
  const out = process.env.INTRADAY_QA_OUTPUT || 'intraday-qa'
  fs.mkdirSync(out, { recursive: true })
  const now = Date.parse('2026-11-09T21:30:00Z')
  // 05:15 a 18:30 (Brasília): madrugada esparsa, pregão de 5 em 5 minutos e um buraco das 12:30 às 14:00
  const tempos = [Date.parse('2026-11-09T08:15:00Z'), Date.parse('2026-11-09T08:40:00Z'), Date.parse('2026-11-09T09:35:00Z'), Date.parse('2026-11-09T10:20:00Z')]
  for (let t = Date.parse('2026-11-09T12:00:00Z'); t <= Date.parse('2026-11-09T15:30:00Z'); t += 300000) tempos.push(t)
  for (let t = Date.parse('2026-11-09T17:00:00Z'); t <= now; t += 300000) tempos.push(t)
  const points = tempos.map((t, i) => [t, Number((5.33 + 0.012 * Math.sin(i / 7) + 0.004 * Math.cos(i / 2.3)).toFixed(4))])
  const ultimo = points[points.length - 1][1]
  // Manchetes sintéticas, longas de propósito: o balão da bandeirinha precisa abrir inteiro, sem barra de rolagem
  const manchetes = [
    ['12:20', 'Dólar: mercado acompanha Fed, contas públicas e dados de emprego dos Estados Unidos no pregão desta segunda-feira'],
    ['13:10', 'Câmbio no radar: investidores avaliam a decisão do Copom e o fluxo estrangeiro na bolsa brasileira ao longo do dia'],
    ['14:40', 'Real reage a declarações do ministro da Fazenda sobre o arcabouço fiscal e as metas para o próximo ano'],
    ['15:20', 'Moeda americana segue no foco com leilões do Banco Central e vencimentos de contratos de swap cambial'],
    ['15:55', 'Dólar e juros futuros: o que o mercado espera da ata do Fed e dos números de inflação desta semana'],
  ].map(([h, title], i) => ({ t: Date.parse(`2026-11-09T${h}:00-03:00`), title, link: `https://exemplo.invalid/qa-${i}`, source: 'Fonte sintética' }))
  const b = await chromium.launch(require('./smoke-launch.cjs')())
  require('./smoke-theme-seed.cjs')(b)
  const results = []
  try {
    for (const width of [390, 1280]) for (const theme of ['light', 'dark']) {
      const context = await b.newContext({ viewport: { width, height: 900 }, colorScheme: theme, timezoneId: 'America/Sao_Paulo', serviceWorkers: 'block', reducedMotion: 'reduce' })
      const page = await context.newPage(), errors = []
      page.on('pageerror', e => errors.push(e.message))
      await page.clock.install({ time: now + 60000 })
      await context.route('**/*', route => {
        const u = new URL(route.request().url()), name = u.pathname.split('/').pop()
        if (name === 'intraday.json') return route.fulfill({ json: { generatedAt: now, source: 'Fixture sintética', series: Object.fromEntries(['USD', 'EUR', 'JPY', 'CNH'].map(c => [c, { points }])) } })
        if (name === 'fx-noticias.json') return route.fulfill({ json: { moedas: { USD: { dias: { '2026-11-09': { itens: manchetes } } } } } })
        if (name === 'quotes.json') return route.fulfill({ json: { generatedAt: now, quotes: Object.fromEntries(Object.entries({ USDBRL: ultimo, EURBRL: 6.16, JPYBRL: .0348, USDCNH: 6.67 }).map(([p, bid]) => [p, { bid: String(bid), ask: String(bid * 1.001), high: String(bid * 1.01), low: String(bid * .99), varBid: '0', pctChange: '0', timestamp: String(now / 1000) }])) } })
        if (u.origin === base) return route.continue()
        return route.abort()
      })
      await page.goto(base + '/#resumo')
      const table = page.getByRole('table', { name: 'Câmbio em reais · últimas referências disponíveis' })
      await table.locator('tbody').first().locator('.market-price').click()
      const detail = page.getByRole('dialog', { name: 'detalhes da moeda', exact: true })
      await detail.waitFor()
      const dia = detail.getByRole('button', { name: 'Dia (intraday)', exact: true })
      if (await dia.count()) await dia.click()
      // Cotação do topo fora do botão de ampliar também sem a legenda da linha fina (escala automática)
      const livreDoBotao = () => detail.locator('.chart-fullscreen .btn-expand').first().evaluate(btn => {
        const b = btn.getBoundingClientRect(), plot = btn.closest('.chart-fullscreen').querySelector('.plot-fx')
        return [...plot.querySelectorAll('.fx-quote-rail, .fx-lacunas-nota')].every(el => { const r = el.getBoundingClientRect(); return r.right <= b.left || r.top >= b.bottom || r.bottom <= b.top })
      })
      await detail.locator('.fx-quote-rail').first().waitFor()
      assert.equal(await detail.locator('.fx-lacunas-nota').count(), 0, 'escala automática sem legenda da linha fina')
      assert.equal(await livreDoBotao(), true, `${width}-${theme}: cotação sob o botão de ampliar na escala automática`)
      // Cada bandeirinha abre a notícia inteira (sem barra de rolagem) e o balão fica dentro da tela
      const bandeiras = detail.locator('.plot-fx .fx-dot')
      const total = await bandeiras.count()
      assert.ok(total >= 2, `${width}-${theme}: só ${total} bandeirinhas`)
      for (let i = 0; i < total; i++) {
        await bandeiras.nth(i).scrollIntoViewIfNeeded()
        await bandeiras.nth(i).evaluate(el => el.click()) // bandeiras vizinhas podem se sobrepor
        const balao = detail.locator('.fx-balao')
        await balao.waitFor()
        const m = await balao.evaluate(el => { const r = el.getBoundingClientRect(); return { sobra: el.scrollHeight - el.clientHeight, top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: document.documentElement.clientWidth, h: innerHeight } })
        assert.ok(m.sobra <= 1, `${width}-${theme}: balão ${i + 1} com barra de rolagem (${m.sobra} px escondidos)`)
        assert.ok(m.top >= 0 && m.left >= 0 && m.bottom <= m.h && m.right <= m.w, `${width}-${theme}: balão ${i + 1} sai da tela ${JSON.stringify(m)}`)
        if (i === total - 1) await page.screenshot({ animations: 'disabled', path: `${out}/visual-${width}-${theme}-balao.png` })
        await balao.getByRole('button', { name: 'Fechar notícia' }).click()
      }
      await detail.getByRole('button', { name: 'Escala por 5 min', exact: true }).click()
      await detail.locator('path.fx-lacuna-5min').waitFor()
      assert.equal(await detail.locator('path.fx-lacuna-5min').getAttribute('stroke-dasharray'), null, 'lacuna sem tracejado')
      await detail.getByText(/Linha fina: sem cotações coletadas/).waitFor()

      // Mede o texto do gráfico na tela: horas do eixo (redondas, sem encavalar) e tamanho dos números.
      const medir = scope => scope.locator('.plot-fx svg').first().evaluate(svg => {
        const caixa = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, w: r.width, h: r.height, texto: el.textContent } }
        const ticks = [...svg.querySelectorAll('text.tick')]
        const base = Math.max(...ticks.map(el => Number(el.getAttribute('y')) || 0))
        return {
          horas: ticks.filter(el => Number(el.getAttribute('y')) === base).map(caixa).sort((a, b) => a.x - b.x),
          eixoY: ticks.filter(el => Number(el.getAttribute('y')) !== base).map(caixa),
          rotulos: [...svg.querySelectorAll('text.vlabel')].map(caixa),
        }
      })
      const conferir = (m, onde) => {
        assert.ok(m.horas.length >= 3, `${onde}: poucas horas no eixo (${m.horas.length})`)
        for (const h of m.horas) assert.match(h.texto, /^\d\d:(00|15|30|45)$/, `${onde}: hora quebrada ${h.texto}`)
        for (let i = 1; i < m.horas.length; i++) assert.ok(m.horas[i].x - (m.horas[i - 1].x + m.horas[i - 1].w) >= 8, `${onde}: horas encavaladas ${m.horas[i - 1].texto} e ${m.horas[i].texto}`)
        for (const t of [...m.horas, ...m.eixoY, ...m.rotulos]) assert.ok(t.h >= 11 && t.h <= 19, `${onde}: "${t.texto}" com ${t.h.toFixed(1)} px de altura`)
        assert.ok(m.rotulos.length <= 2, `${onde}: ${m.rotulos.length} números dentro do gráfico`)
      }
      const normal = await medir(detail)
      conferir(normal, `${width}-${theme}`)
      assert.equal(await livreDoBotao(), true, `${width}-${theme}: cotação ou legenda sob o botão de ampliar`)
      await detail.evaluate(el => { const note = document.createElement('p'); note.textContent = 'QA · DADOS SINTÉTICOS'; el.prepend(note) })
      await detail.screenshot({ animations: 'disabled', path: `${out}/visual-${width}-${theme}-5min.png` })

      await detail.getByRole('button', { name: 'Maximizar gráfico' }).first().click()
      const ampliado = page.getByRole('dialog', { name: 'Gráfico maximizado' })
      await ampliado.waitFor()
      await page.waitForTimeout(300)
      const grande = await medir(ampliado)
      conferir(grande, `${width}-${theme}-ampliado`)
      await page.screenshot({ animations: 'disabled', path: `${out}/visual-${width}-${theme}-ampliado.png` })
      assert.deepEqual(errors, [])
      results.push({ width, theme, passed: true, syntheticFixtures: true, horas: normal.horas.map(h => h.texto), horasAmpliado: grande.horas.map(h => h.texto), alturaTexto: normal.horas[0]?.h, alturaTextoAmpliado: grande.horas[0]?.h })
      await context.close()
    }
    fs.writeFileSync(`${out}/visual-results.json`, JSON.stringify(results, null, 2))
    console.log(JSON.stringify(results, null, 2))
  } finally { await b.close() }
})().catch(e => {
  const out = process.env.INTRADAY_QA_OUTPUT || 'intraday-qa'
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(`${out}/visual-error.txt`, String(e?.stack || e))
  console.error(e)
  process.exit(1)
})
