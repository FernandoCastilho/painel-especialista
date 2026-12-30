// Calculadoras: navegação, simulação de Capital de Giro e BNDES.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')

// Liberação fixa em 06/11/2026 e primeiro vencimento em 06/12/2026. Regra de 11/11/2026: juros por dias corridos ((1,02)^(dias/30)),
// vencimento no próximo dia útil, IOF e TAC na liberação. Recálculo independente do motor (datas ajustadas à mão).
// Vencimentos dia 6 a partir de 06/12/2026, ajustados à mão: 06/12 dom → 07/12; 06/02/2027 sáb → 08/02 e 09/02 Carnaval → 10/02;
// 06/03 sáb → 08/03; 06/06 dom → 07/06; 06/11/2027 sáb → 08/11. Dias corridos desde 06/11/2026.
const giroOracle = (system, principal = 100000, daily = 0.0082, monthly = 0.02) => {
  const days = [31, 61, 96, 122, 151, 181, 213, 242, 273, 304, 334, 367]
  // Sem carência: o dia a mais do 1º vencimento (06/12 domingo → 07/12) é cobrado na própria 1ª parcela.
  const r = d => Math.pow(1 + monthly, d / 30) - 1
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
  const net = principal - cents(iof)
  // Resolve o CET sobre o fluxo exibido, não pela taxa contratual.
  let lo = 0, hi = 2
  for (let i = 0; i < 64; i++) {
    const rate = (lo + hi) / 2
    const pv = payments.reduce((sum, amount, k) => sum + amount / (1 + rate) ** (days[k] / 365), 0)
    if (pv > net) lo = rate
    else hi = rate
  }
  const annual = (lo * 100).toFixed(2).replace('.', ',') + '%'
  return { first: payments[0], last: payments.at(-1), interest, iof: cents(iof), total: paid + cents(iof), annual, net, payments }
}

const brl = value => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s+/g, ' ')
const normalize = text => text.replace(/\s+/g, ' ').trim()

const semMoeda = v => brl(v).replace(/^R\$ /, '')

// Condições, encargos e opções ficam recolhidos em uma linha desde 24/12/2026.
async function mostrar(giro, seletor) {
  const el = giro.locator(seletor)
  for (const id of await el.evaluate(alvo => {
    const lista = []
    for (let d = alvo.closest('details'); d; d = d.parentElement.closest('details')) if (!d.open) lista.unshift(d.id)
    return lista
  })) await giro.locator('#' + id + ' > summary').click()
  return el
}

// Uma coluna da Comparação, na ordem das linhas da tela.
const colunaGiro = (giro, prazo) => giro.locator('#gradePrazos table').evaluate((tabela, t) => {
  const i = [...tabela.rows[0].cells].findIndex(c => c.dataset.term === String(t))
  return [...tabela.rows].slice(1).map(l => {
    const c = l.cells[i], campo = c.querySelector('input'), lista = c.querySelector('select')
    return (campo ? campo.value + '%' : lista ? lista.selectedOptions[0].textContent : c.textContent).replace('✓', '').replace(/\s+/g, ' ').trim()
  })
}, prazo)
const prazosGiro = (giro, filtro = '') => giro.locator('#gradePrazos thead th[data-term]' + filtro).evaluateAll(ths => ths.map(th => Number(th.dataset.term)))

async function preencher(giro, campo, valor) {
  const el = await mostrar(giro, '#' + campo)
  await el.fill(valor)
  await el.blur()
}

// A data prevista é domingo. Os cálculos de juros, IOF e CET devem usar as datas efetivas.
async function exemploGiro(giro) {
  for (const [id, valor] of Object.entries({
    amount: '100.000,00', months: '12', grace: '0', rate: '2,00', city: 'Votorantim - SP',
  })) await preencher(giro, id, valor)
}

async function conferirGiro(giro, esperado) {
  const { first, interest, iof, total, net, annual } = esperado
  const valores = {
    payment: brl(first), costInterest27: brl(interest), costTax27: brl(iof),
    totalPaid27: brl(total), net: brl(net), cost: brl(interest + iof), annualCet27: annual,
  }
  // Na tela média a composição do custo entra recolhida: o valor é lido mesmo sem estar à vista.
  for (const [id, valor] of Object.entries(valores)) {
    assert.equal(normalize(await giro.locator('#' + id).textContent()), valor, id)
  }
  assert.equal(await giro.locator('#iof').inputValue(), semMoeda(iof))
  assert.match(await giro.locator('#paymentNote27').innerText(), /07\/12\/2026/)
  const [atual] = await prazosGiro(giro, '.termCurrent')
  const linhas = await colunaGiro(giro, atual)
  // O CET ao ano e ao mês dividem uma linha. Os valores saem do recálculo independente.
  assert.deepEqual([...linhas.slice(0, 8), linhas[8].split(' (')[0]], ['2,00%', 'Mensal', semMoeda(first), semMoeda(interest), semMoeda(net),
    semMoeda(interest + iof), semMoeda(total), semMoeda(iof), annual])
}

// Mesmo exemplo nas provas de navegação e nas capturas de layout.
module.exports = { exemploGiro, conferirGiro, mostrar, prazosGiro }

