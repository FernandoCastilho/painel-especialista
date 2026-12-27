// Correções do Capital de Giro de 19/12/2026 (frente A): IOF PJ geral fixo sem
// enquadramento, alvos de toque de 44px, Total com peso maior que o CET,
// preto e âmbar no escuro e e-mail HTML no perfil do BNDES sem ordenar por custo nem recomendação.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const dist = name => readFile(new URL('../giro/dist/' + name, import.meta.url), 'utf8')

// Recálculo independente (estilo Auditor): Price mensal, dias corridos/30,
// carência de 3 meses capitalizada, IOF 0,38% + 0,0082% ao dia sobre o
// principal amortizado com teto de 365 dias, CET por bisseção em dias/365.
// Não usa nenhuma função do motor do giro.
function recalculoIndependente() {
  const principal = 150000, taxa = 0.0169, carencia = 3, parcelas = 33
  const inicio = Date.UTC(2026, 11, 16)
  const vencimento = k => { // k meses depois da liberação, mesmo dia, ajustado p/ dia útil (seg-sex, sem feriado neste exemplo conferido à mão)
    const d = new Date(Date.UTC(2026, 11 + k, 16))
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1)
    return d
  }
  // Feriados nacionais que caem em dia útil no período e empurram o vencimento:
  const feriados = new Set(['2027-01-01', '2027-04-21', '2027-05-01', '2027-09-07', '2027-10-12',
    '2027-11-02', '2027-11-15', '2027-12-25', '2028-01-01', '2028-04-21', '2028-05-01', '2028-09-07',
    '2028-10-12', '2028-11-02', '2028-11-15', '2028-12-25', '2029-01-01', '2029-04-21', '2029-05-01',
    '2029-09-07', '2029-10-12', '2029-11-02', '2029-11-15', '2029-12-25', '2027-02-16', '2027-02-17',
    '2027-03-26', '2027-06-03', '2028-02-29', '2028-03-01', '2028-04-14', '2028-06-15', '2029-02-13',
    '2029-02-14', '2029-03-30', '2029-05-31', '2027-11-20', '2028-11-20', '2029-11-20', '2027-12-31',
    '2028-12-31', '2029-12-31'])
  const util = k => {
    const d = vencimento(k)
    while (feriados.has(d.toISOString().slice(0, 10)) || d.getUTCDay() === 0 || d.getUTCDay() === 6) {
      d.setUTCDate(d.getUTCDate() + 1)
    }
    return d
  }
  const dias = d => Math.round((d - inicio) / 86400000)
  const datas = Array.from({ length: parcelas }, (_, i) => util(carencia + 1 + i))
  // Saldo após a carência capitalizada: dias além de 30 até o 1º vencimento.
  const diasCarencia = Math.max(0, Math.min(dias(new Date(Date.UTC(2027, 3, 16))), dias(datas[0])) - 30)
  const abertura = Math.round(principal * Math.exp(Math.log1p(taxa) * diasCarencia / 30) * 100) / 100
  // Fatores Price por dias corridos entre vencimentos.
  const logs = []
  let anterior = new Date(inicio + diasCarencia * 86400000)
  for (const d of datas) { logs.push(Math.log1p(taxa) * Math.round((d - anterior) / 86400000) / 30); anterior = d }
  const fracoes = []
  let resto = 0
  const depois = []
  for (let k = logs.length - 1; k >= 0; k--) { depois[k] = resto; resto = (1 + resto) * Math.exp(-logs[k]) }
  for (let k = 0; k < logs.length; k++) fracoes[k] = k === logs.length - 1 ? 1 : 1 - depois[k] / resto
  const cent = v => Math.round(v * 100) / 100
  let saldo = abertura, original = principal
  const linhas = datas.map((d, k) => {
    const juros = cent(saldo * Math.expm1(logs[k]))
    const amort = k === datas.length - 1 ? saldo : cent(cent(abertura * fracoes[k]) - (abertura - saldo))
    saldo = cent(saldo - amort)
    const amortOriginal = k === datas.length - 1 ? original : cent(cent(principal * fracoes[k]) - (principal - original))
    original = cent(original - amortOriginal)
    return { dias: dias(d), pagamento: cent(amort + juros), amortOriginal }
  })
  const iofFixo = principal * 0.38 / 100
  const iofDiario = linhas.reduce((s, l) => s + l.amortOriginal * Math.min(l.dias, 365) * 0.0082 / 100, 0)
  const iof = cent(iofFixo + iofDiario)
  const liquido = cent(principal - iof)
  const somaParcelas = cent(linhas.reduce((s, l) => s + l.pagamento, 0))
  const pv = log => linhas.reduce((s, l) => s + l.pagamento * Math.exp(-log * l.dias / 365), 0)
  let lo = 0, hi = 1
  while (pv(hi) > liquido) hi *= 2
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (pv(mid) > liquido) lo = mid; else hi = mid }
  const cet = Math.expm1((lo + hi) / 2) * 100
  return { parcela: linhas[0].pagamento, total: cent(somaParcelas + iof), cet, liquido, iof }
}

