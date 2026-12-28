// E-mail do BNDES em arquivo do Outlook (.eml), pedido do Fernando em 23/11/2026.
// Formato profissional (11/12/2026, mesmo formato do e-mail do Capital de Giro): saudação, recomendação do
// cenário escolhido, resumo da operação, grade de cenários em colunas e cronograma do cenário escolhido.
import test from 'node:test'
import assert from 'node:assert/strict'
import { bndesEml, bndesEmlConteudo } from '../src/bndesEml.js'
import { base64Utf8, montarEml, nomeDeArquivo } from '../src/emlOutlook.js'

const decodifica = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\r\n/g, '')), c => c.charCodeAt(0)))
const parcelas = Array.from({ length: 48 }, (_, i) => ({ mes: i + 1, vencimento: `20${27 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-15`,
  parcela: i === 0 ? 0 : i === 2 ? 40933.51 : 30000, juros: i === 2 ? 40933.51 : 8000, saldo: 1000000 - i * 20000, carencia: i < 3 }))
const a = { custo: 'tfc', valor: 1000000, prazo: 48, carencia: 3, periodicidade: 'Trimestral', amortizacao: 'sac', liberacao: '23/11/2026',
  cet: 19.21, total: 1379726.31, primeiraParcela: 35684.67, custoFinanceiro: 14.1497, taxaBndes: 1.25, taxaAgente: 3, taxa: 19.04, tac: 2600, iof: 0, juros: 377126.31, parcelas }

test('o arquivo é um rascunho do Outlook, com assunto em UTF-8 e versões em texto e HTML', () => {
  const { nome, conteudo } = bndesEml({ itens: [a], emitidoEm: new Date(2026, 10, 23) })
  assert.equal(nome, 'Cotacao BNDES Finame - R$ 1.000.000,00 - 23-11-2026.eml')
  assert.match(conteudo, /^MIME-Version: 1\.0\r\nX-Unsent: 1\r\nSubject: =\?UTF-8\?B\?/)
  assert.match(conteudo, /Content-Type: text\/plain; charset="UTF-8"/)
  assert.match(conteudo, /Content-Type: text\/html; charset="UTF-8"/)
  assert.ok(conteudo.split('\r\n').every(linha => linha.length <= 998), 'nenhuma linha longa demais')
  const assunto = decodifica(conteudo.match(/Subject: =\?UTF-8\?B\?(.+)\?=/)[1])
  assert.equal(assunto.replace(/\u00a0/g, ' '), 'Cotação BNDES Finame - R$ 1.000.000,00')
})

test('o HTML traz saudação, operação, grade, condições e o cronograma completo, sem recomendação, só com os meses pagos', () => {
  const { html } = bndesEmlConteudo({ itens: [a] })
  const limpo = html.replace(/\u00a0/g, ' ')
  for (const trecho of ['Prezado(a) Sr(a). [Nome do cliente],', 'Operação', 'Cenários', 'Condições', 'Esta simulação não é uma proposta de crédito.', 'Cronograma de pagamentos · Cenário 1', 'Valor financiado', 'CET estimado', '19,21% a.a.', '14,15% a.a.', 'R$ 2.600,00', 'a proposta do agente financeiro prevalece'])
    assert.ok(limpo.includes(trecho), trecho)
  // 47 meses com pagamento (o 1º mês da carência não tem): uma linha por pagamento, numerada de 1 a 47.
  assert.ok(limpo.includes('>47<') && !limpo.includes('>48<'), '47 pagamentos no cronograma')
  assert.ok(limpo.includes('15/03/2027'), 'datas no formato brasileiro')
  assert.ok(!limpo.includes('2027-03-15'))
  assert.ok(limpo.includes('· só juros'), 'pagamento da carência marcado')
})

