import test from 'node:test'
import assert from 'node:assert/strict'
import { simularCpr, simularFunding } from '../src/cprSimulation.js'

const base = { principal: '500000', despesas: '0', emissao: '2026-01-02', modalidade: 'pre', baseDias: '252', taxaPre: '12', baseAmort: 'emissao',
  parcelas: [{ data: '2026-07-02', diasUteis: '126', amortizacao: '100' }] }
test('CPR pré: 126/252 dias úteis, R$ 500 mil a 12% a.a.', () => {
  const x = simularCpr(base)
  assert.equal(x.parcelas[0].juros, 29150.26)
  assert.equal(x.total, 529150.26)
  assert.equal(x.iof, 0)
})
test('CPR pós: reproduz a projeção DI sintética de dois dias úteis', () => {
  const x = simularCpr({ ...base, modalidade: 'di', diAnual: '15', percentualDi: '110', spreadDi: '2',
    parcelas: [{ data: '2026-01-06', diasUteis: '2', amortizacao: '100' }] })
  assert.equal(x.parcelas[0].juros, 689.10)
  assert.equal(x.total, 500689.10)
})
test('CPR: amortizar sobre emissão ou sobre saldo anterior muda o segundo evento', () => {
  const p = [{ data: '2026-02-02', amortizacao: '30' }, { data: '2026-03-02', amortizacao: '20' },
    { data: '2026-04-02', amortizacao: '50' }]
  const x = { ...base, baseDias: '365', parcelas: p }
  assert.deepEqual(simularCpr(x).parcelas.map(a => a.amortizacao), [150000, 100000, 250000])
  const y = simularCpr({ ...x, baseAmort: 'saldo', parcelas: [...p.slice(0,2), { ...p[2], amortizacao: '100' }] })
  assert.deepEqual(y.parcelas.map(a => a.amortizacao), [150000, 70000, 280000])
  assert.equal(y.parcelas[1].juros, 3056.06)
})
test('CPR: custo efetivo estimado usa datas e despesas sobre a entrada líquida', () => {
  const x = simularCpr({ ...base, baseDias: '365', despesas: '5000', parcelas: [{ data: '2027-01-02', amortizacao: '100' }] })
  assert.equal(x.liquido, 495000)
  assert.equal(x.total, 560000)
  assert.equal(x.custoAnual.toFixed(2), '13.13')
  assert.equal(x.custoMensal.toFixed(2), '1.03')
})
test('CPR bloqueia resíduo, excesso, datas inválidas e úteis não fornecidos', () => {
  assert.throws(() => simularCpr({ ...base, parcelas: [{ ...base.parcelas[0], amortizacao: '99' }] }), /saldo devedor/)
  assert.throws(() => simularCpr({ ...base, principal: '100.01', baseDias: '365', parcelas: [
    { data: '2026-02-02', amortizacao: '50' }, { data: '2026-03-02', amortizacao: '50' }] }), /excede/)
  assert.throws(() => simularCpr({ ...base, parcelas: [{ ...base.parcelas[0], data: '2026-02-30' }] }), /Data/)
  assert.throws(() => simularCpr({ ...base, parcelas: [{ ...base.parcelas[0], diasUteis: '' }] }), /Dias úteis/)
  assert.throws(() => simularCpr({ ...base, despesas: '500000' }), /Despesas/)
})
test('funding em taxa efetiva anual calcula nos dois sentidos sem alterar a operação', () => {
  const f = { origem: 'manual', taxaFunding: '12' }
  assert.equal(simularFunding({ ...f, direcao: 'taxa', taxaComercial: '4' }).resultado.toFixed(2), '16.48')
  assert.equal(simularFunding({ ...f, direcao: 'spread', taxaComercial: '16.48' }).resultado.toFixed(2), '4.00')
})
test('funding por tabela exige prazo em dias corridos, vigência e entrada inequívoca', () => {
  const f = { origem: 'tabela', direcao: 'taxa', tabela: '30;10\n365;12,00', vigencia: '2026-12-03', emissao: '2026-12-02', prazo: 365, taxaComercial: '4' }
  assert.equal(simularFunding(f).resultado.toFixed(2), '16.48')
  assert.throws(() => simularFunding({ ...f, vigencia: '2026-12-01' }), /vencida/)
  assert.throws(() => simularFunding({ ...f, prazo: 364 }), /prazo exato/)
  assert.throws(() => simularFunding({ ...f, tabela: '365;12\n365;13' }), /duplicado/)
})

