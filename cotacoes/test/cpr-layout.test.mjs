import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const read = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8')

test('CPR usa a jornada visual do Giro e põe consultas antes da demanda', () => {
  const jsx = read('CprCotacao.jsx')
  assert.match(jsx, /className="cx bw calc-standard calc-workspace giro-screen cpr-cotacao"/)
  assert.match(jsx, /<CprConsultaNcm\s*\/>[\s\S]*?step\(1, 'Demanda do cliente'\)/)
  assert.match(jsx, /step\(2, 'Encargos'\)[\s\S]*?<Resultado[\s\S]*?<Respostas/)
  assert.match(jsx, /<details className="giro-installments">\s*<summary>Ver parcelas/)
})

test('valores em reais têm o mesmo campo do Giro e a apresentação não muda a precisão das taxas', () => {
  const jsx = read('CprCotacao.jsx')
  assert.match(jsx, /from '\.\/MoneyInput\.jsx'/)
  assert.match(jsx, /<ValorCpr id="cpr-emissao"\s*\/>/)
  assert.match(jsx, /<ValorCpr id="cpr-despesas"\s*\/>/)
  assert.match(jsx, /entradaCpr\(f\.get\('cpr-pre'\)\)/)
  assert.match(jsx, /mostrarTaxa\(resultado\.custoMensal, 'a.m.'\)/)
})

test('fronteira da interface envia agrupamento pt-BR ao motor sem mudar precisão', async () => {
  const { entradaCpr, entradaValorCpr, formatarDecimalCpr } = await import('../src/cprNumeros.js')
  assert.equal(entradaValorCpr('500.000,00'), '500000,00')
  assert.equal(entradaValorCpr('1.234'), '1234')
  assert.equal(entradaValorCpr('1234.56'), '1234.56')
  assert.equal(entradaCpr('1.234,12345678'), '1234,12345678')
  assert.equal(entradaCpr('1.234'), '1.234')
  assert.equal(entradaCpr('1.23,456'), '1.23,456')
  assert.equal(formatarDecimalCpr('1234.12345678'), '1.234,12345678')
  assert.equal(formatarDecimalCpr('12'), '12,00')
})

test('taxa com zeros à esquerda continua válida e conserva todas as casas ao sair do campo', async () => {
  const { entradaCpr, formatarDecimalCpr } = await import('../src/cprNumeros.js')
  assert.equal(formatarDecimalCpr('0001,23'), '1,23')
  assert.equal(entradaCpr(formatarDecimalCpr('001234.12345678')), '1234,12345678')
  assert.equal(formatarDecimalCpr('-0000,01234567'), '-0,01234567')
  assert.equal(formatarDecimalCpr('0000'), '0,00')
})

test('atalho de funding no cabeçalho aponta para o único painel existente', () => {
  const jsx = read('CprCotacao.jsx')
  assert.match(jsx, /className="fi-help cpr-funding-trigger"\s*>\s*<button[^>]*type="button"[^>]*aria-controls="cpr-funding-config"[^>]*aria-expanded=\{fundingAberto\}/)
  assert.match(jsx, /<details[^>]*id="cpr-funding-config"[^>]*onToggle=\{/)
  assert.equal((jsx.match(/id="cpr-funding-config"/g) ?? []).length, 1)
  assert.equal((jsx.match(/id="cpr-funding-tabela"/g) ?? []).length, 2, 'Campo e textarea pertencem ao mesmo controle')
})

test('CPR oferece amortização igual e CDI por período separadamente do DI constante', () => {
  const jsx = read('CprCotacao.jsx')
  assert.match(jsx, /option value="igual">Amortização em valores iguais/)
  assert.match(jsx, /option value="di-periodo">.*Exp360/)
  assert.match(jsx, /diAnual: entradaCpr\(f\.get\('cpr-di-anual-' \+ id\)\)/)
  assert.match(jsx, /CDI anual no período \(% a\.a\.\)/)
  assert.match(jsx, /id="cpr-cenario-di"/)
})