// Pacote de 24/12/2026: total de milhão numa linha, botões de 44 px, valor colado com
// símbolo e parcela máxima com duas parcelas no mesmo mês. Os números vêm dos testes do motor.
async function conferirPacoteGiro(b, base, width, out) {
  // Notebook baixo (1366 × 768) e celular, em página própria para não mexer na visita dos outros testes.
  const p = await b.newPage({ viewport: width > 760 ? { width: 1366, height: 768 } : { width, height: 844 }, serviceWorkers: 'block' })
  await p.goto(base + '/#calculadora/giro')
  const giro = p.frameLocator('section.giro-screen iframe.giro-simulador[title="Capital de Giro"]')
  const campo = id => giro.locator('#' + id)
  const abrir = async id => { if (!await campo(id).evaluate(el => el.open)) await campo(id).locator(':scope > summary').click() }
  const foto = nome => p.screenshot({ path: path.join(out, `giro-${nome}-${width}.png`), fullPage: true })
  await campo('voltarPainel').waitFor()
  await preencher(giro, 'city', 'Votorantim - SP')
  await campo('date').fill('2026-12-24')
  await preencher(giro, 'months', '36')
  await campo('amount').fill('R$ 2.500.000,00')
  await campo('amount').blur()
  await campo('rate').fill('1,5%')
  await campo('rate').blur()
  assert.equal(await campo('amount').inputValue(), '2.500.000,00')
  assert.equal(await campo('rate').inputValue(), '1,50')
  assert.equal(await campo('results27').isVisible(), width > 760, 'o quadro Resultado só não aparece no celular')
  const quebrados = () => giro.locator('#gradePrazos tbody td, #faixaResultado b, #results27 .rMetrics b, #results27 .part b, #results27 .amountLine b').evaluateAll(els => els.filter(el => el.getClientRects().length && !el.querySelector('input, select')).filter(el => {
    const range = document.createRange(); range.selectNodeContents(el)
    const r = range.getBoundingClientRect(), caixa = el.getBoundingClientRect()
    // O CET ao mês e o visto têm letra menor na mesma linha: quebra é começar abaixo da primeira.
    const partes = [...range.getClientRects()]
    return partes.some(x => x.top >= partes[0].bottom - 2) || r.left < caixa.left - 1 || r.right > caixa.right + 1
  }).map(el => (el.id || el.parentElement.cells[0].textContent) + ': ' + el.textContent))
  assert.deepEqual(await quebrados(), [], 'valores de milhão em uma linha')
  await foto('milhao')
  for (const valor of ['50.000.000,00', '1.000.000.000,00']) {
    await preencher(giro, 'amount', valor)
    assert.deepEqual(await quebrados(), [], valor + ' em uma linha, sem invadir a coluna ao lado')
  }
  // IOF de milhões e fee longo aparecem inteiros, sem partir o nome do encargo.
  const encargos = () => giro.locator('#advCosts .expense').evaluateAll(els => els.map(el => {
    const campo = el.querySelector('.box input'), nome = el.querySelector('label'), folha = nome.ownerDocument.createRange()
    folha.selectNodeContents(nome)
    const lado = r => ({ esquerda: r.left, direita: r.right, topo: r.top, base: r.bottom })
    const n = lado(folha.getBoundingClientRect()), c = lado(el.querySelector('.box').getBoundingClientRect())
    const palavra = nome.textContent.trim().split(/\s+/).some(w => {
      const no = nome.firstChild, i = no.data.indexOf(w); if (i < 0) return false
      const r = nome.ownerDocument.createRange(); r.setStart(no, i); r.setEnd(no, i + w.length)
      return r.getClientRects().length > 1
    })
    return { id: campo.id, valor: campo.value, falta: campo.scrollWidth - campo.clientWidth, partida: palavra,
      sobrepoe: n.direita > c.esquerda && n.base > c.topo + 1 && n.topo < c.base - 1, caixa: Math.round(c.direita - c.esquerda) }
  }))
  await mostrar(giro, '#fee')
  await preencher(giro, 'fee', '10.000.000,00')
  const larguras = width > 760 ? [[1366, 768], [1100, 768], [1440, 900], [1920, 1080], [820, 1100]] : [[width, 844], [360, 800], [320, 700], [500, 844]]
  for (const [w, h] of larguras) {
    await p.setViewportSize({ width: w, height: h })
    await p.waitForTimeout(250)
    const lista = await encargos()
    console.log('encargos', w, JSON.stringify(lista.filter(x => x.valor.length > 9)))
    assert.deepEqual(lista.filter(x => x.falta > 1 || x.partida || x.sobrepoe), [], 'encargos inteiros em ' + w)
  }
  await p.setViewportSize({ width: larguras[0][0], height: larguras[0][1] })
  await foto('encargos-longos')
  // O fee maior que a operação dá aviso de erro e também aparece inteiro.
  await preencher(giro, 'amount', '250.000,00')
  await preencher(giro, 'fee', '1.000.000,00')
  const comErro = (await encargos()).find(x => x.id === 'fee')
  console.log('encargos com aviso', JSON.stringify(comErro))
  assert.ok(comErro.falta <= 1 && !comErro.sobrepoe, 'fee inteiro com aviso: ' + JSON.stringify(comErro))
  await preencher(giro, 'fee', '0,00')
  if (width > 760) for (const [w, h] of [[1920, 1080], [1440, 900], [1366, 768]]) {
    await p.setViewportSize({ width: w, height: h })
    await p.waitForTimeout(250)
    const grade = await campo('gradePrazos').evaluate(el => ({ largura: el.clientWidth, conteudo: el.scrollWidth, colunas: el.querySelectorAll('thead th[data-term]').length }))
    console.log('comparação', w, JSON.stringify(grade))
    assert.ok(grade.colunas === 4 && grade.conteudo <= grade.largura + 1, 'os quatro prazos cabem sem rolar em ' + w + ': ' + JSON.stringify(grade))
    if (w === 1366) await foto('abertura')
  }
  if (width > 760) {
    // Item 30: data da 1ª amortização inteira e Resultado sem parte escondida em tela baixa.
    await abrir('condicoes')
    await campo('firstDueBR').fill('15/01/2027')
    await campo('firstDueBR').blur()
    for (const w of [1200, 1366]) {
      await p.setViewportSize({ width: w, height: 768 })
      await p.waitForTimeout(250)
      const data = await campo('firstDueBR').evaluate(el => ({ valor: el.value, falta: el.scrollWidth - el.clientWidth, visivel: el.getClientRects().length > 0, limpar: document.getElementById('clearFirst').getClientRects().length > 0 }))
      assert.ok(data.valor === '15/01/2027' && data.visivel && data.limpar && data.falta <= 1, 'data da 1ª amortização inteira no campo visível em ' + w + ': ' + JSON.stringify(data))
    }
    await abrir('composicao')
    for (const id of ['costInterest27', 'costTax27', 'costOther27']) assert.equal(await campo(id).isVisible(), true, id + ' visível com a composição aberta')
    const porcentagens = await giro.locator('#composicao .part > :nth-child(2)').evaluateAll(els => els.map(el => el.getBoundingClientRect().right))
    assert.ok(porcentagens.length === 3 && Math.max(...porcentagens) - Math.min(...porcentagens) <= 1, 'porcentagens da composição alinhadas: ' + JSON.stringify(porcentagens))
    // Item 30, ajuste de 29/12/2026: "100,00%" cabe na coluna, numa linha só e alinhado.
    const cem = await giro.locator('#composicao .part > :nth-child(2)').evaluateAll(els => els.map(el => {
      el.textContent = '100,00%'
      const r = el.getBoundingClientRect()
      return { direita: r.right, largura: r.width, altura: r.height, falta: el.scrollWidth - el.clientWidth }
    }))
    assert.ok(cem.length === 3 && Math.max(...cem.map(x => x.direita)) - Math.min(...cem.map(x => x.direita)) <= 1
      && cem.every(x => x.largura >= 62 && x.falta <= 1 && x.altura <= 24), '100,00% inteiro e alinhado: ' + JSON.stringify(cem))
    await p.setViewportSize({ width: 1366, height: 640 })
    await p.waitForTimeout(250)
    const resultado = await campo('results27').evaluate(el => ({ escondido: el.scrollHeight - el.clientHeight, rolagem: getComputedStyle(el).overflowY, teto: getComputedStyle(el).maxHeight }))
    assert.ok(resultado.escondido <= 1 && resultado.rolagem === 'visible' && resultado.teto === 'none', 'Resultado sem parte escondida em 1366 x 640: ' + JSON.stringify(resultado))
    await campo('clearFirst').click()
    await p.setViewportSize({ width: 1366, height: 768 })
  }
  // Botões só com ícone: sem texto na tela, com nome para leitor de tela e dica do mouse.
  for (const [id, nome] of [['showOperation', 'Apresentar'], ['resultadoPDF', 'Gerar PDF'], ['resultadoZap', /WhatsApp/], ['newScenario', 'Novo cenário']]) {
    const botao = await campo(id).evaluate(el => ({ texto: [...el.childNodes].filter(n => n.nodeName !== 'svg').map(n => n.textContent).join('').trim(), nome: el.getAttribute('aria-label'), dica: el.title }))
    assert.equal(botao.texto, '', id); assert.ok(botao.dica, id)
    if (nome instanceof RegExp) assert.match(botao.nome, nome); else assert.equal(botao.nome, nome)
  }
  await abrir('simSettings')
  await abrir('budget')
  for (const [id, valor] of [['amount', '500.000,00'], ['months', '60'], ['rate', '1,80'], ['cap', 'R$ 18.000,00']]) await preencher(giro, id, valor)
  await campo('date').fill('2026-12-29')
  await (await mostrar(giro, 'select[data-pay="finIof"]')).selectOption('1')
  await giro.locator('#alternatives button').nth(2).waitFor()
  assert.deepEqual((await giro.locator('#alternatives b').allInnerTexts()).map(normalize), ['51 meses', '1,80% a.m.', 'R$ 500.319,24'])
  assert.match(await campo('capAlert').innerText(), /vencem 2 parcelas/)
  assert.doesNotMatch(await campo('capAlert').textContent(), /R\$ /, 'R$ não se separa do número')
  // O nome da linha na Comparação não entra: a linha inteira responde ao toque.
  const pequenos = await giro.locator('button, summary').evaluateAll(els => els.filter(el => !el.matches('.linhaPick28')).map(el => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ el, box }) => box.width && box.height < 43.5 && getComputedStyle(el).visibility !== 'hidden')
    .map(({ el, box }) => `${el.id || el.className || el.textContent.trim()} ${Math.round(box.height)}`))
  assert.deepEqual(pequenos, [], 'botões com menos de 44 px')
  await foto('parcela-maxima')
  await p.close()
}

