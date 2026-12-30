// Shared calculator contract. Run against the CI build; screenshots are internal QA.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:8768'
const out = process.env.CALCULATOR_QA_OUTPUT || 'workspace-qa/calculator-layout'
const { widths, layoutRoutes: routes } = require('./smoke-calculator-matrix.cjs')
const normalize = text => text.replace(/\s+/g, ' ').trim()

// Liberação em 06/11/2026 e primeiro vencimento em 06/12/2026. Regra de 11/11/2026: juros por dias corridos, vencimento no
// próximo dia útil, IOF e TAC na liberação. Recálculo independente do motor.
// Vencimentos dia 6 a partir de 06/12/2026, ajustados à mão: 06/12 dom → 07/12; 06/02/2027 sáb → 08/02 e 09/02 Carnaval → 10/02;
// 06/03 sáb → 08/03; 06/06 dom → 07/06; 06/11/2027 sáb → 08/11. Dias corridos desde 06/11/2026.
const giroOracle = (system, principal = 100000, daily = 0.0082) => {
  const days = [31, 61, 96, 122, 151, 181, 213, 242, 273, 304, 334, 367]
  // Sem carência: o dia a mais do 1º vencimento (06/12 domingo → 07/12) é cobrado na própria 1ª parcela.
  const r = d => Math.pow(1.02, d / 30) - 1
  const periods = days.map((d, k) => d - (k ? days[k - 1] : 0))
  const cents = value => Math.round(Number((value * 100).toPrecision(14))) / 100
  let interest = 0, iof = principal * 0.0038, bal = principal
  const payments = []
  let pmt = 0, theoretical = principal
  if (system === 'price') {
    let disc = 0, acc = 1
    for (const p of periods) { acc /= 1 + r(p); disc += acc }
    pmt = principal / disc
  }
  periods.forEach((p, k) => {
    const j = cents(bal * r(p))
    theoretical = system === 'price' ? theoretical * (1 + r(p)) - pmt : principal * (1 - (k + 1) / periods.length)
    const a = k === periods.length - 1 ? bal : cents(cents(principal - theoretical) - (principal - bal))
    interest += j
    bal = cents(bal - a)
    iof += a * Math.min(days[k], 365) * daily / 100
    payments.push(cents(a + j))
  })
  const paid = cents(payments.reduce((s, v) => s + v, 0))
  // Nesta conferência, use Newton sobre as saídas efetivas para obter a taxa anual.
  const net = principal - cents(iof)
  let taxa = .3
  for (let i = 0; i < 10; i++) {
    const pv = payments.map((valor, k) => valor / (1 + taxa) ** (days[k] / 365))
    const derivada = pv.reduce((s, v, k) => s - v * days[k] / 365 / (1 + taxa), 0)
    taxa -= (pv.reduce((s, v) => s + v, 0) - net) / derivada
  }
  const annual = (taxa * 100).toFixed(2).replace('.', ',') + '%'
  return { first: payments[0], last: payments.at(-1), interest, iof: cents(iof), total: paid + cents(iof), net, annual }
}

const { exemploGiro, conferirGiro, prazosGiro } = require('./smoke-calculadora.cjs')
const brl = value => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s+/g, ' ')


async function settleLayout(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(document.getAnimations().filter(animation => {
      const end = animation.effect?.getComputedTiming().endTime
      return Number.isFinite(end) && end <= 1500
    }).map(animation => animation.finished.catch(() => {})))
  })
}

async function fixtures(page) {
  const stamp = Date.now()
  await page.route('**/moedas.json*', route => route.fulfill({ json: {
    schemaVersion: 1, generatedAt: stamp,
    series: Object.fromEntries([['C01', 14.4173], ['C02', 14.5416], ['C03', 14.1743], ['C04', 14.2986], ['143', 2226.348419], ['LD1', 0.5]].map(([code, value]) => [code, { points: [['2026-11-04', value]] }])),
    errors: [], stale: {},
  } }))
  await page.route('**/bndes.json*', route => route.fulfill({ json: {
    schemaVersion: 1, generatedAt: stamp,
    series: Object.fromEntries([36, 60, 84, 120].flatMap(term => [30, 90].map(release => [`TFB_${term}_${release}`, { prazo: term, liberacao: release, points: [['2026-11-04', 16 + term / 100 + release / 1000]] }]))),
    tlp: { code: 777, unit: 'a.a.', points: [['2026-11-01', 7.72]] }, errors: [], stale: {},
  } }))
  await page.route('**/macro.json*', route => route.fulfill({ json: {
    schemaVersion: 1, generatedAt: stamp, cdi: [['2026-11-04', 14.9]], focus: {}, errors: [], stale: {},
  } }))
}

// O Giro é um documento local com os estilos próprios do simulador. Conferir as
// dimensões externas na página e as interações dentro do documento carregado.
const telaGiro = page => page.frameLocator('section.giro-screen iframe.giro-simulador[title="Capital de Giro"]')
async function verificarTelaGiro(page, label) {
  const tela = telaGiro(page)
  await tela.locator('#voltarPainel').waitFor()
  const tema = await page.locator('html').getAttribute('data-theme')
  assert.equal(await tela.locator('html').getAttribute('data-theme'), tema, label + ': tema do painel')
  // Condições e encargos ficam recolhidos. Abrir para medir os campos e devolver como estava.
  const linhas = tela.locator('#condicoes, #advCosts')
  const abertas = await linhas.evaluateAll(els => els.map(el => { const antes = el.open; el.open = true; return antes }))
  const geometria = await tela.locator('html').evaluate(raiz => {
    const caixa = sel => {
      const r = raiz.querySelector(sel).getBoundingClientRect()
      return { x:r.x, y:r.y, largura:r.width, fim:r.right, base:r.bottom }
    }
    const campos = [...raiz.querySelectorAll('#terms .box, #advCosts .finLine select, #payBlock')]
      .filter(e => e.getBoundingClientRect().width > 0)
    const quantia = caixa('#amount')
    const unidade = raiz.querySelector('#amount').parentElement
    const prefixo = document.createRange()
    prefixo.selectNodeContents(unidade.firstChild)
    return {
      largura: raiz.clientWidth, janela: raiz.ownerDocument.defaultView.innerWidth, document: raiz.scrollWidth,
      cartoes: ['#simulationBox', '#advCosts', '#results27'].map(caixa),
      blocos: ['#terms', '#termsBox', '#flow', '#scenarioDialog'].map(caixa),
      campos: campos.length, menores: campos.filter(e => e.offsetHeight < (raiz.clientWidth > 1000 ? 36 : 44))
        .map(e => e.id || e.dataset.pay || e.querySelector('input,select')?.id),
      prefixo: prefixo.getBoundingClientRect().right <= quantia.x && quantia.fim <= unidade.getBoundingClientRect().right + 1,
      desalinhados: [['#months','#grace'], ['#rate','#date']].slice(0, raiz.clientWidth > 330 ? 2 : 1).filter(([a,b]) =>
        Math.abs(raiz.querySelector(a).closest('.box').getBoundingClientRect().top - raiz.querySelector(b).closest('.box').getBoundingClientRect().top) > 1),
      ativos: [...raiz.querySelectorAll('#termMain[aria-pressed=true], #expand[aria-pressed=true]')].map(e => e.id),
    }
  })
  await linhas.evaluateAll((els, antes) => els.forEach((el, i) => { el.open = antes[i] }), abertas)
  const { largura, cartoes, blocos } = geometria
  assert.ok(geometria.document <= largura+1, label + ': documento do Giro sem rolagem horizontal')
  assert.ok(geometria.campos >= 20, label + ': dados e encargos presentes')
  assert.deepEqual(geometria.menores, [], label + ': altura dos campos')
  assert.equal(geometria.prefixo, true, label + ': valor sem sobrepor o prefixo')
  assert.deepEqual(geometria.desalinhados, [], label + ': campos de cada linha alinhados')
  assert.deepEqual(geometria.ativos, ['termMain'])
  // Como no BNDES (28/12/2026): três colunas no computador, duas na tela média com o resultado à direita.
  // No celular o Resultado não aparece, e os dois cartões ficam um abaixo do outro.
  const [dados,encargos,resultado] = cartoes
  const mesmaLinha = (a, b) => Math.abs(a.y - b.y) < 2 && b.x >= a.fim
  if (geometria.janela >= 1152) {
    assert.ok(mesmaLinha(dados, encargos) && mesmaLinha(encargos, resultado), label + ': três quadros lado a lado')
    assert.ok(Math.abs(dados.largura - encargos.largura) < 2 && Math.abs(dados.largura - resultado.largura) < 2, label + ': colunas iguais')
  } else {
    assert.ok(encargos.y >= dados.base && Math.abs(dados.largura - encargos.largura) < 2, label + ': cartões empilhados sem sobreposição')
    if (geometria.janela > 760) assert.ok(mesmaLinha(dados, resultado), label + ': resultado à direita dos dados')
    else assert.equal(resultado.largura, 0, label + ': sem o quadro Resultado no celular')
  }
  for (let i = 1; i < blocos.length; i++) {
    assert.ok(blocos[i].y >= blocos[i-1].base, label + ': simulação, prazos, parcelas e cenários nessa ordem')
    assert.ok(Math.abs(blocos[i].largura - blocos[0].largura) < 2, label + ': quadros na largura dos cartões')
  }
  assert.equal(await tela.locator('input[type=range]').count(), 0, 'sem sliders no Capital de Giro')
}

async function ajudaGiro(page, directory) {
  const tela = telaGiro(page)
  const abrir = tela.locator('#simSettings > summary')
  await abrir.press('Enter')
  const regras = tela.locator('#rules')
  await regras.locator('summary').press('Enter')
  const texto = normalize(await regras.innerText())
  assert.match(texto, /dias corridos.*próximo dia útil/)
  assert.match(texto, /CET anual.*365 dias/)
  assert.ok(await regras.locator('a[href*="bcb.gov.br"]').count() > 0)
  assert.ok(await regras.locator('a[href*="bcb.gov.br"]').count() > 0)
  await page.screenshot({ path: path.join(directory, 'giro-help.png') })
  await regras.locator('summary').press('Enter')
  await abrir.press('Enter')
  // As premissas agora são expansíveis. O modo de apresentação é a janela modal.
  const apresentar = tela.locator('#showOperation')
  await apresentar.click()
  const dialog = tela.locator('#presentGiro')
  await dialog.waitFor()
  assert.equal(await dialog.evaluate(e => e.matches(':modal') && e.contains(document.activeElement)), true)
  assert.equal(await tela.locator('#amount').evaluate(e => { e.focus(); return e === document.activeElement }), false)
  for (const key of ['Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    assert.equal(await dialog.evaluate(e => e.matches(':modal') && (e.contains(document.activeElement) || document.activeElement === document.body)), true)
  }
  await page.screenshot({ path: path.join(directory, 'giro-apresentacao.png') })
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state:'hidden' })
  assert.equal(await apresentar.evaluate(e => e === document.activeElement), true, 'Escape devolve foco ao botão Apresentar')
}

