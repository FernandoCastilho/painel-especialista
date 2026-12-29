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
    return { scrollLeft: element.scrollLeft, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, left: box.left + element.clientLeft, right: box.left + element.clientLeft + element.clientWidth, cells: [...element.querySelectorAll('tbody tr td:last-child:not(:empty)')].map(cell => { const range = document.createRange(); range.selectNodeContents(cell); const text = range.getBoundingClientRect(); return { value: cell.textContent.trim(), left: text.left, right: text.right } }) }
  })
  assert.ok(geometry.cells.length > 0, 'última coluna contém resultados')
  if (geometry.scrollWidth > geometry.clientWidth + 1) assert.ok(geometry.scrollLeft > 0, 'região rolou até a última coluna')
  for (const cell of geometry.cells) assert.ok(cell.left >= geometry.left - 1 && cell.right <= geometry.right + 1, `último valor completo: ${JSON.stringify({ ...geometry, cells: [cell] })}`)
  await region.screenshot({ path: file })
  await region.evaluate(element => { element.scrollLeft = 0 })
}

// Dados iguais em todas as conferências, na página ou no contexto inteiro.
async function dadosFixos(alvo) {
  await alvo.route('**/bndes.json*', route => route.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: { TFB_60_90: { points: [['2026-11-06', 13]] }, TFB_60_30: { points: [['2026-11-06', 13.2]] }, TFB_120_90: { points: [['2026-11-06', 13.6]] } }, tlp: { points: [['2026-11-01', 7]] }, errors: [], stale: {} } }))
  await alvo.route('**/moedas.json*', route => route.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: { C03: { points: [['2026-11-06', 12]] }, C01: { points: [['2026-11-06', 12.5]] }, C02: { points: [['2026-11-06', 12.9]] }, C04: { points: [['2026-11-06', 12.4]] }, C26: { points: [['2026-11-06', 11.8]] } }, errors: [], stale: {} } }))
  await alvo.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }))
  await alvo.route('**/recado.json*', route => route.fulfill({ json: { ativo: false } }))
}

