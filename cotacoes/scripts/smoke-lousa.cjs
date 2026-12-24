// Lousa Especialista na tela real: cabe sem corte, guarda no navegador, salva em arquivo e reabre igual.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { chromium } = require('playwright')
const base = process.env.SMOKE_BASE_URL || process.env.SMOKE_BASE || 'http://127.0.0.1:8768'
const out = process.env.LOUSA_QA_OUTPUT || path.join(process.env.MENU_QA_OUTPUT || os.tmpdir(), 'lousa')
fs.mkdirSync(out, { recursive: true })

const guardado = frame => frame.evaluate(() => new Promise((ok, erro) => {
  const abrir = indexedDB.open('lousa-especialista')
  abrir.onerror = erro
  abrir.onsuccess = () => {
    const leitura = abrir.result.transaction('dados').objectStore('dados').get('desenho')
    leitura.onsuccess = () => { abrir.result.close(); ok((leitura.result?.elements || []).map(e => [e.type, e.text || ''])) }
  }
}))

;(async () => {
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  const abrir = async (width, height, tema, extra = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, locale: 'pt-BR', acceptDownloads: true, ...extra })
    // Sem as janelas nativas de arquivo, o editor usa download e seletor comuns, que o teste consegue acompanhar.
    await context.addInitScript(t => {
      localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', t)
      delete window.showSaveFilePicker; delete window.showOpenFilePicker
    }, tema)
    const externos = []
    const page = await context.newPage()
    page.on('request', r => { if (r.frame().url().includes('/lousa/') && /^http/.test(r.url()) && !r.url().startsWith(base)) externos.push(r.url()) })
    await page.goto(`${base}/#lousa`)
    const quadro = page.frameLocator('iframe.lousa')
    await quadro.locator('canvas.interactive').waitFor()
    await quadro.getByRole('button', { name: 'Salvar arquivo' }).waitFor()
    await page.waitForTimeout(800)
    return { context, page, quadro, externos, frame: () => page.frames().find(f => f.url().includes('/lousa/')) }
  }
  try {
    for (const [width, height, tema] of [[1280, 689, 'dark'], [1366, 657, 'dark'], [1366, 657, 'light'], [1440, 789, 'dark'], [1536, 753, 'dark'], [1920, 969, 'light'], [768, 1024, 'dark'], [390, 844, 'dark'], [390, 844, 'light'], [844, 390, 'dark']]) {
      const { context, page, quadro, externos } = await abrir(width, height, tema, Math.min(width, height) < 500 ? { isMobile: true, hasTouch: true } : {})
      const nome = `${width}x${height} ${tema}`
      const medida = await page.evaluate(() => ({ lado: document.documentElement.scrollWidth - innerWidth, desce: document.documentElement.scrollHeight - innerHeight }))
      assert.ok(medida.lado <= 0, nome + ': sem rolagem lateral')
      if (height >= 500) assert.ok(medida.desce <= 1, nome + `: a tela cabe sem rolar (sobra ${medida.desce})`)
      const barra = page.locator('.nav-top .tabs')
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
      const lousa = await page.locator('iframe.lousa').boundingBox()
      const menu = await barra.isVisible().then(v => v ? barra.boundingBox() : null)
      if (menu) assert.ok(lousa.y + lousa.height <= menu.y + 1, nome + ': o menu de baixo não cobre a lousa')
      const dentro = await quadro.locator('body').evaluate(() => {
        const caixas = [...document.querySelectorAll('.arquivo button, .App-toolbar, .App-menu_top .main-menu-trigger, .aviso, .help-icon')].map(e => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, r]) => r.width)
        const fora = caixas.filter(([, r]) => r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1).map(([n]) => String(n))
        const bate = []
        for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
          const [a, b] = [caixas[i][1], caixas[j][1]]
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bate.push(caixas[i][0] + ' x ' + caixas[j][0])
        }
        return { fora, bate, tema: document.documentElement.dataset.theme }
      })
      assert.deepEqual([dentro.fora, dentro.bate, dentro.tema], [[], [], tema], nome + ': botões inteiros, sem sobreposição e no tema do Painel')
      assert.deepEqual(externos, [], nome + ': nada é pedido a outro site')
      await page.screenshot({ path: path.join(out, `lousa-${width}x${height}-${tema}.png`) })
      await context.close()
    }

    const a = await abrir(1366, 657, 'dark')
    const { x, y } = await a.page.locator('iframe.lousa').boundingBox()
    const { keyboard, mouse } = a.page
    await mouse.click(x + 650, y + 500)
    const desenhar = async (tecla, x1, y1, x2, y2) => {
      await keyboard.press(tecla); await mouse.move(x + x1, y + y1); await mouse.down()
      await mouse.move(x + (x1 + x2) / 2, y + (y1 + y2) / 2, { steps: 4 }); await mouse.move(x + x2, y + y2, { steps: 4 }); await mouse.up()
      await a.page.waitForTimeout(200)
    }
    await desenhar('r', 280, 180, 460, 260)
    await keyboard.press('Enter'); await keyboard.type('Pedido'); await keyboard.press('Escape'); await keyboard.press('Escape')
    await desenhar('d', 620, 160, 800, 280)
    await desenhar('a', 466, 220, 612, 220)
    await keyboard.press('Escape')
    await a.page.waitForTimeout(900)
    const desenho = await guardado(a.frame())
    assert.deepEqual(desenho.map(e => e[0]).sort(), ['arrow', 'diamond', 'rectangle', 'text'])
    await a.page.screenshot({ path: path.join(out, 'lousa-desenho.png') })

    // Trocar de seção e voltar não perde nada; trocar o tema do Painel muda a lousa na hora.
    await a.page.evaluate(() => { location.hash = '#feriados' })
    await a.page.locator('iframe.lousa').waitFor({ state: 'detached' })
    await a.page.evaluate(() => { location.hash = '#lousa' })
    await a.quadro.locator('canvas.interactive').waitFor()
    await a.page.waitForTimeout(800)
    assert.deepEqual(await guardado(a.frame()), desenho)
    await a.page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
    await a.quadro.locator('.lousa:not(.theme--dark)').first().waitFor()

    const [arquivo] = await Promise.all([a.page.waitForEvent('download'), a.quadro.getByRole('button', { name: 'Salvar arquivo' }).click()])
    assert.match(arquivo.suggestedFilename(), /^lousa-\d{4}-\d\d-\d\d\.lousa$/)
    const salvo = path.join(out, 'desenho.lousa')
    await arquivo.saveAs(salvo)

    // Marca própria: o nome do motor não aparece nos menus, na ajuda, nos comandos nem no arquivo salvo.
    const semMarca = async onde => assert.ok(!/excali/i.test(await a.quadro.locator('body').evaluate(b => b.innerHTML)), onde + ': sem o nome do motor')
    assert.ok(!/excali/i.test(fs.readFileSync(salvo, 'utf8')), 'arquivo salvo sem o nome do motor')
    await mouse.click(x + 650, y + 500)
    for (const [onde, tecla] of [['ajuda', '?'], ['comandos', 'Control+/'], ['exportação', 'Control+Shift+E']]) {
      await keyboard.press(tecla); await a.page.waitForTimeout(700); await semMarca(onde)
      await keyboard.press('Escape'); await a.page.waitForTimeout(300)
    }
    await a.quadro.locator('[data-testid="main-menu-trigger"]').click(); await a.page.waitForTimeout(300); await semMarca('menu')
    await keyboard.press('Escape')

    // Em outro navegador, sem nada guardado, o arquivo traz o desenho inteiro.
    const b = await abrir(1280, 689, 'dark')
    const [seletor] = await Promise.all([b.page.waitForEvent('filechooser'), b.quadro.locator('.arquivo').getByRole('button', { name: 'Abrir' }).click()])
    await seletor.setFiles(salvo)
    await b.page.waitForTimeout(2000)
    assert.deepEqual(await guardado(b.frame()), desenho)
    console.log('smoke-lousa: dez tamanhos, guardar, trocar de seção, salvar e reabrir ok')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