test('exemplo do Auditor: R$ 150 mil, 36 meses, carência 3, 1,69% a.m. bate no recálculo independente', async () => {
  const esperado = { parcela: 6304.93, total: 212802.68, cet: 25.2106, liquido: 145260.02 }
  const independente = recalculoIndependente()
  assert.equal(independente.parcela, esperado.parcela)
  assert.equal(independente.total, esperado.total)
  assert.equal(Math.round(independente.cet * 10000) / 10000, esperado.cet)
  assert.equal(independente.liquido, esperado.liquido)

  globalThis.window = globalThis
  for (const nome of ['estados', 'locais', 'referencias', 'calendar', 'fluxo', 'motor', 'regras', 'painel', 'executivo']) {
    vm.runInThisContext(await dist(nome + '.js'), { filename: nome + '.js' })
  }
  const cal = globalThis.calendarFor('Votorantim - SP', [], [], true)
  const v = globalThis.giroLayout({ painel: true, name: 'Cenário 1', system: 'price', term: 36, graceMonths: 3,
    period: 1, amountKind: 'gross', rate: 1.69, amount: 150000, date: '2026-12-16', base: 'dc',
    city: 'Votorantim - SP', cal, fee: 0, tariff: 0, other: 0, edits: {}, dates: {}, cap: 0, exceptions: [], prefix: [] })
  const s = globalThis.GiroMath.solve(v)
  assert.equal(s.payment, esperado.parcela)
  assert.equal(Math.round((s.total + s.tax.total) * 100) / 100, esperado.total)
  assert.equal(Math.round(s.cet * 10000) / 10000, esperado.cet)
  assert.equal(s.net, esperado.liquido)
  assert.equal(s.tax.rate, 820, 'diária fixa de 0,0082% (820 décimos de milionésimo)')
})

test('sem enquadramento de IOF na tela nem no motor do giro', async () => {
  const arquivos = ['index.html', 'app.js', 'fluxo.js', 'motor.js', 'painel.js', 'regras.js',
    'scenarios.js', 'ux.js', 'executivo.js', 'present.js', 'envio.js']
  for (const nome of arquivos) {
    const texto = await dist(nome)
    assert.doesNotMatch(texto, /taxMode|taxCode|Enquadramento do IOF/, nome)
    assert.doesNotMatch(texto, /Simples ou MEI|Simples \/ MEI|Isenção integral|diária zero/i, nome)
  }
  const html = await dist('index.html')
  assert.match(html, /IOF PJ geral fixo: 0,38% \+ 0,0082% ao dia, teto de 365 dias/)
})

// Pedido de Fernando em 27/12/2026: os cinco quadros têm a mesma cor, fechados e abertos.
test('Dados da operação e Encargos seguem a cor dos outros quadros, com a barra só quando abertos', async () => {
  const cartoes = await dist('cartoes27.css'), quadros = await dist('quadros.css')
  const regra = (css, seletor) => css.slice(css.indexOf('\n' + seletor + '{')).match(/\{([^}]*)\}/)[1]
  for (const [css, quadro] of [[cartoes, '#terms>.tile'], [quadros, 'main>.giroPanel']]) {
    assert.match(regra(css, quadro + '>.panelHead'), /background:var\(--cg-panel\)/, quadro)
    assert.match(regra(css, quadro + '[open]>.panelHead'), /background:var\(--panel-head\)/, quadro)
  }
  assert.match(regra(cartoes, '#terms>.tile[open]>.panelHead::before'), /width:4px.*background:var\(--cg-accent\)/)
  assert.doesNotMatch(cartoes, /#terms>\.tile>\.panelHead::before/)
})

test('alvos de toque de 44px e Total com peso maior que o CET', async () => {
  const css = await dist('interacao28.css')
  assert.match(css, /html:root button\{min-height:44px\}/)
  assert.match(css, /#scenarioTabs \.scenarioTab button/)
  assert.match(css, /#calendar button\{min-height:44px\}/)
  assert.match(css, /\.datePick\{min-width:44px;min-height:44px\}/)
  const total = css.match(/\.rTotal b\{([^}]*)\}/)[1]
  const cet = css.match(/\.rCet b\{([^}]*)\}/)[1]
  assert.match(total, /font-weight:800/)
  assert.match(cet, /font-weight:600/)
  const html = await dist('index.html')
  // Pedido de Fernando em 27/12/2026: o aviso "Recalcula ao alterar" saiu da tela.
  assert.doesNotMatch(html + css, /Recalcula ao alterar|recalcNote/)
  assert.doesNotMatch(html, /type="range"/, 'sem sliders')
})

test('grafite e âmbar no escuro do giro, sem azul de destaque (24/12/2026)', async () => {
  const cartoes = await dist('cartoes27.css')
  assert.match(cartoes, /--cg-bg:#050505;--cg-panel:#1C1C1E/)
  assert.match(cartoes, /--cg-accent:#FFB000/)
  assert.match(cartoes, /--cg-hero:#1C1C1E/)
  assert.doesNotMatch(cartoes, /--cg-hero:#10254A|--cg-accent:#FF6200/)
  const interacao = await dist('interacao28.css')
  assert.doesNotMatch(interacao, /#17325F|#1C4070|#305786/)
})

test('sem ordenar por custo nem recomendar; check verde só destaca menor custo (21/12/2026)', async () => {
  for (const nome of ['scenarios.js', 'executivo.js', 'present.js', 'envio.js']) {
    // O rótulo do check verde, só para leitor de tela e dica, é a única menção aceita.
    const texto = (await dist(nome)).replace(/(?:setAttribute\('aria-label',|\.title=)'menor custo total'/g, '')
    assert.doesNotMatch(texto, /giroCompareCost|custo crescente|Menor custo|Menor parcela|Menor pico|menor custo total|tem o menor custo/, nome)
  }
  const envio = await dist('envio.js')
  assert.match(envio, /na ordem em que foram criados/)
  assert.match(envio, /multipart\/alternative/)
  assert.match(envio, /background:\$\{AZUL\}/)
})