test('com comparação, os cenários aparecem lado a lado na grade e o cronograma é só do escolhido', () => {
  const b = { ...a, custo: 'tlp', taxa: 20.1, cet: 20.5, total: 1400000 }
  const { html, texto } = bndesEmlConteudo({ itens: [a, b] })
  assert.ok(html.includes('Cenário 1') && html.includes('Cenário 2'), 'grade lado a lado')
  assert.ok(html.includes('Cronograma de pagamentos · Cenário 1') && !html.includes('Cronograma de pagamentos · Cenário 2'), 'cronograma do escolhido')
  assert.ok(texto.includes('TFC 14,15% a.a. | TLP 14,15% a.a.'), 'grade em texto lado a lado')
  const escolhido2 = bndesEmlConteudo({ itens: [a, b], escolhido: 1 })
  assert.ok(escolhido2.html.includes('Cronograma de pagamentos · Cenário 2'), 'escolhido 2 muda o cronograma')
  assert.ok(!/recomend/i.test(escolhido2.html), 'sem recomendação no e-mail')
})

test('peças do arquivo: base64 em UTF-8 e nome seguro', () => {
  assert.equal(decodifica(base64Utf8('Simulação · R$ 1,00')), 'Simulação · R$ 1,00')
  assert.equal(nomeDeArquivo('a/b:c*?'), 'a-b-c-.eml')
  assert.equal(nomeDeArquivo('Simulação Opção'), 'Simulacao Opcao.eml')
  assert.match(montarEml({ assunto: 'x', texto: 'y', html: '<p>z</p>', fronteira: 'F' }), /--F--\r\n$/)
})

test('com a garantia FGI marcada, a linha ECG à vista aparece na grade', () => {
  const sem = bndesEmlConteudo({ itens: [a] }).html
  assert.ok(!sem.includes('ECG à vista'))
  const com = bndesEmlConteudo({ itens: [{ ...a, fgi: { ecg: 51234.56, incorporar: false } }] }).html.replace(/\u00a0/g, ' ')
  assert.ok(com.includes('ECG à vista') && com.includes('R$ 51.234,56'))
})

test('a grade do e-mail traz as mesmas linhas da tela: líquido liberado, juros e diferença para o cenário 1', () => {
  const limpar = t => t.replace(/\u00a0/g, ' ')
  const linhaHtml = (html, rotulo) => [...(html.match(new RegExp(`<tr><td[^>]*>${rotulo}</td>(.*?)</tr>`))?.[1] ?? '').matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(m => m[1])
  const itens = [{ ...a, liquido: 997400 }, { ...a, total: 1400000, liquido: 990000.5 }, { ...a, total: 1300000 }]
  const c = bndesEmlConteudo({ itens })
  const html = limpar(c.html), texto = limpar(c.texto)
  assert.deepEqual(linhaHtml(html, 'Líquido liberado'), ['R$ 997.400,00', 'R$ 990.000,50', '—'])
  assert.deepEqual(linhaHtml(html, 'Diferença para o cenário 1'), ['base', '+ R$ 20.273,69', '− R$ 79.726,31'])
  assert.ok(texto.includes('Diferença para o cenário 1: base | + R$ 20.273,69 | − R$ 79.726,31'))
  assert.deepEqual(linhaHtml(html, 'Juros totais'), Array(3).fill('R$ 377.126,31'))
  // Custo pós-fixado: a linha soma a correção do saldo, com o nome da tela.
  const pos = bndesEmlConteudo({ itens: [a, { ...a, juros: 300000, correcao: 50000.25 }] })
  assert.deepEqual(linhaHtml(limpar(pos.html), 'Juros e correção'), ['R$ 377.126,31', 'R$ 350.000,25'])
  assert.ok(limpar(pos.texto).includes('Juros e correção: R$ 377.126,31 | R$ 350.000,25') && !pos.html.includes('Juros totais'))
  // Um cenário só, ou o cenário 1 com erro na tela (fora do e-mail): sem a linha, em vez de comparar com outro.
  assert.ok(!bndesEmlConteudo({ itens: [a] }).html.includes('Diferença para'))
  assert.ok(!bndesEmlConteudo({ itens: [{ ...a, numero: 2 }, { ...a, numero: 3 }] }).html.includes('Diferença para'))
})