// Vários prazos marcados, cada um com a própria taxa e periodicidade (24/12/2026).
async function prazosProprios(p, giro, campo, caixa, nomes) {
  const taxa = prazo => giro.locator('#gradePrazos input[name=termRate][data-prazo="' + prazo + '"]')
  const ritmo = prazo => giro.locator('#gradePrazos select[name=termPeriod][data-prazo="' + prazo + '"]')
  const antes = await colunaGiro(giro, 36)
  await caixa(24).check()
  await caixa(48).check()
  await taxa(48).fill('1,7'); await taxa(48).press('Enter')
  await ritmo(48).selectOption('3')
  const ajustado = await colunaGiro(giro, 48)
  assert.deepEqual(ajustado.slice(0, 2), ['1,70%', 'Trimestral'])
  assert.deepEqual(await colunaGiro(giro, 36), antes, 'só a coluna ajustada muda')
  assert.equal(await campo('months').inputValue(), '12', 'marcar e ajustar não troca o cenário')
  assert.equal(await campo('termHeadline').innerText(), '3 prazos marcados · 1 ajustado')
  assert.deepEqual(await nomes(), ['12 meses', '24 meses', '48 meses'])
  const custo = giro.locator('#scenarioDialog table').first().locator('tbody tr').filter({ hasText: 'Custo total' }).locator('td').last()
  assert.ok((await custo.innerText()).includes(ajustado[5]), 'a comparação usa a mesma conta da coluna')
  // Clicar em um valor destaca a linha. Clicar de novo apaga.
  const linha = giro.locator('#gradePrazos tbody tr').filter({ hasText: 'Custo total' })
  await linha.locator('td').nth(2).click()
  assert.match(await linha.getAttribute('class'), /linhaRealce28/)
  await linha.locator('.linhaPick28').click()
  assert.doesNotMatch(await linha.getAttribute('class') || '', /linhaRealce28/)
  await p.reload()
  await campo('voltarPainel').waitFor()
  assert.deepEqual(await prazosGiro(giro, '.termChosen'), [12, 24, 48], 'as marcas voltam ao recarregar')
  assert.deepEqual(await colunaGiro(giro, 48), ajustado, 'o ajuste volta ao recarregar')
  await campo('showOperation').click()
  const slide = campo('presentGiro')
  await slide.waitFor()
  const cartoes = slide.locator('.prCard')
  assert.equal(await cartoes.count(), 3)
  assert.match(normalize(await cartoes.last().innerText()), /48 meses.*Taxa mensal 1,70%.*Periodicidade Trimestral/)
  await cartoes.nth(1).locator('dl > div').filter({ hasText: 'Custo total' }).click()
  assert.equal(await slide.locator('.prCard .linhaRealce28').count(), 3, 'o item acende em todos os cartões')
  await p.keyboard.press('Escape')
  await slide.waitFor({ state: 'hidden' })
  await campo('termReset').click()
  assert.equal((await colunaGiro(giro, 48))[0], '2,00%')
  await campo('termClear').click()
  assert.deepEqual(await prazosGiro(giro, '.termChosen'), [12])
  // Meses editáveis: duas cotações de 36 meses, cada uma com a própria taxa.
  const meses = prazo => giro.locator('#gradePrazos input[name=termMonths][data-prazo="' + prazo + '"]')
  assert.equal(await campo('guarantee').count(), 0, 'a garantia saiu da tela')
  await meses(48).fill('36'); await meses(48).press('Enter')
  assert.deepEqual(await prazosGiro(giro), [12, 24, 36, 36.01])
  const primeira = await colunaGiro(giro, 36)
  await taxa('36.01').fill('1,9'); await taxa('36.01').press('Enter')
  assert.deepEqual(await colunaGiro(giro, 36), primeira, 'a primeira cotação não muda')
  assert.equal((await colunaGiro(giro, 36.01))[0], '1,90%')
  await caixa(36).check(); await caixa('36.01').check()
  assert.deepEqual(await nomes(), ['12 meses', '36 meses a 2,00% a.m.', '36 meses a 1,90% a.m.'])
  // No celular, o quadro do Prazo médio cabe com os nomes compridos das duas cotações.
  const tamanhoDaTela = p.viewportSize()
  if (tamanhoDaTela.width <= 760) await p.setViewportSize({ width: 320, height: 640 })
  await giro.locator('#gradePrazos .linhaMenor .ajudaPick').click()
  await campo('ajudaPrazo').waitFor()
  assert.equal(await campo('ajudaPrazo').evaluate(el => el.scrollWidth - el.clientWidth), 0, 'o quadro do Prazo médio não passa da largura')
  await p.keyboard.press('Escape')
  await campo('ajudaPrazo').waitFor({ state: 'hidden' })
  await p.setViewportSize(tamanhoDaTela)
  await campo('termClear').click()
  await meses('36.01').fill('48'); await meses('36.01').press('Tab')
  assert.deepEqual(await prazosGiro(giro), [12, 24, 36, 48])
  await campo('termReset').click()
  // O "?" do CET explica com o valor líquido e o CET da tela.
  await giro.locator('#gradePrazos .ajudaPick[data-ajuda=cet]').last().click()
  const cet = campo('ajudaCet')
  await cet.waitFor()
  const coluna = await colunaGiro(giro, 12)
  assert.ok((await campo('cetTaxas').innerText()).includes(coluna[8].split(' (')[0]))
  assert.ok((await campo('cetSoma').innerText()).includes(coluna[4]), 'a soma de hoje é o valor líquido')
  await p.keyboard.press('Escape')
  await cet.waitFor({ state: 'hidden' })
  // Parcelas ampliadas: ocupam a tela, seguem editáveis e voltam com Esc.
  const quadro = campo('flow'), aberto = await quadro.evaluate(el => el.open)
  if (!aberto) await quadro.locator(':scope > summary').click()
  await quadro.locator('.editTools .flowAmpliar').click()
  const caixaCheia = await quadro.evaluate(el => { const r = el.getBoundingClientRect(); return [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom].map(Math.round) })
  assert.deepEqual(caixaCheia, [0, 0, 0, 0], 'as parcelas ocupam a tela')
  await quadro.locator('tbody button[data-key=payment]').first().dblclick()
  await quadro.locator('input.inlineValue').waitFor()
  await p.keyboard.press('Escape')
  await quadro.locator('input.inlineValue').waitFor({ state: 'detached' })
  assert.match(await quadro.getAttribute('class'), /ampliado/, 'o primeiro Esc só cancela a edição')
  await p.keyboard.press('Escape')
  assert.doesNotMatch(await quadro.getAttribute('class'), /ampliado/)
  // Ampliado, fica só o ícone de reduzir. O toque no título também reduz, sem recolher.
  await quadro.locator('.editTools .flowAmpliar').click()
  assert.equal(await quadro.locator(':scope > summary .fold').isVisible(), false)
  await quadro.locator(':scope > summary').click()
  assert.doesNotMatch(await quadro.getAttribute('class'), /ampliado/)
  assert.equal(await quadro.evaluate(el => el.open), true)
  if (!aberto) await quadro.locator(':scope > summary').click()
}

