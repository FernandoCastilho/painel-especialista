// Teste de tela do Faturamento (pedido de Fernando, 27/11/2026): copiar e baixar a imagem viram ícones discretos,
// sem texto na tela; o retorno é o ícone virar um visto. Confere a imagem copiada (1920 px de largura, com a análise)
// e gera as capturas que vão como artefato da conferência.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.FATURAMENTO_QA_OUTPUT || 'workspace-qa/faturamento'

const tamanhoPng = (buf) => ({ largura: buf.readUInt32BE(16), altura: buf.readUInt32BE(20) })

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  require('./smoke-theme-seed.cjs')(browser)
  const erros = []
  try {
    for (const [nome, viewport] of [['computador', { width: 1440, height: 1000 }], ['celular', { width: 390, height: 900 }]]) {
      for (const tema of ['light', 'dark']) {
        const context = await browser.newContext({ viewport, colorScheme: tema, acceptDownloads: true })
        await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
        const page = await context.newPage()
        page.on('pageerror', (e) => erros.push(`${nome} ${tema}: ${e.message}`))
        await page.addInitScript(() => {
          const fill = CanvasRenderingContext2D.prototype.fillText
          window.fatExportText = []
          CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
            if (this.canvas.width === 1920) window.fatExportText.push({ text, x, y, height: this.canvas.height })
            return fill.call(this, text, x, y, ...rest)
          }
        })

        await page.route('**/*', (route) => (route.request().url().startsWith(base + '/') ? route.continue() : route.abort()))
        await page.goto(`${base}/#calculadora/faturamento`)
        const texto = page.locator('#ft-texto')
        const grafico = page.locator('.ft-chart')
        const linhas = ['jan/26\t350\t2.235', 'fev/26\t400\t2.150']
        for (const n of [1, 2]) {
          await texto.fill(linhas.slice(0, n).join('\n'))
          const altura = (await grafico.boundingBox()).height
          assert.ok(altura <= 339, `${nome} ${tema}: gráfico de ${n} mês(es) com ${altura}px de altura`)
          const rolagem = await grafico.evaluate(el => el.parentElement.scrollWidth - el.parentElement.clientWidth)
          assert.equal(rolagem, 0, 'série curta cabe na largura disponível')
          const mes = grafico.locator('.ft-month').last()
          await mes.click()
          assert.ok((await page.locator('.ft-compare-title').innerText()).startsWith(await mes.textContent()))
        }

        await page.getByRole('button', { name: 'Usar exemplo fictício' }).click()
        const exemplo = await texto.inputValue()
        await page.evaluate(() => { location.hash = '#calculadora/conta-garantida' })
        await page.getByRole('heading', { name: 'Conta Garantida', exact: true }).first().waitFor()
        await page.evaluate(() => { location.hash = '#calculadora/faturamento' })
        await texto.waitFor()
        assert.equal(await texto.inputValue(), exemplo, 'dados voltam ao reabrir a calculadora na mesma página')
        assert.match(await page.locator('.ft-analise').innerText(), /34 meses informados.*22 observações com janela completa/s)

        const copiar = page.getByRole('button', { name: 'Copiar imagem', exact: true })
        const baixar = page.getByRole('button', { name: 'Baixar imagem (PNG)', exact: true })
        await copiar.waitFor()
        // Só ícone: nenhum texto visível nos botões e nenhum aviso escrito na tela.
        for (const b of [copiar, baixar]) {
          assert.equal((await b.innerText()).trim(), '', `${nome} ${tema}: botão com texto visível`)
          assert.equal(await b.locator('svg').count(), 1, `${nome} ${tema}: botão sem ícone`)
          const caixa = await b.boundingBox()
          assert.ok(caixa.width >= 40 && caixa.height >= 40, `${nome} ${tema}: alvo de toque pequeno (${caixa.width}x${caixa.height})`)
        }
        assert.equal(await page.getByText('Baixar PNG', { exact: true }).count(), 0, 'texto antigo Baixar PNG')
        const ferramentas = page.locator('.ft-tools')
        await ferramentas.scrollIntoViewIfNeeded()
        await ferramentas.screenshot({ path: path.join(out, `icones-${nome}-${tema}.png`) })
        if (nome === 'computador' && tema === 'light') await page.screenshot({ path: path.join(out, `tela-${nome}-${tema}.png`), fullPage: true })

        if (nome === 'computador') {
          await copiar.click()
          await page.locator('.ft-img button[aria-label="Copiar imagem"] svg path[d^="M5 12.5"]').waitFor({ timeout: 10000 })
          assert.equal(await page.getByText('Cole no PowerPoint').count(), 0, 'aviso escrito de PowerPoint')
          assert.equal(await page.locator('.ft-img + [role=status]').innerText(), 'Imagem copiada.', 'aviso só para leitor de tela')
          const status = await page.locator('.ft-img + [role=status]').boundingBox()
          assert.ok(!status || status.width <= 1, 'aviso de status visível na tela')
          await ferramentas.screenshot({ path: path.join(out, `icones-${nome}-${tema}-copiado.png`) })
          const b64 = await page.evaluate(async () => {
            const itens = await navigator.clipboard.read()
            const blob = await itens[0].getType('image/png')
            const bytes = new Uint8Array(await blob.arrayBuffer())
            let s = ''; for (const x of bytes) s += String.fromCharCode(x)
            return btoa(s)
          })
          const png = Buffer.from(b64, 'base64')
          const size = tamanhoPng(png)
          assert.equal(size.largura, 1920, 'largura da imagem copiada')
          assert.ok(size.altura >= 1080, 'a imagem preserva o tamanho mínimo')
          const drawCalls = await page.evaluate(() => window.fatExportText)
          assert.ok(drawCalls.every(line => line.y < size.altura && line.height === size.altura), 'nenhuma linha fica fora do PNG')
          const allText = drawCalls.map(line => line.text).join(' ')
          for (const label of ['Histórico completo:', 'Pontos de atenção', 'Índices:', 'nov', 'dez', '22 observações', 'não substitui a análise de crédito']) assert.ok(allText.includes(label), label)
          fs.writeFileSync(path.join(out, `imagem-copiada-${tema}.png`), png)
          // O visto volta a ser o ícone de copiar.
          await page.locator('.ft-img button[aria-label="Copiar imagem"] svg rect').waitFor({ timeout: 5000 })
          const [download] = await Promise.all([page.waitForEvent('download'), baixar.click()])
          assert.equal(download.suggestedFilename(), 'faturamento-endividamento.png')
          await download.saveAs(path.join(out, `imagem-baixada-${tema}.png`))
        }
        await page.reload()
        await page.locator('#ft-texto').waitFor()
        assert.equal(await page.locator('#ft-texto').inputValue(), '', 'recarregar não retém saldo nem faturamento')
        await context.close()
        console.log(`PASS faturamento ${nome} ${tema}`)
      }
    }
    assert.deepEqual(erros, [], 'erros do navegador')
  } finally {
    await browser.close()
  }
})().catch((e) => { console.error(e); process.exit(1) })