test('pré não eleva juros abaixo de meio centavo antes de arredondar', () => {
  const x = { ...base, principal: '1000000.01', baseDias: '365', taxaPre: '49.99999900',
    parcelas: [{ data: '2027-01-02', amortizacao: '100' }] }
  assert.equal(simularCpr(x).parcelas[0].juros, 499999.99)
  assert.equal(simularCpr(x).total, 1500000)
  const empate = { ...x, principal: '100.01', taxaPre: '50' }
  assert.equal(simularCpr(empate).parcelas[0].juros, 50.01)
})
test('funding aceita na inversa a taxa de 500% gerada na ida', () => {
  const x = { origem: 'manual', taxaFunding: '100' }
  assert.equal(simularFunding({ ...x, direcao: 'taxa', taxaComercial: '200' }).resultado, 500)
  assert.equal(simularFunding({ ...x, direcao: 'spread', taxaComercial: '500' }).resultado, 200)
  assert.throws(() => simularFunding({ ...x, taxaFunding: '0', direcao: 'spread', taxaComercial: '500' }), /reversível/)
})
test('limite monetário técnico não aceita valores que perderiam centavos', () => {
  assert.throws(() => simularCpr({ ...base, principal: '90071992547409.91' }), /limite numérico/)
})

const cprPeriodos = {
  principal: '1234,57', emissao: '2026-01-02', baseAmort: 'igual', modalidade: 'di-periodo', spreadDi: '3,5',
  parcelas: [
    { data: '2026-02-02', diasUteis: '21', diAnual: '10' },
    { data: '2026-03-02', diasUteis: '22', diAnual: '11,5' },
    { data: '2026-04-02', diasUteis: '20', diAnual: '8' },
  ],
}

test('CDI sintético por período usa DU/252 e spread Exp360 sobre saldo inicial de cada evento', () => {
  // Fatores compostos calculados independentemente: 1,010964534; 1,012253292; 1,009111623.
  const x = simularCpr(cprPeriodos)
  assert.deepEqual(x.parcelas.map(({ dias, diasDesdeEmissao, amortizacao, juros, total, saldo }) =>
    [dias, diasDesdeEmissao, amortizacao, juros, total, saldo]), [
    [21, 31, 411.52, 13.53, 425.05, 823.05],
    [22, 59, 411.52, 10.08, 421.60, 411.53],
    [20, 90, 411.53, 3.74, 415.27, 0],
  ])
  assert.equal(x.total, 1261.92)
  assert.equal(x.iof, 0)
})

test('amortizações iguais funcionam com taxa pré e concentram o resíduo somente na última parcela', () => {
  const x = simularCpr({ ...cprPeriodos, modalidade: 'pre', baseDias: '365', taxaPre: '0', principal: '0,05' })
  // Resto máximo N−1: o último pagamento amortiza exatamente o saldo de 3 centavos.
  assert.deepEqual(x.parcelas.map(p => p.amortizacao), [.01, .01, .03])
  assert.equal(x.total, .05)
  assert.throws(() => simularCpr({ ...cprPeriodos, principal: '0,02' }), /pelo menos.*centavo/i)
  const y = simularCpr({ ...cprPeriodos, parcelas: [cprPeriodos.parcelas[0]] })
  assert.equal(y.parcelas[0].amortizacao, 1234.57)
})

test('CDI por período aceita amortização manual, exige CDI de cada evento e mantém validações legadas', () => {
  const basePeriodos = { ...cprPeriodos, principal: '100', baseAmort: 'emissao' }
  const manual = { ...basePeriodos, parcelas: cprPeriodos.parcelas.map((p, i) => ({ ...p, amortizacao: ['20', '30', '50'][i] })) }
  assert.deepEqual(simularCpr(manual).parcelas.map(p => p.amortizacao), [20, 30, 50])
  assert.throws(() => simularCpr({ ...cprPeriodos, parcelas: [{ ...cprPeriodos.parcelas[0], diAnual: '' }] }), /CDI.*parcela 1/i)
  assert.throws(() => simularCpr({ ...cprPeriodos, parcelas: [{ ...cprPeriodos.parcelas[0], diasUteis: '32' }] }), /Dias úteis/)
  assert.throws(() => simularCpr({ ...cprPeriodos, parcelas: [...cprPeriodos.parcelas].reverse() }), /ordem crescente/)
})
