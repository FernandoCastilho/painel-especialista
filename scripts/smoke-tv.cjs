// Teste de tela da TV ao vivo (com o robô que acha o vídeo de cada canal, 28/11/2026) (pedido de Fernando, 28/11/2026): botão TV ao lado de Mais (no celular, dentro do Mais), escolha do canal antes de
// carregar o vídeo, tamanhos P/M/G, TV aberta ao trocar de seção e fechar, e falha de reprodução com tentativa
// automática e Tentar novamente (09/12/2026). O YouTube é simulado: o teste não
// comprova que a transmissão está no ar, só a montagem da tela e o endereço pedido. Gera as capturas do artefato.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.TV_QA_OUTPUT || 'workspace-qa/tv'

const TELAS = [
  ['notebook-1366', { width: 1366, height: 768 }, 'dark'],
  ['notebook-1280', { width: 1280, height: 800 }, 'light'],
  ['tablet-820', { width: 820, height: 1180 }, 'light'],
  ['celular-390', { width: 390, height: 844 }, 'dark'],
  ['celular-360', { width: 360, height: 740 }, 'light'],
]
// Robô da TV (tv.json): Bloomberg com o vídeo achado; CNN sem dado (usa o endereço do canal), exceto numa tela,
// em que a CNN está sem transmissão ao vivo e a TV mostra o aviso no lugar do vídeo.
const TELA_SEM_LIVE = 'celular-360'
const tvDados = nome => {
  const agora = new Date().toISOString()
  return { atualizado: agora, canais: {
    bloomberg: { estado: 'ao-vivo', videoId: 'bLoOmBeRg01', titulo: 'Bloomberg Business News Live', conferido: agora },
    'bmc-news': { estado: 'sem-live', conferido: agora },
    ...(nome === TELA_SEM_LIVE ? { 'cnn-brasil': { estado: 'sem-live', conferido: agora } } : {}),
  } }
}
const VIDEO_FALSO = '<body style="margin:0;display:grid;place-items:center;height:100vh;background:#111;color:#eee;font:16px sans-serif">Vídeo do YouTube (simulado no teste)</body>'
// API IFrame do YouTube simulada (tvPlayer.js): o vídeo toca (onReady + reproduzindo), exceto com ?falha-tv,
// quando o vídeo do robô e o endereço do canal falham (erro 100) e a TV tenta de novo sozinha.
const API_FALSA = `window.YT = { Player: function (iframe, { events }) {
  this.removeEventListener = () => {};
  queueMicrotask(() => {
    if (location.search.includes('falha-tv') && (iframe.src.includes('/embed/bLoOmBeRg01') || iframe.src.includes('/embed/live_stream'))) events.onError({ data: 100 });
    else { events.onReady(); events.onStateChange({ data: 1 }); }
  });
}}; window.onYouTubeIframeAPIReady?.();`

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  const erros = [], pedidos = []
  try {
    for (const [nome, viewport, tema] of TELAS) {
      const celular = viewport.width < 500
      // Sem service worker: ele buscaria o tv.json no servidor de teste por fora da simulação do robô.
      const context = await browser.newContext({ viewport, colorScheme: tema, isMobile: celular, hasTouch: celular, deviceScaleFactor: celular ? 2 : 1, serviceWorkers: 'block' })
      const page = await context.newPage()
      page.on('pageerror', e => erros.push(`${nome}: ${e.message}`))
      await page.route('**/*', route => {
        const url = route.request().url()
        if (url.startsWith(base + '/tv.json')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify(tvDados(nome)) })
        if (url.startsWith(base + '/')) return route.continue()
        if (url === 'https://www.youtube.com/iframe_api') return route.fulfill({ contentType: 'application/javascript', body: API_FALSA })
        if (url.startsWith('https://www.youtube.com/embed/') || url.startsWith('https://www.youtube-nocookie.com/embed/')) { pedidos.push(url); return route.fulfill({ contentType: 'text/html', body: VIDEO_FALSO }) }
        return route.abort()
      })
      await page.goto(`${base}/#resumo`)
      const aviso = page.getByRole('dialog', { name: 'Aviso', exact: true })
      if (await aviso.isVisible().catch(() => false)) await page.keyboard.press('Escape')
      await page.evaluate(() => document.fonts.ready)

      // Computador: botão TV logo depois de Mais. Celular e tablet: o menu de baixo não tem espaço para mais um
      // botão de 44 px, então a TV é o último item do Mais.
      const mais = page.locator('.more-tab > button:visible')
      const caixaMais = await mais.boundingBox()
      if (viewport.width >= 1000) {
        const botao = page.locator('.nav-tv:visible')
        assert.equal(await botao.count(), 1, `${nome}: um botão TV visível`)
        const caixaBotao = await botao.boundingBox()
        assert.ok(caixaBotao.width >= 44 && caixaBotao.height >= 44, `${nome}: botão TV pequeno demais ${JSON.stringify(caixaBotao)}`)
        assert.ok(caixaBotao.x + caixaBotao.width <= viewport.width, `${nome}: botão TV fora da tela`)
        assert.ok(Math.abs(caixaMais.y - caixaBotao.y) < 12 && caixaBotao.x > caixaMais.x, `${nome}: TV deve ficar logo depois de Mais`)
        await botao.click()
      } else {
        assert.equal(await page.locator('.nav-tv:visible').count(), 0, `${nome}: sem botão TV no menu de baixo`)
        await mais.click()
        const item = page.getByRole('menuitem', { name: 'TV ao vivo' })
        const caixaItem = await item.boundingBox()
        assert.ok(caixaItem.height >= 44 && caixaItem.y >= 0, `${nome}: item TV do Mais ${JSON.stringify(caixaItem)}`)
        await item.click()
      }
      const tv = page.getByRole('dialog', { name: 'TV ao vivo' })
      await tv.waitFor()
      assert.equal(await tv.locator('iframe').count(), 0, `${nome}: vídeo não carrega antes da escolha`)
      await page.screenshot({ path: path.join(out, `${nome}-escolha.png`) })

      // Quatro canais em grade de 2 por linha: todos inteiros dentro da TV, até no celular estreito.
      const canais = tv.getByRole('group', { name: 'Canal' }).getByRole('button')
      assert.equal(await canais.count(), 4, `${nome}: quatro canais na escolha`)
      const caixaTv = await tv.boundingBox()
      for (const caixa of await canais.evaluateAll(bs => bs.map(b => b.getBoundingClientRect().toJSON()))) {
        assert.ok(caixa.height >= 44 && caixa.left >= caixaTv.x - 1 && caixa.right <= caixaTv.x + caixaTv.width + 1, `${nome}: botão de canal fora da TV ${JSON.stringify(caixa)}`)
      }
      await tv.getByRole('button', { name: /^CNN Brasil(?! Money)/ }).click()
      // Dentro da TV só os botões das emissoras: nenhum link, nem sem a live confirmada (Fernando, 29/11/2026).
      assert.equal(await tv.getByRole('link').count(), 0, `${nome}: link dentro da TV`)
      // Nada dentro da TV mais largo que ela: sem barra de rolagem embaixo (vista no ar no tamanho P, 29/11/2026).
      const rolagem = await tv.evaluate(d => ({ sw: d.scrollWidth, cw: d.clientWidth }))
      assert.ok(rolagem.sw <= rolagem.cw + 1, `${nome}: TV com rolagem lateral ${JSON.stringify(rolagem)}`)
      if (nome === TELA_SEM_LIVE) {
        await tv.getByText('A CNN Brasil não está ao vivo no YouTube agora.', { exact: false }).waitFor()
        assert.equal(await tv.locator('iframe').count(), 0, `${nome}: sem live, a TV não carrega vídeo`)
        await page.screenshot({ path: path.join(out, `${nome}-cnn-sem-live.png`) })
      } else {
        await tv.locator('iframe').waitFor()
        assert.match(await tv.locator('iframe').getAttribute('src'), /channel=UCvdwhh_fDyWccR42-rReZLw.*mute=1/)
        const tela = await tv.locator('iframe').boundingBox()
        assert.ok(tela.width >= 200 && tela.height >= 200, `${nome}: player menor que o mínimo ${JSON.stringify(tela)}`)
        // A API simulada confirma a reprodução: a TV mostra a nota de som, não a de conexão.
        await tv.getByText('Começa sem som: toque no ícone de som do vídeo.').waitFor()
        await page.waitForTimeout(300)
        await page.screenshot({ path: path.join(out, `${nome}-cnn-pequena.png`) })
      }

      await tv.getByRole('button', { name: /^BM&C News/ }).click()
      await tv.locator('iframe[title="BM&C News ao vivo no YouTube"]').waitFor()
      assert.match(await tv.locator('iframe').getAttribute('src'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/ekyHmosOuYM\?/)
      await tv.getByRole('button', { name: /Bloomberg TV/ }).click()
      await tv.getByRole('button', { name: 'TV grande' }).click()
      await tv.locator('iframe').waitFor()
      assert.equal(await tv.getByRole('link').count(), 0, `${nome}: link dentro da TV com a live confirmada`)
      assert.match(await tv.locator('iframe').getAttribute('src'), /\/embed\/bLoOmBeRg01\?.*mute=1/, `${nome}: Bloomberg toca o vídeo achado pelo robô`)
      await tv.getByText('Começa sem som: toque no ícone de som do vídeo.').waitFor()
      await page.waitForTimeout(300)
      const caixa = await tv.boundingBox()
      assert.ok(caixa.x >= 0 && caixa.y >= 0 && caixa.x + caixa.width <= viewport.width && caixa.y + caixa.height <= viewport.height, `${nome}: TV sai da tela ${JSON.stringify(caixa)}`)
      if (viewport.width < 1000) {
        const menu = await page.locator('.nav-top > nav').boundingBox()
        assert.ok(caixa.y + caixa.height <= menu.y + 1, `${nome}: TV cobre o menu de baixo (TV ${JSON.stringify(caixa)}, menu ${JSON.stringify(menu)})`)
      }
      await page.screenshot({ path: path.join(out, `${nome}-bloomberg-grande.png`) })

      // Arrastar pela barra de cima (pedido de Fernando, 28/11/2026): a TV vai para onde a pessoa soltar e não sai da tela.
      await tv.getByRole('button', { name: 'TV pequena' }).click()
      await page.waitForTimeout(200)
      const antes = await tv.boundingBox()
      const alca = await tv.locator('.tv-dock-title').boundingBox()
      const destino = { x: Math.min(viewport.width - 40, antes.x + antes.width / 2 + 120), y: Math.max(60, antes.y - 160) }
      await page.mouse.move(alca.x + 10, alca.y + alca.height / 2)
      await page.mouse.down()
      await page.mouse.move(destino.x, destino.y, { steps: 8 })
      await page.mouse.up()
      const depois = await tv.boundingBox()
      assert.ok(Math.abs(depois.x - antes.x) > 30 || Math.abs(depois.y - antes.y) > 30, `${nome}: TV não se moveu (${JSON.stringify(antes)} → ${JSON.stringify(depois)})`)
      assert.ok(depois.x >= 0 && depois.y >= 0 && depois.x + depois.width <= viewport.width + 1 && depois.y + depois.height <= viewport.height + 1, `${nome}: TV arrastada saiu da tela ${JSON.stringify(depois)}`)
      // Arrastar para longe do canto: fica presa na borda.
      await page.mouse.move(alca.x + 10 + (depois.x - antes.x), depois.y + 20)
      await page.mouse.down()
      await page.mouse.move(viewport.width + 300, viewport.height + 300, { steps: 6 })
      await page.mouse.up()
      const borda = await tv.boundingBox()
      assert.ok(borda.x + borda.width <= viewport.width + 1 && borda.y + borda.height <= viewport.height + 1, `${nome}: TV passou da borda ${JSON.stringify(borda)}`)
      if (viewport.width < 1000) {
        const menu = await page.locator('.nav-top > nav').boundingBox()
        assert.ok(borda.y + borda.height <= menu.y + 1, `${nome}: TV arrastada cobre o menu de baixo`)
      }
      // Teclado: setas no puxador movem; Home volta ao canto de origem.
      const puxador = tv.getByRole('button', { name: /Mover TV/ })
      await puxador.focus()
      const comTeclado = await tv.boundingBox()
      await page.keyboard.press('ArrowUp')
      const subiu = await tv.boundingBox()
      assert.ok(subiu.y < comTeclado.y, `${nome}: seta para cima não moveu a TV`)
      await page.screenshot({ path: path.join(out, `${nome}-arrastada.png`) })
      await page.keyboard.press('Home')
      await page.waitForTimeout(100)
      const canto = await tv.boundingBox()
      assert.ok(Math.abs(canto.x - antes.x) < 2 && Math.abs(canto.y + canto.height - (antes.y + antes.height)) < 2, `${nome}: Home não voltou ao canto (${JSON.stringify(canto)} × ${JSON.stringify(antes)})`)

      // Redimensionar puxando o canto de baixo à direita e a borda da esquerda (Fernando, 29/11/2026), com mouse ou dedo.
      const canto0 = await tv.boundingBox()
      const alcaCanto = await tv.locator('.tv-dock-resize-se').boundingBox()
      assert.ok(alcaCanto.width >= 18 && alcaCanto.height >= 18, `${nome}: canto de redimensionar pequeno demais`)
      await page.mouse.move(alcaCanto.x + alcaCanto.width / 2, alcaCanto.y + alcaCanto.height / 2)
      await page.mouse.down()
      await page.mouse.move(alcaCanto.x + alcaCanto.width / 2 + 160, alcaCanto.y + alcaCanto.height / 2, { steps: 8 })
      await page.mouse.up()
      const maior = await tv.boundingBox()
      const cabe = viewport.width - 16 > canto0.width + 40
      if (cabe) assert.ok(maior.width > canto0.width + 40, `${nome}: puxar o canto não aumentou a TV (${canto0.width} → ${maior.width})`)
      assert.ok(maior.x >= 0 && maior.y >= 0 && maior.x + maior.width <= viewport.width + 1 && maior.y + maior.height <= viewport.height + 1, `${nome}: TV redimensionada saiu da tela ${JSON.stringify(maior)}`)
      if (viewport.width < 1000) {
        const menu = await page.locator('.nav-top > nav').boundingBox()
        assert.ok(maior.y + maior.height <= menu.y + 1, `${nome}: TV redimensionada cobre o menu de baixo`)
      }
      const borda0 = await tv.locator('.tv-dock-resize-w').boundingBox()
      await page.mouse.move(borda0.x + borda0.width / 2, borda0.y + borda0.height / 2)
      await page.mouse.down()
      await page.mouse.move(borda0.x + borda0.width / 2 + 600, borda0.y + borda0.height / 2, { steps: 8 })
      await page.mouse.up()
      const menor = await tv.boundingBox()
      assert.ok(menor.width >= 279 && menor.width <= maior.width, `${nome}: largura mínima de 280 px ao encolher (${menor.width})`)
      for (const caixa of await canais.evaluateAll(bs => bs.map(b => b.getBoundingClientRect().toJSON()))) {
        assert.ok(caixa.left >= menor.x - 1 && caixa.right <= menor.x + menor.width + 1, `${nome}: botão de canal fora da TV encolhida`)
      }
      const rolagemMenor = await tv.evaluate(d => ({ sw: d.scrollWidth, cw: d.clientWidth }))
      assert.ok(rolagemMenor.sw <= rolagemMenor.cw + 1, `${nome}: TV encolhida com rolagem lateral ${JSON.stringify(rolagemMenor)}`)
      await page.screenshot({ path: path.join(out, `${nome}-redimensionada.png`) })
      // P, M e G voltam aos tamanhos fixos.
      await tv.getByRole('button', { name: 'TV pequena' }).click()
      assert.equal(await tv.getByRole('button', { name: 'TV pequena' }).getAttribute('aria-pressed'), 'true')

      // Continua aberta e tocando ao trocar de seção.
      await page.evaluate(() => { location.hash = '#juros' })
      await page.waitForTimeout(500)
      assert.equal(await tv.locator('iframe').count(), 1, `${nome}: TV some ao trocar de seção`)
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      assert.ok(sobra <= 0, `${nome}: rolagem lateral de ${sobra}px`)
      await page.screenshot({ path: path.join(out, `${nome}-outra-secao.png`) })

      await tv.getByRole('button', { name: 'Fechar TV' }).click()
      assert.equal(await page.getByRole('dialog', { name: 'TV ao vivo' }).count(), 0, `${nome}: TV não fechou`)
      assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-tv-trigger')), true, `${nome}: foco volta para TV ou Mais`)
      if (nome === 'notebook-1366') {
        // Falha de reprodução (?falha-tv): o vídeo do robô falha, a TV volta ao endereço do canal, falha de
        // novo, pede dado novo ao robô, falha de novo e mostra "Sem sinal disponível" com Tentar novamente.
        // Sem o ?falha-tv, o botão tenta de novo e o vídeo toca — tudo sem sair do Painel.
        await page.evaluate(() => history.replaceState(null, '', '?falha-tv#juros'))
        await page.locator('.nav-tv:visible').click()
        await tv.getByRole('button', { name: /Bloomberg TV/ }).click()
        await tv.getByText('Sem sinal disponível para Bloomberg TV no momento.').waitFor()
        assert.equal(await tv.locator('iframe').count(), 0, `${nome}: sem sinal, a TV não carrega vídeo`)
        assert.equal(await tv.getByRole('link').count(), 0, `${nome}: link dentro da TV sem sinal`)
        await page.screenshot({ path: path.join(out, `${nome}-sem-sinal.png`) })
        await page.evaluate(() => history.replaceState(null, '', location.pathname + '#juros'))
        await tv.getByRole('button', { name: 'Tentar novamente' }).click()
        await tv.getByText('Começa sem som: toque no ícone de som do vídeo.').waitFor()
        await tv.locator('iframe').waitFor()
        assert.match(await tv.locator('iframe').getAttribute('src'), /\/embed\/bLoOmBeRg01\?.*mute=1/, `${nome}: Tentar novamente toca o vídeo do robô`)
      }
      await context.close()
    }
    assert.deepEqual(erros, [])
    assert.ok(pedidos.some(u => u.includes('/embed/bLoOmBeRg01')), 'Bloomberg pedida pelo vídeo do robô')
    assert.ok(pedidos.some(u => u.includes('live_stream?channel=UCvdwhh_fDyWccR42-rReZLw')), 'CNN sem dado do robô pedida pelo canal')
    console.log(`TV ao vivo: ${TELAS.length} telas conferidas, capturas em ${out}`)
  } finally {
    await browser.close()
  }
})().catch(e => { console.error(e); process.exit(1) })