// Fechar a aba e abrir de novo (27/12/2026): os dados voltam, a conta é a mesma, a data
// que era "hoje" acompanha o dia, o nome digitado não fica no aparelho e Nova visita limpa tudo.
async function conferirMemoriaGiro(b, base, width, out) {
  const contexto = await b.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' })
  const abrir = async () => {
    const p = await contexto.newPage()
    await p.goto(base + '/#calculadora/giro')
    const giro = p.frameLocator('section.giro-screen iframe.giro-simulador[title="Capital de Giro"]')
    await giro.locator('#voltarPainel').waitFor()
    return { p, giro, campo: id => giro.locator('#' + id) }
  }
  const contas = tela => Promise.all(['payment', 'totalPaid27', 'annualCet27', 'costTax27'].map(id => tela.campo(id).textContent()))
  try {
    let tela = await abrir()
    await preencher(tela.giro, 'amount', '2.345.678,00')
    await preencher(tela.giro, 'months', '48')
    await tela.campo('newScenario').click()
    await tela.giro.locator('.editScenario').click()
    await tela.campo('scenarioName').fill('Nome digitado')
    await tela.campo('doneName').click()
    assert.equal(await tela.campo('scopeStorage').textContent(), 'Salvo neste aparelho.')
    const antes = await contas(tela)
    await tela.p.close()

    tela = await abrir()
    assert.equal(await tela.campo('amount').inputValue(), '2.345.678,00', 'o valor volta em outra aba')
    assert.equal(await tela.campo('months').inputValue(), '48')
    assert.deepEqual(await contas(tela), antes, 'as contas são as mesmas ao reabrir')
    assert.equal(await tela.p.evaluate(() => localStorage.getItem('giro.book.v3').includes('Nome digitado')), false, 'nome só na aba')
    // Como se a última visita tivesse sido em 20/11: um cenário na data do dia, outro com data escolhida.
    await tela.p.evaluate(() => {
      const livro = JSON.parse(localStorage.getItem('giro.book.v3'))
      livro.dia = '2026-11-20'
      Object.assign(livro.items[0], { definida: '2026-11-20' }).state.inputs[8] = '2026-11-20'
      Object.assign(livro.items[1], { definida: '2026-11-05' }).state.inputs[8] = '2026-11-10'
      window.livroAntigo = JSON.stringify(livro)
    })
    const antigo = await tela.p.evaluate(() => window.livroAntigo)
    await tela.p.close()
    const vazia = await contexto.newPage()
    await vazia.goto(base + '/#resumo')
    await vazia.evaluate(livro => localStorage.setItem('giro.book.v3', livro), antigo)
    await vazia.close()

    tela = await abrir()
    const hoje = await tela.p.evaluate(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date()))
    assert.equal(await tela.campo('scenarioMessage').innerText(), 'Simulação de 20/11/2026. A data da liberação já passou.')
    assert.equal(await tela.campo('date').inputValue(), '2026-11-10', 'data escolhida não muda sozinha')
    const alvo = await tela.campo('usarHoje').boundingBox()
    assert.ok(alvo.height >= 44, 'Usar hoje com alvo de toque de 44 px')
    const aviso = await tela.campo('scenarioMessage').boundingBox()
    if (width > 760) assert.ok(alvo.x - (aviso.x + aviso.width) <= 16, 'Usar hoje ao lado do aviso')
    assert.equal(await tela.p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    const barra = await tela.giro.locator('.scenarioBar').evaluate(el => ({ larga: el.scrollWidth > el.clientWidth + 1,
      fora: [...el.querySelectorAll('.scenarioFeedback > *')].filter(x => x.getClientRects().length && x.getBoundingClientRect().right > innerWidth).map(x => x.id) }))
    assert.deepEqual(barra, { larga: false, fora: [] }, 'aviso e botões cabem na largura')
    await tela.p.screenshot({ path: path.join(out, `giro-memoria-${width}.png`) })
    await tela.campo('usarHoje').click()
    assert.equal(await tela.campo('date').inputValue(), hoje)
    assert.equal(await tela.campo('usarHoje').isVisible(), false)
    await tela.giro.locator('#scenarioTabs button').first().click()
    assert.equal(await tela.campo('date').inputValue(), hoje, 'a data que era do dia acompanha')

    await tela.campo('newVisit').click()
    await tela.campo('visitAccept').click()
    assert.equal(await tela.p.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).includes('2.345.678')), false, 'Nova visita apaga do aparelho')
    await tela.p.close()
    tela = await abrir()
    assert.equal(await tela.campo('amount').inputValue(), '1.000.000,00')
  } finally { await contexto.close() }
}

