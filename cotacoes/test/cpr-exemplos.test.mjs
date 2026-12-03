import assert from 'node:assert/strict'
import test from 'node:test'
import { CPR_EXEMPLOS, obterExemploCpr } from '../src/cprExemplos.js'

test('a CPR tem exemplos distintos para pré de 1,40% a.m. e 100% do CDI por período com spread', () => {
  assert.deepEqual(Object.keys(CPR_EXEMPLOS), ['pre', 'di-periodo'])
  const pre = obterExemploCpr('pre')
  const pos = obterExemploCpr('di-periodo')
  assert.equal(pre.taxaPreMensal, '1,40')
  assert.equal(pre.modalidade, 'pre')
  assert.equal(pos.modalidade, 'di-periodo')
  assert.match(pos.spreadMensal, /^0,[1-9]\d$/)
  assert.match(pos.diAnual, /^\d+,\d{2}$/)
  assert.ok(!obterExemploCpr('nao-existe'))
  assert.ok(!obterExemploCpr('constructor'))
})

test('exemplos têm dados de formulário e deixam datas e dias úteis para a jornada da calculadora', () => {
  for (const id of Object.keys(CPR_EXEMPLOS)) {
    const x = obterExemploCpr(id)
    assert.match(x.principal, /^\d{1,3}\.\d{3},\d{2}$/)
    assert.match(x.despesas, /^\d+,\d{2}$/)
    assert.match(x.emitente, /^produtor-p[fj]$/)
    assert.ok(Number(x.prazo) > Number(x.carencia))
    assert.match(x.praca, /^(SOR|CPS)$/)
    for (const campo of ['emissao', 'vencimentos', 'parcelas', 'diasUteis']) assert.equal(campo in x, false)
  }
})

test('alterar os dados carregados não muda o exemplo original', () => {
  const primeiro = obterExemploCpr('pre')
  primeiro.principal = '1,00'
  assert.notEqual(obterExemploCpr('pre').principal, '1,00')
})
