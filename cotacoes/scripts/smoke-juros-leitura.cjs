// Leitura executiva da aba Juros: lâmpada e rodapé nos 13 gráficos, leituras de Brasil e Mundo, detalhe ampliado.
// Notebook e celular, claro e escuro. Relógio e arquivos fixos (test/helpers/juros-base.mjs).
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.JUROS_LEITURA_QA_OUTPUT || 'juros-leitura-qa'

;(async () => {
  const { arquivos, NOW } = await import('../test/helpers/juros-base.mjs')
  const fixtures = arquivos()
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  try {
    for (const [width, height, tema] of [[1280, 800, 'dark'], [1366, 768, 'light'], [1440, 900, 'dark'], [1920, 1080, 'light'], [390, 844, 'dark'], [390, 844, 'light'], [320, 700, 'dark'], [768, 1024, 'light']]) {
      const celular = width < 600
      const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', reducedMotion: 'reduce', hasTouch: celular, isMobile: celular })
      await ctx.addInitScript((t) => { localStorage.setItem('painel-theme-padrao-escuro', '1'); localStorage.setItem('painel-theme', t) }, tema)
      await ctx.route('**/recado.json*', (r) => r.fulfill({ json: { ativo: false } }))
      for (const [nome, json] of Object.entries(fixtures)) await ctx.route(`**/${nome}*`, (r) => r.fulfill({ json }))
      const p = await ctx.newPage(), errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      await p.clock.setFixedTime(new Date(NOW))
      await p.goto(base + '/#juros')
      const aviso = p.locator('dialog.aviso-inicial[open]:not(.recado)')
      if (await aviso.isVisible({ timeout: 3000 }).catch(() => false)) await aviso.getByRole('button', { name: 'Entendi' }).click()
      const tag = `${width}-${tema}`
      assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), tema)

      // Um por gráfico: 6 no Brasil e 7 lá fora, com lâmpada no título e comentário no pé do quadro.
      for (const [id, n] of [['juros-brasil', 6], ['juros-exterior', 7]]) {
        const sec = p.locator(`section[aria-labelledby="${id}"]`)
        await sec.locator('.juros-grafico .grafico-rodape').nth(n - 1).waitFor()
        assert.equal(await sec.locator('.juros-grafico').count(), n)
        assert.equal(await sec.locator('.juros-grafico .grafico-rodape').count(), n)
        assert.equal(await sec.locator('.juros-grafico header .lampada > button').count(), n)
      }
      const quadros = await p.locator('.juros-grafico').evaluateAll((els) => els.map((el) => {
        const caixa = (s) => el.querySelector(s)?.getBoundingClientRect()
        const bate = (a, b) => a && b && a.width && b.width && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
        const lamp = caixa('.lampada > button'), chart = caixa('.chart'), pe = caixa('.grafico-rodape'), plot = caixa('.plot') ?? caixa('svg[role="img"]')
        return {
          nome: el.id || el.querySelector('h3')?.textContent, lamp: [lamp.width, lamp.height], sobreBotao: [...el.querySelectorAll('button')].filter((b) => !b.closest('.lampada') && bate(lamp, b.getBoundingClientRect())).map((b) => b.getAttribute('aria-label') || b.textContent),
          peDentro: pe.bottom <= chart.bottom + 1 && pe.left >= chart.left && pe.right <= chart.right, peAbaixo: !plot || pe.top >= plot.bottom - 1, corte: el.scrollWidth > el.clientWidth + 1, subtitulo: caixa('h3 small')?.height ?? 0, letra: parseFloat(getComputedStyle(el.querySelector('.grafico-rodape p')).fontSize),
        }
      }))
      for (const q of quadros) {
        assert.deepEqual(q.sobreBotao, [], `${tag}: lâmpada sobre outro botão em ${q.nome}`)
        assert.ok(q.peDentro && q.peAbaixo && !q.corte, `${tag}: rodapé fora do lugar em ${JSON.stringify(q)}`)
        assert.ok(q.subtitulo <= 80, `${tag}: subtítulo espremido em ${q.nome}: ${q.subtitulo}px`)
        assert.ok(q.letra >= 12, `${tag}: rodapé com letra menor que 12 px`)
        if (celular) assert.ok(q.lamp[0] >= 43.5 && q.lamp[1] >= 43.5, `${tag}: lâmpada menor que 44 px em ${q.nome}: ${q.lamp}`)
      }
      const cdif = p.locator('.juros-grafico', { has: p.getByRole('heading', { name: /CDI a termo implícito/ }) })
      assert.equal(await cdif.locator('.cdif-result').count(), 0, 'comentário do CDI futuro foi para o pé')
      assert.equal(await p.locator('main table').count(), 0, 'nenhuma tabela na página')
      const semRolagem = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
      assert.ok(await semRolagem(), `${tag}: rolagem lateral`)

      // Ata do Copom (25/12/2026): um card só, logo acima do CDI, sem corte, com a análise abrindo no botão.
      const ata = p.getByRole('region', { name: 'Ata do Copom', exact: true })
      assert.equal(await ata.count(), 1)
      const vaoAta = await p.evaluate(() => document.querySelector('#juros-ref-brasil').getBoundingClientRect().top - document.querySelector('.ata-card').getBoundingClientRect().bottom)
      assert.ok(vaoAta >= 8 && vaoAta <= 24, `${tag}: ata fora do lugar, ${vaoAta}px até o CDI`)
      await ata.getByRole('button', { name: 'Ver análise' }).click()
      await ata.getByRole('heading', { name: 'Análise executiva' }).waitFor()
      assert.deepEqual(await ata.evaluate((el) => [el, ...el.querySelectorAll('p, dd, dt, strong, small, h3, h4, h5, .ata-selo')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent.slice(0, 60))), [], `${tag}: texto cortado na ata`)
      assert.ok(await semRolagem(), `${tag}: rolagem lateral com a análise aberta`)
      await ata.screenshot({ path: `${out}/${tag}-ata.png` })
      await ata.getByRole('button', { name: 'Fechar análise' }).click()

      // Lâmpada: abre dentro da janela, não abre o detalhe, fecha.
      const cdi = p.locator('.juros-grafico').first(), lamp = cdi.locator('.lampada > button'), balao = p.locator('.pop:has(.lampada-texto)')
      // Abaixo do cabeçalho fixo e, no celular, acima da folha que sobe da base.
      const topo = await p.evaluate(() => Math.max(0, document.querySelector('.term-head')?.getBoundingClientRect().bottom ?? 0))
      await lamp.evaluate((el, y) => scrollBy(0, el.getBoundingClientRect().top - y), topo + 24)
      if (celular) await lamp.tap(); else await lamp.click()
      await balao.waitFor()
      assert.match(await balao.innerText(), /13,65% a\.a\. em 23\/12\/2026[\s\S]*Como costuma reagir[\s\S]*Fonte: Banco Central/)
      const b = await balao.boundingBox()
      assert.ok(b.x >= -1 && b.y >= -1 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, `${tag}: balão fora da janela ${JSON.stringify(b)}`)
      assert.ok(await balao.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'texto do balão cortado')
      await p.screenshot({ path: `${out}/${tag}-lampada.png` })
      if (celular) await p.locator('.pop-backdrop').tap({ position: { x: 20, y: topo + 8 } }); else await p.keyboard.press('Escape')
      await balao.waitFor({ state: 'hidden' })
      assert.equal(await p.getByRole('dialog', { name: /^detalhes:/ }).count(), 0, 'fechar a lâmpada não abre o detalhe')

      // Leituras de Brasil e Mundo: fechadas ao abrir a aba, com os números dos gráficos.
      for (const [nome, cards, frases] of [
        ['Brasil · leitura executiva', 6, [/13,65%/, /13,49%/, /13,66%/, /6,33%/, /IPCA \+ 7,33%/, /embutem alta do dólar de 6,65%/, /Correlação medida:/, /Na mesa:/, /O que observar:/, /Não é previsão nem recomendação/]],
        ['Mundo · leitura executiva', 7, [/4,19%/, /4,25%/, /2,45%/, /2,75%/, /1,50%/, /5,04%/, /3,30%/, /O CDI está 9,40 p\.p\. acima do teto do Fed/]],
      ]) {
        const bloco = p.getByRole('region', { name: nome, exact: true }), quadro = bloco.locator('details'), botao = quadro.locator(':scope > summary')
        assert.equal(await quadro.evaluate((el) => el.open), false, `${nome} começa fechada`)
        assert.ok((await botao.boundingBox()).height >= 43.5, `${nome}: área de toque`)
        await botao.focus()
        await p.keyboard.press('Enter')
        await bloco.getByRole('heading', { name: 'Como os gráficos se ligam' }).waitFor()
        assert.equal(await bloco.locator('.juros-leitura-numeros li').count(), cards)
        const texto = await bloco.innerText()
        for (const f of frases) assert.match(texto, f, `${tag}: ${nome}`)
        assert.doesNotMatch(texto, /undefined|NaN|null/)
        const cortes = await bloco.evaluate((el) => [el, ...el.querySelectorAll('li, li > *, p, h4, h5, .juros-leitura-ligacoes > div')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent.slice(0, 60)))
        assert.deepEqual(cortes, [], `${tag}: texto cortado em ${nome}`)
        assert.ok(await semRolagem(), `${tag}: rolagem lateral em ${nome}`)
        await bloco.screenshot({ path: `${out}/${tag}-${nome.startsWith('Brasil') ? 'brasil' : 'mundo'}.png` })
        await botao.click()
      }
      // Fechada na tela, a leitura sai inteira na impressão.
      await p.emulateMedia({ media: 'print' })
      assert.deepEqual(await p.locator('.juros-leitura').evaluateAll((els) => els.map((el) => [el.querySelector('details').open, el.querySelector('.juros-leitura-nota').checkVisibility()])), [[false, true], [false, true]], `${tag}: leitura some na impressão`)
      await p.emulateMedia({ media: null })
      await p.screenshot({ path: `${out}/${tag}-pagina.png`, fullPage: true })

      // Ampliado: a lâmpada e o rodapé seguem no detalhe; na NTN-B valem só para o vencimento padrão.
      await p.getByRole('button', { name: 'Ampliar gráfico: NTN-B (juro real)', exact: true }).click()
      const dlg = p.getByRole('dialog', { name: 'detalhes: NTN-B (juro real)' })
      await dlg.locator('.grafico-rodape').nth(1).waitFor()
      assert.equal(await dlg.locator('.lampada > button').count(), 2)
      await dlg.getByRole('group', { name: 'Vencimento da NTN-B' }).getByRole('button', { name: '2060' }).click()
      await dlg.getByRole('heading', { name: 'Brasil · NTN-B 2060' }).waitFor()
      assert.equal(await dlg.locator('.lampada > button').count(), 1, 'a leitura da 2035 não aparece no gráfico da 2060')
      await dlg.getByRole('button', { name: 'Fechar detalhes' }).click()
      await dlg.waitFor({ state: 'hidden' })
      // Leitura descritiva do detalhe: marcada com a lâmpada, aberta e dentro da janela.
      await p.getByRole('button', { name: 'Ampliar gráfico: CDI', exact: true }).click()
      const cdiDlg = p.getByRole('dialog', { name: 'detalhes: CDI', exact: true }), tendencia = cdiDlg.locator('.rate-trend')
      await tendencia.getByText(/Última observação considerada: 13,65%/).waitFor()
      assert.equal(await tendencia.locator('summary .lampada-icone').count(), 1)
      assert.ok(await tendencia.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${tag}: leitura descritiva cortada`)
      await cdiDlg.screenshot({ path: `${out}/${tag}-detalhe-cdi.png` })
      await cdiDlg.getByRole('button', { name: 'Fechar detalhes' }).click()
      await cdiDlg.waitFor({ state: 'hidden' })
      assert.deepEqual(errors, [])
      console.log(`${tag}: 13 lâmpadas, 13 rodapés, leituras de Brasil e Mundo, detalhe`)
      await ctx.close()
    }
  } finally { await browser.close() }
})().catch((e) => { console.error(e); process.exit(1) })
