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

// Lê uma chave de um banco da Lousa, pelo lado de dentro da moldura.
const ler = (frame, banco, loja, chave) => frame.evaluate(([banco, loja, chave]) => new Promise((ok, erro) => {
  const abrir = indexedDB.open(banco)
  abrir.onerror = erro
  abrir.onsuccess = () => {
    const l = abrir.result.transaction(loja).objectStore(loja), leitura = chave === undefined ? l.getAll() : l.get(chave)
    leitura.onsuccess = () => { abrir.result.close(); ok(leitura.result) }
  }
}), [banco, loja, chave])
const NOVO = 'lousa-especialista-quadros'
// O quadro aberto, como está gravado.
const cena = async frame => ler(frame, NOVO, 'cenas', await ler(frame, NOVO, 'geral', 'atual'))
const guardado = async frame => ((await cena(frame))?.elements || []).map(e => [e.type, e.text || ''])
const abrirArquivo = async (t, arquivo) => {
  await t.quadro.getByRole('button', { name: 'Meus quadros' }).click()
  const [seletor] = await Promise.all([t.page.waitForEvent('filechooser'), t.quadro.locator('dialog.quadros').getByRole('button', { name: 'Abrir arquivo' }).click()])
  await seletor.setFiles(arquivo)
}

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
    return { context, page, quadro, externos, frame: () => page.frames().find(f => f.url().endsWith('/lousa/index.html')) }
  }
  try {
    for (const [width, height, tema] of [[1280, 689, 'dark'], [1366, 657, 'dark'], [1366, 657, 'light'], [1440, 789, 'dark'], [1536, 753, 'dark'], [1920, 969, 'light'], [768, 1024, 'dark'], [360, 760, 'dark'], [390, 844, 'dark'], [390, 844, 'light'], [844, 390, 'dark']]) {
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
      assert.equal(await quadro.locator('.barra-comando-botao').count(), 0)
      for (const nomeBotao of ['Abrir arquivo', 'Salvar arquivo', 'Apresentar']) {
        const botao = quadro.locator('.barra').getByRole('button', { name: nomeBotao, exact: true })
        assert.equal(await botao.getAttribute('aria-label'), nomeBotao)
        assert.ok((await botao.getAttribute('title')).startsWith(nomeBotao))
        assert.equal((await botao.textContent()).trim(), '')
        const r = await botao.boundingBox()
        assert.ok(r.width >= 44 && r.height >= 44, nome + ': toque em ' + nomeBotao)
      }
      const dentro = await quadro.locator('body').evaluate(() => {
        const caixas = [...document.querySelectorAll('.barra button, .rodape-apresentacao, .zoom-actions, .App-toolbar, .App-menu_top .main-menu-trigger, .help-icon')].map(e => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, r]) => r.width)
        const cortados = [...document.querySelectorAll('.meus, .apresentar')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent)
        const fora = caixas.filter(([, r]) => r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1).map(([n]) => String(n))
        const bate = []
        for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) {
          const [a, b] = [caixas[i][1], caixas[j][1]]
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bate.push(caixas[i][0] + ' x ' + caixas[j][0])
        }
        return { fora: fora.concat(cortados), bate, tema: document.documentElement.dataset.theme }
      })
      assert.deepEqual([dentro.fora, dentro.bate, dentro.tema], [[], [], tema], nome + ': botões inteiros, sem sobreposição e no tema do Painel')
      assert.deepEqual(externos, [], nome + ': nada é pedido a outro site')
      await page.screenshot({ path: path.join(out, `lousa-${width}x${height}-${tema}.png`) })
      if (width === 390 && height === 844) {
        // No celular, a barra de desenho não pode interceptar o toque em Inserir.
        for (const comando of ['/cálculo giro;5MM;36 meses;0 carência;1,5%', '/iof 5MM 6 meses']) {
          await quadro.locator('[data-testid="main-menu-trigger"]').tap()
          await quadro.getByText('Inserir item do Painel', { exact: true }).tap()
          await quadro.locator('.barra-comando input').fill(comando)
          await quadro.locator('.barra-comando-inserir').tap()
          await quadro.locator('.barra-comando').waitFor({ state: 'hidden' })
          assert.ok(await quadro.locator('body').evaluate((_, texto) => window.lousaAPI.getSceneElements().some(e => e.customData?.lousaCartao === texto), comando), comando)
        }
      }
      if (width === 768 && tema === 'dark') {
        await quadro.getByRole('button', { name: 'Meus quadros', exact: true }).click()
        await quadro.getByRole('dialog', { name: 'Meus quadros' }).waitFor()
      }
      await context.close()
    }

    await require('./smoke-processo.cjs')(browser, base, out)

    // Edição dos cartões no Painel, incluindo o que acontece ao sair do campo.
    const cartao = await browser.newPage({ locale: 'pt-BR' })
    // A data da simulação determina os valores esperados de parcela e CET.
    await cartao.clock.setFixedTime(new Date('2026-12-30T15:00:00Z'))
    const abrirCartao = async comando => {
      await cartao.goto(base + '/?cartao=' + encodeURIComponent(comando))
      await cartao.locator('.lc-iof, .lc-calculo').waitFor()
    }
    const editar = async (nome, valor) => {
      const input = cartao.getByLabel(nome, { exact: true }).first()
      await input.fill(valor)
      await input.blur()
      return input.inputValue()
    }
    const semConta = async () => {
      assert.equal(await cartao.locator('dl').count(), 0, 'nenhuma conta com dados pendentes')
      await cartao.locator('.lc-faltam, [role="alert"]').first().waitFor()
    }
    const giro = '/cálculo giro;5MM;12 meses;0 carência;0,948879% ao mês'
    const TAXA = 'taxa de juros (% ao mês)'
    await abrirCartao(giro)
    assert.equal(await editar(TAXA, '0,948879'), '0,948879')
    for (const texto of ['0%5', '12% aa']) {
      await editar(TAXA, texto)
      await semConta()
    }
    await editar(TAXA, '1,5')
    await editar('Valor (R$)', '500,000')
    await semConta()
    for (const texto of ['500.000', '500.000,00', '500.000,00']) {
      assert.equal(await editar('Valor (R$)', texto), '500.000,00')
      await cartao.locator('dl').waitFor()
    }
    await abrirCartao(giro + ';compare com leasing e 4131')
    await semConta()
    await abrirCartao(giro + ';compare com desconto')
    await cartao.getByLabel('taxa de juros').last().fill('1,2')
    await cartao.locator('dl').nth(1).waitFor()
    for (const campo of ['Carência (meses)', TAXA]) {
      await editar(campo, '')
      await semConta()
      await editar(campo, campo === TAXA ? '1,5' : '0')
      await cartao.locator('dl').nth(1).waitFor()
    }
    for (const taxa of ['12% aa', '12%']) {
      await abrirCartao('/cálculo giro;5MM;12 meses;0 carência;' + taxa)
      await semConta()
      if (taxa === '12%') {
        await cartao.getByRole('button', { name: 'ao ano', exact: true }).click()
        await semConta()
      }
      await cartao.getByRole('button', { name: 'Usar como taxa efetiva ao ano' }).click()
      const rotulo = 'taxa de juros (% ao ano)'
      const anual = cartao.getByLabel(rotulo, { exact: true })
      const linha = cartao.locator('dl div').filter({ has: cartao.getByText('Taxa', { exact: true }) }).locator('dd')
      assert.equal(await anual.inputValue(), '12,00')
      assert.equal(await linha.innerText(), 'Prefixada · 12,00% a.a. efetiva')
      assert.match(await cartao.locator('dl').innerText(), /443\.198,97[\s\S]*16,60/)
      assert.equal(await editar(rotulo, '13'), '13,00')
      assert.equal(await linha.innerText(), 'Prefixada · 13,00% a.a. efetiva')
      assert.match(await cartao.locator('dl').innerText(), /445\.329,57/)
      await editar(rotulo, '')
      await semConta()
      assert.equal(await editar(rotulo, '12,5'), '12,50')
      assert.equal(await linha.innerText(), 'Prefixada · 12,50% a.a. efetiva')
    }
    // Taxa sem unidade: pergunta, sem conta, até a pessoa tocar na unidade.
    await abrirCartao('/cálculo giro;5MM;12 meses;0 carência;1,5%')
    await semConta()
    await cartao.getByRole('button', { name: 'ao ano', exact: true }).click()
    await semConta()
    await cartao.getByRole('button', { name: 'ao mês', exact: true }).click()
    assert.match(await cartao.locator('dl').innerText(), /459\.028,31/)
    for (const modalidade of ['', 'cdc;', 'cpr;']) {
      await abrirCartao('/cálculo ' + modalidade + '5MM;12 meses;0 carência;1,5%')
      assert.equal(await cartao.locator('.lc-unidade, dl').count(), 0, 'sem coluna para receber a taxa')
      assert.match(await cartao.locator('.lc-calculo').innerText(), modalidade ? /Calculadora própria/ : /Qual é a modalidade/)
    }
    await abrirCartao('/iof 5MM 6 meses')
    assert.match(await cartao.locator('dl').innerText(), /92\.800,00/)
    await editar('Valor (R$)', '500,000')
    await semConta()
    await cartao.close()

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
    assert.equal(arquivo.suggestedFilename(), 'Quadro 1.lousa')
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
    const [seletorTopo] = await Promise.all([b.page.waitForEvent('filechooser'), b.quadro.locator('.barra').getByRole('button', { name: 'Abrir arquivo', exact: true }).click()])
    await seletorTopo.setFiles(salvo)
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
    const antes = await guardado(c.page.frames().find(f => f.url().endsWith('/lousa/index.html')))
    await c.context.addInitScript(() => { if (location.pathname.includes('/lousa/') && sessionStorage.getItem('falhar')) IDBObjectStore.prototype.get = () => { throw new Error('leitura simulada') } })
    await c.page.evaluate(() => sessionStorage.setItem('falhar', '1'))
    await c.page.reload(); await c.quadro.getByText('Não foi possível abrir os quadros guardados').first().waitFor()
    await riscar(c); await c.page.waitForTimeout(900)
    await c.page.evaluate(() => sessionStorage.removeItem('falhar'))
    await c.page.evaluate(() => { location.hash = '#feriados' }); await c.page.locator('iframe.lousa').waitFor({ state: 'detached' })
    const limpo = await c.context.newPage(); await limpo.goto(`${base}/#lousa`); await limpo.frameLocator('iframe.lousa').locator('canvas.interactive').waitFor(); await limpo.waitForTimeout(600)
    assert.deepEqual(await guardado(limpo.frames().find(f => f.url().endsWith('/lousa/index.html'))), antes, 'falha de leitura não apaga o desenho')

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
      item('m', 'image', { fileId: 'mapa-x', status: 'saved', scale: [1, 1], y: 600, customData: { mapa: { v: 1, folha: { id: 'a', titulo: 'Folha 1', corFoco: `#000000"/><image href="x" onerror="fetch('${alvo}/codigo')"/><rect fill="#000000`, raiz: { id: 'b', texto: 'Mapa de fora', filhos: [], imagem: { id: 'im', w: 40, h: 40 }, link: alvo + '/link' } }, imagens: { im: alvo + '/mapa.png' } } } }),
    ], files: { f1: { id: 'f1', mimeType: 'image/png', created: 1, dataURL: alvo + '/remota.png' }, f2: { id: 'f2', mimeType: 'image/svg+xml', created: 1, dataURL: 'data:image/svg+xml;base64,' + svg } } }))
    const h = await abrir(1280, 689, 'dark')
    await abrirArquivo(h, hostil); await h.page.waitForTimeout(1800)
    assert.ok((await guardado(h.frame())).length > 0, 'o arquivo de teste abriu')
    await h.frame().evaluate(() => window.mapaNaLousa.abrir('m')); await h.page.waitForTimeout(1200)
    assert.equal(await h.quadro.frameLocator('#mapaBloco').locator('image').count(), 0, 'o mapa recebido não põe código na página')
    await h.page.reload(); await h.quadro.locator('canvas.interactive').waitFor(); await h.page.waitForTimeout(1500)
    fora.close()
    assert.deepEqual(pedidos, [], 'arquivo de terceiros não chama outro site')

    // O desenho único da Lousa anterior vira o quadro "Meu desenho", com a biblioteca; o banco antigo fica como estava.
    const v = await browser.newContext({ viewport: { width: 1280, height: 689 }, locale: 'pt-BR' }), semente = await v.newPage()
    await semente.goto(`${base}/#feriados`)
    await semente.evaluate(el => new Promise((ok, no) => {
      const r = indexedDB.open('lousa-especialista', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('dados')
      r.onerror = no
      r.onsuccess = () => {
        const t = r.result.transaction('dados', 'readwrite'), s = t.objectStore('dados')
        s.put({ elements: el, appState: {}, files: {}, gravadoEm: 1000 }, 'desenho'); s.put([{ id: 'l1', status: 'unpublished', created: 1, elements: el }], 'biblioteca')
        t.oncomplete = () => { r.result.close(); ok() }
      }
    }), [item('antigo', 'rectangle', {})])
    for (const vez of ['primeira', 'segunda']) {
      await semente.goto(`${base}/#lousa`); await semente.reload()
      const q = semente.frameLocator('iframe.lousa'); await q.locator('canvas.interactive').waitFor(); await semente.waitForTimeout(900)
      const f = semente.frames().find(x => x.url().endsWith('/lousa/index.html'))
      assert.equal(await q.getByRole('tab', { selected: true }).textContent(), 'Meu desenho', vez + ' abertura')
      assert.deepEqual([(await cena(f)).elements.length, (await ler(f, NOVO, 'geral', 'biblioteca')).length, (await ler(f, NOVO, 'fichas')).length, (await ler(f, 'lousa-especialista', 'dados', 'desenho')).elements.length], [1, 1, 1, 1], vez + ' abertura: nada se perde nem se repete')
    }
    await v.close()

    // Quadros: novo, renomear, favorito, lixeira e volta.
    const q = await abrir(1280, 689, 'dark')
    const meus = () => q.quadro.getByRole('button', { name: 'Meus quadros' }).click(), janela = q.quadro.locator('dialog.quadros')
    await riscar(q); await q.page.waitForTimeout(2200)
    await meus(); assert.equal(await janela.locator('.mini img').count(), 1, 'miniatura do quadro'); await janela.getByRole('button', { name: 'Novo quadro' }).click(); await q.page.waitForTimeout(600)
    await q.quadro.getByRole('tab', { selected: true }).dblclick(); await q.quadro.getByLabel('Nome do quadro').fill('Garantias'); await q.page.keyboard.press('Enter'); await q.page.waitForTimeout(300)
    await meus(); await janela.getByRole('button', { name: 'Favoritar Garantias' }).click(); await janela.getByRole('button', { name: 'Favoritos', exact: true }).click()
    assert.equal(await janela.locator('li').count(), 1, 'favoritos')
    await q.page.screenshot({ path: path.join(out, 'lousa-meus-quadros.png') })
    await janela.getByRole('button', { name: 'Mover Garantias para a lixeira' }).click(); await q.page.waitForTimeout(700); await janela.getByRole('button', { name: 'Fechar' }).click()
    assert.equal(await naTela(q), 1, 'com o quadro aberto na lixeira, volta ao anterior com o desenho inteiro')

    // Abas: uma por quadro, na ordem de criação. Só o clique troca, e trocar logo depois do traço não perde nada.
    const ab = await abrir(1280, 689, 'dark')
    const abas = ab.quadro.getByRole('tab'), nomes = () => abas.allTextContents(), ativa = () => ab.quadro.getByRole('tab', { selected: true }).textContent()
    const daAba = async nome => {
      const ficha = (await ler(ab.frame(), NOVO, 'fichas')).find(f => f.nome === nome)
      return (await ler(ab.frame(), NOVO, 'cenas', ficha.id)).elements.length
    }
    const mais = ab.quadro.locator('.barra').getByRole('button', { name: 'Novo quadro', exact: true })
    await mais.click(); await abas.nth(1).waitFor(); await mais.click(); await abas.nth(2).waitFor(); await ab.page.waitForTimeout(400)
    assert.deepEqual([await nomes(), await ativa()], [['Quadro 1', 'Quadro 2', 'Quadro 3'], 'Quadro 3'], 'o + cria e abre')
    for (const [i, nome] of [[0, 'Quadro 1'], [1, 'Quadro 2'], [0, 'Quadro 1']]) {
      await abas.nth(i).click(); await ab.quadro.getByRole('tab', { name: nome, selected: true }).waitFor(); await ab.page.waitForTimeout(400)
      await riscar(ab, i * 90 + (await daAba(nome)) * 200)
    }
    await abas.nth(1).click(); await abas.nth(0).click(); await abas.nth(2).click() // três trocas seguidas, sem esperar
    await ab.quadro.getByRole('tab', { name: 'Quadro 3', selected: true }).waitFor(); await ab.page.waitForTimeout(700)
    assert.deepEqual([await daAba('Quadro 1'), await daAba('Quadro 2'), await daAba('Quadro 3')], [2, 1, 0], 'cada traço fica no seu quadro')
    assert.deepEqual(await nomes(), ['Quadro 1', 'Quadro 2', 'Quadro 3'], 'editar não muda a ordem')
    await abas.nth(1).dblclick() // aba fechada: abre e já deixa mudar o nome
    const campo = ab.quadro.getByLabel('Nome do quadro')
    await ab.page.waitForTimeout(600); await ab.page.keyboard.type('Giro'); await ab.page.keyboard.press('Escape'); await ab.page.waitForTimeout(200)
    assert.deepEqual([await nomes(), await ativa()], [['Quadro 1', 'Quadro 2', 'Quadro 3'], 'Quadro 2'], 'Esc cancela o nome')
    await abas.nth(1).focus(); await ab.page.keyboard.press('F2'); await campo.waitFor(); await ab.page.keyboard.type('Giro'); await ab.page.keyboard.press('Enter'); await ab.page.waitForTimeout(300)
    assert.deepEqual(await nomes(), ['Quadro 1', 'Giro', 'Quadro 3'], 'F2 e Enter mudam o nome')
    await ab.page.keyboard.press('ArrowRight'); await ab.page.waitForTimeout(300)
    assert.equal(await ativa(), 'Giro', 'a seta anda pelas abas sem abrir')
    await ab.page.keyboard.press('Enter'); await ab.quadro.getByRole('tab', { name: 'Quadro 3', selected: true }).waitFor()
    await ab.page.reload(); await ab.quadro.locator('canvas.interactive').waitFor(); await ab.page.waitForTimeout(500)
    assert.equal(await ativa(), 'Quadro 3', 'recarregar volta à mesma aba')
    for (let n = 4; n <= 20; n++) { await mais.click(); await abas.nth(n - 1).waitFor() }
    const visivel = () => ab.quadro.locator('.faixa-abas').evaluate(f => { const a = f.querySelector('[aria-selected=true]').getBoundingClientRect(), r = f.getBoundingClientRect(); return a.left >= r.left - 1 && a.right <= r.right + 1 })
    for (const [largura, altura] of [[1366, 657], [1280, 689], [390, 844]]) {
      await ab.page.setViewportSize({ width: largura, height: altura }); await ab.page.waitForTimeout(500)
      assert.ok(await visivel(), largura + ': com 20 quadros, a aba aberta fica à vista')
      const caixas = await ab.quadro.locator('.barra > button, .abas-quadros > button').evaluateAll(b => b.map(x => x.getBoundingClientRect()).filter(r => r.left < 0 || r.right > innerWidth + 1).length)
      assert.equal(caixas, 0, largura + ': os ícones não saem da tela')
      assert.ok(await ab.quadro.locator('.barra .meus').evaluate(e => e.scrollWidth <= e.clientWidth + 1), largura + ': Meus quadros aparece inteiro')
      await ab.page.screenshot({ path: path.join(out, `lousa-abas-20-${largura}.png`) })
    }
    // Rolou a faixa até o começo e voltou ao desenho: a aba aberta volta à vista. F2 com o foco no desenho muda o nome dela.
    await ab.quadro.locator('.faixa-abas').evaluate(f => { f.scrollLeft = 0 }); assert.equal(await visivel(), false)
    await ab.quadro.locator('canvas.interactive').click({ position: { x: 150, y: 400 } }); await ab.page.waitForTimeout(100)
    assert.ok(await visivel(), 'ao voltar ao desenho, a aba aberta fica à vista')
    await ab.page.setViewportSize({ width: 1280, height: 689 }); await abas.nth(18).click(); await ab.quadro.getByRole('tab', { name: 'Quadro 19', selected: true }).waitFor(); await ab.page.waitForTimeout(300)
    await ab.page.keyboard.press('F2'); assert.equal(await campo.inputValue(), 'Quadro 19', 'F2 logo depois de abrir a aba')
    await ab.frame().evaluate(() => document.querySelector('.area > .lousa').focus()); await ab.page.waitForTimeout(100)
    assert.ok(await campo.evaluate(c => c === document.activeElement), 'o quadro que acabou de abrir não tira o cursor do nome'); await ab.page.keyboard.press('Escape')
    await ab.context.close()

    // Celular: tocar em outra aba logo depois do traço abre no primeiro toque, sem virar mudança de nome.
    const dedo = await abrir(390, 844, 'dark', { isMobile: true, hasTouch: true })
    await dedo.quadro.locator('.barra').getByRole('button', { name: 'Novo quadro', exact: true }).tap(); await dedo.quadro.getByRole('tab', { name: 'Quadro 2', selected: true }).waitFor(); await dedo.page.waitForTimeout(500)
    await dedo.frame().evaluate(() => window.lousaAPI.setActiveTool({ type: 'freedraw' }))
    const cdp = await dedo.context.newCDPSession(dedo.page), toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    const caixaAba = await dedo.quadro.getByRole('tab').first().boundingBox()
    await toque('touchStart', 120, 350); for (let i = 1; i < 8; i++) await toque('touchMove', 120 + i * 15, 350 + i * 10); await toque('touchEnd')
    await dedo.page.waitForTimeout(70); await toque('touchStart', caixaAba.x + 30, caixaAba.y + 20); await toque('touchEnd'); await dedo.page.waitForTimeout(700)
    assert.deepEqual([await dedo.quadro.getByRole('tab', { selected: true }).textContent(), await dedo.quadro.getByLabel('Nome do quadro').count()], ['Quadro 1', 0], 'o primeiro toque depois do traço abre a aba')
    await dedo.context.close()

    // Mapa mental: criar, escrever, sair com a edição aberta, reabrir com dois cliques.
    await q.quadro.locator('[data-testid="toolbar-mapa"]').click(); await q.quadro.getByRole('button', { name: 'Mapa novo' }).click()
    const mapa = q.quadro.frameLocator('#mapaBloco'); await mapa.locator('#pronto').waitFor(); await q.page.waitForTimeout(500)
    await q.page.keyboard.type('Crédito PJ'); await q.page.waitForTimeout(200)
    await q.page.screenshot({ path: path.join(out, 'lousa-mapa.png') })
    await q.page.evaluate(() => { location.hash = '#feriados' }); await q.page.locator('iframe.lousa').waitFor({ state: 'detached' })
    await q.page.evaluate(() => { location.hash = '#lousa' }); await q.quadro.locator('canvas.interactive').waitFor(); await q.page.waitForTimeout(1500)
    const doQuadro = () => q.page.frames().find(f => f.url().endsWith('/lousa/index.html'))
    const bloco = async () => (await cena(doQuadro())).elements.find(e => e.customData?.mapa)
    assert.equal((await bloco()).customData.mapa.folha.raiz.texto, 'Crédito PJ', 'trocar de seção no meio da edição guarda o mapa')
    await doQuadro().evaluate(id => window.mapaNaLousa.abrir(id), (await bloco()).id); await mapa.locator('#pronto').click(); await q.page.waitForTimeout(600)
    assert.equal((await bloco()).customData.mapa.folha.raiz.texto, 'Crédito PJ', 'reabrir não muda o mapa')

    // Caracteres e post-it: Ω põe no quadro; Tab cria o próximo ao lado, já para escrever.
    const antesOmega = (await guardado(doQuadro())).length
    await q.quadro.locator('[data-testid="toolbar-caracteres"]').click(); await q.quadro.locator('#caracteres .grade button').first().click(); await q.page.keyboard.press('Escape'); await q.page.waitForTimeout(700)
    assert.equal((await guardado(doQuadro())).length, antesOmega + 1, 'o caractere entra no quadro')
    const novoQuadro = async () => { await meus(); await janela.getByRole('button', { name: 'Novo quadro' }).click(); await q.page.waitForTimeout(600) }
    await novoQuadro()
    const cx = await q.page.locator('iframe.lousa').boundingBox()
    await q.page.mouse.click(cx.x + 640, cx.y + 560); await q.page.keyboard.press('Escape')
    await q.quadro.locator('[data-testid="toolbar-stickynote"]').first().click(); await q.page.mouse.click(cx.x + 420, cx.y + 260); await q.page.waitForTimeout(300)
    await q.page.keyboard.type('Prazo'); await q.page.keyboard.press('Tab'); await q.page.waitForTimeout(300); await q.page.keyboard.type('Garantia'); await q.page.keyboard.press('Escape'); await q.page.waitForTimeout(900)
    const itens = (await cena(doQuadro())).elements
    assert.deepEqual([itens.filter(e => e.type === 'stickynote').length, itens.filter(e => e.type === 'text').map(e => e.text).sort()], [2, ['Garantia', 'Prazo']], 'Tab cria o próximo post-it')
    await q.page.screenshot({ path: path.join(out, 'lousa-postit.png') })
    // Listas: botão no post-it, Enter continua, item vazio sai; no texto, "- " vira marcador e Tab muda o nível. No post-it, Tab segue criando o próximo.
    await novoQuadro()
    const escrito = () => q.quadro.locator('textarea.lousa-wysiwyg').inputValue(), botaoLista = nome => q.quadro.locator('.listas-lousa').getByRole('button', { name: nome, exact: true })
    await q.quadro.locator('[data-testid="toolbar-stickynote"]').first().click(); await q.page.mouse.click(cx.x + 420, cx.y + 260); await q.page.waitForTimeout(300)
    await botaoLista('Lista numerada').click(); await q.page.keyboard.type('Prazo'); await q.page.keyboard.press('Enter'); await q.page.keyboard.type('Taxa')
    assert.equal(await escrito(), '1. Prazo\n2. Taxa'); assert.equal(await botaoLista('Lista numerada').getAttribute('aria-pressed'), 'true')
    await botaoLista('Lista com marcadores').click(); await botaoLista('Aumentar o nível').click(); assert.equal(await escrito(), '• Prazo\n    ◦ Taxa')
    await q.page.keyboard.press('Tab'); await q.page.waitForTimeout(300); await q.page.keyboard.type('Outro'); await q.page.keyboard.press('Escape'); await q.page.keyboard.press('Escape')
    await q.page.keyboard.press('t'); await q.page.mouse.click(cx.x + 300, cx.y + 480); await q.page.keyboard.type('- um'); await q.page.keyboard.press('Enter'); await q.page.keyboard.press('Tab'); await q.page.keyboard.type('dois')
    for (let n = 0; n < 3; n++) await q.page.keyboard.press('Enter')
    await q.page.keyboard.type('fim'); assert.equal(await escrito(), '• um\n    ◦ dois\nfim'); await q.page.keyboard.press('Escape'); await q.page.waitForTimeout(900)
    assert.deepEqual((await cena(doQuadro())).elements.filter(e => e.type === 'text').map(e => [e.originalText, e.textAlign]), [['• Prazo\n    ◦ Taxa', 'left'], ['Outro', 'center'], ['• um\n    ◦ dois\nfim', 'left']], 'listas guardadas')
    await q.page.screenshot({ path: path.join(out, 'lousa-listas.png') })
    // Barra: tudo à vista; nos três pontinhos, só o Mermaid. O quadro começa abaixo do menu.
    await novoQuadro()
    for (const nome of ['lasso', 'autoshape', 'frame', 'image', 'mapa', 'caracteres', 'bucketfill', 'laser']) assert.equal(await q.quadro.locator(`.App-toolbar [data-testid="toolbar-${nome}"]`).count(), 1, nome + ' na barra')
    await q.quadro.locator('.App-toolbar__extra-tools-trigger').click()
    assert.deepEqual(await q.quadro.locator('.App-toolbar__extra-tools-dropdown button').evaluateAll(b => b.map(x => x.dataset.testid)), ['toolbar-mermaid'], 'só o Mermaid nos três pontinhos')
    await q.page.keyboard.press('Escape')
    assert.ok(await doQuadro().evaluate(() => document.querySelector('.area > .lousa').getBoundingClientRect().top >= document.querySelector('.App-toolbar').getBoundingClientRect().bottom), 'o quadro começa abaixo do menu')
    // Janela baixa e estreita: a barra não pode ficar trocando de modo sem parar.
    for (const altura of [790, 760, 730, 700, 655, 625]) {
      await q.page.setViewportSize({ width: 900, height: altura }); await q.page.waitForTimeout(500)
      const trocas = await doQuadro().evaluate(async () => { let n = 0; const o = new MutationObserver(m => { n += m.length }); o.observe(document.querySelector('.lousa'), { attributes: true, attributeFilter: ['class'] }); await new Promise(ok => setTimeout(ok, 500)); o.disconnect(); return n })
      assert.ok(trocas < 2, `altura ${altura}: a barra fica parada (trocou ${trocas} vezes)`)
    }
    await q.page.setViewportSize({ width: 1280, height: 689 }); await q.page.waitForTimeout(500)

    // Cores: a roda pinta, a cor não inverte no escuro e o texto continua legível.
    await q.page.mouse.click(cx.x + 640, cx.y + 560); await q.page.keyboard.press('Escape')
    await riscar(q, 200); await q.page.waitForTimeout(400)
    await q.quadro.locator('[data-openpopup="elementBackground"]').click()
    assert.equal(await q.quadro.locator('.cores-roda [data-cor]').count(), 61, 'roda: 12 cores em 5 tons e o branco')
    await q.quadro.locator('.cores-fileira [aria-label="Azul"]').click(); await q.page.waitForTimeout(300)
    await q.page.screenshot({ path: path.join(out, 'lousa-cores.png') })
    await q.page.keyboard.press('Escape'); await q.page.keyboard.press('Enter'); await q.page.keyboard.type('Oi'); await q.page.keyboard.press('Escape'); await q.page.waitForTimeout(900)
    const pintado = (await cena(doQuadro())).elements
    assert.deepEqual([pintado.find(e => e.type === 'rectangle').backgroundColor, pintado.find(e => e.type === 'text').strokeColor], ['#0131ffff', '#ffffffff'], 'azul do Itaú com texto branco')

    // Caixa de texto: ao digitar, a linha quebra e a caixa cresce para baixo.
    await novoQuadro()
    await q.page.keyboard.press('t'); await q.page.mouse.click(cx.x + 300, cx.y + 250); await q.page.keyboard.type('Reunião com a equipe para definir os próximos passos, os responsáveis por cada parte e as datas de entrega'); await q.page.keyboard.press('Escape'); await q.page.waitForTimeout(900)
    const caixa = (await cena(doQuadro())).elements.find(e => e.type === 'text')
    assert.ok(caixa.width <= 481 && caixa.text.includes('\n'), 'texto longo quebra a linha sozinho'); assert.equal(caixa.strokeColor, '#000001', 'texto solto: preto no claro, branco no escuro')
    assert.deepEqual(q.externos, [], 'quadros, mapa e post-it não pedem nada a outro site')


    // Apresentação (item 52): áreas com título viram telas, linha por fora, play e saída.
    const apresentacao = path.join(out, 'apresentacao.lousa')
    const area = (id, x, name) => item(id, 'frame', { x, y: 100, width: 800, height: 450, name })
    const dentro = (id, x, text, frameId) => item(id, 'text', { strokeColor: '#ffffffff', x, y: 220, width: 300, height: 40, text, originalText: text, fontSize: 32, fontFamily: 1, textAlign: 'left', verticalAlign: 'top', containerId: null, lineHeight: 1.25, frameId })
    fs.writeFileSync(apresentacao, JSON.stringify({ type: 'lousa', elements: [area('f1', 100, 'Abertura'), dentro('t1', 180, 'Primeira tela', 'f1'), area('f2', 1100, 'Custos'), dentro('t2', 1180, 'Segunda tela', 'f2')], files: {} }))
    for (const [largura, altura] of [[1366, 768], [390, 844]]) {
      const t = await abrir(largura, altura, 'light', largura === 390 ? { isMobile: true, hasTouch: true } : {})
      const topo = t.quadro.locator('.barra .apresentar')
      const aviso = t.quadro.locator('.aviso-apresentacao')
      await topo.click()
      assert.equal(await aviso.innerText(), 'O quadro está vazio. Desenhe ou insira algo para apresentar.')
      const estado = () => t.frame().evaluate(() => {
        const api = window.lousaAPI, a = api.getAppState()
        return [a.scrollX, a.scrollY, a.zoom.value, a.viewBackgroundColor, api.getSceneElements()]
      })
      for (const iof of [false, true]) {
        const elements = [item('unico', 'rectangle', iof ? { width: 650, height: 380, customData: { lousaCartao: '/iof 5MM 180 dias' } } : {})]
        await abrirArquivo(t, { name: 'unico.lousa', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ type: 'lousa', elements, files: {} })) })
        await t.page.waitForTimeout(1200)
        const antes = await estado()
        await topo.click()
        await t.page.waitForTimeout(1400)
        await t.quadro.locator('.pagina.apresentando.unica').waitFor()
        if (iof) {
          const cartaoIOF = t.quadro.frameLocator('.cartao-vivo iframe')
          assert.match(await cartaoIOF.locator('dl').innerText(), /92\.800,00/)
          const dias = cartaoIOF.getByLabel('Dias (teto 365)')
          await dias.click()
          await dias.fill('365')
          assert.match(await cartaoIOF.locator('dl').innerText(), /168\.650,00/)
        }
        for (const acao of ['voltar', 'laser', 'lapis', 'texto', 'sair']) {
          await t.quadro.locator('[data-acao=' + acao + ']').click()
          if (acao === 'laser') {
            await t.page.mouse.move(95, 175, { steps: 4 })
            assert.ok(await t.quadro.locator('.laser-apresentacao').evaluate(el => el.width > 300 && el.height > 300))
          }
          if (acao === 'lapis') {
            await t.page.mouse.move(100, 200)
            await t.page.mouse.down()
            await t.page.mouse.move(160, 250, { steps: 5 })
            await t.page.mouse.up()
            assert.equal(await t.quadro.locator('.anotacoes-unicas path').count(), 1)
          }
          if (acao === 'texto') {
            await t.page.mouse.click(110, 250)
            await t.page.keyboard.type('Teste')
            await t.page.keyboard.press('Enter')
            assert.deepEqual(await t.quadro.locator('.anotacoes-unicas text').allTextContents(), ['Teste'])
          }
        }
        await t.page.waitForTimeout(1600)
        assert.deepEqual(await estado(), antes, 'sair preserva desenho, posição, zoom e fundo')
      }
      await abrirArquivo(t, apresentacao)
      await t.page.waitForTimeout(1200)
      assert.equal(await t.quadro.getByLabel('Cada tela fica').count(), 0)
      assert.ok(await t.quadro.getByLabel('Menos movimento').isVisible())
      await topo.click()
      const indicador = t.quadro.locator('.progresso-apresentacao')
      const tela = async n => {
        assert.equal(await indicador.getAttribute('aria-label'), 'Tela ' + n + ' de 2')
        assert.equal(await indicador.locator('[aria-current="step"]').count(), 1)
        assert.equal(await indicador.locator('span').nth(n - 1).getAttribute('aria-current'), 'step')
      }
      await t.page.waitForTimeout(2200)
      await tela(1)
      assert.equal(await t.quadro.locator('[data-acao=play]').count(), 0)
      const parado = await estado()
      await t.page.keyboard.press('p')
      await t.page.waitForTimeout(20000)
      await tela(1)
      assert.deepEqual(await estado(), parado, 'a câmera não se move sozinha')
      const superficie = t.quadro.locator('.captura-apresentacao')
      if (largura === 390) await superficie.tap()
      else await superficie.click()
      await t.page.waitForTimeout(2200)
      await tela(2)
      assert.notDeepEqual((await estado()).slice(0, 2), parado.slice(0, 2))
      const voltar = t.quadro.locator('[data-acao=voltar]')
      if (largura === 390) await voltar.tap()
      else await voltar.click()
      await t.page.waitForTimeout(2200)
      await tela(1)
      assert.deepEqual(await estado(), parado, 'Voltar reenquadra a primeira área')
      await t.quadro.locator('[data-acao=avancar]').click()
      await t.page.waitForTimeout(1600)
      await tela(2)
      await t.context.close()
    }
    await abrirArquivo(q, apresentacao); await q.page.waitForTimeout(1200)
    assert.equal(await q.quadro.locator('.barra .apresentar').isEnabled(), true, 'Apresentar ligado com áreas')
    assert.deepEqual(await q.quadro.locator('.rodape-apresentacao .ordem button').allTextContents(), ['Abertura', 'Custos'], 'ordem das telas no rodapé')
    assert.equal(await q.quadro.locator('.linha-apresentacao path').count(), 0, 'linha laranja só na apresentação: fora do play, nenhuma')
    assert.equal(await q.quadro.locator('.rodape-apresentacao .traco:visible').count(), 0, 'sem linha laranja entre os títulos fora do play')
    await q.quadro.locator('.barra .apresentar').click(); await q.page.waitForTimeout(2200)
    assert.equal(await q.quadro.locator('.barra-apresentacao').isVisible(), true, 'barra da apresentação')
    assert.ok(await q.quadro.locator('.linha-apresentacao path').count() >= 2, 'linha laranja na apresentação')
    await q.page.screenshot({ path: path.join(out, 'lousa-apresentacao.png') })
    await q.page.keyboard.press('ArrowRight'); await q.page.waitForTimeout(2200)
    assert.match(await q.quadro.locator('.aviso-apresentacao').textContent(), /Tela 2 de 2/, 'avançou para a segunda tela')
        await q.page.keyboard.press('Escape'); await q.page.waitForTimeout(3000)
        assert.equal(await q.quadro.locator('.barra-apresentacao').isVisible(), false, 'Esc sai da apresentação')

    // Arquivo com defeito não derruba a Lousa: avisa, ou abre só o que presta.
    const ruim = path.join(out, 'defeito.lousa')
    fs.writeFileSync(ruim, JSON.stringify({ type: 'lousa', elements: [null, item('b', 'rectangle', { boundElements: {} })], files: { x: null } }))
    await abrirArquivo(q, ruim); await q.page.waitForTimeout(1200); await q.page.reload(); await q.quadro.getByRole('button', { name: 'Meus quadros' }).waitFor()

    // Celular: desenho aberto, sem os avisos fixos que saíram a pedido.
    const cel = await abrir(390, 844, 'dark', { isMobile: true, hasTouch: true })
    await abrirArquivo(cel, salvo); await cel.page.waitForTimeout(1500)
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
      const botao = nome => t.quadro.locator('.barra').getByRole('button', { name: nome, exact: true })
      await botao('Tela cheia').click(); await cobre(true, 'botão')
      if (!semSuporte) await t.page.screenshot({ path: path.join(out, 'lousa-tela-cheia.png') })
      await botao('Sair da tela cheia').click(); await cobre(false, 'botão')
      await t.quadro.locator('canvas.interactive').click({ position: { x: 600, y: 300 } })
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
    console.log('smoke-lousa: onze tamanhos, guardar, trocar de seção, salvar e reabrir, saída rápida, duas janelas, falha de leitura, arquivo hostil, desenho de antes, quadros, abas, mapa, caracteres, post-it, listas, barra, cores, caixa de texto, apresentação, celular e tela cheia ok')
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exitCode = 1 })