async function assertWorkspace(page, section, label) {
  const geometry = await section.evaluate(element => {
    const main = element.closest('main.app'), box = element.getBoundingClientRect(), frame = main.getBoundingClientRect(), style = getComputedStyle(main)
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
    return { viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, main: frame.width, left: frame.x, available: main.clientWidth - padding, section: box.width, max: getComputedStyle(element).maxWidth }
  })
  assert.ok(geometry.document <= geometry.viewport + 1, `${label}: documento sem rolagem horizontal ${JSON.stringify(geometry)}`)
  // Pedido de 27/11/2026: até 1366 px (notebook) a calculadora ocupa a tela toda; acima disso fica em 1366 px, centralizada.
  const expected = Math.min(geometry.viewport, 1366)
  assert.ok(Math.abs(geometry.main - expected) <= 2 && Math.abs(geometry.left - (geometry.viewport - expected) / 2) <= 1, `${label}: main na largura da tela até 1366 px, centralizado acima disso ${JSON.stringify(geometry)}`)
  assert.ok(Math.abs(geometry.section - geometry.available) <= 2, `${label}: calculadora ocupa toda a área útil ${JSON.stringify(geometry)}`)
  assert.ok(geometry.max === 'none' || parseFloat(geometry.max) >= geometry.available, `${label}: sem limite estreito herdado`)

  const integrada = await section.locator('iframe.giro-simulador').count() > 0
  if (integrada) await verificarTelaGiro(page, label)
  const conteudo = integrada ? telaGiro(page) : section
  const controls = integrada ? null : await section.locator('input:not([type=checkbox]):not([type=hidden]):not(.date-br-native), select, textarea, .fi-help > button').evaluateAll(elements => elements.filter(element => element.getClientRects().length).map(element => {
    const rect = element.getBoundingClientRect()
    // Decisões de 11/11/2026 (Finame) e 18/11/2026 (todas as calculadoras): em tela de computador (acima de 1000px), os campos têm 36px;
    // o "?" e as telas menores seguem com 44px.
    const compact = innerWidth > 1000 && !element.closest('.fi-help')
    return { id: element.id || element.getAttribute('aria-label'), width: rect.width, height: rect.height, min: compact ? 36 : 44 }
  }))
  if (!integrada) assert.ok(controls.length > 0)
  if (!integrada) assert.deepEqual(controls.filter(control => control.height < control.min - .1 || control.width < control.min - .1), [], `${label}: campos e ? com a altura mínima combinada (44px; 36px nos campos em computador)`)
  const currencyOverlaps = await section.locator('.money-wrap').evaluateAll(elements => elements.filter(element => element.getClientRects().length).filter(element => {
    const input = element.querySelector('input'), prefix = element.querySelector('i')
    return input && prefix && prefix.getBoundingClientRect().right + 4 > input.getBoundingClientRect().left + parseFloat(getComputedStyle(input).paddingLeft)
  }).map(element => element.closest('label')?.textContent.trim() || element.querySelector('input')?.id))
  assert.deepEqual(currencyOverlaps, [], `${label}: prefixo monetário não sobrepõe o valor`)
  const checkboxes = await section.locator('input[type=checkbox]').evaluateAll(elements => elements.filter(element => element.getClientRects().length).map(element => ({ label: element.closest('label')?.textContent.trim(), height: element.closest('label')?.getBoundingClientRect().height || 0 })))
  assert.deepEqual(checkboxes.filter(control => control.height < 43.9), [], `${label}: checkbox possui rótulo com área de toque acessível`)

  const selectedContrast = await conteudo.locator(integrada ? '#termMain[aria-pressed="true"], #gradePrazos thead th.termChosen' : '.seg button[aria-pressed="true"]').evaluateAll(buttons => buttons.map(button => {
    const style = getComputedStyle(button)
    const luminance = color => {
      // color-mix() no Giro claro pode devolver color(srgb ...), com valores de 0 a 1.
      const escala = color.startsWith('color(srgb ') ? 1 : 255
      const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => {
        const channel = value / escala
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
      })
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
    }
    const foreground = luminance(style.color), background = luminance(style.backgroundColor)
    return { text: button.textContent.trim(), ratio: (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05) }
  }))
  assert.deepEqual(selectedContrast.filter(button => button.ratio < 4.5), [], `${label}: texto selecionado legível sobre seu fundo`)

  // Tables may be wider than the viewport only when a local scrolling region contains them.
  const escapedTables = await conteudo.locator('table').evaluateAll(tables => tables.filter(table => {
    const box = table.getBoundingClientRect()
    if (box.width <= document.documentElement.clientWidth) return false
    for (let parent = table.parentElement; parent; parent = parent.parentElement) {
      const overflow = getComputedStyle(parent).overflowX
      if ((overflow === 'auto' || overflow === 'scroll') && parent.scrollWidth > parent.clientWidth) return false
    }
    return true
  }).map(table => table.className))
  assert.deepEqual(escapedTables, [], `${label}: tabelas largas têm rolagem própria`)

  const explanations = await conteudo.locator('p').evaluateAll(paragraphs => paragraphs.filter(element => {
    if (element.closest('dialog, [role=tooltip], .sr-only, [hidden], [role=alert], .cx-error, .cg-notice, .desconto-notice, .lcd-warnings, [role=status]')) return false
    if (element.closest('.fm-premises')) return false // A ressalva tributária continua visível.
    if (element.closest('#terms details:not([open])')) return false // Conteúdo recolhido das premissas do Giro.
    const rect = element.getBoundingClientRect(), style = getComputedStyle(element)
    return rect.width > 2 && rect.height > 2 && style.visibility !== 'hidden' && style.display !== 'none' && element.textContent.replace(/\s+/g, ' ').trim().length > 180
  }).map(element => element.textContent.replace(/\s+/g, ' ').trim()))
  assert.deepEqual(explanations, [], `${label}: explicações extensas ficam nas ajudas`)
}

async function assertHelp(page, section, label, directory) {
  if (label === 'giro') return ajudaGiro(page, directory)
  const help = section.getByRole('button', { name: /^Ajuda: / }).first()
  assert.ok(await help.count(), `${label}: ajuda disponível`)
  // Tira o ponteiro de onde o último clique o deixou e espera a prévia anterior fechar (160 ms): se ele já estiver
  // sobre a ajuda, o hover não dispara a prévia.
  await page.mouse.move(0, 0); await page.waitForTimeout(300)
  await help.hover()
  const tooltip = page.getByRole('tooltip')
  await tooltip.waitFor()
  const title = (await help.getAttribute('aria-label')).replace(/^Ajuda: /, '')
  assert.ok((await tooltip.innerText()).includes(title), `${label}: preview pertence à ajuda acionada`)
  const box = await tooltip.boundingBox(), viewport = page.viewportSize()
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1, `${label}: tooltip cabe na tela`)
  await page.screenshot({ path: path.join(directory, `${label}-tooltip.png`) })
  await page.keyboard.press('Escape'); await tooltip.waitFor({ state: 'hidden' })
  assert.equal(await help.getAttribute('aria-expanded'), 'false')
  await help.click()
  const dialog = page.getByRole('dialog', { name: title, exact: true })
  await dialog.waitFor()
  assert.equal(await dialog.evaluate(element => element.matches(':modal')), true, `${label}: clique abre ajuda modal`)
  assert.equal(await dialog.evaluate(element => element === document.activeElement || element.contains(document.activeElement)), true, `${label}: ajuda recebe o foco`)
  // Native showModal makes the page inert without adding an inert attribute.
  // Prove that even a direct focus request cannot reach the background.
  assert.equal(await section.locator('.calc-back').first().evaluate(element => { element.focus(); return element === document.activeElement }), false, `${label}: fundo modal recusa foco`)
  for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    const focus = await dialog.evaluate(element => ({ inside: element === document.activeElement || element.contains(document.activeElement), body: document.activeElement === document.body, modal: element.matches(':modal') }))
    assert.equal(focus.modal, true, `${label}: ajuda permanece modal`)
    assert.ok(focus.inside || focus.body, `${label}: Tab não alcança um controle do fundo`)
    assert.equal(await section.locator(':focus').count(), 0, `${label}: nenhum controle de fundo está focado`)
    // Chromium exposes body while focus passes through browser chrome.
    // The following Tab must return to this dialog, never to the form.
    if (focus.body) {
      await page.keyboard.press('Tab')
      assert.equal(await dialog.evaluate(element => element === document.activeElement || element.contains(document.activeElement)), true, `${label}: Tab seguinte retorna à ajuda`)
    }
  }
  await page.screenshot({ path: path.join(directory, `${label}-help.png`) })
  await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' })
  assert.equal(await help.evaluate(element => element === document.activeElement), true, `${label}: Escape retorna ao ?`)
  assert.equal(await help.getAttribute('aria-expanded'), 'false')
  await page.keyboard.press('Tab')
  await page.mouse.move(0, 0)
}

