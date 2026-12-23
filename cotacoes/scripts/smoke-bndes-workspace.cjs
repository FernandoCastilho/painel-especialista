// Smoke do workspace BNDES — grade de cenários (11/12/2026), porte da PR #800.
// Reescrita de smoke-bndes-workspace.cjs: o original usava #fm-compare / .fm-comparison /
// .fm-contrato / #fm-custo / #fm-rate-*, que não existem mais na grade.
// Verificado localmente em 12/12/2026 (build + suíte; parecer do Auditor APROVADO 91,2);
// smokes de navegador não rodam no VM (sem Chrome) — a CI da PR é o portão.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.BNDES_WORKSPACE_QA_OUTPUT || 'workspace-qa/bndes-workspace'

// A rolagem local é intencional no celular. Prova o valor inteiro da última
// coluna da grade, em vez de aceitar somente a captura do início da tabela.
async function proveLastColumn(region, file) {
  await region.evaluate(element => { element.scrollLeft = element.scrollWidth })
  const geometry = await region.evaluate(element => {
    const box = element.getBoundingClientRect()
    return { scrollLeft: element.scrollLeft, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, left: box.left + element.clientLeft, right: box.left + element.clientLeft + element.clientWidth, cells: [...element.querySelectorAll('tbody tr td:last-child')].map(cell => { const range = document.createRange(); range.selectNodeContents(cell); const text = range.getBoundingClientRect(); return { value: cell.textContent.trim(), left: text.left, right: text.right } }) }
  })
  assert.ok(geometry.cells.length > 0, 'última coluna contém resultados')
  if (geometry.scrollWidth > geometry.clientWidth + 1) assert.ok(geometry.scrollLeft > 0, 'região rolou até a última coluna')
  for (const cell of geometry.cells) assert.ok(cell.left >= geometry.left - 1 && cell.right <= geometry.right + 1, `último valor completo: ${JSON.stringify({ ...geometry, cells: [cell] })}`)
  await region.screenshot({ path: file })
  await region.evaluate(element => { element.scrollLeft = 0 })
}

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  require('./smoke-theme-seed.cjs')(browser)
  const report = [], failures = []
  try {
    for (const width of [320, 390, 768, 1440]) for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
      const errors = []; page.on('pageerror', error => errors.push(error.message))
      try {
        await page.route('**/bndes.json*', route => route.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: { TFB_60_90: { points: [['2026-11-06', 13]] }, TFB_60_30: { points: [['2026-11-06', 13.2]] }, TFB_120_90: { points: [['2026-11-06', 13.6]] } }, tlp: { points: [['2026-11-01', 7]] }, errors: [], stale: {} } }))
        await page.route('**/moedas.json*', route => route.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: { C03: { points: [['2026-11-06', 12]] }, C01: { points: [['2026-11-06', 12.5]] }, C02: { points: [['2026-11-06', 12.9]] }, C04: { points: [['2026-11-06', 12.4]] }, C26: { points: [['2026-11-06', 11.8]] } }, errors: [], stale: {} } }))
        await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
        await page.route('**/recado.json*', route => route.fulfill({ json: { ativo: false } }))
        await page.goto(base + '/#calculadora')
        await page.locator('dialog.aviso-inicial:not(.recado)').getByRole('button', { name: 'Entendi' }).click()
        await page.getByRole('button', { name: 'BNDES: abrir calculadora', exact: true }).waitFor()
        assert.equal(await page.getByRole('button', { name: /^BNDES.*abrir calculadora$/ }).count(), 1, 'entrada única BNDES')
        await page.getByRole('button', { name: 'BNDES: abrir calculadora', exact: true }).click()
        await page.locator('.fm-cen-grade').waitFor()
        // Regressão visual aprovada em 13/11: resumo de câmbio fora da calculadora.
        assert.equal(await page.locator('.alerta-variacao').count(), 0)
        // Roteiro com a grade (11/12/2026): 1 Demanda do cliente, 2 Encargos, 3 Cenários, 4 Resultado.
        assert.deepEqual((await page.locator('.cx-finame :is(.fm-group > h3, .rt-timeline > h3, .fm-result-workspace > .expandable-heading h3)').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim()),
          ['1 Demanda do cliente', '2 Encargos', '3 Cenários Recalcula ao alterar', '4 Resultado · custo final para o cliente'])
        assert.equal(await page.locator('.fm-timeline, .rt-timeline').count(), 0, 'sem linha do tempo')
        const flow = page.locator('.cx-finame > details.bndes-flow-callout')
        await page.locator('.cx-finame > details.fm-premises-callout:last-child').waitFor({ state: 'attached' })
        await flow.locator('summary', { hasText: 'Fluxo de pagamentos da cotação' }).waitFor()
        assert.equal(await flow.evaluate(el => el.open), false)
        const history = page.locator('.cx-finame > details.fm-indexers-callout')
        assert.equal(await history.evaluate(el => el.open), false)
        // Data da liberação e praça ficam na Demanda (passo 1), sem gaveta: com erro na data o resultado some.
        const releaseDate = await page.locator('#fm-data-lib').inputValue()
        await page.locator('#fm-data-lib').evaluate(input => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })) })
        await page.locator('#fm-data-lib-err').getByText('Informe a data da liberação').waitFor()
        assert.equal(await page.locator('.be-grid').count(), 0, 'sem resultado com a data em erro')
        await page.locator('#fm-data-lib').fill(releaseDate)
        await page.locator('.be-grid').waitFor()
        const singleLayout = await page.locator('.fm-quote-layout').evaluate(layout => {
          const rect = sel => layout.querySelector(sel).getBoundingClientRect()
          const form = rect('.fm-input-panel'), operation = rect('.fm-operation'), costs = rect('.fm-costs'), result = rect('.fm-results')
          return { formLeft:form.left, formWidth:form.width, formBottom:form.bottom, operationLeft:operation.left, operationRight:operation.right, operationTop:operation.top, operationBottom:operation.bottom, costsLeft:costs.left, costsTop:costs.top, resultLeft:result.left, resultTop:result.top, resultWidth:result.width }
        })
        assert.ok(singleLayout.resultTop >= singleLayout.formBottom - 1 && Math.abs(singleLayout.resultWidth - singleLayout.formWidth) <= 1 && Math.abs(singleLayout.resultLeft - singleLayout.formLeft) <= 1, 'cotação inicial ocupa a largura abaixo das entradas')
        // Perfil do Capital de Giro (14/12/2026): Demanda e Encargos empilhados em largura total em todas as larguras.
        assert.ok(singleLayout.costsTop >= singleLayout.operationBottom && Math.abs(singleLayout.costsLeft - singleLayout.operationLeft) <= 1, 'Operação e Custos empilhados')
        assert.equal(await page.locator('.bw-heading .bndes-official-logo').count(), 1, 'logo permanece no cabeçalho principal')
        assert.doesNotMatch(await page.locator('#bw-title').innerText(), /Finame Materiais/i, 'não repete a linha padrão no título')
        assert.equal(await page.locator('#bw-profile').inputValue(), 'finame-materiais', 'linha padrão permanece disponível')
        assert.equal(await page.locator('.fm-result-workspace .bndes-official-logo').count(), 0, 'sem logo duplicado na cotação')
        for (const name of ['Apresentar simulação', 'Imprimir PDF']) assert.equal(await page.getByRole('button', { name, exact: true }).count(), 0)
        const enlarge = page.getByRole('button', { name: 'Modo apresentação', exact: true })
        assert.equal(await enlarge.count(), 1, 'um único controle abre esta cotação')
        const enlargeBox = await enlarge.evaluate(el => ({ targetWidth: el.getBoundingClientRect().width, targetHeight:el.getBoundingClientRect().height, icon:el.querySelector('svg')?.getBoundingClientRect().width || 0 }))
        assert.ok(enlargeBox.targetWidth >= 44 && enlargeBox.targetHeight >= 44 && enlargeBox.icon <= 16, JSON.stringify(enlargeBox))
        await enlarge.click()
        await page.getByRole('dialog', { name:'4 Resultado · custo final para o cliente', exact:true }).waitFor()
        await page.keyboard.press('Escape')
        await page.getByRole('dialog', { name:'4 Resultado · custo final para o cliente', exact:true }).waitFor({ state:'hidden' })
        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Modo apresentação')
        const parcels = page.locator('#fm-parcelas')
        assert.equal(await parcels.evaluate(el => el.open), false, 'parcelas da operação recolhidas')
        assert.equal(await parcels.locator('table').isVisible(), false)
        await parcels.locator('summary').click()
        await parcels.locator('table').waitFor()
        await parcels.locator('summary').click()
        assert.equal(await parcels.evaluate(el => el.open), false)
        // O nome completo do porte/região deve caber sem depender de abrir o seletor.
        const businessSize = page.locator('#fm-porte')
        const originalBusinessSize = await businessSize.inputValue()
        for (const value of await businessSize.locator('option').evaluateAll(options => options.map(option => option.value))) {
          await businessSize.selectOption(value)
          await businessSize.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))
          await page.mouse.move(0, 0); await page.waitForTimeout(300) // o ponteiro parado sobre uma ajuda abre a prévia dela (fecha em 160 ms); a conferência é da navegação fixa
          const sizeGeometry = await businessSize.evaluate(element => {
            const style = getComputedStyle(element)
            const context = document.createElement('canvas').getContext('2d')
            context.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ')
            const label = element.selectedOptions[0].textContent
            const box = element.getBoundingClientRect()
            const unobscured = [-1, 1].every(direction => document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2 + direction * 8) === element)
            return { label, unobscured, height: box.height, textWidth: context.measureText(label).width, available: element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 24 }
          })
          assert.ok(sizeGeometry.height >= (width > 1000 ? 36 : 44) - .1, 'porte/região preserva a altura combinada: 44px, ou 36px em computador')
          assert.ok(sizeGeometry.unobscured, 'porte/região visível sem sobreposição da navegação fixa')
          assert.ok(sizeGeometry.textWidth <= sizeGeometry.available, `porte/região completo, reservando espaço para a seta: ${JSON.stringify(sizeGeometry)}`)
          await page.locator('.fm-field-porte').screenshot({ path: path.join(out, `${width}-${theme}-porte-${value}.png`) })
        }
        await businessSize.selectOption(originalBusinessSize)
        if (width <= 390) {
          const amount = page.locator('#fm-valor')
          for (const value of ['500.000,00', '1.234.567,89']) {
            await amount.fill(value)
            await amount.blur()
            const geometry = await amount.evaluate(element => {
              const style = getComputedStyle(element)
              const context = document.createElement('canvas').getContext('2d')
              context.font = style.font
              return { value: element.value, focused: document.activeElement === element, textWidth: context.measureText(element.value).width, available: element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) }
            })
            assert.equal(geometry.value, value)
            assert.equal(geometry.focused, false)
            assert.ok(geometry.textWidth <= geometry.available, `valor completo e centavos visíveis: ${JSON.stringify(geometry)}`)
            await page.screenshot({ path: path.join(out, `${width}-${theme}-amount-${value.includes('89') ? 'cents' : 'default'}.png`), fullPage: true })
          }
          await amount.fill('500.000,00')
          await amount.blur()
        }
        await page.screenshot({ path: path.join(out, `${width}-${theme}-initial.png`), fullPage: true })
        // Decisão de 13/11/2026: a tela acompanha o tema (campo branco no claro, fundo escuro das calculadoras no escuro).
        // A grade tirou o seletor #fm-custo da definição; o campo de valor segue a mesma paleta.
        // O R$ fica dentro do campo (perfil do giro): a cor é a da moldura do campo, não a do input interno, que é transparente.
        assert.equal(await page.locator('#fm-valor').evaluate(element => getComputedStyle(element.closest('.money-wrap') ?? element).backgroundColor), theme === 'dark' ? 'rgb(13, 11, 9)' : 'rgb(255, 255, 255)', 'campos acompanham a paleta de Capital de Giro')
        assert.equal(await page.locator('#fm-finame-eligible, #fm-sis, #fm-comp, #fm-lib, #fm-fgi-inc').count(), 0)
        // Os números principais abrem o resultado, sem precisar abrir a composição.
        // Padrão de 18/11/2026: resposta principal (CET e custo total) no topo; depois taxas e valores em reais, agrupados.
        assert.equal(await page.locator('.be-grid .be-answer').isVisible(), true)
        const highlights = page.locator('.be-financial .be-facts > div')
        assert.equal(await page.locator('.be-reference').isVisible(), true)
        assert.match(await page.locator('.be-reference').innerText(), /TFC.*C03/s)
        const shares = await page.locator('.be-financial .be-facts dd small').allInnerTexts()
        assert.equal(shares.length, 3)
        for (const share of shares) assert.match(share, /^\d+,\d{2}% do custo$/)
        assert.ok(Math.abs(shares.reduce((total, share) => total + parseFloat(share.replace(',', '.')), 0) - 100) <= 0.02)
        assert.equal(await page.getByRole('button', { name: 'Ampliar: Composição do resultado', exact:true }).count(), 0)
        for (const item of await highlights.all()) assert.equal(await item.isVisible(), true)
        assert.equal(await page.locator('.fm-details:not(.fm-comparison-details)').evaluate(element => element.open), false)
        assert.equal(await page.locator('.fm-hero').count(), 0)
        for (const box of await page.locator('.be-grid .fi-help > button').evaluateAll(buttons => buttons.map(button => { const rect = button.getBoundingClientRect(); return { width: rect.width, height: rect.height } }))) assert.ok(box.width >= 44 && box.height >= 44, 'ajuda da tabela com alvo de 44px')
        const topValues = await page.locator('.be-installments dd').allInnerTexts()
        await page.locator('.fm-details:not(.fm-comparison-details) > summary').click()
        const detailValues = await page.locator('.fm-details:not(.fm-comparison-details) .fm-kpi').allInnerTexts()
        for (const value of topValues) assert.ok(detailValues.some(detail => detail.includes(value.split('\n')[0])), 'mesmo valor na composição: ' + value)
        await page.locator('.fm-details:not(.fm-comparison-details) > summary').click()
        assert.equal(await page.locator('.fm-summary').count(), 0, 'resumo duplicado removido')
        assert.equal(await page.locator('.fm-comparison').count(), 0)
        // Grade de cenários: sem selo "Menor CET" nem coluna verde (14/12/2026, como no Capital de Giro);
        // total e CET visíveis sem destaque que induza pelo prazo maior.
        // Dados simulados: TFC 12% (C03) contra TFB 13%; com taxa manual de 10,5% os totais mudam.
        const grade = page.locator('.fm-cen-grade')
        const tituloCenario = n => grade.getByRole('button', { name: `Cenário ${n}: mostrar fluxo e e-mail`, exact: true })
        // nth(0) é o canto Atributo; o cenário n fica em nth(n).
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 1, 'começa com 1 cenário')
        assert.equal(await grade.locator('.fm-cen-selo').count(), 0, 'sem selo de menor CET na grade')
        assert.equal(await grade.locator('.is-melhor').count(), 0, 'sem coluna verde de menor CET')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '12')
        assert.match(await grade.locator('.fm-chip').first().innerText(), /Painel · 06\/11\/2026/)
        await page.getByRole('button', { name: 'Adicionar cenário', exact: true }).click()
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 2, 'o "+" inclui um cenário novo copiando o último')
        await grade.locator('select[aria-label="Custo financeiro do cenário 2"]').selectOption('tfb')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 2 em % a.a."]').inputValue(), '13')
        if (width <= 390) await proveLastColumn(page.locator('.fm-cen-scroll'), path.join(out, `${width}-${theme}-grade-last-column.png`))
        const gradeAntes = await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total', exact: true }) }).innerText()
        await grade.locator('input[aria-label="Taxa de referência do cenário 2 em % a.a."]').fill('10,5')
        assert.notEqual(await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total', exact: true }) }).innerText(), gradeAntes, 'taxa manual altera os totais da grade')
        assert.match(await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Taxa final a.a.', exact: true }) }).innerText(), /15,24%/)
        await grade.locator('.fm-chip-manual .fm-rate-reset').click()
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 2 em % a.a."]').inputValue(), '13', 'voltar à cotação do painel restaura a taxa')
        // Clicar num cenário o carrega na visão única (fluxo, detalhes e e-mail passam a usar este cenário).
        await tituloCenario(2).click()
        assert.equal(await grade.locator('.fm-cen-titulo[aria-pressed="true"]').count(), 1, 'um cenário em Detalhes')
        assert.equal(await grade.locator('.is-escolhido').count(), 0, 'nenhuma coluna marcada como melhor')
        assert.match(await grade.locator('.fm-cen-titulo[aria-pressed="true"]').innerText(), /Detalhes/)
        assert.match(await page.locator('.be-reference').innerText(), /TFB.*TFB_60_90/s)
        await tituloCenario(1).click()
        assert.match(await page.locator('.be-reference').innerText(), /TFC.*C03/s)
        // Sem barra de rolagem vertical nos indicadores, e a composição não se repete em outro quadro.
        assert.equal(await page.locator('.fm-results').evaluate(root => [...root.querySelectorAll('*')].filter(el => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1).length), 0, 'sem rolagem vertical interna no resultado')
        assert.equal(await page.getByRole('heading', { name: 'Composição do resultado', exact: true }).count(), 0)
        assert.equal(await parcels.evaluate(el => el.open), false, 'parcelas recolhidas')
        // Grade de cenários: sem botão "Ver todas"; a lista completa abre pelo sumário das parcelas.
        await parcels.locator('summary').click()
        await parcels.locator('table').waitFor()
        assert.ok(await parcels.locator('tbody tr').count() > 3, 'lista completa de parcelas')
        assert.equal(await parcels.locator('summary').evaluate(el => el === document.activeElement), true, 'foco vai para as parcelas')
        await parcels.locator('summary').click()
        assert.equal(await parcels.evaluate(el => el.open), false, 'parcelas podem ser recolhidas')
        const compareExpand = page.getByRole('button', { name: 'Modo apresentação', exact: true })
        await compareExpand.click()
        const compareDialog = page.getByRole('dialog', { name: '4 Resultado · custo final para o cliente', exact: true })
        await compareDialog.waitFor()
        assert.equal(await parcels.evaluate(el => el.open), false, 'ampliar não abre as parcelas no fundo')
        await page.keyboard.press('Escape')
        await compareDialog.waitFor({ state: 'hidden' })
        assert.equal(await parcels.evaluate(el => el.open), false, 'ampliar e fechar não abre as parcelas no fundo')
        await compareExpand.click()
        await compareDialog.waitFor()
        await page.keyboard.press('Escape')
        await compareDialog.waitFor({ state: 'hidden' })
        assert.equal(await compareExpand.evaluate(el => el === document.activeElement), true, 'Esc ainda devolve o foco ao ampliador')
        assert.equal(await parcels.evaluate(el => el.open), false, 'Esc não abre parcelas')
        assert.match(await page.locator('.fm-input-panel').innerText(), /06\/11\/2026/)
        await page.locator('#fm-valor').fill('600.000,00')
        const gradeTotalAntes = await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total', exact: true }) }).innerText()
        await page.getByRole('button', { name: 'Taxas e históricos', exact: true }).click()
        await page.locator('.bw-quotes .bn-table.bn-main').waitFor()
        for (const family of ['TFC', 'TFB', 'TLP', 'Moedas']) await page.locator('.bw-quotes .bn-fam').getByRole('button', { name: family, exact: true }).click()
        await page.getByRole('button', { name: 'Simular financiamento', exact: true }).click()
        assert.equal(await page.locator('#fm-valor').inputValue(), '600.000,00')
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 2, 'grade preservada ao consultar taxas')
        assert.equal(await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total', exact: true }) }).innerText(), gradeTotalAntes, 'resultado preservado ao consultar taxas')
        const geometry = await page.locator('.fm-workspace').evaluate(element => { const left = element.children[0].getBoundingClientRect(), right = element.children[1].getBoundingClientRect(); return { formLeft: left.x, formBottom: left.bottom, formWidth: left.width, resultLeft: right.x, resultTop: right.top, resultWidth: right.width, width: document.documentElement.scrollWidth, viewport: innerWidth } })
        assert.ok(geometry.width <= geometry.viewport + 1, JSON.stringify(geometry))
        assert.ok(geometry.resultTop >= geometry.formBottom - 1 && Math.abs(geometry.resultLeft - geometry.formLeft) <= 1 && Math.abs(geometry.resultWidth - geometry.formWidth) <= 1, 'resultado em largura total abaixo das entradas')
        if (width === 1440) {
          const positions = await page.locator('.fm-group').evaluateAll(groups => groups.map(group => ({ x: group.getBoundingClientRect().x, y: group.getBoundingClientRect().y })))
          // Disposição de 11/11/2026 (Operação e Custos lado a lado) substituída em 14/12/2026 pela ordem de Fernando:
          // "a tela do BNDES Finame no mesmo perfil de tela e design do Capital de Giro". Demanda e Encargos empilhados
          // em largura total, como Definição e Encargos do giro; a grade continua abaixo, em largura total.
          assert.equal(positions.length, 3, 'Operação, Encargos e Cenários como blocos de entrada')
          assert.ok(Math.abs(positions[1].x - positions[0].x) < 1 && positions[1].y > positions[0].y, 'Operação e Encargos empilhados no desktop, como no giro')
          assert.ok(positions[2].y > positions[0].y, 'Cenários abaixo de Operação e Encargos no desktop')
          assert.ok(geometry.resultTop >= geometry.formBottom - 1, 'resultado abaixo do formulário, sem sobreposição no desktop')
          assert.ok(Math.abs(geometry.resultLeft - geometry.formLeft) < 1 && Math.abs(geometry.resultWidth - geometry.formWidth) < 1, 'resultado ocupa a mesma largura do formulário no desktop')
          assert.deepEqual(await page.locator('.fm-costs').evaluate(group => ['#fm-compare', '#fm-fgi', '#fm-per-l, .fm-field-per', '.fm-pills'].map(selector => !!group.querySelector(selector))), [false, true, false, true], 'sem comparação na definição; FGI e condições fixas dentro de Encargos (juros na carência ficam na Demanda)')
          assert.ok(await page.locator('.fm-results').evaluate(element => element.getBoundingClientRect().width) >= 400, 'resultado com pelo menos 400px no desktop')
        }
        await page.screenshot({ path: path.join(out, `${width}-${theme}-grade.png`), fullPage: true })
        // FGI Tradicional: o ECG à vista entra no total da grade e do resultado, sem mudar juros, parcelas nem principal.
        const gradeEcgRow = grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'ECG à vista', exact: true }) })
        const gradeTotalRow = grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total', exact: true }) })
        const noFgiTotal = await gradeTotalRow.innerText()
        const noFgiPayment = await page.locator('.be-installments dd').allInnerTexts()
        await page.locator('.fm-details:not(.fm-comparison-details) > summary').click()
        const principal = await page.locator('.fm-details:not(.fm-comparison-details) .fm-kpi').filter({ hasText: 'Valor financiado' }).locator('b').innerText()
        await page.locator('#fm-fgi').check()
        await page.locator('#fm-fgipct').selectOption('70') // percentual garantido agora é lista de 10% a 80%
        assert.equal(await gradeEcgRow.count(), 1, 'grade ganha a linha do ECG à vista com FGI')
        assert.notEqual(await gradeTotalRow.innerText(), noFgiTotal, 'ECG à vista entra no total')
        assert.deepEqual(await page.locator('.be-installments dd').allInnerTexts(), noFgiPayment, 'ECG à vista não altera parcelas')
        assert.equal(await page.locator('.fm-details:not(.fm-comparison-details) .fm-kpi').filter({ hasText: 'Valor financiado' }).locator('b').innerText(), principal, 'ECG à vista não aumenta principal')
        await page.locator('.fm-details:not(.fm-comparison-details) > summary').click()
        await page.screenshot({ path: path.join(out, `${width}-${theme}-fgi.png`), fullPage: true })
        await page.locator('#fm-valor').fill('')
        assert.equal(await page.locator('.be-grid').count(), 0, 'edição inválida remove resultado antigo')
        assert.match(await gradeTotalRow.innerText(), /—/, 'colunas sem cálculo mostram traço')
        await page.locator('#fm-valor').fill('600.000,00')
        await page.locator('.be-grid').waitFor()
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 2, 'grade preservada após corrigir o valor')
        await page.getByRole('button', { name: 'Tirar cenário 2', exact: true }).click()
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 1, 'tirar cenário devolve a grade a 1 coluna')
        // Finame Veículos · Ônibus e caminhões (26/11/2026): até 120 meses, sem TFBD, série da TFC geral por padrão e troca para C26.
        await page.locator('#bw-profile').selectOption('finame-veiculos')
        await page.locator('#calc-h', { hasText: 'Finame Veículos' }).waitFor()
        assert.equal(await grade.locator('select[aria-label="Custo financeiro do cenário 1"] option[value="tfbd"]').count(), 0, 'Veículos sem TFBD')
        await grade.locator('select[aria-label="Custo financeiro do cenário 1"]').selectOption('tfc')
        await grade.locator('input[aria-label="Prazo do cenário 1 em meses"]').fill('120')
        assert.equal(await page.locator('.fm-cen-erro').count(), 0, 'Veículos aceita 120 meses')
        assert.equal(await page.locator('#fm-serie-tfc-0').inputValue(), 'geral', 'série geral por padrão')
        assert.match(await page.locator('.be-reference').innerText(), /TFC.*C0[24]/s)
        await page.screenshot({ path: path.join(out, `${width}-${theme}-veiculos-geral.png`), fullPage: true })
        await page.locator('#fm-serie-tfc-0').selectOption('C26')
        assert.match(await page.locator('.be-reference').innerText(), /TFC.*Série C26/s)
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '11,8')
        await page.locator('.fm-serie-tfc').screenshot({ path: path.join(out, `${width}-${theme}-veiculos-serie.png`) })
        await page.screenshot({ path: path.join(out, `${width}-${theme}-veiculos-c26.png`), fullPage: true })
        // PDF da simulação pelo WhatsApp (26/11/2026): no computador, baixa o mesmo PDF do envelope.
        const [pdfWhats] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Enviar a simulação em PDF pelo WhatsApp' }).click()])
        assert.equal(pdfWhats.suggestedFilename(), 'BNDES-Finame-Simulacao.pdf')
        assert.match(fs.readFileSync(await pdfWhats.path(), 'latin1'), /^%PDF-1\.4/)
        // Discreto: o aviso fica só para leitor de tela, e o ícone vira um visto.
        const caixaPdf = page.locator('.bndes-whatsapp-pdf')
        await caixaPdf.locator('svg path[d^="M5 12.5"]').waitFor({ timeout: 10000 })
        assert.equal(await caixaPdf.locator('[role=status]').innerText(), 'PDF baixado. Anexe na conversa do WhatsApp.')
        // Finame BK (26/11/2026): sem TFC, Pré 5 digitada da proposta do agente.
        await page.locator('#bw-profile').selectOption('finame-bk')
        await page.locator('#calc-h', { hasText: 'Finame BK' }).waitFor()
        assert.equal(await grade.locator('select[aria-label="Custo financeiro do cenário 1"] option[value="tfc"]').count(), 0, 'BK sem TFC')
        await grade.locator('select[aria-label="Custo financeiro do cenário 1"]').selectOption('pre5')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '', 'Pré 5 sem cotação no painel')
        await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').fill('12,50')
        assert.equal(await page.locator('.fm-cen-erro').count(), 0, 'Pré 5 manual aceita')
        await page.locator('.be-grid').first().waitFor()
        await page.screenshot({ path: path.join(out, `${width}-${theme}-bk-pre5.png`), fullPage: true })
        // Brasil Soberano · Bens de capital (26/11/2026): custo fixo do programa, 8% ou 3% (minerais críticos).
        // Finame BK (23/12/2026): a grande empresa escolhe a região. Trocar de linha com o resultado na tela não pode derrubá-la.
        await page.locator('#fm-fgi').uncheck() // o FGI não atende grande empresa
        for (const [rotulo, taxa] of [['Grande nas demais regiões', '0,95'], ['Grande no Norte ou Nordeste', '0,75']]) {
          await businessSize.selectOption({ label: rotulo })
          assert.equal(await page.locator('#fm-bndes').inputValue(), taxa, rotulo)
        }
        await grade.locator('select[aria-label="Custo financeiro do cenário 1"]').selectOption('tfb')
        await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').fill('11,87')
        await page.locator('.be-grid').first().waitFor()
        await page.locator('#bw-profile').selectOption('finame-veiculos')
        assert.equal(await businessSize.evaluate(el => el.selectedOptions[0].text), 'Grande empresa')
        assert.equal(await page.locator('#fm-bndes').inputValue(), '1,25')
        await page.locator('#bw-profile').selectOption('finame-bk')
        assert.equal(await businessSize.evaluate(el => el.selectedOptions[0].text), 'Grande no Norte ou Nordeste', 'a região escolhida volta com a linha')
        assert.equal(await page.locator('#fm-bndes').inputValue(), '0,75')
        await businessSize.selectOption(originalBusinessSize)
        await page.locator('#fm-fgi').check()
        await page.locator('#bw-profile').selectOption('brasil-soberano-bk')
        await page.locator('#calc-h', { hasText: 'Brasil Soberano' }).waitFor()
        await grade.locator('input[aria-label="Prazo do cenário 1 em meses"]').fill('60')
        assert.equal(await grade.locator('select[aria-label="Custo financeiro do cenário 1"]').inputValue(), 'cf', 'Soberano só com custo fixo')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '8', 'custo fixo dos demais setores')
        await page.locator('#fm-setor-cf-0').selectOption('ait')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '3', 'custo fixo de minerais críticos')
        await page.locator('.be-grid').first().waitFor()
        await page.screenshot({ path: path.join(out, `${width}-${theme}-soberano.png`), fullPage: true })
        await grade.locator('input[aria-label="Prazo do cenário 1 em meses"]').fill('48')
        await page.locator('#bw-profile').selectOption('bndes-selic-lcd')
        await page.locator('#lcd-principal').waitFor()
        assert.equal(await page.locator('#lcd-principal').inputValue(), '', 'LCD não herda condições Finame')
        await page.locator('#bw-profile').selectOption('finame-materiais')
        assert.equal(await page.locator('#fm-valor').inputValue(), '600.000,00')
        assert.equal(await page.getByRole('button', { name: /Exemplo conferido/ }).count(), 0, 'Exemplo conferido fora do topo da calculadora (11/11/2026)')
        await page.evaluate(() => { location.hash = '#calculadora/bndes-credito-tfb' }) // registro interno: segue pelo endereço direto e pela busca
        await page.getByText(/Não é cotação atual/).waitFor()
        assert.deepEqual(errors, [])
        report.push({ width, theme, status: 'pass' })
      } catch (error) {
        failures.push(`${width}/${theme}: ${error.message}`)
        report.push({ width, theme, status: 'fail', message: error.message })
        await page.screenshot({ path: path.join(out, `${width}-${theme}-failure.png`), fullPage: true }).catch(() => {})
      } finally { await page.close() }
    }
  } finally { fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2)); await browser.close() }
  for (const f of failures) console.log('::error::' + f.replace(/\n/g, ' | ').slice(0, 900))
  assert.deepEqual(failures, [])
  require('./smoke-bndes-executivo-check.cjs')(path.join(out, 'executivo'))
})().catch(error => { console.log('::error::workspace ' + String(error && error.message || error).replace(/\n/g,' | ').slice(0,900)); console.error(error); process.exit(1) })
