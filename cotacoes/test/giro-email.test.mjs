// E-mail da cotação do Capital de Giro (formato profissional, 11/12/2026): saudação, abertura com a recomendação
// do cenário escolhido, resumo da operação, grade de cenários (colunas e linhas, como na simulação), condições,
// fecho, assinatura, rodapé e o cronograma do cenário escolhido. Só apresentação: os números vêm da conta.
import test from 'node:test'
import assert from 'node:assert/strict'
import { calcularCenarios } from '../src/giroCenarios.js'
import { giroEmailLink, giroEmailText, giroEml, giroGradeTexto } from '../src/giroEmail.js'

const base = { value: 500000, start: '2026-12-11', firstDue: '', period: 1, bulletPeriod: 0, graceInterest: false,
  profile: 'pj', eligible: false, fees: 0, financedFees: 0, financeIof: false, iofOn: true, calendars: ['BR'] }
const cenarios = [
  { term: '12', grace: '0', rate: '1,90', unit: 'am', system: 'price' },
  { term: '24', grace: '3', rate: '2,00', unit: 'am', system: 'price' },
  { term: '36', grace: '6', rate: '2,10', unit: 'am', system: 'sac' },
]
const itens = calcularCenarios({ base, cenarios })
const escolhido = 1
const emailBase = { value: 500000, start: '2026-12-11', pracaLabel: 'São Paulo', periodLabel: 'Mensal',
  guarantee: 'Sem garantia', iofOn: true, charges: [] }
const dados = (extra = {}) => ({ itens, escolhido, base: emailBase, cliente: { nome: '', empresa: '', email: '' },
  simuladoEm: '2026-12-11', ...extra })
const plain = text => text.replace(/\u00a0/g, ' ')