async function fillScenario(page, section, route) {
  if (route === 'giro') {
    const giro = telaGiro(page)
    await exemploGiro(giro)
    await giro.locator('#date').fill('2026-11-06')
    await giro.locator('#firstDue').fill('2026-12-06')
    await conferirGiro(giro, giroOracle('price'))
    await giro.locator('#system').selectOption('sac')
    await conferirGiro(giro, giroOracle('sac'))
    const tabela = giro.locator('#gradePrazos table')
    const prazos = () => prazosGiro(giro)
    assert.deepEqual(await prazos(), [12, 24, 36, 48])
    assert.deepEqual((await tabela.locator('tr > :first-child').allTextContents()).slice(0, 5), ['Prazo (meses)', 'Taxa a.m.', 'Periodicidade', '1ª parcela', 'Juros totais'])
    await giro.locator('#expand').click()
    assert.deepEqual(await prazos(), Array.from({length: 49}, (_, i) => i + 12))
    await giro.locator('#termMain').click()
    assert.deepEqual(await prazos(), [12, 24, 36, 48])
    const coluna = tabela.locator('thead th[data-term="24"]')
    await coluna.hover()
    assert.deepEqual(await prazosGiro(giro, '.termChosen'), [12], 'passar o mouse preserva a seleção')
    await coluna.locator('label').click()
    assert.deepEqual(await prazosGiro(giro, '.termChosen'), [12, 24])
    assert.match(await giro.locator('#termImpact').innerText(), /parcela.*juros totais/i)
    await coluna.locator('label').click()
    assert.equal(await giro.locator('#termPreview').isVisible(), false)
    await conferirGiro(giro, giroOracle('sac'))
  } else if (route === 'conta-garantida') {
    assert.equal(await section.getByRole('button', { name: 'Tabela do mês', exact: true }).getAttribute('aria-pressed'), 'true')
    await section.locator('#cg-month').fill('2026-11')
    assert.equal(await section.locator('.cg-month-table tbody tr').count(), 30)
    const monthlyBounds = await section.locator('.cg-month-wrap').evaluate(el => ({ width: el.clientWidth, content: el.scrollWidth }))
    assert.ok(monthlyBounds.content <= monthlyBounds.width + 1, 'a tabela do mês cabe sem rolagem lateral')
    await section.getByRole('button', { name: 'Utilização única', exact: true }).click()
    assert.equal(await section.locator('#cg-status, #cg-rateBase, #cg-conversion').count(), 0)
    assert.equal(await section.getByText('Situação da operação', { exact: true }).count(), 0)
    // Abre sem vermelho; o erro de um campo só aparece depois de a pessoa passar por ele e sair.
    assert.equal(await section.locator('[aria-invalid=true], [role=alert]').count(), 0, 'abre sem campo em erro')
    assert.equal(await section.getByText('Preencha valor, taxa e prazo para ver o resultado.', { exact: true }).count(), 1)
    await page.locator('#cg-rate').focus(); await page.locator('#cg-rate').blur()
    assert.equal(await page.locator('#cg-rate').getAttribute('aria-invalid'), 'true', 'erro aparece ao sair do campo vazio')
    assert.equal(await page.locator('#cg-value').getAttribute('aria-invalid'), 'false', 'campo ainda não visitado segue sem erro')
    assert.equal(await section.getByText('Preencha ou corrija os campos sinalizados', { exact: false }).count(), 1)
    await section.getByLabel('Taxa de juros (% a.m.)', { exact: true }).fill('3') // nome padrão dos encargos no roteiro (21/11/2026)
    await page.locator('#cg-start').fill('2026-11-05')
    await page.locator('#cg-duration').fill('10')
    await page.locator('#cg-value').fill('100000')
    assert.ok(await page.locator('#cg-taxProfile').count(), 'enquadramento do IOF preservado')
    // Roteiro de 21/11/2026 (utilização única): respostas e "Do que é feito o custo", terminando no custo total.
    const shown = label => section.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd').first()
    const kpi = shown('Custo total')
    assert.match(await kpi.innerText(), /^R\$\s*1\.462,00$/)
    assert.match(await shown('Juros · 68,40%').innerText(), /^R\$\s*1\.000,00$/, '3% mensal proporcional a 10 dias')
    assert.match(await shown('IOF diário · 5,61%').innerText(), /^R\$\s*82,00$/)
    assert.match(await shown('IOF adicional · 25,99%').innerText(), /^R\$\s*380,00$/)
    // CET do art. 6º (Res. CMN 4.881/2020): sem limite, só o pedido; com limite, 30 dias sobre o limite em dias corridos/365.
    assert.equal(await section.getByText('Sem CET: informe o limite contratado', { exact: false }).count(), 1)
    assert.equal(await page.locator('#cg-limit').inputValue(), '', 'limite começa vazio')
    await page.locator('#cg-limit').fill('100000')
    // O CET aparece uma vez à vista, na resposta da taxa; as equivalências ficam na gaveta "Como calculamos o CET".
    await section.locator('.cg-more > summary').click()
    const cetKpi = section.locator('.cg-equiv > div', { has: page.locator('span', { hasText: /^CET \(art\. 6º · 30 dias sobre o limite\)$/ }) })
    const cetAnnual = Math.pow((100000 + 3000 + 100000 * 0.000082 * 30) / (100000 - 380), 365 / 30) - 1 // IOF adicional na liberação
    const pct2 = n => (n * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    assert.equal(normalize(await cetKpi.locator('b').innerText()), `${pct2(cetAnnual)}% a.a.`)
    assert.equal(normalize(await shown('Qual é a taxa efetiva').innerText()), `${pct2(cetAnnual)}% a.a.`)
    assert.match(await kpi.innerText(), /^R\$\s*1\.462,00$/, 'limite não muda o custo do período')
    // Tela limpa (21/11/2026): a regra do art. 6º fica no "?" de "Como calculamos o CET".
    await section.getByRole('button', { name: 'Ajuda: Como calculamos o CET', exact: true }).click()
    await page.getByRole('dialog').getByText('texto oficial conferido em 11/11/2026', { exact: false }).waitFor()
    await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' })
    // Resposta principal = custo total; "Quanto paga para cobrir" = valor utilizado + custo total.
    assert.match(normalize(await section.locator('.rt-answer-main dd').first().innerText()), /^R\$\s*1\.462,00$/)
    assert.match(normalize(await shown('Quanto paga para cobrir').innerText()), /^R\$\s*101\.462,00$/)
    // Roteiro de 21/11/2026 (substitui, na utilização única, o resultado ao lado de 18/11/2026): dados e resultado de cima
    // para baixo, na largura toda (a linha do tempo saiu no mesmo dia); demanda e encargos lado a lado só no computador largo.
    await page.evaluate(() => window.scrollTo(0, 0))
    assert.equal(await section.locator('.rt-timeline').count(), 0, 'sem linha do tempo')
    const [inputs, result] = [await section.locator('.cg-inputs').boundingBox(), await section.locator('.rt-result').boundingBox()]
    assert.ok(result.y >= inputs.y + inputs.height, 'dados e resultado nesta ordem')
    assert.ok(Math.abs(result.width - inputs.width) < 2, 'resultado na largura toda')
    const [demanda, encargos] = [await section.locator('.cg-inputs > .lm').boundingBox(), await section.locator('.cg-inputs > .cx-panel').boundingBox()]
    if (page.viewportSize().width >= 1200) assert.ok(encargos.x >= demanda.x + demanda.width && Math.abs(encargos.y - demanda.y) < 2, 'demanda e encargos lado a lado no computador largo')
    else assert.ok(encargos.y >= demanda.y + demanda.height, 'encargos abaixo da demanda')
    const curva = section.locator('h3#rm-titulo')
    assert.equal(await curva.count(), 1, 'utilização única tem apenas uma referência de mercado')
    await section.getByRole('button', { name: 'Comparar com parcelado', exact: true }).click()
    assert.equal(await curva.count(), 1, 'comparativo tem apenas uma referência de mercado')
    await curva.waitFor({ state: 'visible' })
    // Lançamentos por dia no roteiro (24/11/2026): dados e resultado de cima para baixo, como na utilização única.
    await section.getByRole('button', { name: 'Lançamentos por dia', exact: true }).click()
    assert.equal(await curva.count(), 1, 'lançamentos têm apenas uma referência de mercado')
    assert.equal(await section.locator('.rt-result').count(), 1, 'roteiro também nos lançamentos')
    assert.equal(await section.locator('.cg-result-col').count(), 0, 'sem o resultado ao lado')
    assert.equal(await section.getByLabel('Taxa do contrato (% a.m.)', { exact: true }).count(), 1)
    const [dadosL, resultadoL] = [await section.locator('.cg-inputs').boundingBox(), await section.locator('.rt-result').boundingBox()]
    assert.ok(resultadoL.y >= dadosL.y + dadosL.height, 'lançamentos: dados e resultado nesta ordem')
    await section.getByRole('button', { name: 'Tabela do mês', exact: true }).click()
    await section.locator('#cg-rate').fill('3')
    await section.getByRole('textbox', { name: 'Tomada em 05/11/2026', exact: true }).fill('100000')
    await section.getByRole('textbox', { name: 'Amortização em 10/11/2026', exact: true }).fill('40000')
    await section.getByRole('textbox', { name: 'Amortização em 15/11/2026', exact: true }).fill('60000')
    await section.getByRole('heading', { name: /^resultado estimado do período$/i }).waitFor({ state: 'visible' })
    assert.match(await section.locator('dl > div').filter({ has: page.getByText('Custo total', { exact: true }) }).locator('dd').first().innerText(), /1\.245,60/)
    await section.getByRole('button', { name: 'Utilização única', exact: true }).click()
  } else if (route === 'analise-desconto') {
    // A tela abre pelo prazo médio (24/11/2026): confere a largura como ela abre; o cenário fixo abaixo é do borderô título a título.
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, 'prazo médio sem rolagem lateral')
    await page.locator('#ad-titleMode').selectOption('titles')
    await page.locator('#ad-titleFeeMode').selectOption('total')
    assert.equal(await page.locator('#ad-iofAdditional, #ad-iofPaid, #ad-interest').count(), 0)
    await page.locator('#ad-lm-start').fill('2026-11-05')
    // Praça com busca (26/12/2026): mesma busca da Finame e da CPR, sem cortar a lista na moldura.
    await page.locator('.lm-details > summary').click()
    await page.locator('#ad-lm-praca').click()
    assert.equal(await page.locator('#ad-lm-praca-opcoes').evaluate(lista => {
      lista.scrollIntoView({ block: 'center' })
      const { left, bottom, width } = lista.getBoundingClientRect()
      return lista.contains(document.elementFromPoint(left + width / 2, bottom - 6))
    }), true, 'lista de praças inteira')
    await page.screenshot({ path: path.join(out, `praca-desconto-${page.viewportSize().width}.png`) })
    await page.locator('#ad-lm-praca').press('Escape')
    await page.locator('.lm-details > summary').click()
    await section.getByLabel('Vencimento contratual', { exact: true }).fill('2026-12-05')
    // The nested MoneyInput adds the currency prefix to the label's text.
    const nominal = section.getByLabel(/^Valor nominal total do grupo/)
    assert.equal(await nominal.count(), 1, 'um grupo de títulos no cenário fixo')
    await nominal.fill('225.600,43')
    assert.equal(await nominal.inputValue(), '225.600,43')
    await page.locator('#ad-operationRate').fill('1,83')
    assert.equal(await page.locator('#ad-convention').count(), 0)
    await page.locator('#ad-titleFeeTotal').fill('564,00')
    await page.locator('#ad-tac').fill('260,00')
    await page.locator('#ad-operations').fill('6')
    // Regra de 11/11/2026: 05/12/2026 é sábado, pago em 07/12 (32 dias corridos). Desconto comercial; IOF sobre nominal menos juros.
    const gross = 225600.43, days = 32, interest = gross * 0.0183 * days / 30
    const cost = interest + (gross - interest) * (0.0038 + days * 0.000082) + 564 + 260
    // Roteiro de 21/11/2026: custo, líquido e CET do desconto ficam no bloco "4 Resultado" (antes, nos quadrinhos do formulário).
    const kpis = section.locator('.rt-result')
    assert.ok(normalize(await kpis.innerText()).includes(brl(cost)))
    assert.ok(normalize(await kpis.innerText()).includes(brl(gross - cost)))
    assert.deepEqual((await kpis.locator('.rt-parts dt').allInnerTexts()).slice(0, 4), [
      'Juros · 66,23%', 'IOF · 21,37%', 'Tarifa dos títulos · 8,48%', 'TAC · 3,91%',
    ])
    // CET pelo art. 6º da Res. CMN 4.881 (texto oficial): 30 dias sobre o nominal; o prazo real (32 dias) aparece à parte.
    const pct = value => `${(value * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% a.a.`
    const cet30 = (rate, fees) => { const i = gross * rate; const net = gross - i - (gross - i) * (0.0038 + 30 * 0.000082) - fees; return (gross / net) ** (365 / 30) - 1 }
    assert.ok(normalize(await kpis.innerText()).includes(pct(cet30(0.0183, 824))), 'CET do desconto (art. 6º)')
    assert.ok(normalize(await kpis.innerText()).includes(`prazo real: ${pct((gross / (gross - cost)) ** (365 / days) - 1)}`), 'custo pelo prazo real')
    assert.equal(await section.locator('.desconto-paydate, #ad-giroIndividual, .dsc-giro-demanda').count(), 0)
    assert.match(await section.locator('.rm h4').innerText(), /Curva DI x pré \(B3\) · até 36 meses/)
    assert.match(await section.locator('.rm').innerText(), /Horizonte: próximos 36 meses/)
    const monthlyCost = 6 * cost
    assert.equal(await section.locator('.dsc-tables, .dsc-result-box .expandable-toggle').count(), 0)
    const row = section.locator('.dsc-values > div', { has: page.getByText('Custo total do desconto', { exact: true }) })
    assert.equal(normalize(await row.locator('b').innerText()), brl(monthlyCost))
    assert.ok(normalize(await section.locator('.dsc-comparison .dsc-equiv').innerText()).includes(pct(cet30(0.0183, 824))))
    assert.match(await section.locator('#ad-giroRate').inputValue(), /1,93/)
    assert.equal(await section.locator('#ad-giroPrincipal').inputValue(), '1.353.602,58')
    assert.match(normalize(await section.locator('.dsc-answer-main').innerText()), /Economia estimada com o parcelado/)
    // Roteiro de 21/11/2026 (substitui o resultado fixo ao lado, de 18/11/2026): a tela conta a operação de cima para baixo.
    // Dados e resultado do desconto (a linha do tempo saiu em 21/11/2026); só depois, a comparação com o giro, com a resposta abaixo das premissas.
    await page.evaluate(() => window.scrollTo(0, 0))
    const box = async selector => section.locator(selector).boundingBox()
    assert.equal(await section.locator('.rt-timeline').count(), 0, 'sem linha do tempo')
    const [form, outcome, compare, premises, answerBox] = [await box('.dsc-form'), await box('.rt-result'), await box('.dsc-compare-head'), await box('.dsc-inputs'), await box('.dsc-result-col')]
    assert.ok(outcome.y >= form.y + form.height, 'dados e resultado nesta ordem')
    assert.ok(Math.abs(outcome.width - form.width) < 2, 'resultado na largura toda')
    assert.ok(compare.y >= outcome.y + outcome.height && premises.y >= compare.y + compare.height && answerBox.y >= premises.y + premises.height, 'comparação com o giro depois do resultado do desconto')
    if (page.viewportSize().width >= 1200) {
      const [demanda, encargos] = [await box('.dsc-form > .lm'), await box('.dsc-form > .cx-panel')]
      assert.ok(encargos.x >= demanda.x + demanda.width && Math.abs(encargos.y - demanda.y) < 2, 'demanda e encargos lado a lado no computador largo')
    }
  } else if (route === 'finimp') {
    // Roteiro (21/11/2026): a tabela dos doze prazos fica recolhida depois do resultado.
    await section.locator('details.fi-table-drawer > summary').click()
    for (const [id, value] of [['fi-principal', '100000'], ['fi-a-rate', '6'], ['fi-a-flat', '1'], ['fi-b-rate', '8'], ['fi-b-flat', '0,5']]) await page.locator(`#${id}`).fill(value)
    const row = section.locator('tbody tr').nth(5)
    assert.match(await row.locator('.fi-cost').first().innerText(), /4\.000,00/)
    await page.locator('#fi-term').selectOption('180')
    const firstCost = section.locator('.rt-parts').first()
    assert.deepEqual(await firstCost.locator('dt').allInnerTexts(), ['Juros · 75,00%', 'Flat · 25,00%', 'Custo total'])
    await section.getByRole('checkbox', { name: 'Incluir TAC à vista' }).check()
    await page.locator('#fi-a-tac').fill('1000'); await page.locator('#fi-b-tac').fill('1500')
    await page.locator('#fi-tac-fx').fill('5')
    assert.match(await row.locator('.fi-cost').first().innerText(), /4\.200,00/)
    assert.match(await row.locator('td').nth(2).innerText(), /^R\$\s*1\.000,00$/)
    assert.deepEqual(await firstCost.locator('dt').allInnerTexts().then(labels => labels.map(normalize)), [
      'Juros · 71,43%', 'Flat · 23,81%', 'TAC à vista (R$ 1.000,00) · 4,76%', 'Custo total',
    ])
  } else if (route === 'bndes-selic-lcd') {
    await section.getByRole('button', {name:'Colar cronograma em texto',exact:true}).click()
    for (const [id, value] of [['principal', '100000'], ['contract', '2026-11-04'], ['release', '2026-11-05'], ['selic', '14'], ['ld1', '0,5'], ['fixing', '2026-11-04'], ['source', 'Contrato de teste QA'], ['bndes', '1'], ['intermediation', '0'], ['agent', '2'], ['schedule', '2026-12-07; 21; C\n2027-01-05; 20; A\n2027-02-05; 23; A'], ['schedule-source', 'Cronograma sintético QA, vencimentos úteis ajustados']]) await page.locator(`#lcd-${id}`).fill(value)
    for (const checkbox of await section.getByRole('checkbox').all()) await checkbox.check()
    if (await section.locator('details[data-painel="Memória de cálculo"]').count()) await section.locator('details[data-painel="Memória de cálculo"] > summary').click()
    try { await section.locator('.lcd-table').waitFor({ timeout: 5000 }) } catch (error) {
      throw new Error(`Cenário LCD não calculou: ${(await section.locator('[role=status], [role=alert]').allInnerTexts()).map(normalize).join(' | ')}`, { cause: error })
    }
    assert.equal(await section.locator('.lcd-table tbody tr').count(), 3)
    assert.match(await section.locator('.lcd-table tbody tr').last().locator('td').last().innerText(), /^R\$\s*0,00$/)
    // CET pela Res. CMN 4.881 (sem Selic) e custo com a Selic do cenário, ambos visíveis sem abrir ajuda.
    // IOF padrão PJ geral (zero só com enquadramento confirmado, Decreto 6.306/2007, art. 8º): 0,38% × R$ 100 mil = R$ 380,00
    // + 0,0082% ao dia × R$ 50 mil × (61 + 92) dias = R$ 627,30, cobrados na liberação.
    assert.equal(await section.locator('#lcd-iof').inputValue(), 'pj')
    const cet = normalize(await section.locator('.lcd-cet').innerText())
    assert.match(cet, /IOF na liberação[\s?]*R\$\s*1\.007,30 R\$\s*380,00 adicional \+ R\$\s*627,30 diário/i)
    assert.match(cet, /CET · parte fixa \(regra do BC\)[\s?]*8,61% a\.a\. LD1 \+ remunerações, sem Selic · líquido R\$\s*98\.992,70/i)
    assert.match(cet, /Custo com Selic projetada[\s?]*23,72% a\.a\./i)
  } else if (route === 'finame-materiais') {
    await section.locator('.bndes-flow-callout').waitFor()
    assert.equal(await section.locator('#fm-finame-eligible, #fm-sis, #fm-comp, #fm-lib, #fm-fgi-inc').count(), 0)
    // Premissa do IOF dita uma vez, nos Encargos: a linha fica à vista e a base legal, no "?" (desenho de 28/12/2026).
    const eligibilityWarning = section.locator('.bq-iof')
    assert.equal(await eligibilityWarning.isVisible(), true, 'isenção do IOF à vista, com a base legal no "?"')
    assert.match(await eligibilityWarning.innerText(), /IOF[\s\S]*Zero no Finame/)
    for (const label of ['Taxa final a.a.', '1ª parcela', 'Valor líquido', 'Custo total', 'Total pago', 'CET estimado a.a.']) assert.equal(await section.locator('.fm-cen-grade th[scope=row]').filter({ hasText: label }).first().isVisible(), true, label)
    assert.equal(await section.locator('.fm-hero').count(), 0, 'sem comparação não há faixa vazia')
    await section.locator('#bq-parcelas > summary').click()
    assert.equal(await section.locator('.fm-tabela tbody tr:not(.fm-liberacao)').count(), 48) // prazo padrão de 48 meses (18/11/2026)
    assert.match(await section.locator('.fm-tabela tbody tr').last().locator('td').last().innerText(), /^0,00$/)
  }
}

