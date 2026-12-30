// Capital de Giro nos três cartões Dados, Encargos e Resultado, com Cenários por prazo abaixo (15/12/2026).
// A tela só reparte e reordena números que a conta já devolve; aqui fica provado que as repartições fecham em centavos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { giroOperation } from '../src/creditComparison.js'

const cents = value => Math.round(value * 100)
const base = { value: 1000000, n: 24, rate: 2, unit: 'am', start: '2026-11-21', firstDue: '2026-12-21', calendars: ['BR'] }
const cases = [
  ['Price sem despesas', { system: 'price' }],
  ['SAC com despesas à vista', { system: 'sac', fees: 3150 }],
  ['Price com despesas financiadas', { system: 'price', financedFees: 5000 }],
  ['Price com IOF financiado', { system: 'price', financeIof: true, fees: 800, financedFees: 1200 }],
  ['Price com carência de 6 meses', { system: 'price', n: 18, firstDue: '2027-06-21', fees: 5000 }],
  ['Bullet', { system: 'bullet', n: 1, firstDue: '2028-11-21' }],
]

for (const [name, extra] of cases) test(`resultado fecha em centavos: ${name}`, () => {
  const r = giroOperation({ ...base, ...extra })
  assert.equal(r.ok, true)
  // "Do que é feito o custo": juros + IOF + despesas (à vista e financiadas) = custo total.
  assert.equal(cents(r.interest) + cents(r.iof) + cents(r.fees + r.financedFees), cents(r.cost))
  // "Total pago" = valor solicitado + custo total.
  assert.equal(cents(r.total), cents(r.value) + cents(r.cost))
  // Linha do tempo, liberação: valor solicitado menos o que é pago na liberação (despesas e IOF à vista) = líquido.
  assert.equal(cents(r.value) - cents(r.fees) - (r.financeIof ? 0 : cents(r.iof)), cents(r.net))
})

test('controle do motor do Painel: R$ 1 milhão, 24 meses, Price, 2% a.m.', () => {
  const r = giroOperation({ ...base, system: 'price' })
  assert.deepEqual([r.net, r.rows[0].payment, r.total, r.cost, r.interest, r.iof], [972057.48, 53046.05, 1301047.61, 301047.61, 273105.09, 27942.52])
  assert.equal(r.rows.at(-1).date, '2028-11-21')
})

test('carência entra na linha do tempo com os juros somados ao saldo', () => {
  const r = giroOperation({ ...base, system: 'price', n: 18, firstDue: '2027-06-21' })
  assert.ok(r.graceDays > 0 && r.capitalizedGrace > 0)
  assert.equal(giroOperation({ ...base, system: 'price' }).capitalizedGrace, 0)
})

const fonte = name => readFile(new URL('../giro/dist/' + name, import.meta.url), 'utf8')

test('Giro no Painel com os três quadros e as tabelas na ordem da visita (28/12/2026)', async () => {
  const html = await fonte('index.html')
  const ordem = ['simulationBox', 'advCosts', 'results27', 'termsBox', 'flow', 'scenarioDialog']
  const pos = ordem.map(id => html.indexOf('id="' + id + '"'))
  assert.ok(pos.every((v, i) => v > 0 && (!i || v > pos[i-1])))
  assert.match(html, /id="termsBox" open>/)
  assert.deepEqual([...html.matchAll(/class="expense"><label for="(\w+)"/g)].map(x => x[1]),
    ['iof','fee','tariff','registry','insurancePct','other'])
  for (const campo of ['Valor líquido', 'Total pago', 'CET anual', 'Custo total']) assert.ok(html.includes(campo))
  const prazos = await fonte('prazos23.js')
  assert.match(prazos, /main = \[12, 24, 36, 48\];/)
  assert.match(prazos, /classList.toggle\('termChosen', selected\)/)
  // O quadro Resultado voltou no computador, ao lado dos outros dois. No celular a faixa do alto faz o papel dele.
  assert.match(await fonte('pacote2.css'), /@media\(max-width:760px\)\{html:root main #terms>#results27\{display:none!important\}\}/)
  assert.match(await fonte('complementos.css'), /@media screen and \(min-width:1152px\)\{\s*html:root body:not\(\.giro-slide\) main #terms\{grid-template-columns:repeat\(3,/)
  assert.match(await fonte('complementos.css'), /#terms>:is\(#simulationBox,#advCosts,#results27\)\[open\]\{align-self:stretch/)
  assert.match(await fonte('complementos.css'), /#terms>:is\(#simulationBox,#advCosts,#results27\):not\(\[open\]\)\{align-self:start/)
  assert.doesNotMatch(await fonte('cartoes27.css'), /#terms:has\(\.tile details\[open\]\)>\.tile\{align-self:start\}/)
  assert.match(await fonte('giro23.js'), /matchMedia\?\.\('\(min-width:1152px\)'\)/)
  for (const id of ['showOperation', 'resultadoPDF', 'resultadoZap', 'newScenario'])
    assert.match(html, new RegExp('id="' + id + '"[^>]*aria-label="[^"]+"'), id + ' só com ícone tem nome')
})

test('os recursos da calculadora são locais e a tela não depende de outro site', async () => {
  const html = await fonte('index.html')
  const nomes = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|txt))"/g)].map(x => x[1])
  assert.ok(nomes.includes('painel.js') && nomes.includes('selecao28.js') && nomes.includes('envio.js'))
  for (const nome of nomes) {
    assert.match(nome, /^[\w-]+\.(?:js|css|txt)$/)
    assert.ok((await fonte(nome)).length)
  }
  assert.doesNotMatch(html, /<(?:iframe|script|link)\b[^>]*(?:src|href)="(?:https?:)?\/\//i)
  const integrado = await readFile(new URL('../src/CapitalDeGiro.jsx', import.meta.url), 'utf8')
  assert.match(integrado, /giro\/index\.html/)
  assert.match(integrado, /src=\{urlGiro\(apresentacao\)\}/)
  assert.doesNotMatch(integrado, /srcDoc=/)
  assert.doesNotMatch(integrado, /import\.meta\.glob/)
  assert.match(html, /classList\.add\('giro-slide'\)/)
  assert.match(integrado, /voltarPainel/)
  assert.match(integrado, /data-theme/)
})

test('vencimento único e quitação no Bullet preservam o singular', async () => {
  const source = await fonte('totais27.js')
  assert.ok(source.includes("n===1?'Vencimento em '"))
  assert.ok(source.includes("if(report.bullet)return 'Quitação em '"))
  const one = giroOperation({ ...base, system: 'price', n: 1 })
  assert.equal(one.rows.length, 1)
})

test('a simulação começa com R$ 1.000.000 solicitados', async () => {
  assert.match(await fonte('index.html'), /id="amount" value="1\.000\.000,00"/)
})
