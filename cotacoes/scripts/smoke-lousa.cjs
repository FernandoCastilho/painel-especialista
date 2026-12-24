// Lousa Especialista na tela real: cabe sem corte, guarda no navegador, salva em arquivo e reabre igual.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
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
        const caixas = [...document.querySelectorAll('.arquivo button, .App-toolbar, .App-menu_top .main-menu-trigger, .help-icon')].map(e => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, r]) => r.width)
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

    // Marca própria: o nome do motor não aparece nos menus, na ajuda nem no arquivo salvo.
    const semMarca = async onde => assert.ok(!/excali/i.test(await a.quadro.locator('body').evaluate(b => b.innerHTML)), onde + ': sem o nome do motor')
    assert.ok(!/excali/i.test(fs.readFileSync(salvo, 'utf8')), 'arquivo salvo sem o nome do motor')
    await mouse.click(x + 650, y + 500)
    for (const [onde, tecla] of [['ajuda', '?'], ['exportação', 'Control+Shift+E']]) {
      await keyboard.press(tecla); await a.page.waitForTimeout(700); await semMarca(onde)
      assert.equal(await a.quadro.getByText(/espaçO/).count(), 0, onde + ': teclas escritas certas')
      await keyboard.press('Escape'); await a.page.waitForTimeout(500)
      assert.equal(await a.quadro.locator('[role="dialog"], .Modal').count(), 0, onde + ': Esc fecha a janela')
    }
    await a.quadro.locator('[data-testid="main-menu-trigger"]').click(); await a.page.waitForTimeout(300); await semMarca('menu')
    assert.equal(await a.quadro.getByText('Paleta de comandos').count(), 0, 'sem botão que não faz nada')
    await keyboard.press('Escape')
    assert.deepEqual(await a.quadro.locator('body').evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent && !(b.textContent.trim() || b.ariaLabel || b.title || b.labels?.length)).map(b => b.outerHTML.slice(0, 120))), [], 'todo botão tem nome')

    // Em outro navegador, sem nada guardado, o arquivo traz o desenho inteiro.
    const b = await abrir(1280, 689, 'dark')
    const [seletor] = await Promise.all([b.page.waitForEvent('filechooser'), b.quadro.locator('.arquivo').getByRole('button', { name: 'Abrir' }).click()])
    await seletor.setFiles(salvo)
    await b.page.waitForTimeout(2000)
    assert.deepEqual(await guardado(b.frame()), desenho)

    // O que está na tela de verdade: salva o arquivo e conta os itens.
    const naTela = async t => {
      const [d] = await Promise.all([t.page.waitForEvent('download'), t.quadro.getByRole('button', { name: 'Salvar arquivo' }).click()])
      return JSON.parse(fs.readFileSync(await d.path(), 'utf8')).elements.filter(e => !e.isDeleted).length
    }
    const riscar = async (t, dx = 0) => {
      const c = await t.page.locator('iframe.lousa').boundingBox()
      const m = t.page.mouse
      await m.click(c.x + 640, c.y + 480); await t.page.keyboard.press('r')
      await m.move(c.x + 300 + dx, c.y + 180); await m.down(); await m.move(c.x + 340 + dx, c.y + 220, { steps: 3 }); await m.move(c.x + 380 + dx, c.y + 250, { steps: 3 }); await m.up()
    }

    // Sair logo depois do traço, trocando de seção ou recarregando, não perde o traço.
    const c = await abrir(1280, 689, 'dark')
    let total = 0
    for (const sair of ['seção', 'recarregar']) for (const espera of [0, 50, 150]) {
      await riscar(c, total * 90); total++
      await c.page.waitForTimeout(espera)
      if (sair === 'seção') {
        await c.page.evaluate(() => { location.hash = '#feriados' })
        await c.page.locator('iframe.lousa').waitFor({ state: 'detached' })
        await c.page.evaluate(() => { location.hash = '#lousa' })
      } else await c.page.reload()
      await c.quadro.locator('canvas.interactive').waitFor(); await c.page.waitForTimeout(900)
      assert.equal(await naTela(c), total, `${sair} ${espera} ms depois do traço: nada se perde`)
    }

    // Duas janelas abertas: o traço de uma aparece na outra em vez de ser apagado.
    const outra = { page: await c.context.newPage() }
    outra.quadro = outra.page.frameLocator('iframe.lousa')
    await outra.page.goto(`${base}/#lousa`); await outra.quadro.locator('canvas.interactive').waitFor(); await outra.page.waitForTimeout(900)
    await riscar(outra, 560); total++
    await outra.page.waitForTimeout(1200)
    assert.equal(await naTela(c), total, 'a primeira janela recebe o traço da segunda')
    await outra.page.close()

    // Se a leitura falhar, avisa e não grava por cima do desenho guardado.
    const antes = await guardado(c.page.frames().find(f => f.url().includes('/lousa/')))
    await c.context.addInitScript(() => { if (location.pathname.includes('/lousa/') && sessionStorage.getItem('falhar')) IDBObjectStore.prototype.get = () => { throw new Error('leitura simulada') } })
    await c.page.evaluate(() => sessionStorage.setItem('falhar', '1'))
    await c.page.reload(); await c.quadro.getByText('Não foi possível abrir o desenho guardado').first().waitFor()
    await riscar(c); await c.page.waitForTimeout(900)
    await c.page.evaluate(() => sessionStorage.removeItem('falhar'))
    await c.page.evaluate(() => { location.hash = '#feriados' }); await c.page.locator('iframe.lousa').waitFor({ state: 'detached' })
    const limpo = await c.context.newPage(); await limpo.goto(`${base}/#lousa`); await limpo.frameLocator('iframe.lousa').locator('canvas.interactive').waitFor(); await limpo.waitForTimeout(600)
    assert.deepEqual(await guardado(limpo.frames().find(f => f.url().includes('/lousa/'))), antes, 'falha de leitura não apaga o desenho')

    // Arquivo recebido de fora não chama nenhum site, nem ao abrir nem ao recarregar.
    const pedidos = []
    const fora = http.createServer((r, resposta) => { pedidos.push(r.url); resposta.setHeader('Access-Control-Allow-Origin', '*'); resposta.end('ok') })
    await new Promise(ok => fora.listen(0, '127.0.0.1', ok))
    const alvo = `http://127.0.0.1:${fora.address().port}`
    const item = (id, type, extra) => ({ id, type, x: 100, y: 100, width: 300, height: 160, angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 1, opacity: 100, groupIds: [], frameId: null, roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false, index: null, ...extra })
    const hostil = path.join(out, 'hostil.lousa')
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><image href="${alvo}/svg" width="9" height="9"/></svg>`).toString('base64')
    fs.writeFileSync(hostil, JSON.stringify({ type: 'lousa', version: 2, source: 'x', appState: {}, elements: [
      item('i', 'image', { fileId: 'f1', status: 'saved', scale: [1, 1] }), item('s', 'image', { fileId: 'f2', status: 'saved', scale: [1, 1], x: 500 }),
      item('p', 'iframe', { y: 300, customData: { generationData: { status: 'done', html: `<img src="${alvo}/img"><script>fetch('${alvo}/pagina')</script>` } } }), item('e', 'embeddable', { y: 300, x: 500, link: alvo + '/site' }),
    ], files: { f1: { id: 'f1', mimeType: 'image/png', created: 1, dataURL: alvo + '/remota.png' }, f2: { id: 'f2', mimeType: 'image/svg+xml', created: 1, dataURL: 'data:image/svg+xml;base64,' + svg } } }))
    const h = await abrir(1280, 689, 'dark')
    const [escolha] = await Promise.all([h.page.waitForEvent('filechooser'), h.quadro.locator('.arquivo').getByRole('button', { name: 'Abrir' }).click()])
    await escolha.setFiles(hostil); await h.page.waitForTimeout(1800)
    assert.ok((await guardado(h.frame())).length > 0, 'o arquivo de teste abriu')
    await h.page.reload(); await h.quadro.locator('canvas.interactive').waitFor(); await h.page.waitForTimeout(1500)
    fora.close()
    assert.deepEqual(pedidos, [], 'arquivo de terceiros não chama outro site')

    // Celular: desenho aberto, sem os avisos fixos que saíram a pedido.
    const cel = await abrir(390, 844, 'dark', { isMobile: true, hasTouch: true })
    const [escolhaCel] = await Promise.all([cel.page.waitForEvent('filechooser'), cel.quadro.locator('.arquivo').getByRole('button', { name: 'Abrir' }).click()])
    await escolhaCel.setFiles(salvo); await cel.page.waitForTimeout(1500)
    for (const t of [a, cel]) assert.equal(await t.quadro.getByText(/neste navegador|dados de cliente/).count(), 0, 'sem avisos fixos')
    await cel.page.screenshot({ path: path.join(out, 'lousa-celular-desenho.png') })

    // No computador, o símbolo da Lousa fica ao lado da HP 12C, com o menu inteiro em uma linha.
    for (const tema of ['dark', 'light']) for (const width of [1000, 1023, 1024, 1100, 1200, 1280, 1300, 1366, 1400, 1440, 1536, 1920]) {
      const context = await browser.newContext({ viewport: { width, height: 700 }, locale: 'pt-BR' })
      await context.addInitScript(t => { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', t) }, tema)
      const page = await context.newPage(); await page.goto(`${base}/#resumo`)
      const simbolo = page.locator('.topbar-tabs').getByRole('button', { name: 'Lousa Especialista', exact: true })
      await simbolo.waitFor(); await page.waitForTimeout(500)
      const topo = await page.evaluate(() => {
        const bs = [...document.querySelectorAll('.topbar-tabs > button, .topbar-tabs > .more-tab > button')].map(b => [b.getAttribute('aria-label') || b.textContent, b.getBoundingClientRect()])
        const i = bs.findIndex(([n]) => n === 'Calculadora RPN')
        return { vizinho: bs[i + 1][0], linhas: new Set(bs.map(([, r]) => Math.round(r.top))).size, sobra: document.documentElement.scrollWidth - innerWidth, bate: bs.some(([, a], k) => bs.slice(k + 1).some(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)), toque: Math.min(bs[i + 1][1].width, bs[i + 1][1].height) >= 44 }
      })
      await page.locator('.term-head').first().screenshot({ path: path.join(out, `topo-${width}-${tema}.png`) })
      assert.deepEqual(topo, { vizinho: 'Lousa Especialista', linhas: 1, sobra: 0, bate: false, toque: true }, `${width} ${tema}: símbolo ao lado da HP 12C`)
      await simbolo.click(); await page.waitForURL('**/#lousa'); assert.equal(await simbolo.getAttribute('aria-current'), 'page')
      await context.close()
    }

    // Tela cheia: botão e atalho, com o foco na Lousa ou no Painel; sem suporte do navegador, a moldura cobre a página.
    for (const semSuporte of [false, 'recusa', 'não existe']) {
      const t = await abrir(1366, 657, 'dark')
      if (semSuporte) await t.page.evaluate(tipo => { if (tipo === 'recusa') Element.prototype.requestFullscreen = () => Promise.reject(new Error('sem suporte')); else delete Element.prototype.requestFullscreen }, semSuporte)
      const cobre = async (quer, como) => {
        await t.page.waitForTimeout(600)
        const [cheia, caixa] = await t.page.evaluate(() => { const f = document.querySelector('iframe.lousa'), r = f.getBoundingClientRect(); return [document.fullscreenElement === f || f.classList.contains('cheia'), r.left <= 0 && r.top <= 0 && r.right >= innerWidth && r.bottom >= innerHeight && document.elementFromPoint(20, 10) === f] })
        assert.deepEqual([cheia, caixa], [quer, quer], `${como}: tela cheia ${quer}${semSuporte ? ' com o navegador que ' + semSuporte : ''}`)
      }
      const botao = nome => t.quadro.locator('.arquivo').getByRole('button', { name: nome, exact: true })
      await botao('Tela cheia').click(); await cobre(true, 'botão')
      if (!semSuporte) await t.page.screenshot({ path: path.join(out, 'lousa-tela-cheia.png') })
      await botao('Sair da tela cheia').click(); await cobre(false, 'botão')
      await t.quadro.locator('canvas.interactive').click({ position: { x: 600, y: 400 } })
      await t.page.keyboard.press('Alt+Enter'); await cobre(true, 'atalho na Lousa')
      await t.page.keyboard.press('Alt+Enter'); await cobre(false, 'atalho na Lousa')
      await t.page.evaluate(() => { document.activeElement.blur(); window.focus() })
      await t.page.keyboard.press('Alt+Enter'); await cobre(true, 'atalho no Painel')
      await t.page.keyboard.press('Alt+Enter'); await cobre(false, 'atalho no Painel')
      if (!semSuporte) {
        // Painel já em tela cheia: o botão amplia a Lousa e, ao sair, volta ao Painel em tela cheia.
        await t.page.locator('.topbar-brand').click(); await t.page.evaluate(() => document.documentElement.requestFullscreen()); await t.page.waitForTimeout(500)
        await botao('Tela cheia').click(); await cobre(true, 'Painel em tela cheia')
        await botao('Sair da tela cheia').click(); await cobre(false, 'Painel em tela cheia')
        assert.equal(await t.page.evaluate(() => document.fullscreenElement === document.documentElement), true, 'o Painel continua em tela cheia')
      }
      await t.context.close()
    }
    console.log('smoke-lousa: dez tamanhos, guardar, trocar de seção, salvar e reabrir, saída rápida, duas janelas, falha de leitura, arquivo hostil, celular e tela cheia ok')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
