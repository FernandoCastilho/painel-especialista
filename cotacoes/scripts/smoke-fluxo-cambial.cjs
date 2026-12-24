// Mercado: histórico do fluxo cambial, "?" com a fonte, lâmpada da leitura executiva e contagem do feriado,
// em notebook e celular, nos dois temas. Usa o arquivo fixo de test/fixtures; o resto da rede fica fora.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const FONTE = 'BCB, Movimento de câmbio contratado. Contratos fechados, sem interbancário nem operações do BCB.'

;(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) })
  try {
    for (const [width, height] of [[320, 640], [320, 844], [360, 640]]) for (const theme of ['dark', 'light']) {
      const onde = `${width}px ${theme}`, celular = width < 600
      const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', hasTouch: celular, timezoneId: 'Asia/Tokyo' })
      await context.addInitScript((t) => { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', t) }, theme)
      await context.route('**/*', (route) => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort())
      await context.route('**/fluxo-cambial.json*', (route) => route.fulfill({ path: path.join(__dirname, '../test/fixtures/fluxo-cambial.json') }))
      const page = await context.newPage(), erros = []; page.setDefaultTimeout(4000); globalThis.PG = page; await page.exposeFunction('REG', (t) => console.log('REG', t)); await page.addInitScript(() => { for (const k of ['pointerdown','click','help-open','focusout','resize']) addEventListener(k, (e) => REG(performance.now().toFixed() + ' ' + k + ' ' + (e.target?.outerHTML || '').slice(0, 90)), true); new MutationObserver((m) => m.forEach((x) => [...x.addedNodes].concat([...x.removedNodes].map((n) => ({ outerHTML: '-' + n.outerHTML }))).forEach((n) => /tooltip|dialog|fluxo-card|pop-back/.test(n.outerHTML || '') && REG(performance.now().toFixed() + ' DOM ' + n.outerHTML.slice(0, 120))))).observe(document, { childList: true, subtree: true }) })
      page.on('pageerror', (e) => erros.push(e.message))
      // 24/12/2026 às 23h30 em São Paulo; em Tóquio já é dia 25. Vale São Paulo.
      await page.clock.setFixedTime(new Date('2026-12-25T02:30:00Z'))
      await page.goto(`${base}/#resumo`)

      const linha = page.locator('.holiday-linha')
      await linha.waitFor()
      assert.match(await linha.innerText(), /^Feriado 25\/12 · Natal BR\/EUA - em 1 dia$/, onde)
      // A entrada do Mercado é remontada quando as cotações terminam de carregar: só confere depois disso.
      await page.locator('.kpi-block[aria-busy="true"]').waitFor({ state: 'detached' })
      // Mede sempre o aviso que está na tela, até assentar.
      await page.waitForFunction(() => { const f = document.querySelector('.holiday-faltam')?.getBoundingClientRect(), c = document.querySelector('.holiday-notice')?.getBoundingClientRect(); return f && c && f.width > 40 && f.left >= c.left && f.right <= c.right }, null, { timeout: 10000 })
        .catch(() => { throw new Error(`dias que faltam cortados em ${onde}`) })

      const card = page.getByRole('region', { name: 'Fluxo cambial', exact: true })
      await card.scrollIntoViewIfNeeded()
      assert.equal(await card.getByText(FONTE).count(), 0, 'o texto da fonte sai do corpo do card')
      const ajuda = card.getByRole('button', { name: 'O que é: fluxo cambial' })
      const lampada = card.getByRole('button', { name: 'Leitura executiva: Fluxo cambial e dólar' })
      for (const [botao, texto] of [[ajuda, FONTE], [lampada, 'Correlação']]) {
        const caixa = await botao.boundingBox()
        assert.ok(caixa.width >= 44 && caixa.height >= 44, `alvo de toque menor que 44 px em ${onde}`)
        if (celular) await botao.tap()
        else { await botao.focus(); await botao.press('Enter') }
        const balao = page.getByRole('tooltip')
        await balao.waitFor()
        assert.ok((await balao.innerText()).includes(texto), `${texto} em ${onde}`)
        const medida = await balao.evaluate(async (el) => { await Promise.allSettled(el.getAnimations().map((a) => a.finished)); const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: innerWidth - r.right, b: innerHeight - r.bottom, sobraX: el.scrollWidth - el.clientWidth } })
        assert.ok(medida.l >= 0 && medida.t >= 0 && medida.r >= 0 && medida.b >= 0 && medida.sobraX <= 1, `balão fora da tela em ${onde}: ${JSON.stringify(medida)}`)
        if (celular) await balao.getByRole('button', { name: 'Fechar' }).tap()
        else await page.keyboard.press('Escape')
        await balao.waitFor({ state: 'detached' })
      }

      const hist = card.getByRole('region', { name: 'Saldo mensal e dólar' })
      const grafico = hist.locator('.fluxo-hist-plot svg'), mes = hist.locator('.fluxo-hist-mes dt').first()
      for (const [rotulo, barras] of [['12 meses', 13], ['5 anos', 61], ['24 meses', 25]]) {
        await hist.getByRole('button', { name: rotulo, exact: true }).click()
        assert.equal(await grafico.locator('.fluxo-hist-barra').count(), barras, `${rotulo} em ${onde}`)
        const cortado = await grafico.evaluate((svg) => { const s = svg.getBoundingClientRect(); return [...svg.querySelectorAll('text')].filter((t) => { const r = t.getBoundingClientRect(); return r.left < s.left - 1 || r.right > s.right + 1 || r.bottom > s.bottom + 1 }).map((t) => t.textContent) })
        assert.deepEqual(cortado, [], `rótulo cortado no gráfico, ${rotulo} em ${onde}`)
        const encostados = await grafico.evaluate((svg) => { const t = [...svg.querySelectorAll('text')].map((e) => [e.textContent, e.getBoundingClientRect()]); return t.flatMap(([a, r], i) => t.slice(i + 1).filter(([, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 3 && q.top < r.bottom - 3).map(([b]) => `${a} × ${b}`)) })
        assert.deepEqual(encostados, [], `rótulos sobrepostos, ${rotulo} em ${onde}`)
      }
      assert.match(await mes.innerText(), /Saldo dez\/26 · parcial/)
      await grafico.focus(); await page.keyboard.press('ArrowLeft')
      assert.match(await mes.innerText(), /^Saldo nov\/26$/, 'setas percorrem os meses')
      await page.keyboard.press('Home')
      assert.match(await mes.innerText(), /^Saldo dez\/24$/)
      await hist.getByText('Ver tabela mês a mês').click()
      assert.equal(await hist.locator('tbody tr').count(), 25)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `rolagem lateral em ${onde}`)
      assert.deepEqual(erros, [], onde)
      await context.close()
      console.log(`Fluxo cambial e feriado: ${onde} ok`)
    }
  } catch (e) { console.log('ESTADO', await PG.evaluate(() => JSON.stringify({ d: [...document.querySelectorAll('dialog')].map((d) => [d.open, d.className, d.innerText.slice(0, 80)]), pop: document.querySelector('.pop')?.outerHTML.slice(0, 200) }))); console.log('FOTO falha larg=0 ' + (await PG.screenshot({ type: 'jpeg', quality: 50 })).toString('base64')); throw e } finally { await browser.close() }
})().catch(async (error) => { console.error(error); process.exitCode = 1 })