test('corpo profissional: saudação, operação, grade, condições, fecho e rodapé, nesta ordem, sem recomendação', () => {
  const { subject, body } = giroEmailText(dados())
  // O espaço depois de R$ é o espaço fixo do formato brasileiro.
  assert.equal(subject.replace(/\u00a0/g, ' '), 'Cotação de Capital de Giro - R$ 500.000,00')
  const ordem = ['Prezado(a) Sr(a). [Nome do cliente],', 'OPERAÇÃO', 'CENÁRIOS', 'O CET inclui juros, IOF e encargos.',
    'Fico à disposição', 'Atenciosamente,', 'Fernando Toledo de Castilho', 'Esta simulação não é uma proposta de crédito.',
    'PARCELAS — CENÁRIO 2'].map(text => body.indexOf(text))
  assert.ok(ordem.every((at, k) => at >= 0 && (k === 0 || at > ordem[k - 1])), 'blocos na ordem do formato profissional')
  // Sem seleção de melhor operação (14/12/2026): nenhuma recomendação no e-mail.
  assert.ok(!/recomend/i.test(body), 'e-mail sem recomendado/recomendo')
  // Operação: tópicos em negrito, valores sem negrito.
  for (const text of ['**Valor:** R$ 500.000,00', '**Liberação:** 11/12/2026', '**Praça:** São Paulo',
    '**Periodicidade:** Mensal', '**Garantia:** Sem garantia', '**IOF:** incluído']) {
    assert.ok(plain(body).includes(text.replace(/\u00a0/g, ' ')), text)
  }
  // Grade: cenários em colunas, itens em linhas, com os números da conta.
  for (const text of ['Prazo: 12 meses | 24 meses | 36 meses', 'Carência: 0 meses | 3 meses | 6 meses',
    'Taxa: 1,90% a.m. | 2,00% a.m. | 2,10% a.m.', 'Amortização: Price | Price | SAC',
    `1ª parcela: ${itens.map(item => item.result.installment.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })).join(' | ')}`,
    `IOF: ${itens.map(item => item.result.iof.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })).join(' | ')}`,
    `Total: ${itens.map(item => item.result.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })).join(' | ')}`]) {
    assert.ok(plain(body).includes(text.replace(/\u00a0/g, ' ')), text)
  }
  assert.ok(!body.includes('(Cenário'), 'sem marcador de cenário no e-mail')
  assert.ok(!body.includes('menor CET'))
  assert.equal(body.split('\r\n').filter(line => /^\d+( \(|\s\|)/.test(line)).length, itens[escolhido].result.rows.length, 'uma linha por parcela do cenário escolhido')
})

test('com o cliente preenchido, usa o nome, a empresa e o e-mail no Para', () => {
  const cliente = { nome: 'Maria Silva', empresa: 'Silva Comércio Ltda', email: 'maria@silva.com.br' }
  const { body } = giroEmailText(dados({ cliente }))
  assert.ok(body.includes('Prezado(a) Sr(a). Maria Silva,'))
  assert.ok(body.includes('Segue a cotação de capital de giro para Silva Comércio Ltda,'))
  const { href } = giroEmailLink(dados({ cliente }))
  assert.ok(href.includes('to=maria%40silva.com.br'))
})

test('"Copiar tabela": o mesmo texto da grade do e-mail, cenários em colunas', () => {
  const linhas = giroGradeTexto(itens.filter(item => item.ok), escolhido)
  assert.deepEqual(linhas.slice(0, 4), [
    'Prazo: 12 meses | 24 meses | 36 meses',
    'Carência: 0 meses | 3 meses | 6 meses',
    'Taxa: 1,90% a.m. | 2,00% a.m. | 2,10% a.m.',
    'Amortização: Price | Price | SAC',
  ])
  assert.ok(linhas.some(linha => linha.startsWith('CET a.a.:') && linha.includes(' a.a. | ')))
  assert.ok(!linhas.some(l => /recomendado|menor CET/i.test(l)), 'grade em texto sem marcador')
  assert.ok(!linhas.some(linha => linha.includes('menor CET')))
})

test('IOF Não: a operação diz que não está incluído e a grade zera o IOF', () => {
  const semIof = calcularCenarios({ base: { ...base, iofOn: false }, cenarios })
  const { body } = giroEmailText({ itens: semIof, escolhido,
    base: { ...emailBase, iofOn: false }, cliente: { nome: '', empresa: '', email: '' }, simuladoEm: '2026-12-11' })
  assert.ok(body.includes('**IOF:** não incluído'))
  assert.ok(plain(body).includes('IOF: R$ 0,00 | R$ 0,00 | R$ 0,00'))
})

test('cronograma longo: o rascunho leva o resumo das parcelas e o cronograma completo vai para copiar (22/11/2026)', () => {
  // Com 30 parcelas o endereço passava de 4 mil caracteres e o login da Microsoft recusava (AADSTS90015).
  // Com o formato profissional, o corpo curto já passa da margem de 2.000 do endereço (o endereço codificado
  // infla o texto em português): o rascunho leva o resumo e o cronograma vai para copiar, como no mecanismo atual.
  const { href, copiar } = giroEmailLink(dados({ escolhido: 2 }))
  assert.ok(href.length < 4000, `${href.length} caracteres`)
  assert.ok(href.startsWith('https://outlook.office.com/mail/deeplink/compose?subject='))
  const body = decodeURIComponent(href.split('&body=')[1])
  assert.match(body, /OPERAÇÃO[\s\S]*CENÁRIOS[\s\S]*PARCELAS — CENÁRIO 3/)
  assert.ok(body.includes('30 parcelas, de ') && body.includes('cole aqui (Ctrl+V)'))
  assert.ok(plain(body).includes(`Total das parcelas: ${itens[2].result.paid.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')}`))
  assert.equal(copiar.split('\r\n').filter(line => /^\d+ \|/.test(line)).length, itens[2].result.rows.length, 'o cronograma copiado tem todas as parcelas')
})

test('com o formato profissional, até a cotação de 1 parcela passa do limite e o cronograma vai para copiar', () => {
  // O corpo cheio de 1 parcela (bullet, 12 meses) já passa de 2.000 caracteres no endereço codificado:
  // o rascunho leva o resumo e o cronograma completo vai para a área de transferência, como no mecanismo atual.
  const curtos = calcularCenarios({ base, cenarios: [{ term: '12', grace: '0', rate: '2,00', unit: 'am', system: 'bullet' }] })
  const { href, copiar } = giroEmailLink({ itens: curtos, escolhido: 0, base: emailBase,
    cliente: { nome: '', empresa: '', email: '' }, simuladoEm: '2026-12-11' })
  assert.ok(href.length < 4000, `${href.length} caracteres`)
  assert.ok(decodeURIComponent(href).includes('1 parcela, em 13/12/2027'))
  assert.ok(copiar.includes('Nº | Vencimento'))
  assert.equal(copiar.split('\r\n').filter(line => /^\d+ \|/.test(line)).length, 1)
})

test('arquivo .eml no perfil do BNDES: rascunho do Outlook com cronograma completo, sem recomendação', () => {
  const eml = giroEml(dados())
  assert.match(eml.nome, /\.eml$/)
  assert.match(eml.conteudo, /X-Unsent: 1/)
  assert.match(eml.conteudo, /multipart\/alternative/)
  const texto = Buffer.from(eml.conteudo.split('Content-Transfer-Encoding: base64')[1].split('--')[0].replace(/\s/g, ''), 'base64').toString('utf8')
  assert.match(texto, /PARCELAS — CENÁRIO 2/)
  assert.doesNotMatch(texto, /recomendad|escolhid|menor CET/i)
})