const workspaceRoutes = {
  '': '.cx-tile',
  'comparador-credito': '#credit-shared-value',
  'emprestimo-4131': '#e4-valor',
  'cbs-caixa': '#cbs-revenue',
  'finame-materiais': '#fm-valor',
  'bndes-credito-tfb': '#tfb-heading',
  'bndes-tlp-exigivel': '#tlp-heading',
  'bndes-selic-lcd': '#lcd-heading, #lcd-title',
  'conta-garantida': '#cg-rate',
  'finimp': '#fi-currency',
  'giro': 'iframe.giro-simulador',
  'analise-desconto': '#ad-lm-start',
}

// Prova do catálogo agrupado nos dois temas, usando o mesmo artifact das calculadoras.
async function assertGroupedCatalog(browser, report, failures) {
  const expected = [
    // Desde 25/11/2026 as três mais usadas ficam em destaque no topo e saem dos grupos.
    ['Mais usadas', ['BNDES', 'Necessidade do Cliente', 'Capital de Giro', 'Ciclo financeiro']],
    ['Crédito e capital de giro', ['CDC', 'CPR', 'Conta Garantida', 'Análise de desconto']],
    ['Crédito internacional', ['FINIMP', 'Empréstimo externo (4131)', 'Câmbio futuro']],
    ['Planejamento e análise', ['Faturamento', 'Caixa mínimo', 'Dividendos via empréstimo', 'Reforma tributária · caixa']],
    ['Investimentos', ['Investimentos']],
  ]
  for (const width of widths) for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width, height: 950 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const label = `catálogo agrupado ${width}px ${theme}`
    const screenshot = path.join(out, `catalogo-grupos-${width}-${theme}.png`)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await fixtures(page)
      await page.route('**/curves.json*', route => route.abort())
      await page.goto(base + '/#calculadora')
      const catalog = page.locator('.calc-catalog')
      await catalog.locator('.calc-catalog-group').first().waitFor()
      await settleLayout(page)
      const state = await catalog.evaluate(element => {
        const rect = element.getBoundingClientRect()
        return {
          theme: document.documentElement.dataset.theme,
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
          left: rect.left, right: rect.right,
          groups: [...element.querySelectorAll('.calc-catalog-group')].map(group => {
            const heading = group.querySelector('h3')
            return {
              title: heading.textContent.trim(),
              labelled: group.getAttribute('aria-labelledby') === heading.id,
              headingBottom: heading.getBoundingClientRect().bottom,
              cards: [...group.querySelectorAll('.cx-tile')].map(button => {
                const r = button.getBoundingClientRect()
                return { title: button.querySelector('b').textContent.trim(), left:r.left, right:r.right, top:r.top, width:r.width, height:r.height,
                  clipped: button.scrollWidth > button.clientWidth + 1 }
              }),
            }
          }),
        }
      })
      assert.equal(state.theme, theme, label + ': tema aplicado')
      assert.deepEqual(state.groups.map(g => [g.title, g.cards.map(c => c.title)]), expected, label + ': itens, ordem e agrupamentos completos')
      assert.ok(state.document <= state.viewport + 1 && state.left >= -1 && state.right <= state.viewport + 1, label + ': catálogo sem corte horizontal')
      for (const group of state.groups) {
        assert.ok(group.labelled, label + ': título acessível')
        for (const card of group.cards) {
          assert.ok(card.left >= state.left - 1 && card.right <= state.right + 1 && !card.clipped, label + ': cartão legível ' + card.title)
          assert.ok(card.width >= 44 && card.height >= 44, label + ': alvo de toque ' + card.title)
          assert.ok(card.top >= group.headingBottom, label + ': título antes dos cartões')
        }
        if (width === 320 || width === 390) {
          assert.equal(new Set(group.cards.map(c => Math.round(c.left))).size, 1, label + ': coluna única no celular')
        }
      }
      assert.equal(await catalog.getByRole('link', { name: 'Taxas BNDES · consultar séries e históricos', exact:true }).getAttribute('href'), '#bndes')
      await catalog.getByRole('button', { name:'BNDES: abrir calculadora', exact:true }).focus()
      assert.equal(await catalog.getByRole('button', { name:'BNDES: abrir calculadora', exact:true }).evaluate(el => el === document.activeElement), true, label + ': foco por teclado')
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({ path:screenshot, fullPage:true })
      if (width === 390 || width === 1440) {
        await catalog.getByRole('button', { name: 'Caixa mínimo: abrir calculadora', exact: true }).click()
        const caixa = page.getByRole('region', { name: 'Caixa mínimo', exact: true })
        await caixa.getByRole('heading', { name: 'Caixa mínimo', exact: true }).waitFor()
        assert.equal(new URL(page.url()).hash, '#calculadora/caixa-minimo', label + ': endereço próprio de Caixa mínimo')
        assert.equal(await caixa.getByRole('heading', { level: 3 }).count(), 4, label + ': quatro etapas da simulação')
        await caixa.getByRole('button', { name: 'Voltar para a lista de calculadoras', exact: true }).click()
        await catalog.getByRole('button', { name: 'Investimentos: abrir calculadora', exact: true }).click()
        const investimentos = page.getByRole('region', { name: 'Investimentos', exact: true })
        await investimentos.getByRole('region', { name: 'Ativos em comparação' }).waitFor()
        await investimentos.getByRole('searchbox', { name: 'Buscar ativo' }).waitFor()
        for (const name of ['Comparar ativos', 'Consultar fundos', 'Simular carteira', 'CDB, fundos e ações']) {
          assert.equal(await investimentos.getByRole('button', { name, exact: true }).count(), 0, label + ': modo removido ' + name)
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label + ': investimentos sem rolagem lateral')
        await page.screenshot({ path: path.join(out, `investimentos-${width}-${theme}.png`), fullPage: true })
        // Favoritos antigos devem voltar ao catálogo, não renderizar a calculadora retirada.
        await page.goto(base + '/#calculadora/cdi-dolar')
        await page.reload()
        await catalog.getByRole('heading', { name: 'Calculadoras', exact: true }).waitFor()
        assert.ok(await catalog.getByRole('button', { name: 'Câmbio futuro: abrir calculadora', exact: true }).isVisible(), label + ': catálogo disponível no endereço antigo')
        assert.equal(await catalog.getByRole('button', { name: 'CDI x Dólar: abrir calculadora', exact: true }).count(), 0, label + ': cartão retirado')
        assert.equal(await page.locator('#cd-heading').count(), 0, label + ': formulário retirado')
      }
      assert.deepEqual(errors, [], label + ': sem erros do navegador')
      report.push({ route:'catalogo-grupos', width, theme, status:'pass', screenshot:path.basename(screenshot) })
    } catch (error) {
      await page.screenshot({ path:screenshot, fullPage:true }).catch(() => {})
      report.push({ route:'catalogo-grupos', width, theme, status:'fail', message:error.message })
      failures.push(label + ': ' + error.message)
    } finally { await page.close() }
  }
}

