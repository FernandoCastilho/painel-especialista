const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const {readFile}=require('node:fs/promises'); const path=require('node:path'); const root=path.resolve('dist'); const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768')

// Computador: só a calculadora, à direita, arrastável; o resto fica na interrogação.
async function soltaNoComputador(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' })
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    await page.goto(new URL('#juros', base).href)
    const atalho = page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Calculadora RPN', exact: true })
    await atalho.click()
    const solta = page.getByRole('dialog', { name: 'Calculadora RPN flutuante' })
    const panel = page.getByRole('region', { name: 'Calculadora RPN', exact: true })
    const display = panel.getByLabel('Resultado da calculadora', { exact: true })
    const gaveta = solta.locator('.rpn-gaveta'), ajuda = solta.getByRole('button', { name: 'Ajuda da calculadora' })
    const cabe = async alvo => {
      const b = await alvo.boundingBox()
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, 'fica dentro da tela: ' + JSON.stringify(b))
      return b
    }
    await panel.waitFor()
    assert.equal(await page.locator('main').getAttribute('data-tab'), 'juros', 'a tela de baixo continua a mesma')
    const inicio = await cabe(solta)
    assert.ok(Math.abs(inicio.x + inicio.width - (width - 24)) <= 16, 'abre à direita')
    assert.equal(await solta.locator('.rpn-legend').count(), 0, 'sem a legenda de cores')
    assert.equal(await gaveta.isVisible(), false)
    assert.deepEqual(await solta.locator('button:not([data-key]):visible').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label'))), ['Ajuda da calculadora', 'Fechar calculadora'])
    assert.equal(await solta.locator('button.rpn-key:visible').count(), 39)
    for (const tecla of await solta.locator('button.rpn-key:visible').all()) {
      const b = await tecla.boundingBox()
      assert.ok(b.width >= 44 && b.height >= 44 && await tecla.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'tecla inteira e com 44 px')
    }
    await page.waitForFunction(() => document.activeElement?.classList.contains('rpn-workspace'))
    for (const key of ['2', 'Enter', '3', '+']) await page.keyboard.press(key)
    assert.match((await display.textContent()).trim(), /^5(?:,0+)?$/)

    await ajuda.click()
    await cabe(gaveta)
    await gaveta.getByText('2 + 3 = 5', { exact: true }).waitFor()
    assert.deepEqual(await gaveta.locator(':scope > details > summary').allInnerTexts(),
      ['Histórico de contas', 'Pilha, registros e fluxo de caixa', 'CET · Cole os vencimentos do Excel', 'Converter taxas', 'Guia rápido da HP 12C', 'Como usar'])
    await gaveta.getByText('Converter taxas', { exact: true }).first().click()
    await gaveta.getByRole('textbox', { name: 'Taxa de origem (%)' }).fill('1,00')
    assert.match(await gaveta.getByLabel('Taxa equivalente', { exact: true }).innerText(), /^12,68% a\.a\.$/)
    await gaveta.getByRole('button', { name: 'Usar no visor' }).click()
    assert.match((await display.textContent()).trim(), /^12,68(?:0+)?$/)
    const cet = gaveta.locator('.rpn-cet')
    await cet.locator('summary').click()
    await cet.getByLabel('Data da liberação', { exact: true }).fill('2025-01-01')
    await cet.getByLabel('Valor líquido liberado (R$)', { exact: true }).fill('1.000,00')
    await cet.getByLabel('Vencimentos e valores (R$)', { exact: true }).fill('Vencimento\tValor\n01/01/2026\t1.100,00')
    assert.match(await cet.locator('.rpn-cet-result strong').innerText(), /10,00% a\.a\./)
    assert.match((await display.textContent()).trim(), /^12,68(?:0+)?$/, 'digitar no CET não mexe no visor')

    // Arrasta pela moldura até o canto esquerdo: a gaveta passa para a direita e nada sai da tela.
    await page.mouse.move(inicio.x + 60, inicio.y + 5)
    await page.mouse.down()
    await page.mouse.move(10, 80, { steps: 15 })
    await page.mouse.up()
    const depois = await cabe(solta), aoLado = await cabe(gaveta)
    assert.ok(depois.x < inicio.x && aoLado.x >= depois.x + depois.width, 'arrasta e a gaveta troca de lado')
    if (process.env.RPN_QA_OUTPUT) await page.screenshot({ path: path.join(process.env.RPN_QA_OUTPUT, 'hp12c-solta-' + width + '.png') })
    await panel.focus()
    await page.keyboard.press('Escape')
    assert.equal(await gaveta.isVisible(), false, 'Esc fecha primeiro a gaveta')
    await page.evaluate(() => { location.hash = 'cenarios' })
    await page.locator('main[data-tab="cenarios"]').waitFor()
    assert.match((await display.textContent()).trim(), /^12,68(?:0+)?$/, 'trocar de tela não fecha nem zera')
    await solta.getByRole('button', { name: 'Fechar calculadora' }).click()
    await solta.waitFor({ state: 'hidden' })
    await page.evaluate(() => { location.hash = 'rpn' })
    await solta.waitFor()
    assert.equal(await page.evaluate(() => location.hash), '#cenarios', 'o endereço #rpn abre por cima da tela atual')
    assert.ok(Math.abs((await cabe(solta)).x - inicio.x) < 16, 'reabre à direita')
    assert.match((await display.textContent()).trim(), /^12,68(?:0+)?$/, 'fechar guarda a conta')
    await atalho.click()
    await solta.waitFor({ state: 'hidden' })
    console.log('Calculadora solta no computador: ' + width + '×' + height)
  } finally { await context.close() }
}

