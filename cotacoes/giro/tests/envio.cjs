// Dados fictícios. O e-mail é montado em memória e nenhum cliente é aberto.
/* global calendarFor, giroLayout, GiroMath, giroPct */
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const path = require('node:path')
globalThis.window = globalThis
for (const nome of ['estados', 'locais', 'referencias', 'calendar', 'fluxo', 'motor', 'regras', 'painel', 'executivo']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../dist', nome + '.js'), 'utf8'), { filename: nome + '.js' })
}
const { rascunho, eml } = require('../dist/envio.js')
const city = 'Sorocaba - SP', cal = calendarFor(city, [], [], true)
function exemplo(id, dados = {}) {
  const v = giroLayout({ painel: true, name: 'Cenário ' + id, system: 'price', term: 36, graceMonths: 0,
    period: 1, amountKind: 'gross', rate: 1.5, amount: 250000, date: '2026-12-16', base: 'dc', city, cal,
    taxMode: 'pj', fee: 1000, tariff: 500, other: 0, edits: {}, dates: {}, cap: 0, exceptions: [], prefix: [], ...dados })
  return { ...v, s: GiroMath.solve(v) }
}
const curto = exemplo(2, { term: 12 })
const longo = exemplo(1, { term: 48 })
const editado = exemplo(3, { graceMonths: 6, dates: { 3: '2027-09-22' } })
const juros = exemplo(4, { edits: { 2: { key: 'payment', value: 2000, carry: true } } })
const num = valor => valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
for (const itens of [[curto], [editado], [juros], [curto, longo], [curto, longo, editado, juros]]) {
  const antes = JSON.stringify(itens)
  const mail = rascunho(itens)
  assert.equal(JSON.stringify(itens), antes)
  assert.doesNotMatch(mail.completo, /undefined|NaN|Infinity/)
  if (itens.length <= 2) assert.ok(mail.href)
  if (mail.href) {
    assert.ok(mail.href.length <= 2000)
    const url = new URL(mail.href)
    assert.equal(url.protocol, 'mailto:')
    assert.equal(url.pathname, '')
    assert.deepEqual([...url.searchParams.keys()], ['subject', 'body'])
    assert.equal(url.searchParams.get('body'), mail.mensagem)
  }
  for (const item of itens) {
    const { s } = item
    for (const valor of [num(s.net), num(s.interest), num(s.tax.total), num(s.costs), num(s.total), num(s.cost), giroPct(item.rate), giroPct(s.cet, true)]) {
      assert.ok(mail.completo.includes(valor), valor)
      if (mail.href) assert.ok(mail.mensagem.includes(valor), valor)
    }
    for (const row of s.rows) {
      assert.ok(mail.completo.includes([row.date, num(row.principal), num(row.jurosPagos ?? row.interest), num(row.payment), num(row.balance)].join(' | ')))
    }
  }
  const arquivo = eml(mail)
  assert.match(arquivo, /^X-Unsent: 1\r\n/)
  assert.doesNotMatch(arquivo, /^(To|Cc|Bcc):/im)
  assert.equal(Buffer.from(arquivo.split('\r\n\r\n')[1], 'base64').toString('utf8'), mail.completo)
}
const par = rascunho([curto, longo], 'Síntese comparativa.')
assert.ok(par.completo.indexOf('Cenário 2') < par.completo.indexOf('Cenário 1'))
assert.match(par.completo, /Síntese comparativa/)
const livre = rascunho([{ ...curto, name: 'Apelido livre' }, longo], 'Apelido livre na síntese.')
assert.doesNotMatch(livre.completo, /Apelido livre/)
assert.match(rascunho([editado]).completo, /22\/09\/2027/)
assert.match(rascunho([juros]).completo, /juros foi transferida/)
console.log('Giro · e-mail e arquivo sem destinatário, cenários, ajustes, CET e limite de 2.000 caracteres conferidos.')
