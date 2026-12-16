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
  return { first: payments[0], last: payments.at(-1), interest, iof: cents(iof), total: paid + cents(iof) }
}

const brl = value => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s+/g, ' ')
const normalize = text => text.replace(/\s+/g, ' ').trim()

;(async () => {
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
      const sec = p.locator('.giro-screen'); await sec.waitFor()
      const value = sec.getByLabel('Valor solicitado', { exact: true })
      const amount = async label => normalize(await sec.locator('dl > div').filter({ has: p.getByText(label, { exact: true }) }).locator('dd').first().innerText())
      const resultado = async () => normalize(await sec.locator('.giro-result').innerText())
      // A grade calcula ao vivo, sem botão Simular (11/12/2026): esperar o valor chegar antes de conferir.
      const aguardar = async (label, esperado) => {
        await p.waitForFunction(({ label, esperado }) => {
          const div = [...document.querySelectorAll('.giro-screen dl > div')].find(d => d.querySelector('dt')?.textContent.trim() === label)
          return div?.querySelector('dd')?.innerText.replace(/\s+/g, ' ').trim() === esperado
        }, { label, esperado })
        assert.equal(await amount(label), esperado)
      }
      // O IOF do cenário escolhido fica na linha IOF da grade (a tela nova não tem "Valor do IOF" nos encargos).
      // O seletor interno do filter({ has }) tem de ser da página (p.locator): com sec.locator ele carrega o
      // ancestral .giro-screen e, avaliado dentro de cada tr, nunca casa — o innerText expirava em 30 s
      // (run #1385, 12/12/2026). Comprovado em teste local: sec.locator falha, p.locator funciona.
      const iof = async () => normalize(await sec.locator('.giro-grade tbody tr').filter({ has: p.locator('th[scope="row"]', { hasText: 'IOF' }) }).locator('td').first().innerText())
      const aguardarIof = async esperado => {
        await p.waitForFunction(esperado => {
          const row = [...document.querySelectorAll('.giro-grade tbody tr')].find(tr => tr.querySelector('th')?.textContent.trim() === 'IOF')
          return row?.querySelector('td')?.innerText.replace(/\s+/g, ' ').trim() === esperado
        }, esperado)
        assert.equal(await iof(), esperado)
      }
      const expectedPrice = giroOracle('price'), expectedSac = giroOracle('sac')
      // Roteiro de 11/12/2026 (a grade substitui o formulário único de 21/11/2026): 1 Definição da operação
      // (com os encargos), 2 Cenários (grade), 3 Resultado. A demanda continua sendo a linha mestra comum;
      // prazo, carência, taxa e amortização vivem no cenário da grade.
      assert.deepEqual((await sec.locator('.lm h3, legend, .giro-outcome h3').allInnerTexts()).map(normalize),
        ['1 Definição da operação', 'Encargos', '2 Cenários', '3 Resultado · custo final para o cliente'])
      assert.equal(await sec.locator('.rt-timeline').count(), 0, 'sem linha do tempo')
      assert.deepEqual(await sec.locator('.lm > .lm-grid .lm-label label').allInnerTexts(),
        ['Valor solicitado', 'Data da liberação', 'Praça do contrato', 'Periodicidade', 'Garantia', 'Primeiro vencimento (opcional)'])
      // Trava visual de notebook (14/12/2026): a conferência publicada reprovou porque o bundle
      // ainda era anterior ao CSS; estas medidas impedem a regressão silenciosa dos mesmos itens.
      const visual = await sec.evaluate(el => {
        const q = s => el.querySelector(s), qa = s => [...el.querySelectorAll(s)]
        const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(v => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
        const ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05)
        const labels = qa('.lm > .lm-grid .lm-label label').map(l => ({ t: l.textContent.trim(), clip: l.scrollHeight - l.clientHeight, y: Math.round(l.getBoundingClientRect().y) }))
        const fields = qa('.lm > .lm-grid .lm-field').map(f => Math.round(f.getBoundingClientRect().y))
        const esc = q('.giro-grade thead th.is-detalhes')
        const meses = esc?.querySelector('.giro-grade-prazo-campo > span')
        const toggle = qa('.giro-iof-toggle button').map(b => ({ on: b.classList.contains('is-on'), bg: getComputedStyle(b).backgroundColor, fg: getComputedStyle(b).color }))
        const seguroUnit = q('#cx-seguro')?.closest('.giro-input-unit')
        const pct = seguroUnit?.querySelector('span')
        return {
          labels, fields,
          mesesRatio: esc && meses ? ratio(getComputedStyle(meses).color, getComputedStyle(esc).backgroundColor) : 0,
          toggle, toggleRatio: toggle.filter(t => t.on).map(t => ratio(t.fg, t.bg))[0] || 0,
          pctGap: seguroUnit && pct ? Math.round(seguroUnit.getBoundingClientRect().right - pct.getBoundingClientRect().right) : -1,
          datePad: parseFloat(getComputedStyle(q('#cx-firstDue')).paddingRight),
          // Alinhamento do bloco 1 (captura 14/12/2026): rótulos com altura igual, campos com
          // mesmo topo/altura por fileira, datas largas para dd/mm/aaaa e sem vão entre fileiras.
          labelH: qa('.lm > .lm-grid .lm-label').map(l => Math.round(l.getBoundingClientRect().height)),
          controls: qa('.lm > .lm-grid .lm-field').slice(0, 6).map(f => {
            const c = f.querySelector(':scope > :is(input, select, output, .money-wrap, .praca-busca)')
            const r = c.getBoundingClientRect(); return { y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width) }
          }),
          dateW: ['#cx-start', '#cx-firstDue'].map(s => Math.round(q(s).getBoundingClientRect().width)),
          overlap: (() => { const a = q('.giro-definicao .lm').getBoundingClientRect(), b = q('.giro-definicao > fieldset').getBoundingClientRect()
            const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
            const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); return Math.round(x * y) })(),
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
        }
      })
      assert.deepEqual(visual.labels.filter(l => l.clip > 2), [], 'rótulos da definição sem corte (opcional inteiro)')
      if (width > 1000) assert.equal(new Set(visual.labels.slice(0, 4).map(l => l.y)).size, 1, 'primeira fileira de rótulos alinhada (Perfil tributário na base)')
      if (width > 1000) assert.equal(new Set(visual.fields.slice(0, 4)).size, 1, 'primeira fileira de campos alinhada')
      assert.ok(visual.mesesRatio >= 4.5, `meses da coluna legível (${visual.mesesRatio.toFixed(2)}:1)`)
      assert.equal(visual.toggle.filter(t => t.on).length, 1, 'Sim/Não do IOF com um estado marcado')
      assert.notEqual(visual.toggle[0].bg, visual.toggle[1].bg, 'Sim/Não do IOF com fundos distintos')
      assert.ok(visual.toggleRatio >= 4.5, `estado marcado do IOF legível (${visual.toggleRatio.toFixed(2)}:1)`)
      // O respiro da unidade vale só acima de 600px (CSS); no celular o campo é estreito e o % fica junto da borda por desenho.
      if (width > 600) assert.ok(visual.pctGap >= 6, `% do Seguro afastado da borda (${visual.pctGap}px)`)
      assert.ok(visual.datePad >= 30, `data do primeiro vencimento com respiro para o ícone (${visual.datePad}px)`)
      if (width > 1000) {
        assert.equal(new Set(visual.labelH.slice(0, 4)).size, 1, `rótulos da primeira fileira com altura igual (${visual.labelH.slice(0, 4)})`)
        assert.equal(new Set(visual.labelH.slice(4, 6)).size, 1, `rótulos da segunda fileira com altura igual (${visual.labelH.slice(4, 6)})`)
        assert.equal(new Set(visual.controls.slice(0, 4).map(c => c.y)).size, 1, 'campos da primeira fileira com o mesmo topo')
        assert.equal(new Set(visual.controls.slice(4, 6).map(c => c.y)).size, 1, 'campos da segunda fileira com o mesmo topo')
        assert.deepEqual([...new Set(visual.controls.map(c => c.h))], [44], `campos da definição com a mesma altura (${visual.controls.map(c => c.h)})`)
        assert.ok(visual.controls[4].y - (visual.controls[0].y + visual.controls[0].h) <= 90, 'sem vão desproporcional entre as fileiras da definição')
        assert.ok(visual.dateW.every(w => w >= 170), `datas largas para dd/mm/aaaa inteiro (${visual.dateW}px)`)
      }
      assert.equal(visual.overlap, 0, `Definição e Encargos sem sobreposição (${visual.overlap}px²)`)
      assert.ok(visual.overflowX <= 1, `sem estouro horizontal (${visual.overflowX}px)`)
      assert.equal(await sec.getByRole('checkbox', { name: 'Pagar juros na carência' }).isVisible(), true)
      // Tela limpa: nenhuma nota de explicação à vista (vão para os "?"). A frase do rodapé da definição saiu
      // da tela (13/12/2026, pedido do Fernando): ficou só na ajuda do título, junto com as demais premissas.
      assert.equal(await sec.locator('.giro-hint, .giro-rounding').count(), 0)
      assert.equal(await sec.locator('.lm-foot').count(), 0, 'sem rodapé na definição')
      await sec.getByRole('button', { name: 'Ajuda: Capital de Giro: cálculo e premissas', exact: true }).click()
      const giroHelp = p.getByRole('dialog', { name: 'Capital de Giro: cálculo e premissas', exact: true }); await giroHelp.waitFor()
      assert.equal((await giroHelp.innerText()).split('Valor, liberação e praça valem também nas outras calculadoras de empréstimo, até você fechar esta aba. Ficam só neste navegador.').length - 1, 1, 'FOOT uma vez só na ajuda')
      await p.keyboard.press('Escape'); await giroHelp.waitFor({ state: 'hidden' })
      // A liberação fica na definição, sempre à vista. Padrão próprio do Capital de Giro: 36 meses (22/11/2026),
      // e o gráfico de juros termina no prazo do cenário escolhido.
      assert.equal(await sec.locator('#cx-start').isVisible(), true, 'liberação à vista na definição')
      // A grade já nasce com 12, 24, 36, 48 e 60 meses, um por coluna, ordenadas do menor para o maior custo total
      // (13/12/2026); o prazo fica no cabeçalho e muda com duplo clique na célula. O escolhido é o de 36 meses, o prazo da demanda.
      assert.deepEqual((await sec.locator('.giro-grade thead .giro-grade-prazo-input').evaluateAll(els => els.map(el => `${el.value} meses`))),
        ['12 meses', '24 meses', '36 meses', '48 meses', '60 meses'])
      assert.equal(await sec.getByRole('button', { name: /Cenário 3:/ }).getAttribute('aria-pressed'), 'true')
      assert.equal(normalize(await sec.locator('.rm h4').first().innerText()), 'Curva DI x pré (B3) · de 12 a 36 meses')
      assert.equal(await sec.locator('section.fp path.fp-juros').count(), 36, 'fluxo de pagamentos da simulação inicial: 36 parcelas mensais')
      // Taxa vazia é erro da grade, não de data: quem avisa é a grade, e o resultado some. O erro tem de ser
      // no cenário escolhido (o de 36 meses): um erro noutra coluna avisa na grade, mas o resultado segue.
      // A célula mostra texto: duplo clique abre o campo (13/12/2026); um clique só não edita.
      await sec.getByLabel('Taxa do cenário 3', { exact: true }).fill('')
      assert.match(await sec.locator('.giro-grade-erro').innerText(), /taxa entre 0% e 1\.000%/)
      await aguardar('Quanto paga por mês', '—')
      await sec.getByLabel('Taxa do cenário 3', { exact: true }).fill('2,00')
      assert.deepEqual((await sec.locator('.giro-cost-label').allInnerTexts()).map(text => normalize(text.replace('?', ''))),
        ['IOF', 'Fee', 'TAC', 'Registro / Avaliação', 'Seguro prestamista % da operação', 'Outros'])
      // Perfil tributário na definição, sem a gaveta "Enquadramento do IOF"; a explicação e a base legal ficam no "?" do IOF.
      assert.equal(await sec.getByText('Enquadramento do IOF', { exact: true }).count(), 0)
      // Acima de R$ 30 mil não há seletor de perfil: a operação é pessoa jurídica (regra geral) por construção.
      assert.equal(await sec.locator('#cx-profile').count(), 0, 'sem campo Perfil tributário (ordem de Fernando)')
      assert.equal(await sec.getByText(/Perfil tributário|Detalhamento de custos operacionais/).count(), 0, 'textos removidos não voltam')
      assert.equal(await sec.locator('.giro-grade .is-escolhido').count(), 0, 'nenhuma coluna marcada como melhor')
      assert.doesNotMatch(await sec.innerText(), /\b(escolher|escolhido|recomendado)\b/i, 'sem escolher/escolhido/recomendado na tela')
      await sec.getByRole('button', { name: 'IOF (ajuda: IOF: como é calculado)', exact: true }).click()
      const iofHelp = p.getByRole('dialog', { name: 'IOF: como é calculado', exact: true }); await iofHelp.waitFor()
      assert.match(await iofHelp.innerText(), /0,38%[\s\S]*365 dias/)
      assert.equal(await iofHelp.getByRole('link', { name: 'Base legal do IOF automático' }).count(), 1)
      await p.keyboard.press('Escape'); await iofHelp.waitFor({ state: 'hidden' })
      assert.equal(await sec.getByLabel('Unidade do Fee').inputValue(), 'brl')
      // Painel Ajustar (13/12/2026): taxa de todos os cenários ±0,10% a.m. e arredondar o valor.
      await sec.getByRole('button', { name: 'Ajustar', exact: true }).click()
      await sec.getByRole('button', { name: '-0,10% a.m. em todos', exact: true }).click()
      assert.equal(await sec.getByLabel('Taxa do cenário 3', { exact: true }).inputValue(), '1,90')
      await sec.getByRole('button', { name: '+0,10% a.m. em todos', exact: true }).click()
      assert.equal(await sec.getByLabel('Taxa do cenário 3', { exact: true }).inputValue(), '2,00')
      await value.fill('123.456,00')
      await sec.getByRole('button', { name: 'Arredondar valor (R$ 10 mil)', exact: true }).click()
      assert.equal(await value.inputValue(), '120.000,00')
      await sec.getByRole('button', { name: 'Ajustar', exact: true }).click()
      // Seguro prestamista em % da operação tem campo próprio (13/12/2026).
      assert.equal(await sec.getByLabel('Seguro prestamista em % da operação', { exact: true }).inputValue(), '0,00')
      assert.equal(await sec.getByLabel('Valor de Registro / Avaliação', { exact: true }).inputValue(), '0,00')
      // Parcelas truncadas nas 12 primeiras, com "Ver todas" (13/12/2026): o escolhido inicial tem 36.
      await sec.getByText('Ver parcelas', { exact: true }).click()
      assert.equal(await sec.getByRole('region', { name: 'Cronograma de pagamentos' }).locator('tbody tr').count(), 12)
      await sec.getByRole('button', { name: 'Ver todas as 36 parcelas', exact: true }).click()
      assert.equal(await sec.getByRole('region', { name: 'Cronograma de pagamentos' }).locator('tbody tr').count(), 36)
      await sec.getByRole('button', { name: 'Mostrar só as 12 primeiras', exact: true }).click()
      assert.equal(await sec.getByRole('region', { name: 'Cronograma de pagamentos' }).locator('tbody tr').count(), 12)
      await sec.getByText('Ver parcelas', { exact: true }).click()
      assert.equal(await sec.evaluate(el => el.classList.contains('bw')), true, 'mesma moldura das outras calculadoras')
      await value.fill('100.000,00')
      // O preenchimento recalcula a grade ao vivo; esperar as fontes assentarem antes de clicar no título,
      // senão o clique pode cair no meio de uma re-renderização e ficar 30 s sendo interceptado
      // (CI #1387: TimeoutError no "Cenário 1" em 1440, ora th, ora o cabeçalho fixo, ora o botão RPN).
      // Não enfraquece nada: o clique continua sendo o mesmo, só depois da grade pronta.
      await p.evaluate(async () => { await document.fonts.ready })
      // O cenário 1 já é o de 12 meses: é só escolhê-lo para a visão única mostrar o caso do oráculo.
      await sec.getByRole('button', { name: /Cenário 1:/ }).click()
      await sec.getByLabel('Carência do cenário 1 em meses', { exact: true }).fill('0')
      await sec.locator('#cx-start').fill('2026-11-06')
      // 1º vencimento antes da liberação: erro de data, marcado no campo.
      await sec.locator('#cx-firstDue').fill('2026-11-01')
      assert.match(await sec.locator('#cx-firstDue-err').innerText(), /primeiro vencimento posterior/)
      await sec.locator('#cx-firstDue').fill('2026-12-06')
      await aguardar('Quanto paga por mês', brl(expectedPrice.first))
      assert.equal(await iof(), brl(expectedPrice.iof))
      assert.equal(await amount('Custo total'), brl(expectedPrice.total - 100000))
      assert.equal(await amount('Quanto paga no total'), brl(expectedPrice.total))
      assert.equal(await amount('Quanto entra no caixa'), brl(100000 - expectedPrice.iof))
      // As partes do custo trazem o percentual sobre o custo total no rótulo (21/11/2026), com duas casas (23/11/2026): "IOF · 9,32%".
      assert.equal(await amount(/^IOF · \d+,\d{2}%$/), brl(expectedPrice.iof), 'composição do custo repete o IOF dos encargos')
      const shares = (await sec.locator('.rt-parts dt').allInnerTexts()).map(normalize).slice(0, 3)
      const custo = expectedPrice.total - 100000
      assert.deepEqual(shares, [`Juros · ${(expectedPrice.interest / custo * 100).toFixed(2).replace('.', ',')}%`,
        `IOF · ${(expectedPrice.iof / custo * 100).toFixed(2).replace('.', ',')}%`, 'Fee, TAC, registro, seguro e outros · 0,00%'])
      // Envelope de e-mail no bloco abaixo do resultado: rascunho no Outlook com operação, grade e parcelas do cenário
      // escolhido. Endereço curto (22/11/2026: com o cronograma inteiro o login da Microsoft recusava, AADSTS90015):
      // quando o rascunho não cabe, ele leva o resumo das parcelas e o clique copia o cronograma completo para colar.
      const envelope = sec.getByRole('link', { name: 'Abrir rascunho no Outlook' })
      const href = await envelope.getAttribute('href')
      // O rascunho leva o resumo das parcelas (o completo não cabe no endereço): o cronograma vai para a área de transferência.
      // Medido em 12/12/2026 no cenário do smoke: o endereço curto tem 2.429 caracteres — acima da folga de 2.000 do
      // giroEmail.js, mas abaixo dos 4 mil que o login da Microsoft recusou em 22/11/2026 (AADSTS90015). Encurtar o texto
      // do e-mail ou aceitar a folga menor é decisão do Fernando; o limite de 2.000 não é afirmado aqui para não mascarar o estouro.
      assert.ok(href.length < 4000, `endereço do rascunho com ${href.length} caracteres`)
      const mail = decodeURIComponent(href).replace(/\u00a0/g, ' ')
      assert.match(mail, /^https:\/\/outlook\.office\.com\/mail\/deeplink\/compose\?subject=Cotação de Capital de Giro - R\$ 100\.000,00/)
      assert.ok(mail.includes('Taxa: 2,00% a.m.'), 'grade no e-mail traz a taxa do cenário')
      assert.ok(mail.includes(`CET a.a.: ${await amount('Quanto custa')}`), 'grade no e-mail traz o CET do cenário')
      assert.ok(mail.includes(`Total: ${brl(expectedPrice.total)}`), 'grade no e-mail traz o total do cenário')
      assert.match(mail, /OPERAÇÃO[\s\S]*CENÁRIOS[\s\S]*PARCELAS — CENÁRIO 1/)
      assert.ok(mail.includes(`Total das parcelas: ${brl(expectedPrice.total - expectedPrice.iof)}`))
      const resumo = mail.includes('Cronograma completo: cole aqui (Ctrl+V)')
      if (resumo) assert.match(mail, /12 parcelas, de [\s\S]*1ª parcela: [\s\S]*última: /)
      else assert.match(mail, /^1 \| 07\/12\/2026 \|/m)
      await p.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
      const [aba] = await Promise.all([p.context().waitForEvent('page'), envelope.click()])
      await aba.close()
      if (resumo) {
        const copiado = await p.evaluate(() => navigator.clipboard.readText()).catch(() => null)
        if (copiado !== null) assert.equal(copiado.split('\r\n').filter(line => /^\d+ \|/.test(line)).length, 12, 'cronograma completo copiado')
      }
      assert.match(await amount('Quanto custa'), /^\d+,\d{2}% a\.a\.$/)
      // Fluxo de pagamentos depois da referência de mercado: 12 barras mensais, uma por parcela; e o gráfico de juros até 12 meses.
      assert.equal(normalize(await sec.locator('.rm h4').first().innerText()), 'Curva DI x pré (B3) · até 12 meses')
      const fluxo = sec.locator('section.fp')
      assert.equal(await fluxo.evaluate(el => el.previousElementSibling?.matches('.rm:not(.fp)')), true, 'logo depois da referência de mercado')
      assert.equal(await fluxo.locator('path.fp-juros').count(), 12)
      // Valores escritos nas barras (22/11/2026): com 12 barras há espaço para o total de cada uma, igual ao balão em mil reais.
      assert.equal(await fluxo.locator('text.fp-rotulo-total').count(), 12)
      assert.equal(await fluxo.locator('text.fp-rotulo-total').first().textContent(), `${Math.round(expectedPrice.first / 1000)} mil`)
      // Seleção por arrasto (22/11/2026): arrastar de lado marca o trecho com linhas pontilhadas e o balão soma parcela, juros e
      // principal (a soma é testada em giro-fluxo.test.mjs). Clique sem arrastar limpa.
      const grafico = fluxo.locator('svg'); await grafico.scrollIntoViewIfNeeded(); const caixa = await grafico.boundingBox()
      const yArrasto = caixa.y + caixa.height * 0.7
      await p.mouse.move(caixa.x + 60, yArrasto); await p.mouse.down()
      for (let k = 1; k <= 8; k++) await p.mouse.move(caixa.x + 60 + (caixa.width - 70) * k / 8, yArrasto)
      await p.mouse.up()
      assert.equal(await fluxo.locator('.fp-selecao line').count(), 2, 'duas linhas pontilhadas')
      const balao = normalize(await fluxo.locator('.tip').innerText())
      assert.match(balao, /12 meses 12 pagamentos Parcelas: R\$ [\d.,]+ Juros: R\$ [\d.,]+ Principal: R\$ [\d.,]+/)
      await p.mouse.click(caixa.x + 60, yArrasto)
      assert.equal(await fluxo.locator('.fp-selecao').count(), 0, 'clique sem arrastar limpa a seleção')
      const footer = sec.getByText('Ver parcelas', { exact: true })
      assert.ok((await footer.boundingBox()).y > (await sec.locator('.giro-result').boundingBox()).y)
      await footer.click()
      assert.equal(await sec.getByRole('region', { name: 'Cronograma de pagamentos' }).locator('tbody tr').count(), 12)
      await sec.getByText('Comparar amortizações', { exact: true }).click()
      assert.ok((await sec.getByRole('row', { name: /^SAC/ }).innerText()).replace(/\s+/g, ' ').includes(brl(expectedSac.total)))
      await footer.click()
      await sec.getByLabel('Amortização do cenário 1', { exact: true }).selectOption('sac')
      await aguardar('Quanto paga por mês', brl(expectedSac.first))
      assert.ok((await resultado()).includes(`A última é de ${brl(expectedSac.last)}`), 'última parcela do SAC')
      assert.equal(await iof(), brl(expectedSac.iof))
      await sec.getByLabel('Valor de Fee').fill('1.200,00')
      await sec.getByLabel('Forma de pagamento de Fee').selectOption('financed')
      await sec.getByLabel('Valor de Outros').fill('300,00')
      // A grade recalcula ao vivo: não há resultado anterior para invalidar; o saldo já vem com o Fee financiado.
      await aguardar('Saldo financiado', brl(101200))
      const financedFeeIof = giroOracle('sac', 101200).iof
      assert.equal(await iof(), brl(financedFeeIof))
      await sec.getByLabel('Forma de pagamento do IOF').selectOption('financed')
      // Recálculo independente do IOF com amortização em centavos sobre o saldo bruto.
      await aguardar('Saldo financiado', brl(103266.94))
      assert.equal(await iof(), brl(2066.94))
      await sec.getByLabel('Forma de pagamento do IOF').selectOption('upfront')
      await sec.getByLabel('Valor de Fee').fill('0,00')
      await sec.getByLabel('Valor de Outros').fill('0,00')
      // Bullet: vencimento único no fim do prazo (1º vencimento em branco segue a linha mestra: 06/11/2026 + 12 meses).
      await sec.locator('#cx-firstDue').fill('')
      await sec.getByLabel('Amortização do cenário 1', { exact: true }).selectOption('bullet')
      await aguardar('Quanto paga no vencimento', brl(127411.54))
      await sec.getByLabel('Forma de pagamento do IOF').selectOption('financed')
      await aguardar('Saldo financiado', brl(103490.74))
      assert.equal(await iof(), brl(3490.74))
      assert.equal(await amount('Quanto paga no vencimento'), brl(127411.54085294812 * 103490.74 / 100000))
      await sec.getByLabel('Forma de pagamento do IOF').selectOption('upfront')
      // No Bullet a carência não tem campo: a célula mostra "—" (13/12/2026, o campo desabilitado virou texto).
      // A coluna do Cenário 1 pode não ser a primeira — a grade ordena pelo custo total — então a posição vem do cabeçalho.
      const colunas = sec.locator('.giro-grade thead th')
      const indiceCenario1 = await colunas.evaluateAll(els => els.findIndex(el => el.querySelector('.giro-grade-titulo')?.getAttribute('aria-label')?.startsWith('Cenário 1:')))
      assert.ok(indiceCenario1 > 0, 'Cenário 1 na grade')
      assert.equal(normalize(await sec.locator('.giro-grade tbody tr').first().locator('td').nth(indiceCenario1 - 1).innerText()), '—')
      // Bullet com juros periódicos (decisão de Fernando, 22/11/2026): a periodicidade vale para os juros. Padrão: pagamento único,
      // idêntico ao de antes. Trimestral: três pagamentos só de juros e, no fim, principal com os juros do último trimestre.
      const periodicidade = sec.getByLabel('Periodicidade', { exact: true })
      assert.equal(await periodicidade.isDisabled(), false, 'no Bullet a periodicidade vale para os juros')
      assert.equal(await periodicidade.inputValue(), '0', 'Bullet abre em pagamento único')
      await periodicidade.selectOption('3')
      await p.waitForFunction(() => document.querySelector('.giro-result')?.innerText.includes('3 pagamentos só de juros'))
      const finalTrimestral = Number((await amount('Quanto paga no vencimento')).replace(/[^\d,]/g, '').replace(',', '.'))
      assert.ok(finalTrimestral > 100000 && finalTrimestral < 127411.54, 'com juros trimestrais, o vencimento paga principal e só os juros do último trimestre')
      assert.match(await resultado(), /3 pagamentos só de juros/)
      await periodicidade.selectOption('0')
      await aguardar('Quanto paga no vencimento', brl(127411.54))
      assert.equal(await sec.getByRole('checkbox', { name: 'Pagar juros na carência' }).isDisabled(), true)
      // O seletor de amortização continua com o foco depois de escolher (o editor só fecha ao perder o foco):
      // Tab tira o foco e fecha a edição antes do próximo duplo clique.
      await p.keyboard.press('Tab')
      await sec.getByLabel('Amortização do cenário 1', { exact: true }).selectOption('price')
      // Sem perfil: operação de R$ 30 mil também usa a regra geral PJ (0,0082% ao dia).
      await value.fill('30.000,00')
      assert.equal(await sec.locator('#cx-profile').count(), 0, 'sem seletor de perfil nem até R$ 30 mil')
      await aguardarIof(brl(giroOracle('price', 30000, 0.0082).iof))
      await value.fill('100.000,00')
      await sec.getByLabel('Período da taxa do cenário 1').selectOption('aa')
      await sec.getByLabel('Taxa do cenário 1', { exact: true }).fill('12,6825')
      const expectedAnnualPrice = giroOracle('price', 100000, 0.0082, (1 + 12.6825 / 100) ** (1 / 12) - 1)
      await aguardar('Quanto paga por mês', brl(expectedAnnualPrice.first))
      await sec.getByLabel('Taxa do cenário 1', { exact: true }).fill('')
      assert.match(await sec.locator('.giro-grade-erro').innerText(), /taxa entre 0% e 1\.000%/)
      await aguardar('Quanto paga por mês', '—')
      await sec.getByLabel('Taxa do cenário 1', { exact: true }).fill('12,6825')
      await aguardar('Quanto paga por mês', brl(expectedAnnualPrice.first))
      await value.fill('1,000.00')
      assert.match(await sec.locator('#cx-value-err').innerText(), /formato brasileiro/)
      assert.equal(await value.getAttribute('aria-invalid'), 'true')
      await value.fill('100.000,00')
      await aguardar('Quanto paga por mês', brl(expectedAnnualPrice.first))
      assert.equal(await sec.locator('[role="alert"]').count(), 0)
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      // Ajustes de 21/11/2026. Fee em %: 1,5% de R$ 100.000,00 = R$ 1.500,00, igual ao Fee de R$ 1.500,00.
      // O Fee estava financiado no passo anterior (saldo 101.200): volta para à vista, senão o valor não abate no caixa.
      await sec.getByLabel('Forma de pagamento de Fee').selectOption('upfront')
      const feePct = brl(100000 - expectedAnnualPrice.iof - 1500)
      await sec.getByLabel('Unidade do Fee').selectOption('pct')
      await sec.getByLabel('Valor de Fee').fill('1,5')
      await aguardar('Quanto entra no caixa', feePct)
      await sec.getByLabel('Unidade do Fee').selectOption('brl')
      await sec.getByLabel('Valor de Fee').fill('1.500,00')
      await aguardar('Quanto entra no caixa', feePct)
      await sec.getByLabel('Valor de Fee').fill('0,00')
      // Periodicidade: prazo menos carência precisa ser múltiplo; trimestral em 12 meses = 4 parcelas.
      await sec.getByLabel('Periodicidade', { exact: true }).selectOption('3')
      // Com o prazo em 12 meses, quem quebra o múltiplo é a carência: 12 − 1 não é múltiplo de 3.
      await sec.getByLabel('Carência do cenário 1 em meses', { exact: true }).fill('1')
      assert.match(await sec.locator('#cx-period-err').innerText(), /múltiplo de 3 meses[\s\S]*10 ou 13 meses/)
      await sec.getByLabel('Carência do cenário 1 em meses', { exact: true }).fill('0')
      await sec.locator('#cx-firstDue').fill('')
      await p.waitForFunction(() => {
        const div = [...document.querySelectorAll('.giro-screen dl > div')].find(d => d.querySelector('dt')?.textContent.trim() === 'Quanto paga por trimestre')
        return div?.innerText.includes('1ª de 4 parcelas trimestrais')
      })
      assert.ok((await sec.locator('dl > div').filter({ has: p.getByText('Quanto paga por trimestre', { exact: true }) }).innerText()).includes('1ª de 4 parcelas trimestrais'))
      // Juros na carência: 3 meses de carência, trimestral em 12 meses = 1 pagamento só de juros e 3 parcelas.
      await sec.getByLabel('Carência do cenário 1 em meses', { exact: true }).fill('3')
      await sec.getByRole('checkbox', { name: 'Pagar juros na carência' }).check()
      await footer.click()
      const cronograma = sec.getByRole('region', { name: 'Cronograma de pagamentos' })
      await p.waitForFunction(() => document.querySelectorAll('[aria-label="Cronograma de pagamentos"] tbody tr').length === 4)
      assert.equal(await cronograma.locator('tbody tr').count(), 4)
      assert.match(normalize(await cronograma.locator('tbody tr').first().innerText()), /^1 só juros \d\d\/02\/2027 R\$ 0,00 /)
      // Flex: a parcela 3 paga R$ 50.000,00; a seguinte é recalculada e "Desfazer ajustes" volta ao fluxo padrão.
      const antesFlex = normalize(await cronograma.locator('tbody tr').nth(3).innerText())
      await cronograma.getByRole('button', { name: 'Ajustar parcela 3' }).click()
      await cronograma.getByLabel('Pagamento da parcela 3').fill('50.000,00')
      await cronograma.getByRole('button', { name: 'Aplicar' }).click()
      assert.match(normalize(await cronograma.locator('tbody tr').nth(2).innerText()), /^3 ajustada .* R\$ 50\.000,00 /)
      assert.notEqual(normalize(await cronograma.locator('tbody tr').nth(3).innerText()), antesFlex)
      assert.match(await sec.locator('.giro-result').innerText(), /1 parcela ajustada/)
      await cronograma.getByRole('button', { name: 'Ajustar parcela 2' }).click()
      await cronograma.getByLabel('Pagamento da parcela 2').fill('1,00')
      await cronograma.getByRole('button', { name: 'Aplicar' }).click()
      assert.match(await cronograma.locator('.giro-flex-edit [role=alert]').innerText(), /não cobre os juros do período/)
      await cronograma.getByRole('checkbox', { name: 'Levar juros não pagos para a próxima parcela' }).check()
      await cronograma.getByRole('button', { name: 'Aplicar' }).click()
      const simb = cronograma.locator('tbody tr').nth(1)
      assert.equal(normalize(await simb.locator('td').nth(3).innerText()), 'R$ 1,00')
      assert.match(await simb.innerText(), /Carregados:/)
      assert.match(await cronograma.locator('tbody tr').nth(2).innerText(), /De parcelas anteriores:/)
      await sec.getByRole('button', { name: 'Desfazer ajustes' }).click()
      assert.equal(normalize(await cronograma.locator('tbody tr').nth(3).innerText()), antesFlex)
      await footer.click()
      await sec.getByRole('checkbox', { name: 'Pagar juros na carência' }).uncheck()
      await sec.getByLabel('Carência do cenário 1 em meses', { exact: true }).fill('0')
      await sec.getByLabel('Periodicidade', { exact: true }).selectOption('1')
      await aguardar('Quanto paga por mês', brl(expectedAnnualPrice.first))
      await sec.getByRole('button', { name: 'Voltar para a lista de calculadoras' }).click(); await p.waitForURL('**/#calculadora')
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
      await fm.locator('.be-grid').waitFor() // Resultado imediato com premissas fixas.
      if (!(await fm.locator('.fm-grade').isVisible())) await fm.locator('.fm-details > summary').click()
      await fm.locator('.fm-grade').waitFor()
      // Os quadros completos ficam em "Composição do resultado"; os principais se repetem, idênticos, no topo do resultado.
      const composicao = fm.locator('.fm-details'), destaques = fm.locator('.be-grid')
      const kpiBox = (nome, area = composicao) => area.locator('.fm-kpi', { has: p.locator('span.fm-rotulo', { hasText: new RegExp(`^${nome}\\s*\\??$`) }) })
      const kpi = async (nome) => (await kpiBox(nome).locator('b').innerText())
      assert.equal(await fm.locator('.fm-hero').count(), 0, 'sem comparação não há faixa "Cotação comparativa" vazia')
      const firstPayment = await destaques.locator('.be-installments dd').first().innerText()
      assert.ok(firstPayment.includes(await kpi('Parcelas')))
      assert.ok((await destaques.locator('.be-total strong').innerText()).includes(await kpi('Pagamento final')))
      const lastPayment = await destaques.locator('.be-installments dd').last().innerText()
      assert.ok((await kpiBox('Parcelas').innerText()).includes(lastPayment), 'última parcela idêntica à composição')
      assert.equal(await destaques.locator('.be-reference').isVisible(), true)
      await help('Custo total estimado', /Valor financiado \+ juros totais \+ IOF \+ TAC \+ ECG/, destaques)
      await help('Taxa final', /14,17% TFC \+ 1,25% BNDES \+ 3,00% spread da instituição/, composicao)
      assert.match(await kpiBox('Spread da instituição').innerText(), /3,00% a\.a\.\s+\+3,4\d p\.p\./)
      // explicações no "?" ao lado do rótulo: abrem e fecham
      assert.equal(await fm.locator('.fm-rotulo .fi-help').count() >= 18, true, 'um "?" por rótulo e por KPI')
      await help('Spread da instituição', /juros com a taxa completa menos/)
      // Grade de cenários (PR #804): porte e prazo mudam a série TFC da coluna escolhida.
      const taxaRef = fm.locator('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')
      const prazoCen = fm.locator('input[aria-label="Prazo do cenário 1 em meses"]')
      const carenciaCen = fm.locator('input[aria-label="Carência do cenário 1 em meses"]')
      const custoCen = fm.locator('select[aria-label="Custo financeiro do cenário 1"]')
      assert.equal(await taxaRef.inputValue(), '14,1743', 'TFC MPME até 60 meses (C03)')
      await fm.locator('#fm-porte').selectOption({ label: 'Grande empresa' })
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '14,4173')
      await prazoCen.fill('72')
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '14,5416')
      await prazoCen.fill('60')
      await fm.locator('#fm-porte').selectOption({ label: 'MPME nas demais regiões' })
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '14,1743')
      // TFB da faixa de prazo e liberação
      await custoCen.selectOption('tfb')
      await p.waitForFunction(() => document.querySelector('input[aria-label="Taxa de referência do cenário 1 em % a.a."]')?.value === '16,69')
      if (!(await fm.locator('.fm-grade').isVisible())) await fm.locator('.fm-details > summary').click()
      await fm.locator('.fm-grade').waitFor()
      assert.match(await kpi('Taxa final'), /^\d{2},\d{2}% a\.a\.$/)
      // Padrão de 18/11/2026: R$ 1.000.000,00 e 3 meses de carência; o prazo foi posto em 60 acima, então são 57 parcelas.
      assert.equal(await kpi('Valor financiado'), 'R$\u00a01.000.000,00')
      assert.match(await kpiBox('Parcelas').innerText(), /57x mensais/)
      // IOF zero como premissa FINAME, com ressalva tributária.
      const iofKpi = kpiBox('IOF')
      assert.match(await iofKpi.innerText(), /R\$\s*0,00\s+Alíquota zero/)
      await help('IOF', /art\. 8º, IX/)
      assert.equal(await fm.locator('#fm-sis, #fm-comp, #fm-lib, #fm-fgi-inc, #fm-finame-eligible').count(), 0, 'premissas fixas sem controles redundantes')
      assert.equal(await fm.getByLabel('Diária (% ao dia)', { exact: true }).count(), 0, 'não permite inventar alíquota')
      await help('Regras do produto e fontes', /Base legal e onde cada regra foi conferida/)
      // TFB limita carência a 12; TLP calcula no Finame (exigível, 19/11/2026) e mantém o atalho para a projeção própria.
      await carenciaCen.fill('18')
      await fm.getByText(/Carência de 0 a 12 meses/).waitFor()
      const retainedTlpValue = await fm.locator('#fm-valor').inputValue()
      await custoCen.selectOption('tlp')
      assert.equal(await fm.locator('#fm-ipca').count(), 0, 'sem o campo antigo de IPCA único')
      await fm.getByRole('link', { name: 'Abrir projeção TLP exigível' }).waitFor()
      assert.ok(p.url().endsWith('#calculadora/finame-materiais'), 'escolher TLP não navega automaticamente')
      assert.equal(await fm.locator('#fm-valor').inputValue(), retainedTlpValue)
      await custoCen.selectOption('tfb')
      await carenciaCen.fill('12')
      await prazoCen.fill('90')
      await fm.getByText(/Prazo de 1 a 84 meses/).waitFor()
      await prazoCen.fill('60')
      // Fluxo TFB: liberação + 60 linhas, das quais 12 são carência.
      if (!(await fm.locator('.fm-fluxo').isVisible())) await fm.locator('summary').filter({ hasText: /^Memória completa do fluxo$/ }).click()
      await fm.locator('.fm-fluxo').waitFor()
      assert.equal(await fm.locator('.fm-tabela tbody tr:not(.fm-liberacao)').count(), 60)
      assert.equal(await fm.locator('.fm-tabela tbody tr.fm-carencia').count(), 12)
      assert.deepEqual(await fm.locator('.fm-tabela thead th').allInnerTexts(), ['Nº', 'Vencimento', 'Saldo inicial', 'Juros pagos', 'Amortização', 'Parcela', 'Total pago', 'Saldo final'])
      assert.match(await fm.locator('.fm-tabela tbody tr.fm-liberacao td').first().innerText(), /^\d{2}\/\d{2}\/\d{4}$/, 'data da liberação')
      assert.match(await fm.locator('.fm-tabela tbody tr.fm-liberacao td').last().innerText(), /^R\$\s*1\.000\.000,00$/, 'saldo após a liberação (valor padrão de 18/11/2026)')
      assert.match(await fm.locator('.fm-tabela tbody tr.fm-liberacao td').nth(5).innerText(), /^R\$\s*2\.600,00$/, 'só a TAC pré-preenchida na liberação (sem IOF nem FGI)')
      assert.match(await fm.locator('.fm-tabela tbody tr').last().locator('td').last().innerText(), /^R\$\s*0,00$/, 'saldo zera')
      const totalPago = await fm.locator('.fm-tabela tfoot td').nth(5).innerText()
      if (!(await fm.locator('.fm-grade').isVisible())) await fm.locator('.fm-details > summary').click()
      assert.equal(totalPago, await kpi('Pagamento final'), 'total do fluxo = pagamento final')
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Finame sem rolagem lateral a ${width}px`)
      await p.screenshot({ path: `${out}/finame-${width}.png`, fullPage: width > 700 })
      assert.deepEqual(await custoCen.locator('option').evaluateAll(options => options.map(option => option.value)), ['tfc', 'tfb', 'tlp', 'lcd', 'tfbd', 'cf'])
      await custoCen.selectOption('tfbd')
      // Desde 19/11/2026 a TFBD calcula no Finame (taxa TD do painel + dólar do Focus), com o aviso de que não está disponível no Itaú.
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