async function assertComparatorFamily(browser) {
  for (const width of [390, 820, 1440]) for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width, height: 950 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
    try {
      await fixtures(page)
      await page.goto(base + '/#resumo')
      if (width < 1000) {
        await page.getByRole('navigation', { name: 'Seções', exact: true }).getByRole('button', { name: 'Calculadoras', exact: true }).click()
      } else {
        // O App monta só depois do fetch assíncrono da trava (manutencao.json):
        // aguardar o primeiro botão do topbar antes de medir, senão
        // evaluateAll resolve com zero botões (0 linhas) em vez de medir.
        await page.locator('.topbar-tabs > button').first().waitFor()
        const navigationRows = await page.locator('.topbar-tabs > button, .topbar-tabs > .more-tab > button').evaluateAll(buttons =>
          new Set(buttons.map(button => Math.round(button.getBoundingClientRect().top))).size
        )
        assert.equal(navigationRows, 1, 'navegação do desktop mantém as seis abas e Mais na mesma linha a 1440px')
        await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('button', { name: 'Calculadoras', exact: true }).click()
      }
      await page.locator(workspaceRoutes['']).first().waitFor()
      for (const [route, anchor] of Object.entries(workspaceRoutes)) {
        if (route) await page.goto(base + '/#calculadora/' + route)
        await page.locator(anchor).first().waitFor()
        if (route === 'giro') {
          const giro = page.locator('.giro-screen')
          await assertWorkspace(page, giro, `Capital de Giro · ${width}px · ${theme}`)
          if (width === 390 || width === 1440) await page.screenshot({ path: path.join(out, `giro-${width}-${theme}.png`), fullPage: true })
          continue
        }
        const heading = page.locator('main.app-calculators .bw > .bw-heading h2').first()
        await heading.waitFor()
        const style = await heading.evaluate(element => {
          const workspace = element.closest('.bw')
          const css = getComputedStyle(workspace)
          const sample = document.createElement('span')
          sample.hidden = true
          sample.style.backgroundColor = 'var(--bw-soft)'
          workspace.append(sample)
          const surfaceColor = getComputedStyle(sample).backgroundColor
          sample.remove()
          return {
            border:css.borderTopWidth,
            surfaceColor,
            background:css.backgroundColor,
            telaBndes:!!workspace.querySelector('.cx-finame.bq')?.getClientRects().length,
            theme:document.documentElement.dataset.theme,
            width:workspace.getBoundingClientRect().width,
            viewport:document.documentElement.clientWidth,
            document:document.documentElement.scrollWidth,
            headingWidth:element.getBoundingClientRect().width,
          }
        })
        const description = `${route || 'catálogo'} · ${width}px · ${theme}`
        assert.equal(style.theme, theme, description + ': tema aplicado')
        assert.equal(style.border, '1px', description + ': moldura compartilhada')
        assert.notEqual(style.surfaceColor, 'rgba(0, 0, 0, 0)', description + ': cor da superfície definida')
        // Desenho aprovado em 28/12/2026: as linhas do BNDES usam o fundo do Capital de Giro (--p-bg), com os quadros por cima.
        const fundo = style.telaBndes ? (theme === 'dark' ? 'rgb(5, 5, 5)' : 'rgb(244, 244, 244)') : style.surfaceColor
        assert.equal(style.background, fundo, description + ': fundo renderizado usa a superfície da família')
        assert.ok(style.document <= style.viewport + 1 && style.headingWidth <= style.width, description + ': conteúdo contido na tela')
        if (route === 'comparador-credito') {
          const overlaps = await page.locator('#credit-shared-value').evaluate(input => {
            const prefix = input.parentElement.querySelector('i')
            return prefix.getBoundingClientRect().right + 4 > input.getBoundingClientRect().left + parseFloat(getComputedStyle(input).paddingLeft)
          })
          assert.equal(overlaps, false, description + ': prefixo monetário separado do valor')
        }
        if ((width === 390 && theme === 'dark') || (width === 1440 && theme === 'light')) {
          await page.screenshot({ path:path.join(out, `família-${route || 'catalogo'}-${width}-${theme}.png`) })
        }
        if (width === 390 && route === 'emprestimo-4131') {
          const geometry = await page.locator('#e4-convertido').evaluate(converted => ({
            principal:converted.closest('.fm-group-fields').querySelector('#e4-valor').getBoundingClientRect().width,
            converted:converted.getBoundingClientRect().width,
          }))
          assert.ok(geometry.converted >= 240 && Math.abs(geometry.converted - geometry.principal) <= 2,
            `${description} ${JSON.stringify(geometry)}: valor convertido usa a linha inteira no celular`)
        }
        if (width === 1440 && route === 'emprestimo-4131') {
          // Roteiro de 21/11/2026: demanda e encargos lado a lado; resultado e atingir meta abaixo, na largura toda (sem linha do tempo).
          const geometry = await page.locator('.e4 .fm-input-panel > .cx-form').evaluate(form => {
            const screen = form.closest('.e4')
            const box = selector => screen.querySelector(selector).getBoundingClientRect()
            const [operation, charges, result, meta] = ['.fm-operation', '.e4-encargos', '#fm-result', '.e4-meta'].map(box)
            return {
              available:form.clientWidth,
              used:charges.right - operation.left,
              topGap:Math.abs(charges.top - operation.top),
              operation:operation.width, charges:charges.width, result:result.width, meta:meta.width,
              inOrder:result.top >= Math.max(operation.bottom, charges.bottom) && meta.top >= result.bottom,
              select:box('#e4-meta-kind').width,
              value:box('#e4-meta').width,
            }
          })
          const details = `${description} ${JSON.stringify(geometry)}`
          assert.ok(geometry.topGap <= 1 && Math.abs(geometry.used - geometry.available) <= 2 && Math.abs(geometry.operation - geometry.charges) <= 2, details + ': demanda e encargos lado a lado, na largura útil')
          for (const block of ['result', 'meta']) {
            assert.ok(Math.abs(geometry[block] - geometry.available) <= 2, details + ': ' + block + ' ocupa a largura útil')
          }
          assert.ok(geometry.inOrder, details + ': resultado e atingir meta abaixo dos dados, nesta ordem')
          assert.ok(geometry.select >= 160 && geometry.value >= 120, details + ': campos da meta têm largura de leitura')
        }
        if (width === 1440 && route === 'finame-materiais') {
          // Desenho aprovado em 28/12/2026: Dados, Encargos e Resultado lado a lado e a comparação abaixo, em largura total.
          const geometry = await page.locator('.cx-finame .bq-tela').evaluate(tela => {
            const box = selector => { const { left, right, top, bottom, width } = tela.querySelector(selector).getBoundingClientRect(); return { left, right, top, bottom, width } }
            return { largura: tela.getBoundingClientRect().width, colunas: box('.bq-colunas'), dados: box('.fm-operation'), encargos: box('.fm-costs'), resultado: box('#bq-resultado'), cenarios: box('.fm-cenarios') }
          })
          const details = `${description} ${JSON.stringify(geometry)}`
          assert.ok(geometry.encargos.left >= geometry.dados.right && geometry.resultado.left >= geometry.encargos.right && Math.abs(geometry.resultado.top - geometry.dados.top) <= 1, details + ': três quadros lado a lado')
          assert.ok(geometry.cenarios.top >= geometry.colunas.bottom - 1 && Math.abs(geometry.cenarios.width - geometry.largura) <= 2, details + ': comparação abaixo e em largura total')
        }
      }
      console.log(`PASS família visual do Comparador · ${width}px · ${theme}`)
    } finally {
      await page.close()
    }
  }
}

async function assertCambioFuturoJornada(browser) {
  for (const [width, theme] of [[320, 'dark'], [1440, 'light']]) {
    const page = await browser.newPage({ viewport: { width, height: 950 }, colorScheme: theme, serviceWorkers: 'block' })
    try {
      await page.goto(`${base}/#calculadora/cambio-futuro/euro-yuan`)
      const jornada = page.locator('.cf-j')
      await jornada.getByRole('heading', { name: '3. Resultado · Bullet' }).waitFor()
      assert.equal(await jornada.locator('#cf-j-quantidade').count(), 0, 'bullet não mostra quantidade')
      assert.equal(await jornada.locator('.cf-quote input').count(), 0, 'resultado é somente leitura')
      const preencher = (id, value) => jornada.locator('#cf-j-' + id).fill(value)
      await preencher('inicio', '2026-11-16')
      await preencher('1-venc', '2027-11-16')
      await preencher('1-principal', '100.000,00')
      await preencher('1-juros', '11.229,01')
      assert.equal(await jornada.locator('#cf-j-total-usd').innerText(), '—')
      for (const [id, value] of Object.entries({ '1-spot-USD': '5,9160', '1-futuro-USD': '6,5027', '1-spot-EUR': '6,4933', '1-futuro-EUR': '7,2529' })) await preencher(id, value)
      assert.equal(normalize(await jornada.locator('#cf-j-total-usd').innerText()), 'R$ 723.288,88')
      assert.equal(normalize(await jornada.locator('#cf-j-total-alvo').innerText()), 'R$ 735.008,66')
      assert.equal(await jornada.locator('#cf-j-cet-usd-anual').innerText(), '—')
      await preencher('liquido', '586.600,00')
      assert.equal(await jornada.locator('#cf-j-cet-usd-anual').innerText(), '23,30%')
      assert.equal(await jornada.locator('#cf-j-cet-usd-mensal').innerText(), '1,76%')
      await settleLayout(page)
      await assertWorkspace(page, jornada, `Cotação bullet ${width} ${theme}`)
      await jornada.locator('#cf-j-modalidade').selectOption('parcelado')
      assert.equal(await jornada.locator('#cf-j-quantidade').inputValue(), '1')
      assert.equal(await jornada.locator('.cf-quote thead th').count(), 2)
      await jornada.locator('#cf-j-quantidade').selectOption('5')
      for (const matriz of await jornada.locator('.cf-j-matriz').all()) {
        assert.equal(await matriz.locator('thead th').count(), 6, 'cinco parcelas em colunas')
        assert.ok(await matriz.locator('thead th').last().evaluate(el => el.offsetLeft > el.parentElement.firstElementChild.offsetLeft))
      }
      assert.equal(await jornada.locator('#cf-j-total-usd').innerText(), '—')
      assert.equal(await jornada.locator('#cf-j-1-futuro-USD').inputValue(), '', 'a troca de modalidade invalida a cotação')
      await preencher('1-futuro-USD', '6,51')
      await preencher('1-venc', '2027-11-17')
      assert.equal(await jornada.locator('#cf-j-1-futuro-USD').inputValue(), '', 'mudança de vencimento limpa a cotação')
      await assertWorkspace(page, jornada, `Cotação parcelada ${width} ${theme}`)
      await jornada.getByRole('link', { name: 'Comparar cenários com e sem trava' }).click()
      await page.locator('.cf-cenario').waitFor()
      console.log(`PASS Jornada de cotação do câmbio futuro ${width} ${theme}`)
    } finally { await page.close() }
  }
}