async function testarGiro(p, width, out) {
  const giro = p.frameLocator('section.giro-screen iframe.giro-simulador[title="Capital de Giro"]')
  const campo = id => giro.locator('#' + id)
  const digitar = (id, v) => preencher(giro, id, v)
  const dinheiro = async (id, v) => assert.equal(normalize(await campo(id).innerText()), brl(v), id)
  const forma = async (nome, pago) => (await mostrar(giro, 'select[data-pay="fin' + nome + '"]')).selectOption(pago ? '1' : '0')
  const abrir = async (id, sim = true) => {
    const alvo = campo(id)
    if (await alvo.evaluate(el => el.open) !== sim) await alvo.locator(':scope > summary').click()
    assert.equal(await alvo.evaluate(el => el.open), sim)
  }
  const linhas = giro.locator('#flow table[aria-label="Fluxo de pagamentos em reais"] tbody tr')
  const editar = async (n, chave, valor, acao) => {
    const botao = linhas.nth(n - 1).locator('button[data-key="' + chave + '"]')
    if (width <= 760) await botao.click()
    else await botao.dblclick()
    const editor = giro.locator('#flow input.inlineValue')
    await editor.fill(valor)
    if (acao) await campo(acao).click()
    else await editor.press('Enter')
  }

  await campo('voltarPainel').waitFor()
  assert.equal(await campo('termsBox').evaluate(e => e.open), true, 'prazos abertos ao entrar')
  assert.equal(await campo('iof').evaluate(e => e.readOnly), true)
  assert.equal(await campo('payGrace').isVisible(), false, 'juros na carência só aparecem com carência')
  for (const id of ['condicoes', 'simSettings']) assert.equal(await campo(id).evaluate(e => e.open), false, id + ' recolhido ao entrar')
  const lado = await giro.locator('html').evaluate(el => el.ownerDocument.defaultView.innerWidth >= 1152)
  for (const id of ['advCosts', 'composicao']) assert.equal(await campo(id).evaluate(e => e.open), lado, id + ' aberto ao entrar só com as três colunas')
  assert.equal(await campo('scenarioDialog').evaluate(e => e.open), false)
  assert.equal(await campo('flow').evaluate(e => e.open), false)
  assert.deepEqual(await giro.locator('#advCosts .expense > label').evaluateAll(labels => labels.map(l => l.htmlFor)),
    ['iof', 'fee', 'tariff', 'registry', 'insurancePct', 'other'])
  await exemploGiro(giro)
  await campo('date').fill('2026-11-06')
  await campo('firstDue').fill('2026-12-06')
  assert.equal(await campo('dateBR').inputValue(), '06/11/2026')
  assert.equal(await campo('firstDueBR').inputValue(), '06/12/2026')
  const price = giroOracle('price'), sac = giroOracle('sac')
  await conferirGiro(giro, price)
  await abrir('flow')
  assert.equal(await linhas.count(), 12)
  assert.deepEqual((await linhas.locator('button[data-key=date]').allInnerTexts()),
    ['07/12/2026', '06/01/2027', '10/02/2027', '08/03/2027', '06/04/2027', '06/05/2027',
      '07/06/2027', '06/07/2027', '06/08/2027', '06/09/2027', '06/10/2027', '08/11/2027'])
  assert.deepEqual(await linhas.locator('td:nth-child(4)').allInnerTexts(), price.payments.map(semMoeda))
  assert.equal(await linhas.last().locator('td').last().innerText(), '0,00')
  const anteriores = (await linhas.allInnerTexts()).slice(0, 2)
  // O terceiro vencimento editado cai num sábado. Deslocá-lo altera inclusive o IOF e o CET.
  await editar(3, 'date', '13/02/2027', 'firstOnly')
  assert.match(await linhas.nth(2).innerText(), /15\/02\/2027/)
  assert.match(await linhas.nth(3).innerText(), /08\/03\/2027/)
  await dinheiro('costInterest27', 13691.23)
  await dinheiro('costTax27', 2061.81)
  assert.equal(await campo('annualCet27').innerText(), '32,43%')
  await editar(3, 'date', '14/02/2027', 'allDue')
  assert.deepEqual((await linhas.allInnerTexts()).slice(0, 2), anteriores)
  assert.match(await linhas.nth(3).innerText(), /15\/03\/2027/)
  assert.match(await linhas.nth(4).innerText(), /14\/04\/2027/)
  assert.match(await linhas.last().innerText(), /16\/11\/2027/)
  await dinheiro('costTax27', 2109.25)
  await giro.locator('#flow [data-undo]:visible').click()
  assert.match(await linhas.nth(3).innerText(), /08\/03\/2027/)
  await campo('clearEdits').click()
  await conferirGiro(giro, price)
  for (const [chave, valor] of [['interest', '1.800,00'], ['principal', '8.000,00']]) {
    await editar(2, chave, valor)
    assert.equal(await linhas.nth(1).locator('button[data-key="' + chave + '"]').innerText(), valor)
    assert.equal(await linhas.last().locator('td').last().innerText(), '0,00')
    await campo('clearEdits').click()
  }
  await campo('system').selectOption('sac')
  await conferirGiro(giro, sac)
  assert.equal(await linhas.last().locator('td').nth(2).innerText(), semMoeda(sac.last))
  await abrir('flow', false)

  // Custos retidos reduzem o líquido e não entram novamente no saldo.
  for (const [id, v] of Object.entries({ fee:'1.200,00', tariff:'250,00', registry:'80,00', insurancePct:'0,10', other:'40,00' })) await digitar(id, v)
  await dinheiro('costOther27', 1670)
  await dinheiro('net', 100000 - sac.iof - 1670)
  await dinheiro('totalPaid27', sac.total + 1670)
  for (const id of ['tariff', 'registry', 'insurancePct', 'other']) await digitar(id, '0,00')
  await forma('Fee', true)
  await dinheiro('funded', 101200)
  await dinheiro('costTax27', giroOracle('sac', 101200).iof)
  await forma('Iof', true)
  await dinheiro('funded', 103266.94)
  await dinheiro('costTax27', 2066.94)
  await dinheiro('net', 100000)
  await forma('Iof', false)
  await forma('Fee', false)
  await digitar('fee', '0,00')
  await campo('system').selectOption('bullet')
  await dinheiro('payment', 127411.54)
  await forma('Iof', true)
  await dinheiro('funded', 103490.74)
  await dinheiro('costTax27', 3490.74)
  await dinheiro('payment', 131859.15)
  await campo('period').selectOption('3')
  await abrir('flow')
  assert.equal(await linhas.count(), 4)
  assert.equal(await linhas.filter({ hasText: /Só juros/ }).count(), 3)
  await abrir('flow', false)
  await forma('Iof', false)
  await campo('system').selectOption('price')
  await campo('period').selectOption('1')
  // IOF PJ geral fixo (19/12/2026): sem enquadramento selecionável.
  await abrir('taxSettings')
  assert.equal(await giro.locator('#taxMode').count(), 0)
  assert.match(normalize(await giro.locator('#taxSettings').innerText()), /IOF PJ geral fixo/)
  await dinheiro('costTax27', price.iof)
  await dinheiro('net', 100000 - price.iof)
  await dinheiro('totalPaid27', price.total)
  await digitar('amount', '30.000,00')
  await dinheiro('costTax27', giroOracle('price', 30000).iof)
  await digitar('amount', '30.000,01')
  await dinheiro('costTax27', giroOracle('price', 30000.01).iof)
  await abrir('taxSettings', false)
  await digitar('amount', '1,000.00')
  assert.equal(await campo('amount').getAttribute('aria-invalid'), 'true')
  assert.equal(await campo('payment').innerText(), '—')
  await digitar('amount', '100.000,00')
  await conferirGiro(giro, price)

  // A exibição usa duas casas e não trunca o contrato no cálculo.
  await campo('rateUnit').selectOption('aa')
  assert.equal(await campo('annualRate').inputValue(), '26,82')
  await digitar('annualRate', '12,6825')
  const anual = giroOracle('price', 100000, 0.0082, (1 + 12.6825 / 100) ** (1 / 12) - 1)
  await dinheiro('payment', anual.first)
  await campo('rateUnit').selectOption('am')
  assert.equal(await campo('rate').inputValue(), '1,00')
  await dinheiro('payment', anual.first)
  await campo('feeUnit').selectOption('percent')
  await digitar('fee', '1,50')
  await dinheiro('net', anual.net - 1500)
  await campo('feeUnit').selectOption('real')
  await digitar('fee', '1.500,00')
  await dinheiro('net', anual.net - 1500)
  await digitar('fee', '0,00')

  await campo('clearFirst').click()
  await campo('period').selectOption('3')
  await digitar('grace', '1')
  assert.match((await giro.locator('[role=alert]:visible').allInnerTexts()).join(' '), /múltiplo de 3 meses[\s\S]*10 ou 13 meses/)
  assert.equal(await campo('payment').innerText(), '—')
  await digitar('grace', '0')
  assert.match(await campo('paymentNote27').innerText(), /1ª de 4/)
  await digitar('grace', '3')
  await campo('payGrace').check()
  await abrir('flow')
  assert.equal(await linhas.count(), 4)
  assert.match(normalize(await linhas.first().innerText()), /10\/02\/2027 Só juros .* 0,00 100.000,00/)
  const fim = await linhas.last().innerText()
  await editar(3, 'payment', '50.000,00')
  assert.match(await linhas.nth(2).innerText(), /50\.000,00/)
  assert.notEqual(await linhas.last().innerText(), fim)
  await editar(2, 'payment', '1,00')
  assert.match(await campo('editError').innerText(), /cobrir os juros/)
  await campo('editError').getByRole('button', { name: 'Adiar juros' }).click()
  assert.match(await linhas.nth(1).innerText(), /Adiados/)
  assert.match(await linhas.nth(2).innerText(), /Dos anteriores/)
  await campo('clearEdits').click()
  assert.equal(await linhas.last().innerText(), fim)
  await abrir('flow', false)

  // Cenários na ordem de criação (19/12/2026), sem ordenar por custo.
  await campo('payGrace').uncheck()
  await digitar('grace', '0')
  await campo('period').selectOption('1')
  await digitar('months', '36')
  await digitar('rate', '2,00')
  await abrir('termsBox')
  const caixa = prazo => giro.locator('#gradePrazos input[name=termChoice][value="' + prazo + '"]')
  await caixa(12).check()
  assert.equal(await campo('months').inputValue(), '36')
  assert.equal(await campo('termHeadline').innerText(), 'De 36 para 12 meses')
  assert.match(await campo('termImpact').innerText(), /parcela .*juros totais/i)
  await abrir('flow')
  assert.equal(await giro.locator('#flow table:visible tbody tr').count(), 12)
  await campo('termEdit').click()
  assert.equal(await campo('months').inputValue(), '12')
  await conferirGiro(giro, price)
  await abrir('scenarioDialog')
  const grade = giro.locator('#scenarioDialog table').first()
  const nomes = () => grade.locator('thead .columnPick28').allInnerTexts()
  await grade.locator('thead .columnPick28').nth(1).waitFor()
  assert.deepEqual(await nomes(), ['Cenário 1', 'Cenário 2'])
  const custos = await grade.locator('tbody tr').filter({ hasText: 'Custo total' }).locator('td').allInnerTexts()
  assert.ok(custos[1].includes(semMoeda(price.total - 100000)))
  await grade.locator('thead .columnPick28').last().click()
  assert.equal(await grade.locator('thead .columnPick28').last().getAttribute('aria-pressed'), 'true')
  // Clicar no nome da linha destaca só a linha, sem mudar a coluna escolhida.
  const linhaCusto = grade.locator('tbody tr').filter({ hasText: 'Custo total' })
  await linhaCusto.locator('.linhaPick28').click()
  assert.match(await linhaCusto.getAttribute('class'), /linhaRealce28/)
  assert.equal(await grade.locator('thead .columnPick28').last().getAttribute('aria-pressed'), 'true')
  await campo('showPair').click()
  const apresentacao = campo('presentGiro')
  await apresentacao.waitFor()
  const texto = await apresentacao.innerText()
  assert.ok(texto.includes('Cenário 2') && texto.indexOf('Cenário 1') < texto.indexOf('Cenário 2'))
  assert.ok(normalize(texto).includes(brl(price.total - 100000)))
  const [pdf] = await Promise.all([p.waitForEvent('download'), apresentacao.locator('.prFlowPDF').click()])
  assert.match(pdf.suggestedFilename(), /\.pdf$/i)
  assert.equal(fs.readFileSync(await pdf.path()).subarray(0, 5).toString(), '%PDF-')
  await p.keyboard.press('Escape')
  await apresentacao.waitFor({ state: 'hidden' })
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await p.screenshot({ path: path.join(out, 'giro-cenarios-' + width + '.png'), fullPage: true })
  await p.reload()
  await campo('voltarPainel').waitFor()
  assert.equal(await campo('months').inputValue(), '12')
  await abrir('scenarioDialog')
  await grade.locator('thead .columnPick28').nth(1).waitFor()
  assert.deepEqual(await nomes(), ['Cenário 1', 'Cenário 2'])
  await prazosProprios(p, giro, campo, caixa, nomes)
  if (width === 390) {
    // O menu inferior do Painel deve ficar fora da área clicável do Giro,
    // inclusive depois de girar o aparelho para uma tela baixa.
    const tamanho = p.viewportSize()
    await abrir('scenarioDialog', false)
    for (const [w,h] of [[844,390], [667,375], [740,360], [568,320]]) {
      await p.setViewportSize({ width:w, height:h })
      await p.waitForFunction(() => {
        const limite = document.querySelector('iframe.giro-simulador').getBoundingClientRect().bottom
        return [...document.querySelectorAll('.panel-header .nav-top, .panel-header .nav-top .tabs')].every(el => {
          const box = el.getBoundingClientRect()
          return !box.height || getComputedStyle(el).position !== 'fixed' || box.bottom < innerHeight - 1 || limite <= box.top
        })
      })
      await abrir('scenarioDialog')
      await abrir('scenarioDialog', false)
    }
    await p.setViewportSize(tamanho)
  }
  await campo('voltarPainel').click()
  await p.waitForURL('**/#calculadora')
}

