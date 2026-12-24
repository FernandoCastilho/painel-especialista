const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { mkdirSync } = require('node:fs'), { join } = require('node:path')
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
      const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', hasTouch: width < 600 })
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
      const semana2026 = block.getByText('Semana · 2026.', { exact: true })
      await toggle.waitFor()
      assert.equal(await details.evaluate(el => el.open), false, 'começa recolhido')
      assert.equal(await ano('2026').isVisible(), false)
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
      await semana2026.waitFor()
      assert.equal(await ano('2026').getAttribute('aria-pressed'), 'true', '2026 é o padrão em qualquer largura')
      await ano('2027').click()
      await toggle.focus()
      await toggle.press('Space')
      await ano('2027').waitFor({ state: 'hidden' })
      assert.equal(await details.evaluate(el => el.open), false)
      await toggle.press('Space')
      await ano('2027').waitFor()
      assert.equal(await ano('2027').getAttribute('aria-pressed'), 'true', 'fechar e reabrir preserva o ano na instância')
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
      await toggle.waitFor()
      assert.equal(await details.evaluate(el => el.open), false, 'recarregar volta a recolher')
      await toggle.click()
      await semana2026.waitFor()
      assert.equal(await ano('2026').getAttribute('aria-pressed'), 'true', 'a abertura nova volta para 2026')
      fixture = { ...macro, focus: { ...macro.focus, rows: macro.focus.rows.map(row => ({ ...row, values: { 2027: row.values[2027] } })) } }
      await page.reload()
      await toggle.waitFor()
      assert.equal(await details.evaluate(el => el.open), false)
      await toggle.click()
      await block.getByText('O boletim atual não traz projeções para 2026.', { exact: false }).waitFor()
      assert.equal(await ano('2026').getAttribute('aria-pressed'), 'true', 'sem números de 2026, anuncia ausência em vez de trocar o ano')
      await ano('2027').click()
      await block.getByText(/52 observações semanais/).waitFor()
      const history = page.locator('.focus-hist-card')
      const toolbar = history.locator(':scope > .chart-fullscreen:not(.is-expanded) > div > .chart-fullscreen-toolbar')
      const maximize = toolbar.getByRole('button', { name: 'Maximizar gráfico', exact: true })
      await history.getByRole('heading', { name: 'Histórico do Focus · 52 semanas' }).waitFor()
      const rect = await maximize.boundingBox()
      const cardRect = await history.boundingBox()
      assert.ok(rect && cardRect && rect.x > cardRect.x + cardRect.width / 2 && rect.y - cardRect.y < 36)
      if (width < 600) assert.ok(await maximize.evaluate(el => el.offsetWidth >= 44 && el.offsetHeight >= 44))
      const expanded = history.locator(':scope > dialog.chart-fullscreen[aria-label="Gráfico maximizado"]')
      if (width < 600) await maximize.tap()
      else await maximize.click()
      await expanded.getByRole('heading', { name: 'Histórico do Focus · 52 semanas' }).waitFor()
      assert.equal(await expanded.locator('.focus-hist-item').count(), 4)
      await expanded.getByRole('button', { name: 'Fechar gráfico maximizado' }).click()
      await expanded.waitFor({ state: 'hidden' })
      await toolbar.locator('.btn-expand:focus').waitFor()
      await page.keyboard.press('Enter')
      await expanded.waitFor()
      await expanded.evaluate(dialog => dialog.dispatchEvent(new Event('close')))
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.ok(await expanded.isVisible(), 'o fechamento anterior não fecha o gráfico reaberto')
      await page.keyboard.press('Escape')
      assert.equal(await expanded.isVisible(), true)
      await page.keyboard.press('Escape')
      await expanded.waitFor({ state: 'hidden' })
      await toolbar.locator('.btn-expand:focus').waitFor()
      assert.deepEqual(errors, [])
      await context.close()
      console.log(`Focus executivo aprovado em ${width}px`)
    }
    // Tabela por instituição e histórico, com os números reais dos bancos (cenarios.json do pacote), nos tamanhos de uso e nos dois temas.
    const out = process.env.CENARIO_QA_OUTPUT || (process.env.RUNNER_TEMP && join(process.env.RUNNER_TEMP, 'qa-universal', 'cenario'))
    if (out) mkdirSync(out, { recursive: true })
    const completo = Object.fromEntries(Object.entries(series).map(([key, anos]) => [key, { 2026: anos[2027].map(p => ({ ...p, v: +(p.v * 1.05).toFixed(2) })), 2027: anos[2027] }]))
    const { years } = (await (await fetch(base + '/cenarios.json')).json()).institutions.find(i => i.name === 'Santander')
    const esperado = ['2026', '2027'].flatMap(ano => ['pib', 'ipca', 'selic', 'usd'].map(k => years[ano][k].toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })))
    for (const [width, height] of [[360, 780], [390, 844], [820, 1180], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1920, 1080]]) for (const theme of ['dark', 'light']) {
      const rotulo = `Cenário ${width}px ${theme}`
      const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', hasTouch: width < 900, reducedMotion: 'reduce' })
      await context.addInitScript(t => { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', t) }, theme)
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.pathname.endsWith('/macro.json')) return route.fulfill({ json: macro })
        if (url.pathname.endsWith('/focus-history.json')) return route.fulfill({ json: { series: completo, anos: ['2026', '2027'] } })
        return url.origin === new URL(base).origin ? route.continue() : route.abort()
      })
      const page = await context.newPage()
      await page.goto(base + '/#cenarios')
      const tabela = page.locator('.scenario-table'), card = page.locator('.focus-hist-card')
      await tabela.locator('tbody tr:nth-child(4) td time').waitFor()
      await card.locator('.focus-hist-item .ml-svg').nth(3).waitFor()
      const medidas = await tabela.evaluate(t => {
        const caixa = t.parentElement.getBoundingClientRect(), datas = [...t.querySelectorAll('tbody tr')].map(tr => tr.lastElementChild)
        const cabe = el => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(), c = el.getBoundingClientRect(); return b.width > 0 && b.left >= c.left - 1 && b.right <= c.right + 1 && b.right <= caixa.right + 1 }
        const meio = r => r.top + r.height / 2, numero = tr => { const r = document.createRange(); r.selectNodeContents(tr.querySelector('td').firstChild); return meio(r.getBoundingClientRect()) }
        const desvio = Math.max(...[...t.querySelectorAll('tbody tr')].map(tr => Math.abs(meio(tr.querySelector('.sc-logo').getBoundingClientRect()) - numero(tr))))
        return { desvio, sobra: t.parentElement.scrollWidth - t.parentElement.clientWidth, datas: datas.map(d => d.innerText.trim()), cabem: datas.every(cabe) && cabe(t.querySelector('thead .sc-data')), santander: [...t.querySelectorAll('tbody tr:nth-child(4) td')].map(d => d.firstChild.textContent) }
      })
      assert.ok(medidas.sobra <= 1, `${rotulo}: tabela sem deslizar (${medidas.sobra}px)`)
      assert.ok(medidas.desvio <= 3, `${rotulo}: logo e números na mesma linha (${medidas.desvio}px)`)
      assert.ok(medidas.cabem, `${rotulo}: data cortada`)
      assert.ok(medidas.datas.length === 6 && medidas.datas.every(d => width < 700 ? /^\d{2}\/\d{2}$/.test(d) : /^\d{2}\/\d{2}\/\d{4}$/.test(d)), `${rotulo}: ${medidas.datas}`)
      assert.deepEqual(medidas.santander.slice(0, 8), esperado, `${rotulo}: números do Santander iguais aos do arquivo`)
      // só o quadro geral amplia; nenhum gráfico de dentro repete o botão, e o título não fica embaixo dele
      assert.equal(await card.getByRole('button', { name: 'Maximizar gráfico', exact: true }).count(), 1, `${rotulo}: um só botão de ampliar`)
      const h = await card.evaluate(c => {
        const box = s => c.querySelector(s).getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(c.querySelector('h3'))
        const notas = [...c.querySelectorAll('.focus-hist > .muted')]
        return { titulo: range.getBoundingClientRect().right, botao: box('.btn-expand').left, fundoBotao: box('.btn-expand').bottom, topoGrade: box('.focus-hist-grade').top, fimGrade: box('.focus-hist-grade').bottom, nota: notas[0].getBoundingClientRect().top, texto: notas[0].innerText, letra: parseFloat(getComputedStyle(notas[0]).fontSize) }
      })
      assert.ok(h.titulo <= h.botao && h.fundoBotao <= h.topoGrade + 1, `${rotulo}: botão sobre o título ou os gráficos`)
      assert.ok(h.nota >= h.fimGrade && h.letra >= 12 && h.letra < 14, `${rotulo}: atualização no rodapé em letra pequena`)
      assert.match(h.texto, /^Atualização: expectativas coletadas até 27\/11\/2026,/)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${rotulo}: página sem rolagem horizontal`)
      if (out) {
        await tabela.locator('xpath=ancestor::article').screenshot({ path: join(out, `tabela-${width}-${theme}.png`) })
        await card.screenshot({ path: join(out, `historico-${width}-${theme}.png`) })
      }
      await context.close()
      console.log(`${rotulo}: aprovado`)
    }
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