async function test(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, serviceWorkers: 'block' })
  try {
    await context.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (url.origin !== base.origin) return route.abort()
      if (!process.env.SMOKE_DIST) return route.continue()
      const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
      if (!file.startsWith(root + path.sep)) return route.abort()
      try { return route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] }) }
      catch { return route.fulfill({ status: 404, body: '' }) }
    })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    await page.goto(new URL('#rpn', base).href)
    assert.equal(await page.locator('.rpn-float-launcher').count(), 0, 'o botão flutuante não deve aparecer')
    const panel = page.getByRole('region', { name: 'Calculadora RPN', exact: true })
    await panel.waitFor()
    assert.equal(await panel.getByRole('button', { name: 'Tela cheia', exact: true }).count(), 0)
    const tape = panel.locator('.rpn-history')
    await panel.getByRole('button', { name: 'Histórico de contas' }).click()
    const draft = tape.locator('.rpn-tape-draft output')
    await panel.focus()
    for (const [key, value] of [['1','1'], ['2','12'], [',','12,'], ['5','12,5']]) {
      await page.keyboard.press(key)
      assert.equal(await draft.textContent(), value)
    }
    await page.keyboard.press('Enter')
    await panel.getByRole('button', { name: 'Fixar como janela flutuante' }).click()
    const floating = page.getByRole('dialog', { name: 'Calculadora RPN flutuante' })
    await floating.waitFor()
    const visibleWide = panel.locator('.rpn-keypad--wide')
    assert.equal(await visibleWide.isVisible(), false, 'no celular a grade é a vertical')
    await page.waitForFunction(() => document.activeElement?.classList.contains('rpn-workspace'))
    await page.keyboard.press('3')
    assert.equal(await draft.textContent(), '3')
    await page.evaluate(() => { location.hash = 'juros' })
    await page.locator('main[data-tab="juros"]').waitFor()
    assert.equal(await draft.textContent(), '3')
    const target = await floating.boundingBox()
    assert.ok(target.x >= 0 && target.y >= 0 && target.x + target.width <= width && target.y + target.height <= height)
    await panel.focus()
    await page.keyboard.press('+')
    assert.equal(await draft.count(), 0)
    assert.equal((await tape.locator('ol li').first().innerText()).split('\n')[0], '12,5 + 3 = 15,5')
    await floating.getByRole('button', { name: 'Recolher calculadora' }).click()
    await floating.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.rpn-float-launcher').count(), 0, 'recolher não deve criar o botão flutuante')
    await page.evaluate(() => { location.hash = 'rpn' })
    await page.locator('main[data-tab="rpn"]').waitFor()
    await panel.getByRole('button', { name: 'Fixar como janela flutuante' }).click()
    await floating.waitFor()
    assert.match(await tape.innerText(), /12,5 \+ 3 = 15,5/)
    await page.evaluate(() => { location.hash = 'rpn' })
    await page.locator('main[data-tab="rpn"]').waitFor()
    await floating.getByRole('button', { name: 'Voltar à calculadora na página' }).click()
    await floating.waitFor({ state: 'hidden' })
    assert.match(await tape.innerText(), /12,5 \+ 3 = 15,5/)
    if (width < 500) {
      await page.setViewportSize({ width: 844, height: 390 })
      await page.waitForFunction(() => document.querySelector('.rpn-workspace')?.dataset.rpnMobileCompact === 'true')
      assert.equal(await panel.locator('.rpn-keypad--wide').isVisible(), true)
      await page.waitForFunction(() => {
        const bezel = document.querySelector('.rpn-bezel')?.getBoundingClientRect()
        const keypad = document.querySelector('.rpn-keypad--wide')?.getBoundingClientRect()
        return bezel?.top >= 0 && keypad?.bottom <= innerHeight
      })
      assert.equal(await page.getByRole('navigation', { name: 'Seções', exact: true }).isVisible(), false)
      if (process.env.RPN_QA_OUTPUT) {
        await page.screenshot({ path: path.join(process.env.RPN_QA_OUTPUT, 'hp12c-celular-paisagem.png') })
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForFunction(() => !document.querySelector('.rpn-workspace')?.dataset.rpnMobileCompact)
      assert.equal(await panel.locator('.rpn-keypad--portrait').isVisible(), true)
      assert.match(await tape.innerText(), /12,5 \+ 3 = 15,5/)
    }
    console.log('Fita, navegação, recolher e reabrir: ' + width + '×' + height)
  } finally { await context.close() }
}

;(async () => {
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  try {
    for (const [width, height] of [[1000, 700], [1366, 657], [1440, 900], [1920, 969]]) await soltaNoComputador(browser, width, height)
    await test(browser, 390, 844)
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