async function assertCambioFuturoFluxo(browser) {
  for (const [width, theme] of [[320, 'dark'], [1440, 'light']]) {
    const page = await browser.newPage({ viewport: { width, height: 950 }, colorScheme: theme, serviceWorkers: 'block' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await page.goto(`${base}/#calculadora/cambio-futuro`)
      const fluxo = page.locator('.cf-f')
      await fluxo.getByRole('heading', { name: '3. Parcelas e fluxo em R$' }).waitFor()
      const preencher = (id, value) => fluxo.locator('#cf-f-' + id).fill(value)
      // Bullet da planilha de Fernando (26/11/2026).
      // A data de início não aparece; os atalhos do topo e as colunas extras saíram (pedidos de 27/11/2026).
      assert.equal(await fluxo.locator('#cf-f-inicio').count(), 0)
      assert.equal(await fluxo.locator('.cf-j-links').count(), 0)
      assert.deepEqual((await fluxo.locator('.cf-f-matriz thead th').allInnerTexts()).map(normalize),
        ['Prazo (dias)', 'Principal USD', 'Vencimento', 'Juros total USD', 'Câmbio futuro (R$/USD)', 'Fluxo em R$'])
      for (const [id, value] of Object.entries({ valor: '100000', allin: '11,20', externa: '6,6581', local: '2,3204', spot: '5,916', '1-prazo': '361', '1-futuro': '6,5027' })) await preencher(id, value)
      await fluxo.locator('#cf-f-valor').blur()
      assert.equal(await fluxo.locator('#cf-f-valor').inputValue(), '100.000,00', 'número no padrão brasileiro ao sair do campo')
      assert.equal(await fluxo.locator('#cf-f-ir').inputValue(), '2,2194')
      assert.equal(normalize(await fluxo.locator('#cf-f-1-fc').innerText()), 'R$ 723.288,88')
      assert.equal(await fluxo.locator('#cf-f-periodo').innerText(), '26,69%')
      // Colando a linha do bullet, o início vira 13/11/2026 e a TIR fica a da planilha.
      await preencher('colar', '361\t09/11/2027\t100.000,00\t100.000,00\t6.676,59\t2.225,57\t2.326,85\t111.229,01')
      assert.ok((await fluxo.locator('.cf-f-matriz').innerText()).includes('13/11/2026'))
      assert.equal(normalize(await fluxo.locator('#cf-f-1-juros').innerText()), '11.229,01')
      assert.equal(normalize(await fluxo.locator('#cf-f-1-fc').innerText()), 'R$ 723.288,88')
      assert.equal(await fluxo.locator('#cf-f-tir').innerText(), '27,43%')
      await settleLayout(page)
      await assertWorkspace(page, fluxo, `Câmbio futuro bullet ${width} ${theme}`)
      // Tabela da mesa colada do Excel (A10:H13 da foto de Fernando): abre as 4 parcelas e preenche taxas, prazos e amortizações.
      await preencher('colar', ['91\t22/02/2027\t25.000,00\t100.000,00\t1.553,77\t517,92\t497,31\t27.569,01',
        '182\t24/05/2027\t25.000,00\t75.000,00\t1.165,33\t388,44\t372,99\t26.926,75',
        '273\t23/08/2027\t25.000,00\t50.000,00\t776,89\t258,96\t248,66\t26.284,50',
        '361\t19/11/2027\t25.000,00\t25.000,00\t375,64\t125,21\t120,23\t25.621,08'].join('\n'))
      assert.equal(await fluxo.locator('.cf-f-matriz tbody tr').count(), 5, 'início e quatro parcelas')
      assert.equal(await fluxo.locator('#cf-f-externa').inputValue(), '6,1468')
      assert.equal(await fluxo.locator('#cf-f-local').inputValue(), '1,9674')
      assert.equal(await fluxo.locator('#cf-f-4-prazo').inputValue(), '361')
      assert.ok((await fluxo.locator('.cf-f-matriz').innerText()).includes('23/11/2026'))
      assert.equal(await fluxo.locator('#cf-f-valor').inputValue(), '100.000,00')
      assert.equal(await fluxo.locator('#cf-f-ir').inputValue(), '2,0489')
      assert.equal(await fluxo.locator('#cf-f-1-futuro').inputValue(), '', 'o câmbio futuro do bullet não passa para a parcela de 91 dias')
      assert.equal(await fluxo.locator('#cf-f-tir').innerText(), '—')
      for (const n of [1, 2, 3, 4]) await preencher(n + '-futuro', '6,5')
      assert.equal(normalize(await fluxo.locator('#cf-f-4-juros').innerText()), '621,08', '25.000,00 + 621,08 = parcela da foto')
      assert.notEqual(await fluxo.locator('#cf-f-tir').innerText(), '—')
      await assertWorkspace(page, fluxo, `Câmbio futuro quatro parcelas coladas ${width} ${theme}`)
      await page.screenshot({ path: path.join(out, `cambio-futuro-fluxo-${width}-${theme}.png`), fullPage: true })
      assert.deepEqual(errors, [])
      console.log(`PASS Câmbio futuro com fluxo e TIR base 252 ${width} ${theme}`)
    } finally { await page.close() }
  }
}

async function assertCambioFuturoCenario(browser) {
  const now = Date.parse('2026-11-20T15:00:00Z')
  const t = iso => Date.parse(iso + 'T19:00:00Z')
  const normalizeMoney = value => value.replace(/\s/g, '')
  for (const width of [320, 1440]) for (const theme of ['dark', 'light']) {
    const page = await browser.newPage({ viewport: { width, height: 950 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('dialog', dialog => dialog.accept())
    try {
      await fixtures(page)
      const holidaySpot = theme === 'dark'
      // Exerce as duas condições: CNH offshore aceito e CNY onshore rejeitado.
      const cnhSource = theme === 'dark' ? 'CNH' : 'CNY'
      await page.route('**/quotes.json*', route => route.fulfill({ json: { source: 'AwesomeAPI', generatedAt: now, quotes: {
        USDBRL: { bid: 5.71, ask: 5.72, high: 5.75, low: 5.65, timestamp: Date.parse(holidaySpot ? '2026-11-20T14:55:00Z' : '2026-11-19T21:04:00Z') / 1000, pctChange: 0 },
        EURBRL: { bid: 6.55, ask: 6.56, high: 6.60, low: 6.50, timestamp: Date.parse('2026-11-19T21:04:00Z') / 1000, pctChange: 0 },
      } } }))
      await page.route('**/intraday.json*', route => route.fulfill({ json: { source: 'AwesomeAPI (coleta central a cada 5 min)', generatedAt: now - 60000, resolution: '5 min', series: {
        USD: { points: [[Date.parse('2026-11-19T21:08:00Z'), 5.7051], [Date.parse('2026-11-20T14:55:00Z'), 5.71]] },
      } } }))
      await page.route('**/history.json*', route => route.fulfill({ json: { source: 'AwesomeAPI', generatedAt: now - 60000, series: {
        USD: { source: 'USD', points: [{ t: t('2026-08-25'), bid: 5.60 }, { t: t('2026-11-12'), bid: 5.70 }, { t: t('2026-11-19'), bid: 5.71 }] },
        EUR: { source: 'EUR', points: [{ t: t('2026-08-25'), bid: 6.42 }, { t: t('2026-11-12'), bid: 6.65 }, { t: t('2026-11-19'), bid: 6.55 }] },
        CNH: { source: cnhSource, points: [{ t: t('2026-11-12'), bid: .85 }, { t: t('2026-11-19'), bid: .86 }] },
      } } }))
      await page.clock.setFixedTime(new Date(now))
      if (width === 1440) {
        await page.goto(`${base}/#resumo`)
        const tape = page.getByRole('region', { name: 'Cotações e juros de referência', exact: true })
        for (const code of ['USD', 'EUR']) {
          const flag = tape.locator('.tape-set:not([aria-hidden]) .tape-fx-label').filter({ hasText: code + '/BRL' }).locator('.flag')
          await flag.waitFor({ state: 'visible' })
          assert.equal(await flag.getAttribute('aria-hidden'), 'true')
          assert.equal(await flag.locator('svg').count(), 1)
        }
        assert.equal(await tape.locator('.tape-set:not([aria-hidden]) .tape-fx-label').count(), 2)
      }
      await page.goto(`${base}/#calculadora/cambio-futuro/cenarios`)
      const section = page.locator('section.cf-cenario')
      await section.getByRole('heading', { name: 'Câmbio futuro', exact: true }).waitFor()
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
      assert.equal(await section.locator('#cf-c-inicio').inputValue(), '20/11/2026')
      assert.equal(await section.locator('#cf-c-p1-cenario').inputValue(), '')
      assert.equal(await section.getByRole('button', { name: 'Copiar resumo', exact: true }).count(), 0, 'sem totais, não oferece texto para cliente')
      assert.equal(await section.locator('#cf-c-moeda').inputValue(), 'USD')
      assert.equal(await section.locator('#cf-c-trava-moeda').inputValue(), 'USD')
      await section.getByText(holidaySpot ? 'Compra indicativa · 19/11/2026 às 18:08' : 'Compra indicativa · 19/11/2026 às 18:04', { exact: true }).waitFor()
      assert.equal(await page.locator('.tape .tape-fx-label').count(), 0, 'bandeiras na faixa só na página inicial')
      assert.equal(await section.locator('#cf-c-p1-trava').inputValue(), '', 'indicativo não preenche cotação')
      assert.equal(await section.locator('#cf-c-p1-cenario').inputValue(), '', 'indicativo não preenche cenário')
      for (const [title, words] of [
        ['Moedas e cotação indicativa', /AwesomeAPI.*trocar/is],
        ['Parcelas e cotações', /vencimento.*Sem o cenário/s],
        ['Resultado da comparação', /Preencha todas as parcelas.*Soma nominal/s],
      ]) {
        const help = section.getByRole('button', { name: 'Ajuda: ' + title, exact: true })
        await help.click()
        const modal = page.getByRole('dialog', { name: title, exact: true })
        assert.match(await modal.innerText(), words)
        if (title === 'Moedas e cotação indicativa') {
          const quoteDetail = holidaySpot ? /Compra indicativa: R\$ 5,7051\/USD/i : /Última faixa à vista.*5,7100.*5,7200\/USD/i
          await modal.getByText(quoteDetail).waitFor()
          assert.doesNotMatch(await section.innerText(), /5,7051|5,7100/, 'valor fica apenas no ?')
        }
        await page.keyboard.press('Escape')
        assert.equal(await modal.count(), 0)
      }
      assert.doesNotMatch(await section.innerText(), /Preencha todas as parcelas|Soma nominal das parcelas|As cotações são de cada vencimento/)
      const previous = section.getByRole('link', { name: 'Simular TIR da parcela em USD', exact: true })
      assert.equal(await previous.isVisible(), true)
      assert.equal(await previous.getAttribute('href'), '#calculadora/cambio-futuro/tir-usd')
      const costs = section.locator('.cf-c-details').first()
      await costs.locator('summary').click()
      assert.match(await costs.innerText(), /descontados os custos iniciais.*Custos de parcela são pagos no vencimento.*não estão na cotação nem no valor líquido/s)
      await costs.locator('summary').click()
      await section.getByRole('button', { name: '3 parcelas', exact: true }).click()
      assert.equal(await section.locator('.cf-c-row').count(), 3)
      for (const [i, date, locked] of [[1, '2027-05-20', '6,55'], [2, '2027-08-20', '6,60'], [3, '2027-11-20', '6,65']]) {
        await section.locator(`#cf-c-p${i}-data`).fill(date)
        await section.locator(`#cf-c-p${i}-valor`).fill('10000')
        await section.locator(`#cf-c-p${i}-trava`).fill(locked)
        assert.equal(await section.locator(`#cf-c-p${i}-valor`).inputValue(), '10.000,00')
      }
      assert.equal(normalizeMoney(await section.locator('#cf-c-total-trava').innerText()), 'R$198.000,00')
      assert.equal(await section.locator('#cf-c-total-cenario').innerText(), '—')
      assert.equal(await section.locator('#cf-c-diferenca').innerText(), '—')
      for (const [i, scenario] of [[1, '6,70'], [2, '6,80'], [3, '6,75']]) await section.locator(`#cf-c-p${i}-cenario`).fill(scenario)
      assert.equal(normalizeMoney(await section.locator('#cf-c-total-cenario').innerText()), 'R$202.500,00')
      assert.equal(normalizeMoney(await section.locator('#cf-c-diferenca').innerText()), 'R$4.500,00')
      assert.match(await section.locator('#cf-c-diferenca').locator('..').innerText(), /Economia neste cenário/)
      const details = section.locator('.cf-c-result-foot details')
      assert.equal(await details.getAttribute('open'), null)
      await details.locator('summary').click()
      assert.equal(await details.locator('section').count(), 3)
      assert.match(await details.locator('section').first().innerText(), /Cotação de equilíbrio.*6,5500/s)
      await details.locator('summary').click()
      const resumo = section.getByRole('region', { name: 'Resumo para o cliente' })
      await resumo.waitFor()
      assert.match(await resumo.innerText(), /Neste cenário, a trava reduziria o total em R\$\s*4\.500,00/)
      assert.match(await resumo.innerText(), /não garante economia/)
      assert.ok(await resumo.evaluate(el => el.previousElementSibling?.contains(el.parentElement.querySelector('.cf-c-result-foot details'))), 'resumo após o detalhe das parcelas')
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin })
      await resumo.getByRole('button', { name: 'Copiar resumo', exact: true }).click()
      await resumo.getByText('Resumo copiado.', { exact: true }).waitFor()
      const copiado = await page.evaluate(() => navigator.clipboard.readText())
      assert.match(copiado, /Total com trava:\s*R\$\s*198\.000,00/)
      assert.match(copiado, /Total sem trava no cenário:\s*R\$\s*202\.500,00/)
      assert.match(copiado, /Economia neste cenário:\s*R\$\s*4\.500,00/)
      assert.match(copiado, /não garante economia/)
      const graph = section.locator('.cf-c-graph')
      await graph.getByRole('img', { name: /USD\/BRL/ }).waitFor()
      assert.match(await graph.getByRole('img', { name: /USD\/BRL/ }).getAttribute('aria-label'), /12\/11/)
      await section.getByRole('button', { name: '90 dias' }).click()
      assert.match(await graph.getByRole('img', { name: /USD\/BRL/ }).getAttribute('aria-label'), /25\/08/)
      await settleLayout(page)
      await assertWorkspace(page, section, `Câmbio futuro, 3 parcelas ${width} ${theme}`)
      await page.screenshot({ path: path.join(out, `cambio-futuro-tres-parcelas-${width}-${theme}.png`), fullPage: true })
      await section.locator('#cf-c-p2-data').fill('2027-08-21')
      assert.equal(await section.locator('#cf-c-p2-trava').inputValue(), '')
      assert.equal(await section.locator('#cf-c-p2-cenario').inputValue(), '')
      assert.equal(await section.locator('#cf-c-p3-cenario').inputValue(), '6,75')
      await section.getByRole('button', { name: '2 parcelas', exact: true }).click()
      await section.getByRole('button', { name: '5 parcelas', exact: true }).click()
      assert.equal(await section.locator('.cf-c-row').count(), 5)
      assert.equal(await section.locator('#cf-c-p3-cenario').inputValue(), '')
      await section.getByRole('button', { name: '1 parcela', exact: true }).click()
      for (const { code, conversion, forward, gross, total } of [
        { code: 'EUR', conversion: '0,9', forward: '7', gross: 'R$63.000,00', total: 'R$63.090,00' },
        { code: 'CNH', conversion: '7,5', forward: '0,8', gross: 'R$60.000,00', total: 'R$60.090,00' },
      ]) {
        await section.locator('#cf-c-trava-moeda').selectOption(code)
        assert.equal(await section.locator('#cf-c-p1-valor').inputValue(), '10.000,00')
        await section.locator('#cf-c-p1-trava').fill(forward)
        await section.locator('#cf-c-p1-cross').fill(conversion)
        await section.locator('#cf-c-p1-cross-status').selectOption('cenario')
        await section.getByText('Ainda há parcela sem trava integral. Abra os detalhes para conferir.', { exact: true }).waitFor()
        assert.equal(await section.locator('#cf-c-total-trava').innerText(), '—')
        const steps = section.locator('.cf-c-row--cross .cf-c-cross-step')
        assert.match(await steps.nth(0).innerText(), new RegExp('Converter USD em ' + code))
        assert.match(await steps.nth(1).innerText(), new RegExp('Converter ' + code + ' em reais'))
        const [parity, forwardField] = await Promise.all([steps.nth(0).boundingBox(), steps.nth(1).boundingBox()])
        if (width <= 480) assert.ok(parity && forwardField && forwardField.y > parity.y + parity.height - 1)
        const details = section.getByText('Ver detalhes por parcela', { exact: true })
        const result = section.getByRole('region', { name: 'Resultado cruzado da parcela 1' })
        assert.equal(await result.isVisible(), false)
        await details.click()
        await result.getByText(`Exposição residual USD/${code}. Não é cobertura integral.`, { exact: true }).waitFor()
        assert.ok(normalizeMoney(await result.innerText()).includes(gross))
        await details.click()
        await section.locator('#cf-c-p1-cross-status').selectOption('contratada')
        assert.equal(await section.locator('#cf-c-total-trava').innerText(), '—')
        await section.getByRole('checkbox', { name: 'Trava em reais contratada para esta parcela' }).check()
        assert.equal(normalizeMoney(await section.locator('#cf-c-total-trava').innerText()), gross)
        await costs.locator('summary').click()
        await section.locator('#cf-c-p1-tarifa-trava').fill('90')
        assert.equal(normalizeMoney(await section.locator('#cf-c-total-trava').innerText()), total)
        await costs.locator('summary').click()
        await settleLayout(page)
        await assertWorkspace(page, section, `Câmbio futuro USD/${code} ${width} ${theme}`)
      }
      const approvedTotal = normalizeMoney(await section.locator('#cf-c-total-trava').innerText())
      await section.getByRole('button', { name: 'Gerar exemplo fictício', exact: true }).click()
      assert.equal(normalizeMoney(await section.locator('#cf-c-diferenca').innerText()), 'R$37.800,00')
      assert.equal(await section.locator('#cf-c-moeda').inputValue(), 'USD')
      assert.equal(await section.locator('#cf-c-trava-moeda').inputValue(), 'CNH')
      for (const i of [1, 2, 3]) assert.equal(await section.locator(`#cf-c-p${i}-valor`).inputValue(), '100.000,00')
      if (width === 1440 && theme === 'light') {
        const firstRow = section.locator('.cf-c-row--cross').first()
        for (const checkWidth of [390, 414, 620, 621, 820, 1120, 1121]) {
          await page.setViewportSize({ width: checkWidth, height: 900 })
          await settleLayout(page)
          await assertWorkspace(page, section, `Trava cruzada, largura ${checkWidth}`)
          assert.equal(await firstRow.getByText('Vencimento da parcela 1', { exact: true }).isVisible(), true)
          assert.equal(await firstRow.getByText('Valor da parcela 1 (USD)', { exact: true }).isVisible(), true)
        }
        await page.setViewportSize({ width, height: 900 })
        await settleLayout(page)
      }
      if (cnhSource === 'CNH') {
        const compare = graph.getByRole('img', { name: 'Comparação USD/BRL e CNH/BRL em base 100', exact: true })
        await compare.waitFor()
        assert.equal(await compare.locator('polyline').count(), 2)
        assert.match(await graph.innerText(), /USD\/BRL · Operação: R\$ 5,7100.*CNH\/BRL · Trava: R\$ 0,8600/s)
      } else {
        await graph.getByText('Histórico CNH/BRL indisponível neste período.', { exact: true }).waitFor()
        await graph.getByRole('img', { name: /USD\/BRL · cotação diária/ }).waitFor()
      }
      await section.getByRole('button', { name: 'Sair do exemplo fictício', exact: true }).click()
      assert.equal(await section.locator('#cf-c-trava-moeda').inputValue(), 'CNH')
      assert.equal(normalizeMoney(await section.locator('#cf-c-total-trava').innerText()), approvedTotal)
      await section.getByRole('button', { name: '5 parcelas', exact: true }).click()
      await section.locator('#cf-c-moeda').selectOption('CNH')
      assert.equal(await section.locator('#cf-c-p1-valor').inputValue(), '')
      if (cnhSource === 'CNY') {
        await graph.getByText('Histórico indisponível neste período.').waitFor()
        assert.equal(await graph.getByRole('img').count(), 0, 'histórico CNY não substitui CNH offshore')
      } else await graph.getByRole('img', { name: /CNH\/BRL · cotação diária/ }).waitFor()
      const example = section.getByRole('button', { name: 'Gerar exemplo fictício', exact: true })
      const help = section.getByRole('button', { name: 'Ajuda: Câmbio futuro', exact: true })
      assert.ok(await example.evaluate(el => el.parentElement === el.closest('.cf-c-heading-actions') &&
        !!el.parentElement.querySelector('.fi-help')), 'atalho fica no mesmo grupo do botão de ajuda')
      assert.equal(await help.isVisible(), true)
      assert.equal(await example.getAttribute('aria-pressed'), 'false')
      await section.locator('#cf-c-p1-valor').fill('123,45')
      await example.click()
      const quit = section.getByRole('button', { name: 'Sair do exemplo fictício', exact: true })
      assert.equal(await quit.getAttribute('aria-pressed'), 'true')
      assert.equal(await section.getByText('Exemplo fictício.', { exact: true }).isVisible(), true)
      assert.equal(normalizeMoney(await section.locator('#cf-c-diferenca').innerText()), 'R$37.800,00')
      assert.equal(await section.locator('.cf-c-row').count(), 3)
      await settleLayout(page)
      await assertWorkspace(page, section, `Exemplo de câmbio futuro ${width} ${theme}`)
      await page.screenshot({ path: path.join(out, `cambio-futuro-exemplo-${width}-${theme}.png`), fullPage: true })
      await quit.click()
      assert.equal(await section.locator('#cf-c-moeda').inputValue(), 'CNH')
      assert.equal(await section.locator('#cf-c-p1-valor').inputValue(), '123,45')
      assert.equal(await section.locator('.cf-c-row').count(), 5)
      assert.equal(await section.getByText('Exemplo fictício.', { exact: true }).count(), 0)
      await previous.click()
      await page.waitForURL('**/#calculadora/cambio-futuro/tir-usd')
      await page.locator('#cf-valor').waitFor()
      assert.deepEqual(errors, [])
      console.log(`PASS Câmbio futuro até cinco parcelas ${width} ${theme}`)
    } finally { await page.close() }
  }
}

async function assertCambioFuturo(browser) {
  // USD 110 mil já com juros: em 360 dias a 10% a.a., o principal é USD 100 mil.
  // EUR: 88 mil × 6,50 = R$ 572 mil; CNH: (550 mil ÷ 0,75) × 0,80.
  // TIR anual = (pagamento em reais ÷ R$ 500 mil)^(365/360) − 1.
  for (const width of [320, 1440]) for (const theme of ['dark', 'light']) {
    const page = await browser.newPage({ viewport: { width, height: 950 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    try {
      await fixtures(page)
      let clock = Date.parse('2026-01-02T02:00:00Z') // 01/01 23h de Brasília, sem pregão.
      const prev = Date.parse('2025-12-31T20:57:00Z')
      const raw = (bid, ask, high, low, timestamp) => ({ bid, ask, high, low, timestamp: timestamp / 1000, pctChange: 0 })
      await page.route('**/quotes.json*', route => route.fulfill({ json: { source: 'AwesomeAPI', generatedAt: clock,
        quotes: { EURBRL: raw(6.51, 6.52, 6.6, 6.4, clock - 120000), USDBRL: raw(5.7, 5.71, 5.75, 5.65, clock - 120000),
          USDCNH: raw(6.7, 6.71, 6.8, 6.6, clock - 120000) },
      } }))
      await page.route('**/history.json*', route => route.fulfill({ json: { source: 'AwesomeAPI', generatedAt: prev + 60000,
        series: { EUR: { source: 'EUR', points: [{ t: prev, bid: 6.48 }] } },
      } }))
      await page.route('**/intraday.json*', route => route.fulfill({ json: { source: 'AwesomeAPI (coleta central a cada 5 min)', generatedAt: prev + 60000,
        series: { CNH: { points: [[prev, .85]] } },
      } }))
      await page.clock.setFixedTime(new Date(clock))
      await page.goto(`${base}/#calculadora/cambio-futuro/tir-usd`)
      const section = page.locator('section.cf-pattern')
      await section.getByRole('heading', { name: 'Câmbio futuro', exact: true }).waitFor()
      assert.equal(await page.locator('html').getAttribute('data-theme'), theme)
      assert.match(await section.innerText(), /Data-base da simulação: 01\/01\/2026/)
      assert.equal(await section.getByRole('heading', { name: 'Fluxo de caixa por vencimento' }).count(), 0)
      const operacao = section.locator('article[aria-labelledby="cf-operacao"]')
      assert.deepEqual(await operacao.locator('input:not(.date-br-native)').evaluateAll(items => items.map(x => x.id)), ['cf-valor', 'cf-vencimento', 'cf-cotacao', 'cf-taxa'])
      const mesa = section.locator('article[aria-labelledby="cf-mesa"]')
      assert.deepEqual(await mesa.locator('fieldset legend').allTextContents(), ['Yuan (CNH)', 'Euro (EUR)'])
      assert.equal(await operacao.locator('label[for="cf-valor"] .flag svg').count(), 1)
      assert.equal(await mesa.locator('legend .flag svg').count(), 2)
      assert.equal(await section.locator('.cf-resultado-moeda h4 .flag svg').count(), 2)
      const eurNote = mesa.locator('#cf-EUR-cotacao-obs')
      const cnhNote = mesa.locator('#cf-CNH-cotacao-obs')
      await eurNote.filter({ hasText: /Referência diária indicativa/ }).waitFor()
      await cnhNote.filter({ hasText: /último ponto indicativo/ }).waitFor()
      assert.match(await eurNote.innerText(), /6,4800.*31\/12\/2025.*AwesomeAPI/i)
      assert.match(await cnhNote.innerText(), /0,8500.*31\/12\/2025 às 17:57.*AwesomeAPI/i)
      assert.match(await mesa.locator('#cf-EUR-futuro-obs').innerText(), /Não é cotação à vista/)
      assert.equal(await mesa.locator('#cf-EUR-cotacao').inputValue(), '', 'referência não preenche o campo')
      assert.equal(await mesa.locator('#cf-CNH-cotacao').inputValue(), '', 'referência não preenche o campo')
      assert.doesNotMatch(await eurNote.innerText(), /Partida /)
      assert.doesNotMatch(await cnhNote.innerText(), /Partida /)
      for (const [id, valor] of Object.entries({ valor: '110.000', vencimento: '2026-12-27', cotacao: '5', taxa: '10',
        'EUR-cotacao': '6,25', 'EUR-futuro': '6,50', 'CNH-cotacao': '0,75', 'CNH-futuro': '0,80' })) {
        await section.locator('#cf-' + id).fill(valor)
      }
      const eur = section.locator('#cf-resultado-EUR').locator('..')
      const cnh = section.locator('#cf-resultado-CNH').locator('..')
      assert.match(await eur.innerText(), /27\/12\/2026[\s\S]*88\.000,00[\s\S]*18,83%/)
      assert.match(await cnh.innerText(), /27\/12\/2026[\s\S]*733\.333,33[\s\S]*21,92%/)
      await settleLayout(page)
      await assertWorkspace(page, section, `Câmbio futuro parcela única ${width} ${theme}`)
      const metrics = await section.locator('.cf-resultado-moeda dd').evaluateAll(items => items.map(el => {
        const range = document.createRange(); range.selectNodeContents(el)
        const box = el.closest('.cf-resultado-moeda').getBoundingClientRect()
        const text = range.getBoundingClientRect()
        return { value: el.textContent, lines: range.getClientRects().length,
          inside: text.left >= box.left && text.right <= box.right }
      }))
      assert.equal(metrics.length, 6)
      assert.deepEqual(metrics.filter(m => m.lines !== 1 || !m.inside), [], 'datas, valores e TIR cabem inteiros no resultado')
      assert.match(await mesa.locator('#cf-EUR-futuro-obs').innerText(), /Taxa para 27\/12\/2026.*Não é cotação à vista/)
      assert.match(await eurNote.innerText(), /Partida abaixo do valor indicativo exibido/)
      assert.match(await cnhNote.innerText(), /Partida abaixo do valor indicativo exibido/)
      assert.doesNotMatch(await eurNote.innerText(), /da faixa|%/)
      await page.screenshot({ path: path.join(out, `cambio-futuro-parcela-${width}-${theme}.png`), fullPage: true })
      await section.locator('#cf-vencimento').fill('2026-12-28')
      assert.equal(await section.locator('#cf-EUR-futuro').inputValue(), '')
      assert.equal(await section.locator('#cf-CNH-futuro').inputValue(), '')
      assert.equal(await section.locator('#cf-EUR-cotacao').inputValue(), '6,25')
      assert.doesNotMatch(await eur.innerText(), /14,61%/)
      await section.locator('#cf-EUR-futuro').fill('6,50')
      assert.match(await eur.locator('.cf-tir dd').innerText(), /%/)
      await page.clock.setFixedTime(new Date('2026-01-02T03:00:00Z'))
      await section.locator('#cf-valor').fill('111.000')
      assert.match(await section.innerText(), /Data-base da simulação: 02\/01\/2026/)
      assert.match(await section.innerText(), /Informe novamente as cotações/)
      for (const id of ['cotacao', 'EUR-cotacao', 'EUR-futuro', 'CNH-cotacao', 'CNH-futuro']) {
        assert.equal(await section.locator('#cf-' + id).inputValue(), '')
      }
      assert.equal(await eur.locator('.cf-tir dd').innerText(), '—')
      clock = Date.parse('2026-01-02T13:00:00Z')
      await page.clock.setFixedTime(new Date(clock))
      await page.reload()
      await eurNote.filter({ hasText: /À vista hoje/ }).waitFor()
      await cnhNote.filter({ hasText: /À vista hoje/ }).waitFor()
      assert.match(await eurNote.innerText(), /compra–venda.*6,5100 a 6,5200\/EUR.*02\/01\/2026 às 09:58.*AwesomeAPI/)
      assert.match(await cnhNote.innerText(), /compra–venda.*\/CNH.*02\/01\/2026 às 09:58.*CNH offshore/)
      for (const [valor, state] of [['6,51', 'dentro'], ['6,59', 'acima'], ['6,4', 'abaixo']]) {
        await mesa.locator('#cf-EUR-cotacao').fill(valor)
        assert.match(await eurNote.innerText(), new RegExp('Partida ' + state + ' da faixa'))
      }
      assert.doesNotMatch(await cnhNote.innerText(), /Partida (dentro|acima|abaixo)/)
      await settleLayout(page)
      await assertWorkspace(page, section, `Referência à vista ${width} ${theme}`)
      await page.screenshot({ path: path.join(out, `cambio-futuro-spot-${width}-${theme}.png`), fullPage: true })
      assert.deepEqual(errors, [])
      console.log(`PASS Câmbio futuro parcela única ${width} ${theme}`)
    } finally { await page.close() }
  }
}

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch(require('./smoke-launch.cjs')())
  require('./smoke-theme-seed.cjs')(browser)
  const report = [], failures = []
  try {
    await assertGroupedCatalog(browser, report, failures)
    for (const width of [390, 1366]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
      try {
        await fixtures(page)
        await require('./smoke-cpr-preview.cjs')(page, base, width, out)
        await require('./smoke-cpr-classificacoes.cjs')(page, base)
      } finally { await page.close() }
    }
    for (const width of widths) {
      const directory = path.join(out, String(width)); fs.mkdirSync(directory, { recursive: true })
      for (const route of routes) {
        const page = await browser.newPage({ viewport: { width, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
        const errors = []; page.on('pageerror', error => errors.push(error.message))
        try {
          await fixtures(page)
          await page.goto(`${base}/#calculadora/${route}`)
          const section = page.locator(route === 'giro' ? '.giro-screen' : 'main.app section.cx').first(); await section.waitFor()
          if (route === 'finame-materiais') await section.locator('.bndes-flow-callout').waitFor()
          await settleLayout(page)
          await assertWorkspace(page, section, `${route} ${width}`)
          await page.screenshot({ path: path.join(directory, `${route}-initial.png`), fullPage: true })
          await fillScenario(page, section, route)
          if (route === 'giro') await telaGiro(page).locator('#voltarPainel').focus()
          else await section.locator('.calc-back').first().focus()
          await page.evaluate(() => window.scrollTo(0, 0))
          await settleLayout(page)
          await assertWorkspace(page, section, `${route} preenchida ${width}`)
          await page.screenshot({ path: path.join(directory, `${route}-filled.png`), fullPage: true })
          await assertHelp(page, section, route, directory)
          if (route === 'conta-garantida') await require('./smoke-alongamento.cjs')(page, section, directory, width, assertWorkspace, settleLayout)
          assert.deepEqual(errors, [], `${route} ${width}: erros do navegador`)
          report.push({ route, width, status: 'pass' })
          console.log(`PASS calculator layout ${route} ${width}`)
        } catch (error) {
          await page.screenshot({ path: path.join(directory, `${route}-failure.png`), fullPage: true }).catch(() => {})
          report.push({ route, width, status: 'fail', message: error.message })
          failures.push(`${route} ${width}: ${error.message}`)
        } finally {
          await page.close()
        }
      }
    }
    await assertComparatorFamily(browser)
    await assertCambioFuturo(browser)
    await assertCambioFuturoCenario(browser)
    await assertCambioFuturoJornada(browser)
    await assertCambioFuturoFluxo(browser)
    assert.deepEqual(failures, [], 'conformidade das seis calculadoras nas cinco larguras')
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2))
    await browser.close()
  }
})().catch(error => { console.error(error); process.exit(1) })