// Fechar a aba e abrir de novo (27/12/2026): linha, valores e cenários voltam, a data que era do dia
// acompanha o dia, a escolhida oferece "Usar hoje" ao lado do aviso e Nova visita apaga tudo.
async function conferirMemoria(browser, width, theme) {
  const contexto = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
  await dadosFixos(contexto)
  const abrir = async () => {
    const p = await contexto.newPage()
    await p.goto(base + '/#calculadora/finame-materiais')
    await p.locator('.fm-cen-grade').waitFor()
    return p
  }
  const prazo = (p, n) => p.getByLabel(`Prazo do cenário ${n} em meses`, { exact: true })
  const resultado = p => p.locator('.fm-cen-grade').innerText()
  const naCopia = async (p, muda) => { // a última visita foi em outro dia
    await p.evaluate(m => { const v = JSON.parse(localStorage.getItem('painel-bndes-visita')); Object.assign(v, m, { form: { ...v.form, ...m.form } }); localStorage.setItem('painel-bndes-visita', JSON.stringify(v)) }, muda)
    await p.close()
  }
  try {
    let p = await abrir()
    const hoje = await p.locator('#fm-data-lib').inputValue()
    await p.locator('#bw-profile').selectOption('finame-veiculos')
    await p.locator('#fm-valor').fill('2.345.678,00')
    await prazo(p, 1).fill('120')
    await p.getByRole('button', { name: 'Novo cenário', exact: true }).click()
    await prazo(p, 2).fill('60')
    await p.getByLabel('Carência do cenário 2 em meses', { exact: true }).fill('6')
    await p.getByLabel('Custo financeiro do cenário 2', { exact: true }).selectOption('tfb')
    let antes = await resultado(p)
    // Passar por uma projeção não troca a linha nem os cenários guardados.
    await p.locator('#bw-profile').selectOption('bndes-tlp-exigivel')
    await p.locator('.cx-finame').first().waitFor({ state: 'hidden' })
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('painel-bndes-visita')).produto), 'veiculos-onibus', 'a projeção não troca a linha guardada')
    // (No BK a TFC vira outro custo, por regra da linha: por isso o resultado é lido de novo.) Taxa digitada em Veículos não passa para outra linha do Finame pelo caminho do BNDES Giro.
    await p.locator('#bw-profile').selectOption('finame-veiculos')
    assert.equal(await resultado(p), antes, 'voltar da projeção não muda os cenários')
    const taxa = p.getByLabel('Taxa de referência do cenário 2 em % a.a.', { exact: true })
    await taxa.fill('10,5')
    for (const linha of ['bndes-giro', 'finame-bk']) await p.locator('#bw-profile').selectOption(linha)
    assert.notEqual(await taxa.inputValue(), '10,5', 'taxa digitada não passa de uma linha para outra')
    await p.locator('#bw-profile').selectOption('finame-veiculos')
    antes = await resultado(p)
    await p.close()

    p = await abrir()
    assert.equal(await p.locator('#bw-profile').inputValue(), 'finame-veiculos', 'reabre na última linha')
    assert.equal(await p.locator('#fm-valor').inputValue(), '2.345.678,00')
    assert.deepEqual([await prazo(p, 1).inputValue(), await prazo(p, 2).inputValue()], ['120', '60'], 'prazo de cada cenário volta')
    assert.equal(await p.getByLabel('Custo financeiro do cenário 2', { exact: true }).inputValue(), 'tfb')
    assert.equal(await resultado(p), antes, 'as contas são as mesmas ao reabrir')
    await naCopia(p, { dia: '2026-11-20', definida: '2026-11-20', form: { liberacaoText: '2026-11-20' } })

    p = await abrir()
    const aviso = p.locator('.bndes-visita > p')
    assert.equal(await aviso.innerText(), 'Simulação de 20/11/2026. Liberação atualizada para hoje.')
    assert.equal(await p.locator('#fm-data-lib').inputValue(), hoje)
    await naCopia(p, { dia: '2026-11-20', definida: '2026-11-05', form: { liberacaoText: '2026-11-10' } })

    p = await abrir()
    assert.equal(await p.locator('.bndes-visita > p').innerText(), 'Simulação de 20/11/2026. A data da liberação já passou.')
    assert.equal(await p.locator('#fm-data-lib').inputValue(), '2026-11-10', 'data escolhida não muda sozinha')
    const usar = p.getByRole('button', { name: 'Usar hoje', exact: true })
    const [a, b] = [await p.locator('.bndes-visita > p').boundingBox(), await usar.boundingBox()]
    assert.ok(b.height >= 44, 'Usar hoje com alvo de toque de 44 px')
    assert.ok(b.y < a.y + a.height ? b.x - (a.x + a.width) <= 16 : b.x === a.x && b.y - (a.y + a.height) <= 4, 'Usar hoje junto do aviso')
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    await p.screenshot({ path: path.join(out, `${width}-${theme}-memoria.png`) })
    await usar.click()
    assert.equal(await p.locator('#fm-data-lib').inputValue(), hoje)
    assert.equal(await usar.count(), 0)

    await p.getByRole('button', { name: 'Nova visita', exact: true }).click()
    await p.screenshot({ path: path.join(out, `${width}-${theme}-memoria-nova-visita.png`) })
    await p.getByRole('button', { name: 'Iniciar nova visita', exact: true }).click()
    await p.getByText('Nova visita iniciada.', { exact: true }).waitFor()
    assert.equal(await p.locator('#fm-valor').inputValue(), '1.000.000,00')
    assert.equal(await p.locator('.fm-cen-titulo').count(), 1)
    assert.equal(await p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).includes('2.345.678')), false, 'Nova visita apaga do aparelho')
  } finally { await contexto.close() }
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
        await dadosFixos(page)
        await page.goto(base + '/#calculadora')
        await page.getByRole('button', { name: 'BNDES: abrir calculadora', exact: true }).waitFor()
        assert.equal(await page.getByRole('button', { name: /^BNDES.*abrir calculadora$/ }).count(), 1, 'entrada única BNDES')
        await page.getByRole('button', { name: 'BNDES: abrir calculadora', exact: true }).click()
        await page.locator('.fm-cen-grade').waitFor()
        // Regressão visual aprovada em 13/11: resumo de câmbio fora da calculadora.
        assert.equal(await page.locator('.alerta-variacao').count(), 0)
        // Visual do Capital de Giro (28/12/2026): quadros que abrem e fecham, cada um com o seu ícone.
        assert.deepEqual(await page.locator('.cx-finame .bq-quadro > summary > h3').allTextContents(),
          ['Dados da operação', 'Encargos e custos', 'Resultado da simulação', 'Comparação de cenários', 'Parcelas', 'Regras e fontes'])
        assert.equal(await page.locator('.cx-finame .bq-quadro > summary > svg.bq-icone').count(), 6)
        assert.deepEqual(await page.locator('.cx-finame .bq-quadro').evaluateAll(all => all.map(el => el.open)), [true, true, true, true, false, false])
        assert.equal(await page.locator('.fm-timeline, .rt-timeline').count(), 0, 'sem linha do tempo')
        await page.locator('.cx-finame > #bq-regras:last-child').waitFor({ state: 'attached' })
        assert.equal(await page.locator('.bndes-flow-callout, #bq-fluxo').count(), 0, 'sem quadro Fluxo de pagamentos (Fernando, 28/12/2026)')
        const history = page.locator('#bq-regras details.fm-indexers-callout')
        assert.equal(await history.evaluate(el => el.open), false)
        // Data da liberação e praça ficam na Demanda (passo 1), sem gaveta: com erro na data o resultado some.
        const releaseDate = await page.locator('#fm-data-lib').inputValue()
        await page.locator('#fm-data-lib').evaluate(input => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ''); input.dispatchEvent(new Event('input', { bubbles: true })) })
        await page.locator('#fm-data-lib-err').getByText('Informe a data da liberação').waitFor()
        assert.equal(await page.locator('#bq-resultado .bq-numeros').count(), 0, 'sem resultado com a data em erro')
        await page.locator('#fm-data-lib').fill(releaseDate)
        await page.locator('#bq-resultado .bq-numeros').waitFor()
        // Desenho aprovado em 28/12/2026: três quadros lado a lado no computador largo, resultado à direita no médio, um embaixo do outro no celular.
        const caixas = () => page.locator('.bq-colunas').evaluate(area => Object.fromEntries(['.fm-operation', '.fm-costs', '#bq-resultado', '.bq-faixa'].map(sel => { const { left, right, top, bottom, height } = area.querySelector(sel).getBoundingClientRect(); return [sel, { left, right, top, bottom, height }] })))
        const quadros = await caixas(), dados01 = quadros['.fm-operation'], encargos02 = quadros['.fm-costs'], resultado03 = quadros['#bq-resultado']
        if (width >= 1200) assert.ok(encargos02.left >= dados01.right && resultado03.left >= encargos02.right && Math.abs(resultado03.top - dados01.top) <= 1, 'três quadros lado a lado: ' + JSON.stringify(quadros))
        else if (width > 760) assert.ok(encargos02.top >= dados01.bottom && resultado03.left >= dados01.right && Math.abs(resultado03.top - dados01.top) <= 1, 'dados à esquerda e resultado à direita: ' + JSON.stringify(quadros))
        else assert.ok(encargos02.top >= dados01.bottom && resultado03.top >= encargos02.bottom, 'um quadro embaixo do outro: ' + JSON.stringify(quadros))
        if (width >= 1200) assert.ok(Math.abs(dados01.height - encargos02.height) <= 1 && Math.abs(dados01.height - resultado03.height) <= 1 && Math.abs(dados01.bottom - resultado03.bottom) <= 1, 'três quadros com a mesma altura inicial: ' + JSON.stringify(quadros))
        // Cenário 1 à esquerda ao abrir e Comparação sem rolagem vertical interna (Fernando, 28/12/2026).
        const cen1 = await page.locator('.fm-cen-grade').evaluate(grade => { const rotulo = grade.querySelector('thead tr > :first-child').getBoundingClientRect(), titulo = grade.querySelector('thead tr > :nth-child(2) .fm-cen-titulo').getBoundingClientRect(), valor = grade.querySelector('tbody tr > :nth-child(2)').getBoundingClientRect(), rolagem = grade.closest('.fm-cen-scroll'); return { rotuloRight: rotulo.right, tituloLeft: titulo.left, valorLeft: valor.left, overflowY: getComputedStyle(rolagem).overflowY, scrollHeight: rolagem.scrollHeight, clientHeight: rolagem.clientHeight } })
        assert.ok(cen1.tituloLeft <= cen1.rotuloRight + 24 && cen1.valorLeft <= cen1.rotuloRight + 1, 'Cenário 1 à esquerda: ' + JSON.stringify(cen1))
        assert.equal(cen1.overflowY, 'hidden', 'Comparação sem barra vertical interna')
        // No celular a resposta fica no alto enquanto a pessoa preenche e leva ao Resultado.
        const faixa = page.locator('.bq-faixa')
        assert.equal(await faixa.isVisible(), width <= 760, 'faixa do resultado só no celular')
        const linhaDaGrade = nome => page.locator('.fm-cen-grade tbody tr', { has: page.getByRole('rowheader', { name: nome, exact: true }) }).locator('td').first().innerText()
        assert.equal((await page.locator('#bq-resultado .is-total dd').first().innerText()).replace(/^R\$\s*/, ''), await linhaDaGrade('Total pago'), 'Resultado e comparação mostram o mesmo total')
        if (width <= 760) {
          await page.locator('#fm-tac').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
          const presa = await faixa.evaluate(el => { const box = el.getBoundingClientRect(); return { cabecalho: Math.max(0, document.querySelector('.term-head')?.getBoundingClientRect().bottom ?? 0), altura: box.height, top: box.top, bottom: box.bottom, solta: document.elementFromPoint(box.left + box.width / 2, box.bottom - 8)?.closest('.bq-faixa') === el } })
          assert.ok(presa.top >= 0 && Math.abs(presa.top - presa.cabecalho) <= 4 && presa.altura <= 64 && presa.solta, 'faixa à vista durante o preenchimento: ' + JSON.stringify(presa))
          await page.screenshot({ path: path.join(out, `${width}-${theme}-faixa.png`) })
          await faixa.click()
          await page.waitForFunction(() => { const top = document.querySelector('#bq-resultado').getBoundingClientRect().top; return top >= 40 && top < 300 })
          await page.evaluate(() => window.scrollTo(0, 0))
        }
        // Rótulos, resumos e números inteiros, sem corte.
        await page.evaluate(() => document.querySelectorAll('#bq-dados, #bq-encargos, #bq-resultado, #bq-comparacao').forEach(el => { el.open = false }))
        const cortados = () => page.locator('.cx-finame :is(.bq-resumo, .fm-group .fm-rotulo label, .fm-group .cx-label, .bq-numeros dd, .bq-linhas dd)').evaluateAll(all => all.filter(el => el.getClientRects().length && el.scrollWidth > el.clientWidth + 1).map(el => `${el.textContent} ${el.scrollWidth}>${el.clientWidth}`))
        assert.deepEqual(await cortados(), [], 'resumos dos quadros fechados inteiros')
        await page.screenshot({ path: path.join(out, `${width}-${theme}-fechados.png`) })
        await page.evaluate(() => document.querySelectorAll('#bq-dados, #bq-encargos, #bq-resultado, #bq-comparacao').forEach(el => { el.open = true }))
        assert.deepEqual(await cortados(), [], 'rótulos e números inteiros')
        // Fechar um quadro mostra o que está valendo; reabrir devolve os campos.
        await page.locator('#bq-dados > summary').click()
        assert.match(await page.locator('#bq-dados .bq-resumo').innerText(), /R\$ 1 mi · 48 m/)
        assert.equal(await page.locator('#fm-valor').isVisible(), false)
        await page.locator('#bq-dados > summary').click()
        assert.equal(await page.locator('#fm-valor').isVisible(), true)
        // Formalização e praça ficam em Condições.
        await page.locator('.bq-condicoes > summary').click()
        for (const id of ['#fm-data-form', '#fm-praca']) assert.equal(await page.locator(id).isVisible(), true, id)
        await page.locator('.bq-condicoes > summary').click()
        // Campos do cenário aberto: Dados e Encargos mudam a mesma coluna da comparação.
        await page.locator('#fm-prazo').fill('60')
        assert.equal(await page.getByLabel('Prazo do cenário 1 em meses', { exact: true }).inputValue(), '60')
        await page.locator('#fm-prazo').fill('48')
        // Cabeçalho como no Capital de Giro (28/12/2026): nome em texto e dois ícones de envio, cada um com duas opções.
        assert.match(await page.locator('#bw-title').innerText(), /^BNDES/)
        for (const [canal, nome, opcoes] of [['email', 'e-mail', ['Baixar e-mail da cotação para o Outlook', 'Baixar e-mail com PDF em anexo para o Outlook']], ['whatsapp', 'WhatsApp', ['Enviar a simulação em PDF pelo WhatsApp', 'Copiar a cotação como imagem para o WhatsApp']]]) {
          const icone = page.getByRole('button', { name: `Enviar por ${nome}`, exact: true }), lista = page.locator(`#bw-envio-${canal}`)
          assert.equal(await lista.isVisible(), false)
          await icone.click()
          assert.deepEqual(await lista.getByRole('button').evaluateAll(all => all.map(el => el.getAttribute('aria-label'))), opcoes)
          assert.ok(await lista.evaluate(el => { const box = el.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth }), 'lista de envio dentro da tela')
          await page.screenshot({ path: path.join(out, `${width}-${theme}-envio-${canal}.png`) })
          await page.keyboard.press('Escape')
          assert.equal(await lista.isVisible(), false, 'Escape fecha a lista')
        }
        assert.doesNotMatch(await page.locator('#bw-title').innerText(), /Finame Materiais/i, 'não repete a linha padrão no título')
        assert.equal(await page.locator('#bw-profile').inputValue(), 'finame-materiais', 'linha padrão permanece disponível')
        for (const name of ['Apresentar simulação', 'Imprimir PDF']) assert.equal(await page.getByRole('button', { name, exact: true }).count(), 0)
        assert.equal(await page.locator('.be-grid, .fm-result-workspace, #fm-parcelas, .fm-cen-copiar, .fm-premises-callout, .fm-cen-intro').count(), 0, 'partes removidas em 24/12/2026')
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
        assert.equal(await page.locator('#fm-valor').evaluate(element => getComputedStyle(element.closest('.money-wrap') ?? element).backgroundColor), theme === 'dark' ? 'rgb(17, 17, 19)' : 'rgb(255, 255, 255)', 'campos acompanham a paleta de Capital de Giro')
        assert.equal(await page.locator('#fm-finame-eligible, #fm-sis, #fm-comp, #fm-lib, #fm-fgi-inc').count(), 0)
        assert.equal(await page.locator('.fm-summary').count(), 0, 'resumo duplicado removido')
        assert.equal(await page.locator('.fm-comparison').count(), 0)
        // Grade de cenários: sem selo escrito nem coluna verde (14/12/2026); com dois ou mais, o visto do Capital de Giro (28/12/2026).
        // Dados simulados: TFC 12% (C03) contra TFB 13%; com taxa manual de 10,5% os totais mudam.
        const grade = page.locator('.fm-cen-grade')
        const tituloCenario = n => grade.getByRole('button', { name: `Cenário ${n}: mostrar e-mail`, exact: true })
        // nth(0) é o canto Atributo; o cenário n fica em nth(n).
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 1, 'começa com 1 cenário')
        assert.equal(await grade.locator('.fm-cen-selo').count(), 0, 'sem selo de menor CET na grade')
        assert.equal(await grade.locator('.is-melhor').count(), 0, 'sem coluna verde de menor CET')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '12,00')
        assert.match(await grade.locator('.fm-cen-data').innerText(), /Painel · 06\/11\/2026/)
        await page.getByRole('button', { name: 'Novo cenário', exact: true }).click()
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 2, 'o botão inclui um cenário novo copiando o último')
        assert.equal(await grade.getByRole('img', { name: 'menor total pago', exact: true }).count(), 2, 'cenários iguais: visto nos dois')
        await page.getByRole('button', { name: 'Comparar cenários', exact: true }).click()
        await page.waitForFunction(() => { const top = document.querySelector('#bq-comparacao').getBoundingClientRect().top; return top >= 40 && top < 300 })
        await grade.locator('select[aria-label="Custo financeiro do cenário 2"]').selectOption('tfb')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 2 em % a.a."]').inputValue(), '13,00')
        if (width <= 390) await proveLastColumn(page.locator('.fm-cen-scroll'), path.join(out, `${width}-${theme}-grade-last-column.png`))
        const gradeAntes = await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total pago', exact: true }) }).innerText()
        await grade.locator('input[aria-label="Taxa de referência do cenário 2 em % a.a."]').fill('10,5')
        assert.notEqual(await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total pago', exact: true }) }).innerText(), gradeAntes, 'taxa manual altera os totais da grade')
        assert.match(await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Taxa final a.a.', exact: true }) }).innerText(), /15,24%/)
        const distanciaTaxaManual = await grade.locator('.fm-chip-manual').evaluate(chip => { const usar = chip.querySelector('.fm-rate-reset').getBoundingClientRect(), texto = [...chip.childNodes].find(no => no.nodeType === 3); const faixa = document.createRange(); faixa.selectNodeContents(texto); return usar.left - faixa.getBoundingClientRect().right })
        assert.ok(distanciaTaxaManual >= 5 && distanciaTaxaManual <= 7, 'Taxa manual a 6 px de Usar cotação: ' + distanciaTaxaManual)
        // Cinco cenários no celular: digitar na última coluna não alarga a página (item 46).
        if (width <= 390) {
          for (let n = 3; n <= 5; n++) await page.getByRole('button', { name: 'Novo cenário', exact: true }).click()
          await grade.locator('input[aria-label="Taxa de referência do cenário 5 em % a.a."]').fill('10,5')
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'página com a largura da tela com 5 cenários')
          for (let n = 5; n >= 3; n--) await page.getByRole('button', { name: `Tirar cenário ${n}`, exact: true }).click()
        }
        await grade.locator('.fm-chip-manual .fm-rate-reset').click()
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 2 em % a.a."]').inputValue(), '13,00', 'voltar à cotação do painel restaura a taxa')
        // Clicar num cenário o carrega na visão única (fluxo, detalhes e e-mail passam a usar este cenário).
        await tituloCenario(2).click()
        assert.equal(await grade.locator('.fm-cen-titulo[aria-pressed="true"]').count(), 1, 'um cenário em Detalhes')
        assert.equal(await grade.locator('.is-escolhido').count(), 0, 'nenhuma coluna marcada como melhor')
        assert.match(await grade.locator('.fm-cen-titulo[aria-pressed="true"]').innerText(), width > 760 ? /^Atual\s+Cenário 2$/ : /^Cenário 2$/)
        await tituloCenario(1).click()
        assert.match(await page.locator('.fm-input-panel').innerText(), /06\/11\/2026/)
        await page.locator('#fm-valor').fill('600.000,00')
        const gradeTotalAntes = await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total pago', exact: true }) }).innerText()
        await page.getByRole('button', { name: 'Taxas e históricos', exact: true }).click()
        await page.locator('.bw-quotes .bn-table.bn-main').waitFor()
        for (const family of ['TFC', 'TFB', 'TLP', 'Moedas']) await page.locator('.bw-quotes .bn-fam').getByRole('button', { name: family, exact: true }).click()
        await page.getByRole('button', { name: 'Simular financiamento', exact: true }).click()
        assert.equal(await page.locator('#fm-valor').inputValue(), '600.000,00')
        assert.equal(await grade.locator('.fm-cen-titulo').count(), 2, 'grade preservada ao consultar taxas')
        assert.equal(await grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total pago', exact: true }) }).innerText(), gradeTotalAntes, 'resultado preservado ao consultar taxas')
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'sem rolagem lateral da página')
        // Teclado (28/12/2026): o campo com foco nunca fica embaixo da coluna fixa dos nomes, da faixa do celular nem fora da tela.
        for (const [n, inicio] of [[1, 9999], [2, 0]]) for (const nome of ['Prazo do cenário N em meses', 'Custo financeiro do cenário N', 'Cenário N: mostrar e-mail']) {
          await page.locator('.fm-cen-scroll').evaluate((el, x) => { document.activeElement.blur(); el.scrollLeft = x }, inicio)
          const campo = grade.getByLabel(nome.replace('N', n), { exact: true })
          await campo.focus()
          await page.waitForFunction(el => { const q = el.getBoundingClientRect(), alvo = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return el === document.activeElement && (el.contains(alvo) || alvo?.contains(el) && alvo.tagName === 'TD') }, await campo.elementHandle(), { timeout: 5000 })
        }
        if (width === 1440) {
          assert.ok((await page.locator('.fm-cenarios').boundingBox()).y >= (await page.locator('.bq-colunas').boundingBox()).y + (await page.locator('.bq-colunas').boundingBox()).height, 'comparação abaixo dos três quadros')
          assert.deepEqual(await page.locator('.fm-costs').evaluate(group => ['#fm-compare', '#fm-fgi', '#fm-per-l, .fm-field-per', '#fm-custo'].map(selector => !!group.querySelector(selector))), [false, true, false, true], 'FGI e custo financeiro em Encargos; juros na carência em Dados')
        }
        await page.screenshot({ path: path.join(out, `${width}-${theme}-grade.png`), fullPage: true })
        // FGI Tradicional: o ECG à vista entra no total da grade e do resultado, sem mudar juros, parcelas nem principal.
        const gradeEcgRow = grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'ECG à vista', exact: true }) })
        const gradeTotalRow = grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: 'Total pago', exact: true }) })
        const noFgiTotal = await gradeTotalRow.innerText()
        const linhaGrade = nome => grade.locator('tbody tr', { has: page.getByRole('rowheader', { name: nome, exact: true }) }).innerText()
        const noFgiPayment = await linhaGrade('1ª parcela')
        await page.locator('#fm-fgi').check()
        await page.locator('#fm-fgipct').selectOption('70') // percentual garantido agora é lista de 10% a 80%
        assert.equal(await gradeEcgRow.count(), 1, 'grade ganha a linha do ECG à vista com FGI')
        assert.notEqual(await gradeTotalRow.innerText(), noFgiTotal, 'ECG à vista entra no total')
        assert.deepEqual(await linhaGrade('1ª parcela'), noFgiPayment, 'ECG à vista não altera parcelas')
        await page.screenshot({ path: path.join(out, `${width}-${theme}-fgi.png`), fullPage: true })
        await page.locator('#fm-valor').fill('')
        assert.equal(await page.locator('#bq-resultado .bq-numeros').count(), 0, 'edição inválida remove resultado antigo')
        assert.match(await gradeTotalRow.innerText(), /—/, 'colunas sem cálculo mostram traço')
        await page.locator('#fm-valor').fill('600.000,00')
        await page.locator('#bq-resultado .bq-numeros').waitFor()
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
        await page.screenshot({ path: path.join(out, `${width}-${theme}-veiculos-geral.png`), fullPage: true })
        await page.locator('#fm-serie-tfc-0').selectOption('C26')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '11,80')
        await page.locator('.fm-serie-tfc').screenshot({ path: path.join(out, `${width}-${theme}-veiculos-serie.png`) })
        await page.screenshot({ path: path.join(out, `${width}-${theme}-veiculos-c26.png`), fullPage: true })
        // PDF da simulação pelo WhatsApp (26/11/2026): no computador, baixa o mesmo PDF do envelope.
        await page.getByRole('button', { name: 'Enviar por WhatsApp', exact: true }).click()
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
        await page.locator('#bq-resultado .bq-numeros').waitFor()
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
        await page.locator('#bq-resultado .bq-numeros').waitFor()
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
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '8,00', 'custo fixo dos demais setores')
        assert.equal(await page.locator('#fm-bndes').inputValue(), '1,50', 'taxa do BNDES no Brasil Soberano')
        assert.equal(await page.locator('#fm-bndes').isEditable(), false, 'taxa do programa não se edita')
        const soberanoInteiro = await page.locator('#fm-custo').evaluate(select => { const contexto = document.createElement('canvas').getContext('2d'), estilo = getComputedStyle(select); contexto.font = estilo.font; return { texto: select.selectedOptions[0].textContent, larguraTexto: contexto.measureText(select.selectedOptions[0].textContent).width, larguraCampo: select.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight), rotuloAcima: select.getBoundingClientRect().top >= select.closest('.cx-field').querySelector('.fm-rotulo').getBoundingClientRect().bottom - 1 } })
        assert.ok(soberanoInteiro.rotuloAcima && soberanoInteiro.larguraTexto <= soberanoInteiro.larguraCampo, 'Brasil Soberano · custo fixo inteiro, rótulo em cima: ' + JSON.stringify(soberanoInteiro))
        await page.locator('#fm-setor-cf-0').selectOption('ait')
        assert.equal(await grade.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]').inputValue(), '3,00', 'custo fixo de minerais críticos')
        await page.locator('#bq-resultado .bq-numeros').waitFor()
        await page.screenshot({ path: path.join(out, `${width}-${theme}-soberano.png`), fullPage: true })
        await grade.locator('input[aria-label="Prazo do cenário 1 em meses"]').fill('48')
        // BNDES Giro (26/12/2026): taxa própria da linha, com o Norte e Nordeste menor.
        await page.locator('#bw-profile').selectOption('bndes-giro')
        await page.locator('#calc-h', { hasText: 'BNDES Giro' }).waitFor()
        assert.equal(await page.locator('#fm-bndes').inputValue(), '1,35', 'taxa do BNDES Giro')
        await businessSize.selectOption({ label: 'MPME no Norte ou Nordeste' })
        assert.equal(await page.locator('#fm-bndes').inputValue(), '0,95', 'taxa do BNDES Giro no Norte e Nordeste')
        await businessSize.selectOption({ label: 'MPME nas demais regiões' })
        // Os dados simulados não trazem a TFB: a taxa entra à mão, como no Finame BK acima.
        for (const taxa of await grade.locator('input[aria-label^="Taxa de referência do cenário"]').all()) await taxa.fill('11,50')
        await page.locator('#bq-resultado .bq-numeros').waitFor()
        await page.screenshot({ path: path.join(out, `${width}-${theme}-giro.png`), fullPage: true })
        await page.locator('#bw-profile').selectOption('bndes-selic-lcd')
        await page.locator('#lcd-principal').waitFor()
        assert.equal(await page.locator('#lcd-principal').inputValue(), '', 'LCD não herda condições Finame')
        await page.locator('#bw-profile').selectOption('finame-materiais')
        assert.equal(await page.locator('#fm-valor').inputValue(), '600.000,00')
        assert.equal(await page.getByRole('button', { name: /Exemplo conferido/ }).count(), 0, 'Exemplo conferido fora do topo da calculadora (11/11/2026)')
        await page.evaluate(() => { location.hash = '#calculadora/bndes-credito-tfb' }) // registro interno: segue pelo endereço direto e pela busca
        await page.getByText(/Não é cotação atual/).waitFor()
        assert.deepEqual(errors, [])
        await conferirMemoria(browser, width, theme)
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
