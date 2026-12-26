const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.CREDIT_QA_OUTPUT || 'workspace-qa/credit'
;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox'] })
  require('./smoke-theme-seed.cjs')(browser)
  const errors = []
  let page
  try {
    page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' })
    page.on('pageerror', e => errors.push(e.message))
    const curveDate = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10)
    await page.route('**/*', route => {
      const pathname = new URL(route.request().url()).pathname
      if (pathname.endsWith('/macro.json')) return route.fulfill({ json: { generatedAt: Date.now(), cdi: [[Date.now() - 86400000, 12]] } })
      if (pathname.endsWith('/curves.json')) return route.fulfill({ json: {
        generatedAt: Date.now(),
        br: { compare: [{ id: 'hoje', date: curveDate }], curves: { [curveDate]: [[21, 12], [252, 12], [2520, 12]] } },
      } })
      return route.request().url().startsWith(base + '/') ? route.continue() : route.abort()
    })
    await page.goto(`${base}/#calculadora/comparador-credito`)
    await page.locator('#credit-title').waitFor()
    await page.getByRole('button', { name: 'Premissas e fontes', exact: true }).click()
    for (const [title, opening] of [
      ['Premissas, limites e fonte do IOF', 'Giro e Outra modalidade: prefixado em juros compostos'],
      ['Aplicação financeira e tributação da empresa', 'Simples Nacional: o IR retido pelo banco'],
    ]) {
      const help = page.getByRole('button', { name: 'Ajuda: ' + title, exact: true })
      assert.equal(await page.getByRole('heading', { name: title, exact: true }).isVisible(), true)
      assert.equal(await page.getByText(opening, { exact: false }).count(), 0)
      await help.click()
      const dialog = page.getByRole('dialog', { name: title, exact: true })
      await dialog.getByText(opening, { exact: false }).waitFor()
      if (title.includes('IOF')) await dialog.getByRole('link', { name: 'Fonte legal do IOF' }).waitFor()
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(await help.evaluate(el => el === document.activeElement), true)
    }
    await page.getByRole('button', { name: 'Comparar operações', exact: true }).click()
    // As taxas nascem em branco (23/12/2026): preenche só as que estão à vista e vazias.
    const TAXAS = { rate: '1,45', bCost: '10,00', bAgent: '3,00', xRate: '5,80', xFx: '5,40', xDi: '12,75', xCupom: '5,00', fRate: '6,00', fFx: '5,50', cRate: '2,00', dRate: '1,83' }
    const compare = async () => {
      for (const [campo, valor] of Object.entries(TAXAS)) for (const input of await page.locator(`.credit-cards [id$="-${campo}"]`).all()) if (!await input.inputValue()) await input.fill(valor)
      const quadro = page.locator('details.credit-more').first()
      if (await quadro.count() && !await quadro.evaluate(el => el.open)) await quadro.locator('> summary').click()
    }
    const conferir = () => page.getByLabel('Conferi todos os encargos e as convenções para esta simulação.', { exact: true }).check()
    const row = label => page.locator('.credit-results').first().locator('tr').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) })
    // Um cartão por linha (23/12/2026): três no início (Capital de Giro, BNDES e 4131); + Modalidade e × vão de 1 a 5.
    const heads = page.locator('.credit-mx-head')
    const setCount = async n => {
      while (await heads.count() < n) await page.getByRole('button', { name: '+ Modalidade', exact: true }).click()
      while (await heads.count() > n) await heads.last().locator('.credit-mx-remove').click()
      assert.equal(await heads.count(), n)
    }
    assert.equal(await heads.count(), 3)
    assert.deepEqual(await page.locator('.credit-mx-head select').evaluateAll(list => list.map(el => el.value)), ['giro-pre', 'bndes', '4131'])
    assert.equal(await page.locator('.credit-results').count(), 0, 'taxas em branco: sem resultado')
    assert.equal(await page.locator('#credit-title').innerText(), 'Necessidade do Cliente')
    // Roteiro de 21/11/2026: 1 Demanda (com a gaveta de detalhes fechada), 2 Encargos, cenários, e só depois de comparar
    // o resultado (3). A linha do tempo saiu em 21/11/2026. A referência de mercado é o último bloco.
    assert.deepEqual(await page.locator('.lm-head h3, .credit-charges > h3').allInnerTexts().then(list => list.map(text => text.replace(/\s+/g, ' ').trim())), ['1 Demanda do cliente', '2 Encargos'])
    for (const id of ['value', 'term', 'grace', 'system']) assert.equal(await page.locator(`#credit-shared-${id}`).isVisible(), true, id)
    for (const id of ['start', 'praca', 'regime']) assert.equal(await page.locator(`#credit-shared-${id}`).isVisible(), false, id + ' fica na gaveta')
    await page.locator('.lm-details > summary').click()
    for (const id of ['start', 'praca', 'regime']) assert.equal(await page.locator(`#credit-shared-${id}`).isVisible(), true, id)
    // Praça com busca (26/12/2026): digitar filtra, a lista abre inteira por cima do quadro e a escolha vale.
    const praca = page.locator('#credit-shared-praca')
    await praca.fill('soro')
    const opcoes = page.locator('#credit-shared-praca-opcoes [role=option]')
    assert.deepEqual(await opcoes.allInnerTexts(), ['Sorocaba (SP)'], 'digitar filtra a praça')
    await praca.fill('')
    assert.ok(await opcoes.count() > 5, 'campo vazio mostra todas as praças')
    assert.equal(await page.locator('#credit-shared-praca-opcoes').evaluate(lista => {
      lista.scrollIntoView({ block: 'center' })
      const { left, bottom, width } = lista.getBoundingClientRect()
      return lista.contains(document.elementFromPoint(left + width / 2, bottom - 6))
    }), true, 'o fim da lista não fica cortado pela moldura')
    await page.screenshot({ path: path.join(out, 'praca-busca.png') })
    await praca.fill('soro')
    await praca.press('Enter')
    assert.equal(await praca.inputValue(), 'Sorocaba (SP)')
    await praca.fill('nacional')
    await praca.press('Enter')
    await page.locator('.lm-details > summary').click()
    assert.equal(await page.locator('section.cx > :last-child').getAttribute('class'), 'rm', 'referência de mercado por último')
    const scenarios = page.locator('details.credit-scenarios')
    assert.equal(await scenarios.evaluate(el => el.open), false, 'sem pós-CDI no início, cenários fechados')
    const openScenarios = async () => { if (!await scenarios.evaluate(el => el.open)) await scenarios.locator('> summary').click() }
    // Envelope (23/11/2026): um só, no resultado, que baixa um e-mail do Outlook (.eml); antes do resultado, não aparece.
    const singleEnvelope = () => page.getByRole('button', { name: 'Baixar e-mail do Outlook com a cotação', exact: true })
    const summaryEnvelope = n => page.getByRole('button', { name: `Baixar e-mail do Outlook com as ${n} operações da comparação`, exact: true })
    const emailBaixado = async button => {
      const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
      const eml = require('fs').readFileSync(await download.path(), 'utf8')
      const html = eml.split(/--painel-[a-z0-9]+/).find(part => part.includes('text/html')).split('\r\n\r\n')[1]
      return { nome: download.suggestedFilename(), eml, html: Buffer.from(html.replace(/\r\n/g, ''), 'base64').toString('utf8') }
    }
    assert.equal(await page.locator('.credit-email').isDisabled(), true, 'sem conferência, sem e-mail')
    assert.equal(await page.locator('.credit-card-error').count(), 0, 'campo vazio não é erro')
    await page.locator('#credit-c2-bAgent').fill('3,10'); await page.locator('#credit-c1-rate').focus(); await page.reload(); await page.locator('#credit-title').waitFor()
    assert.equal(await page.locator('#credit-c2-bAgent').inputValue(), '3,10', 'recarregar guarda o que foi digitado')
    await setCount(1)
    assert.equal(await scenarios.evaluate(el => el.open), false, 'sem pós-CDI e sem opção marcada, cenários e comparações fecham')
    await compare()
    await page.getByRole('heading', { name: '3 Resultado e proposta ao cliente', exact: true }).waitFor()
    assert.equal(await page.getByRole('heading', { name: 'Comparação financeira das operações', exact: true }).count(), 0)
    assert.equal(await page.locator('.rt-timeline').count(), 0, 'sem linha do tempo (21/11/2026)')
    // O cartão mostra os mesmos números do quadro completo.
    const answer = (question, n = 0) => page.locator('.credit-card-res').nth(n).locator('dl > div').filter({ has: page.getByText(question, { exact: true }) }).locator('dd').evaluate(el => el.firstChild.textContent)
    assert.equal(await answer('Entra no caixa'), await row('Valor líquido recebido').locator('td').textContent())
    assert.equal(await answer('Parcela'), await row('Parcela estimada (1ª)').locator('td').textContent())
    assert.equal(await answer('Paga no total'), await row('Total desembolsado').locator('td').textContent())
    assert.equal(await row('Valor contratado').locator('td').count(), 1)
    const shares = await Promise.all(['Juros totais', 'IOF', 'Tarifas e encargos totais (sem IOF)'].map(label => row(label).locator('td small').innerText()))
    for (const share of shares) assert.match(share, /^\d+(,\d+)?% do custo$/)
    assert.ok(Math.abs(shares.reduce((total, share) => total + parseFloat(share.replace(',', '.')), 0) - 100) <= 0.02)
    const memory = page.locator('.credit-results summary').filter({ hasText: 'Fluxos completos e memória do cálculo' })
    await memory.click()
    const method = 'CET estimado desconta cada pagamento em dias corridos/365'
    assert.equal(await page.getByText(method, { exact: false }).count(), 0)
    await page.getByRole('button', { name: 'Ajuda: Memória do cálculo', exact: true }).click()
    await page.getByRole('dialog', { name: 'Memória do cálculo', exact: true }).getByText(method, { exact: false }).waitFor()
    await page.keyboard.press('Escape')
    await memory.click()
    assert.equal(await row('Diferença de custo para a linha 1').count(), 0)
    await conferir()
    const unico = await emailBaixado(singleEnvelope())
    assert.match(unico.nome, /^Cotacao de credito - .*\.eml$/)
    assert.match(unico.eml, /^MIME-Version: 1\.0\r\nX-Unsent: 1\r\n/)
    assert.match(unico.html, /Giro prefixado[\s\S]*Cronograma · Giro prefixado/)
    await page.locator('details.credit-scenarios > summary').click()
    const invest = page.getByRole('checkbox', { name: 'Comparar com aplicação financeira', exact: true })
    await invest.check()
    await page.getByText('CDI projetado pela curva DI x pré da B3 de', { exact: false }).waitFor()
    const curveMethod = /nos cenários de alta ou queda/i
    assert.equal(await page.getByText(curveMethod).count(), 0)
    await page.getByRole('button', { name: 'Ajuda: Comparar com aplicação financeira', exact: true }).click()
    await page.getByRole('dialog', { name: 'Comparar com aplicação financeira', exact: true }).getByText(curveMethod).waitFor()
    await page.keyboard.press('Escape')
    await compare()
    const application = page.locator('.credit-invest-block')
    await application.getByRole('rowheader', { name: 'Rendimento líquido', exact: true }).waitFor()
    const fgc = 'CDB tem garantia do FGC'
    assert.equal(await page.getByText(fgc, { exact: false }).count(), 0)
    await application.getByRole('button', { name: 'Ajuda: Tributação e garantia da aplicação', exact: true }).click()
    await page.getByRole('dialog', { name: 'Tributação e garantia da aplicação', exact: true }).getByText(fgc, { exact: false }).waitFor()
    await page.keyboard.press('Escape')
    await invest.uncheck()
    await compare()
    const singleQuote = await page.locator('.credit-card-res').first().innerText()
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `single quote overflow/${width}`)
      const matrix = page.getByRole('region', { name: 'Indicadores da operação', exact: true })
      assert.equal(await matrix.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, `single quote internal overflow/${width}`)
      const regionBounds = await matrix.boundingBox()
      const valueBounds = await row('Valor contratado').locator('td').boundingBox()
      assert.ok(valueBounds.x >= regionBounds.x && valueBounds.x + valueBounds.width <= regionBounds.x + regionBounds.width + 1, `single quote value visible/${width}`)
      await page.screenshot({ path: path.join(out, `single-quote-${width}.png`), fullPage: true })
    }
    await setCount(5)
    await compare()
    assert.equal(await row('Valor contratado').locator('td').count(), 5)
    assert.doesNotMatch(await page.locator('.credit-bw-body').first().innerText(), /menor custo|menor CET|vencedor/i)
    for (const [question, label] of [['Entra no caixa', 'Valor líquido recebido'], ['Paga no total', 'Total desembolsado']]) for (let n = 0; n < 5; n++) assert.equal(await answer(question, n), await row(label).locator('td').nth(n).textContent(), `${question} ${n + 1}`)
    await setCount(1)
    await compare()
    assert.equal(await page.locator('.credit-card-res').first().innerText(), singleQuote, 'cotação preservada após 1 → 5 → 1')
    await setCount(4)
    // Modalidade de cada coluna: troca para BNDES e confere os campos próprios.
    await page.locator('#credit-c2-modality').selectOption('bndes')
    await page.locator('#credit-c2-bCost').waitFor()
    await page.locator('#credit-c3-modality').selectOption('finimp')
    await page.locator('#credit-c3-fRate').waitFor()
    await page.locator('#credit-c4-modality').selectOption('conta-garantida')
    await page.locator('#credit-c4-cRate').waitFor()
    await compare()
    assert.equal(await row('Valor contratado').locator('td').count(), 4)
    assert.match(await page.locator('.credit-results thead').first().innerText(), /BNDES[\s\S]*FINIMP[\s\S]*Conta Garantida/)
    // A coluna BNDES serve a duas linhas (26/12/2026): Finame Materiais sem IOF e BNDES Giro com IOF.
    const cartaoBndes = page.locator('.credit-card').nth(1)
    const linhaBndes = page.locator('#credit-c2-bUso')
    assert.equal(await linhaBndes.inputValue(), 'finame')
    assert.doesNotMatch(await cartaoBndes.locator('.credit-card-res').innerText(), /IOF R\$/)
    for (const uso of ['finame', 'giro']) {
      await linhaBndes.selectOption(uso)
      for (const width of [360, 390, 820, 1366, 1440]) {
        await page.setViewportSize({ width, height: 1000 })
        // O texto da opção cabe inteiro (com folga para a seta) e campos na mesma fileira começam na mesma altura (26/12/2026).
        const folga = await linhaBndes.evaluate(el => {
          const css = getComputedStyle(el), ctx = document.createElement('canvas').getContext('2d')
          ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
          return el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - 16 - ctx.measureText(el.selectedOptions[0].text).width
        })
        assert.ok(folga >= 0, `Linha do BNDES cortada: ${uso}/${width} (${folga})`)
        const [custo, spread] = await Promise.all(['bCost', 'bAgent'].map(campo => page.locator('#credit-c2-' + campo).evaluate(el => ({ campo: el.closest('.credit-campo').getBoundingClientRect().top, caixa: el.getBoundingClientRect().top }))))
        if (Math.abs(custo.campo - spread.campo) < 1) assert.ok(Math.abs(custo.caixa - spread.caixa) < 1, `Spread do agente desalinhado: ${uso}/${width}`)
        assert.equal(await cartaoBndes.evaluate(el => el.scrollWidth > el.clientWidth + 1), false, `cartão BNDES/${uso}/${width}`)
        await cartaoBndes.screenshot({ path: path.join(out, `bndes-${uso}-${width}.png`) })
      }
    }
    assert.match(await cartaoBndes.locator('.credit-card-res').innerText(), /IOF R\$/)
    await linhaBndes.selectOption('finame')
    // Taxa apagada: a linha sai do resultado e volta quando preenchida.
    await page.locator('#credit-c1-rate').fill('')
    assert.equal(await row('Valor contratado').locator('td').count(), 3, 'linha incompleta sai do resultado')
    await page.getByText('Falta preencher: taxa de juros.', { exact: true }).waitFor()
    await page.locator('#credit-c1-rate').fill('1,46')
    await setCount(3)
    await compare()
    const link = summaryEnvelope(3)
    assert.equal(await link.isDisabled(), true, 'e-mail só depois de conferir')
    await conferir()
    assert.equal(await page.locator('.credit-email').count(), 1, 'um envelope só, no resultado')
    const comparacao = await emailBaixado(link)
    assert.match(comparacao.nome, /^Comparacao de credito - .*\.eml$/)
    assert.doesNotMatch(comparacao.eml, /^To:/m, 'sem destinatário: quem envia escolhe')
    assert.match(comparacao.html, /1\. Giro prefixado[\s\S]*2\. BNDES[\s\S]*3\. FINIMP/)
    assert.doesNotMatch(comparacao.html, /menor custo|menor CET|vencedor/i, 'e-mail sem destaque de operação')
    assert.equal((comparacao.html.match(/Cronograma · /g) || []).length, 3, 'cronograma de cada operação')
    // Fluxo de pagamentos depois do resultado, com o seletor da operação.
    assert.deepEqual(await page.locator('.credit-fluxo-seletor option').allTextContents(), ['1. Giro prefixado', '2. BNDES', '3. FINIMP'])
    await page.locator('.credit-fluxo-seletor select').selectOption('2')
    assert.equal(await page.locator('.credit-fluxo section.fp path.fp-juros').count(), 1, 'FINIMP: pagamento único')
    await page.locator('.credit-fluxo-seletor select').selectOption('0')
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme })
      await page.locator(`html[data-theme="${theme}"]`).waitFor({ state: 'attached' })
      assert.equal(Math.round((await link.boundingBox()).width), 32)
      const grid = page.locator('.credit-cards')
      await grid.evaluate(element => element.scrollIntoView({ block: 'center' }))
      await grid.screenshot({ path: path.join(out, `three-quotes-${theme}.png`) })
      await page.locator('.credit-result-head').screenshot({ path: path.join(out, `combined-envelope-${theme}.png`) })
    }
    await setCount(4)
    // Mesmo valor líquido.
    await openScenarios()
    await page.getByLabel('Comparar pelo mesmo valor líquido', { exact: true }).check()
    await compare()
    const nets = await row('Valor líquido recebido').locator('td').allTextContents()
    assert.equal(new Set(nets).size, 1); assert.match(nets[0], /500.000,00/)
    await page.getByLabel('Comparar pelo mesmo valor líquido', { exact: true }).uncheck()
    // Cenários do CDI aparecem só com coluna pós-CDI.
    assert.equal(await page.getByRole('heading', { name: 'Cenários do CDI' }).count(), 0)
    await page.locator('#credit-c1-modality').selectOption('giro-cdi')
    await page.getByRole('heading', { name: 'Cenários do CDI' }).waitFor()
    await page.getByLabel('Informar referência manual', { exact: true }).check()
    await page.getByLabel('CDI base (% a.a.)', { exact: true }).fill('12')
    await page.getByRole('button', { name: 'Base', exact: true }).click()
    // O 4131 entra na varredura de larguras e temas (390/820/1440, claro e escuro) como 3ª coluna.
    await setCount(3)
    await page.locator('#credit-c3-modality').selectOption('4131')
    await page.locator('#credit-c3-xDi').waitFor({ state: 'attached' })
    await compare()
    assert.match(await row('CET estimado · parte fixa (regra do BC) · a.a.').locator('td').nth(2).innerText(), /custo efetivo com NDF.*estimado/)
    // Res. CMN 4.881, art. 5º: pós-CDI mostra o CET da parte fixa e, à parte, o custo com CDI projetado (que não é CET).
    const cetFixed = await row('CET estimado · parte fixa (regra do BC) · a.a.').locator('td').allTextContents()
    const projected = await row('Custo com CDI projetado · a.a. (não é CET)').locator('td').allTextContents()
    const rate = text => Number(text.match(/[\d.,]+(?=%)/)[0].replace(/\./g, '').replace(',', '.'))
    assert.ok(rate(cetFixed[0]) < rate(projected[0]), 'pós-CDI: CET da parte fixa abaixo do custo com CDI')
    assert.equal(rate(cetFixed[1]), rate(projected[1]), 'prefixado: os dois números coincidem')
    const chartDrawer = page.locator('details.credit-more > summary').filter({ hasText: 'Parcelas por data' })
    await chartDrawer.click()
    const chartMethod = 'Linhas ligam vencimentos'
    assert.equal(await page.getByText(chartMethod, { exact: false }).count(), 0)
    await page.getByRole('button', { name: 'Ajuda: Gráfico dos fluxos', exact: true }).click()
    await page.getByRole('dialog', { name: 'Gráfico dos fluxos', exact: true }).getByText(chartMethod, { exact: false }).waitFor()
    await page.keyboard.press('Escape')
    await chartDrawer.click()
    const notesDrawer = page.locator('details.credit-notes > summary')
    await notesDrawer.click()
    const noteMethod = 'mesmo contrato com CDI zero, só o spread, na mesma base'
    assert.equal(await page.getByText(noteMethod, { exact: false }).count(), 0)
    await page.locator('details.credit-notes').getByRole('button', { name: /^Ajuda: Premissas/ }).first().click()
    await page.getByRole('dialog', { name: /^Premissas ·/ }).getByText(noteMethod, { exact: false }).waitFor()
    await page.keyboard.press('Escape')
    await notesDrawer.click()
    await page.locator('#credit-proposta-objetivo').fill('Ampliar a produção')
    await conferir()
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of [390, 820, 1440]) {
        await page.setViewportSize({ width, height: 1000 })
        await page.evaluate(() => document.fonts.ready)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow ${theme}/${width}`)
        await page.screenshot({ path: path.join(out, `${theme}-${width}.png`), fullPage: true })
      }
    }
    const trigger = page.getByRole('button', { name: 'Apresentar proposta', exact: true })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: 'Proposta em tela cheia' })
    await dialog.waitFor()
    const folha = await dialog.innerText()
    for (const t of ['Ampliar a produção', 'O que muda no caixa', 'Para que serve cada linha', 'Simulação para estudo']) assert.ok(folha.includes(t), t)
    assert.doesNotMatch(folha, /melhor|recomend|escolhid|\(s\)|na calculadora/i)
    assert.equal(await dialog.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)', 'proposta clara mesmo no tema escuro')
    await page.screenshot({ path: path.join(out, 'presentation.png') })
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      await dialog.evaluate(el => { el.scrollTop = 0 })
      const bounds = await dialog.boundingBox()
      assert.equal(Math.round(bounds.x), 0)
      assert.equal(Math.round(bounds.y), 0)
      assert.equal(Math.round(bounds.width), width)
      assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true)
      await page.screenshot({ path: path.join(out, `presentation-${width}-top.png`) })
      await dialog.evaluate(el => { el.scrollTop = el.scrollHeight })
      await page.screenshot({ path: path.join(out, `presentation-${width}-bottom.png`) })
    }
    await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' })
    assert.equal(await trigger.evaluate(el => el === document.activeElement), true)
    await trigger.click(); await dialog.getByRole('button', { name: 'Fechar' }).click()
    await trigger.click(); await page.evaluate(() => { location.hash = '#calculadora' })
    await dialog.waitFor({ state: 'hidden' })
    await page.goBack(); await page.locator('#credit-title').waitFor()
    await page.goForward(); await page.locator('#calc-title').waitFor()
    assert.deepEqual(errors, [])
    fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify({ passed: true, checks: ['roteiro: demanda, encargos, linha do tempo e resultado', 'cartões: 3 no início, 1 a 5 com + Modalidade e ×', 'taxas em branco e trava do e-mail', 'recarregar guarda o que foi digitado', 'cotação individual e retorno 1 → 5 → 1', 'cotação individual 390/820/1440', 'modalidade por coluna', 'invalid outputs hidden', 'rascunhos individuais e consolidado', 'net equivalence', 'CDI scenarios', '390/820/1440 light/dark', 'presentation Escape/close/focus/history'], errors }, null, 2))
    console.log('Credit comparator browser checks passed')
  } catch (error) {
    if (page) { await page.screenshot({ path: path.join(out, 'failure.png'), fullPage: true }).catch(() => {}); fs.writeFileSync(path.join(out, 'failure.txt'), String(error)) }
    throw error
  } finally { await browser.close() }
})().catch(e => { console.error(e); process.exit(1) })