if (require.main === module) (async () => {
  const b = await chromium.launch(require('./smoke-launch.cjs')()), base = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5216'
  const out = process.env.CALCULATOR_QA_OUTPUT ? path.join(process.env.CALCULATOR_QA_OUTPUT, 'functional') : process.env.SMOKE_OUT || 'workspace-qa/calculadoras'
  fs.mkdirSync(out, { recursive: true })
  try {
    for (const width of [390, 1280]) {
      const p = await b.newPage({ viewport: { width, height: 1000 }, serviceWorkers: 'block' }), errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      await require("./smoke-cpr-preview.cjs")(p, base, width, out)
      await p.goto(base + '/#calculadora')
      const tile = p.getByRole('button', { name: 'Capital de Giro: abrir calculadora' })
      await tile.waitFor()
      assert.equal(await tile.locator('svg').count(), 1, 'ícone do Capital de Giro')
      assert.ok((await tile.boundingBox()).height >= 44)
      await tile.click()
      await p.waitForURL('**/#calculadora/giro')
      await testarGiro(p, width, out)
      await conferirPacoteGiro(b, base, width, out)
      await conferirMemoriaGiro(b, base, width, out)
      const help = async (title, content, scope = p) => {
        await scope.getByRole('button', { name: `Ajuda: ${title}`, exact: true }).click()
        const dialog = p.getByRole('dialog', { name: title, exact: true }); await dialog.waitFor()
        if (content) assert.match(await dialog.innerText(), content)
        await p.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' })
      }
      // BNDES Finame Materiais: tile, condições com as regras (prazo 84, carência 12 com TFB), TFB do painel, resultado e cronograma
      await p.route('**/moedas.json*', (r) => r.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: { C01: { points: [['2026-11-03', 14.4025], ['2026-11-04', 14.4173]] }, C02: { points: [['2026-11-04', 14.5416]] }, C03: { points: [['2026-11-04', 14.1743]] }, C04: { points: [['2026-11-04', 14.2986]] } }, errors: [], stale: {} } }))
      await p.route('**/bndes.json*', (r) => r.fulfill({ json: { schemaVersion: 1, generatedAt: Date.now(), series: Object.fromEntries([36, 60, 84, 120].flatMap((pz) => [30, 90].map((lib) => [`TFB_${pz}_${lib}`, { prazo: pz, liberacao: lib, points: [['2026-11-03', 15 + pz / 100], ['2026-11-04', 16 + pz / 100 + lib / 1000]] }]))), tlp: { code: 777, unit: 'a.a.', points: [['2026-10-01', 7.6], ['2026-11-01', 7.72]] }, errors: [], stale: {} } }))
      await p.goto(base + '/#calculadora')
      const tf = p.getByRole('button', { name: 'BNDES: abrir calculadora' }); await tf.waitFor(); await tf.click()
      await p.waitForURL('**/#calculadora/finame-materiais')
      const fm = p.locator('section.cx[aria-labelledby="calc-h"]'); await fm.waitFor()
      assert.match(await fm.locator('.cx-title').innerText(), /BNDES Finame Materiais/)
      // padrão: TFC da série MPME (porte padrão MPME nas demais regiões), faixa até 60 meses.
      // Na grade de cenários (PR #804) o custo do painel aparece como "Painel · data" na coluna.
      await fm.locator('.fm-cen-grade').getByText('Painel · 04/11/2026').waitFor()
      assert.match(await fm.locator('.fm-cen-grade').innerText(), /Taxa final a\.a\.\s+19,07%/)
      await fm.locator('.bndes-flow-callout').waitFor() // Resultado imediato com premissas fixas.
      const linha = rotulo => fm.locator('.fm-cen-grade tbody tr').filter({ has: p.locator('th[scope=row]', { hasText: rotulo }) }).locator('td').first().innerText()
      await help('CET estimado', /Resolução CMN 4\.881\/2020/)
      // O quadro 4 (Resultado) saiu em 24/12/2026: os números do cenário ficam na grade.
      assert.equal(await fm.locator('.be-grid, .fm-details, #fm-parcelas, .fm-premises-callout').count(), 0)
      // Grade de cenários (PR #804): porte e prazo mudam a série TFC da coluna escolhida.
      const taxaRef = fm.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')
      const prazoCen = fm.locator('input[aria-label="Prazo do cenário 1 em meses"]')
      const carenciaCen = fm.locator('input[aria-label="Carência do cenário 1 em meses"]')
      const custoCen = fm.locator('select[aria-label="Custo financeiro do cenário 1"]')
      assert.equal(await taxaRef.inputValue(), '14,17', 'TFC MPME até 60 meses (C03)')
      await fm.locator('#fm-porte').selectOption({ label: 'Grande empresa' })
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '14,42')
      await prazoCen.fill('72')
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '14,54')
      await prazoCen.fill('60')
      await fm.locator('#fm-porte').selectOption({ label: 'MPME nas demais regiões' })
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '14,17')
      // TFB da faixa de prazo e liberação
      await custoCen.selectOption('tfb')
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '16,69')
      assert.match(await linha(/^Taxa final/), /^\d{2},\d{2}%$/)
      // IOF zero como premissa FINAME: a linha fica nos Encargos e a base legal, no "?".
      assert.match(await fm.locator('.bq-iof').innerText(), /IOF[\s\S]*Zero no Finame/)
      await help('IOF', /IOF: zero.*art\. 8º, IX/)
      assert.equal(await fm.locator('#fm-sis, #fm-comp, #fm-lib, #fm-fgi-inc, #fm-finame-eligible').count(), 0, 'premissas fixas sem controles redundantes')
      assert.equal(await fm.getByLabel('Diária (% ao dia)', { exact: true }).count(), 0, 'não permite inventar alíquota')
      await fm.locator('#bq-regras > summary').click()
      await fm.getByText('Base legal e onde cada regra foi conferida', { exact: true }).waitFor()
      // TFB limita carência a 12; TLP calcula no Finame (exigível, 19/11/2026) e mantém o atalho para a projeção própria.
      await carenciaCen.fill('18')
      await fm.locator('.fm-cen-erro').getByText(/Carência de 0 a 12 meses/).waitFor()
      const retainedTlpValue = await fm.locator('#fm-valor').inputValue()
      await custoCen.selectOption('tlp')
      assert.equal(await fm.locator('#fm-ipca').count(), 0, 'sem o campo antigo de IPCA único')
      await fm.getByRole('link', { name: 'Abrir projeção TLP exigível' }).waitFor()
      assert.ok(p.url().endsWith('#calculadora/finame-materiais'), 'escolher TLP não navega automaticamente')
      assert.equal(await fm.locator('#fm-valor').inputValue(), retainedTlpValue)
      await custoCen.selectOption('tfb')
      await carenciaCen.fill('12')
      await prazoCen.fill('90')
      await fm.locator('.fm-cen-erro').getByText(/Prazo de 1 a 84 meses/).waitFor()
      await prazoCen.fill('60')
      // Fluxo TFB: liberação + 60 linhas, das quais 12 são carência.
      if (!(await fm.locator('.fm-fluxo').isVisible())) await fm.locator('#bq-parcelas > summary').click()
      await fm.locator('.fm-fluxo').waitFor()
      assert.equal(await fm.locator('.fm-tabela tbody tr:not(.fm-liberacao)').count(), 60)
      assert.equal(await fm.locator('.fm-tabela tbody tr.fm-carencia').count(), 12)
      assert.deepEqual(await fm.locator('.fm-tabela thead th').allInnerTexts(), ['Nº', 'Vencimento', 'Saldo inicial', 'Juros pagos', 'Amortização', 'Parcela', 'Total pago', 'Saldo final'])
      assert.match(await fm.locator('.fm-tabela tbody tr.fm-liberacao td').first().innerText(), /^\d{2}\/\d{2}\/\d{4}$/, 'data da liberação')
      assert.match(await fm.locator('.fm-tabela tbody tr.fm-liberacao td').last().innerText(), /^1\.000\.000,00$/, 'saldo após a liberação (valor padrão de 18/11/2026)')
      assert.match(await fm.locator('.fm-tabela tbody tr.fm-liberacao td').nth(5).innerText(), /^2\.600,00$/, 'só a TAC pré-preenchida na liberação (sem IOF nem FGI)')
      assert.match(await fm.locator('.fm-tabela tbody tr').last().locator('td').last().innerText(), /^0,00$/, 'saldo zera')
      const totalPago = await fm.locator('.fm-tabela tfoot td').nth(5).innerText()
      assert.equal(totalPago, await linha(/^Total pago$/), 'total do fluxo = total da grade')
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Finame sem rolagem lateral a ${width}px`)
      await p.screenshot({ path: `${out}/finame-${width}.png`, fullPage: width > 700 })
      assert.deepEqual(await custoCen.locator('option').evaluateAll(options => options.map(option => option.value)), ['tfc', 'tfb', 'tlp', 'lcd', 'tfbd', 'cf'])
      await custoCen.selectOption('tfbd')
      // Desde 19/11/2026 a TFBD calcula no Finame (taxa TD do painel + dólar do Focus), com o aviso de que não é operado nesta instituição.
      await fm.locator('.fm-projecao').waitFor()
      assert.equal(await fm.locator('.fm-result-tfc, .fm-result-tfb').count(), 0, 'TFBD não mantém resultado de outra moeda')
      await p.screenshot({ path: `${out}/finame-tfbd-${width}.png`, fullPage: true })
      const retainedValue = await fm.locator('#fm-valor').inputValue()
      await custoCen.selectOption('lcd')
      assert.ok(p.url().endsWith('#calculadora/finame-materiais'), 'escolher LCD não navega nem apaga o preenchimento')
      assert.equal(await fm.locator('#fm-valor').inputValue(), retainedValue)
      assert.equal(await fm.locator('.fm-result-tfbd').count(), 0, 'LCD não mantém resultado da TFBD')
      await fm.getByRole('link', { name: 'Abrir projeção Selic + LCD' }).click()
      await p.waitForURL('**/#calculadora/bndes-selic-lcd')
      await p.locator('section.cx-lcd').waitFor()
      assert.deepEqual(errors, [])
    }
    console.log('PASS calculadoras: capital de giro e BNDES Finame Materiais (TFC, TFB, TLP, IOF, spread, fluxo) em 390 e 1280')
  } finally { await b.close() }
})().catch((e) => { console.log('::error::calculadora ' + String(e && e.message || e).replace(/\n/g, ' | ').slice(0, 900)); console.error(e); process.exit(1) })
