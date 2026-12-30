const { chromium } = require('playwright')
const { mkdir, readFile, writeFile } = require('node:fs/promises')
// Com BNDES_WORKSPACE_QA_OUTPUT, guarda as imagens do gráfico, do fim da página e o PDF da cotação para conferência.
const qa = process.env.BNDES_WORKSPACE_QA_OUTPUT
const qaNome = page => `${page.viewportSize().width}`
const assert = require('node:assert/strict')
const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const launch = require('./smoke-launch.cjs')

async function check(page) {
  await page.route('**/bndes.json*', route => route.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: { TFB_60_90: { points: [['2026-11-05', 13], ['2026-11-25', 13.5]] } } } }))
  await page.route('**/moedas.json*', route => route.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: { C03: { points: [['2026-11-05', 12], ['2026-11-25', 12.5]] }, C01: { points: [['2026-11-05', 12], ['2026-11-25', 12.5]] } } } }))
  await page.route('**/curves.json*', route => route.fulfill({ json: { br: { sourceDate: '2026-11-25', compare: [{ date: '2026-11-25', label: 'Hoje' }], curves: { '2026-11-25': [[21, 12], [252, 12], [504, 13], [1008, 14], [1260, 14.5]] } } } }))
  // Taxa DI do dia (CDI) nos mesmos 12 meses: a linha do DI do gráfico único com o indexador.
  await page.route('**/macro.json*', route => route.fulfill({ json: { generatedAt: Date.now(), cdi: [[Date.UTC(2026, 10, 5), 14.9], [Date.UTC(2026, 10, 25), 14.9]], selic: [[Date.UTC(2026, 10, 5), 15]], focus: null, ptax: {} } }))
  await page.route('**/recado.json*', route => route.fulfill({ json: { ativo: false } }))
  await page.goto(base + '/#calculadora')
  await page.getByRole('button', { name: 'BNDES: abrir calculadora', exact: true }).click()
  const native = page.getByRole('button', { name: 'Baixar e-mail da cotação para o Outlook', exact: true })
  const pdf = page.getByRole('button', { name: 'Baixar e-mail com PDF em anexo para o Outlook', exact: true })
  for (const [button, type] of [[native, 'alternative'], [pdf, 'mixed']]) {
    // Desde 28/12/2026 os envios abrem pelo ícone do cabeçalho, como no Capital de Giro.
    if (!await button.isVisible()) await page.getByRole('button', { name: 'Enviar por e-mail', exact: true }).click()
    const [file] = await Promise.all([page.waitForEvent('download'), button.click()])
    const raw = await readFile(await file.path(), 'utf8')
    assert.match(raw, new RegExp('multipart/' + type))
    if (type === 'mixed') {
      const att = /filename="[^"]+\.pdf"\r\n\r\n([\s\S]*?)\r\n--/.exec(raw)
      assert.ok(att)
      const pdfText = Buffer.from(att[1], 'base64').toString('ascii')
      assert.match(pdfText, /^%PDF-1\.4/)
      if (qa) { await mkdir(qa, { recursive: true }); await writeFile(`${qa}/amostra-pdf-bndes-${qaNome(page)}.pdf`, Buffer.from(att[1], 'base64')) }
      // Por último no PDF: o gráfico do DI com o indexador e os avisos do CDC.
      for (const trecho of ['Histórico do DI e do indexador', 'Avisos importantes', 'gera obrigação para nenhuma das partes'])
        assert.ok(pdfText.includes(Buffer.from(trecho, 'latin1').toString('hex')), trecho)
      if (process.env.BNDES_QA_EML) await file.saveAs(process.env.BNDES_QA_EML)
    }
  }
  const history = page.locator('#bq-regras details.fm-indexers-callout')
  const flow = page.locator('.cx-finame > details.bndes-flow-callout')
  // Regras e fontes fecham a página, com o histórico dentro (28/12/2026); as premissas saíram em 24/12/2026.
  await page.locator('.cx-finame > #bq-regras:last-child').waitFor({ state: 'attached' })
  assert.equal(await page.locator('.fm-premises-callout').count(), 0)
  assert.equal(await history.evaluate(el => el.open), false)
  assert.equal(await flow.evaluate(el => el.open), false)
  await page.locator('#bq-regras > summary').click()
  await page.getByRole('heading', { name: 'Regras do produto e fontes', exact: true }).waitFor()
  await history.locator('summary').click()
  await history.getByText(/DI no prazo de 48 meses/).waitFor()
  const curva = history.locator('svg.ml-svg')
  await curva.waitFor()
  // Um gráfico só, com duas linhas: DI e o indexador da operação. Linha reta tem caixa de altura zero: conferir o traçado.
  assert.equal(await history.locator('svg.ml-svg').count(), 1)
  for (const key of ['di', 'tfc']) {
    const linha = curva.locator(`path.ml-line[data-key=${key}]`)
    await linha.waitFor({ state: 'attached' })
    assert.ok(await linha.evaluate(el => el.getTotalLength() > 0 && getComputedStyle(el).stroke !== 'none'), key)
  }
  assert.equal(await curva.locator('line[data-referencia=mercado]').count(), 0)
  assert.match(await history.locator('.ml-legend').innerText(), /DI x pré em \d+ meses · curva B3 de 25\/11\/2026[\s\S]*TFC/)
  const mediaTexto = await history.locator('.bn-media').innerText()
  assert.match(mediaTexto, /TFC/)
  assert.doesNotMatch(mediaTexto, /DI x pré/, 'DI x pré é uma curva só: fica fora da média dos 12 meses')
  if (qa) await history.screenshot({ path: `${qa}/historico-di-indexador-${qaNome(page)}.png` })
  assert.match(await history.innerText(), /TFC:[\s\S]*diferença de −1,50 p.p. frente ao DI/)
  // Grade de cenários (11/12/2026): a comparação A/B virou coluna na grade; incluir um cenário TFB na grade.
  await page.getByRole('button', { name: 'Novo cenário', exact: true }).click()
  await page.locator('select[aria-label="Custo financeiro do cenário 2"]').selectOption('tfb')
  assert.match(await history.innerText(), /TFB:[\s\S]*diferença de −0,50 p.p. frente ao DI/)
  await flow.locator('summary').click()
  await flow.getByRole('img', { name: /Fluxo de pagamentos/ }).waitFor()
  // Grade de cenários: o fluxo segue o cenário escolhido; clicar no Cenário 2 carrega o TFB na visão única.
  await page.getByRole('button', { name: 'Cenário 2: mostrar fluxo e e-mail', exact: true }).click()
  await flow.getByRole('img', { name: /Fluxo de pagamentos/ }).waitFor()
}

;(async () => {
  const browser = await chromium.launch(launch())
  require('./smoke-theme-seed.cjs')(browser)
  try {
    for (const [width, colorScheme] of [[390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme, serviceWorkers: 'block', acceptDownloads: true })
      await check(page)
      await page.close()
      console.log('BNDES: e-mails, curva e fluxo conferidos', width, colorScheme)
    }
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
