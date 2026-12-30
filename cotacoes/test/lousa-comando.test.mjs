import assert from 'node:assert/strict'
import test from 'node:test'
import { ITENS, LOUSA_INDICE_META, avisoUnidade, buscarItens, comandoValido, estadoTooltip, lerCalculo, lerComando, mesesPt, numeroPt, separarPeriodo } from '../src/lousaComando.js'

test('índice da barra / tem 660 itens com os estados declarados', () => {
  assert.equal(ITENS.length, 660)
  assert.deepEqual(LOUSA_INDICE_META.porEstado, { 'bloco vivo': 510, 'falta bloco': 146, 'não inserível': 4 })
})

test('exemplos de Fernando acham o item certo, inclusive com erro de digitação', () => {
  assert.equal(lerComando('/usdbrl 12 meses mensal').item.id, 'mercado-moeda-USD')
  assert.deepEqual(lerComando('/usdbrl 12 meses mensal').periodo, { meses: 12, rotulo: '12 meses' })
  assert.equal(lerComando('/usdbrl 12 meses mensal').frequencia, 'mensal')
  assert.equal(buscarItens('usbbrl')[0].id, 'mercado-moeda-USD')
  assert.equal(lerComando('/dado caminhão').item.id, 'dado-caminhao')
  assert.equal(lerComando('/anfavia pesados').item.id, 'dado-veiculos')
  assert.equal(lerComando('/calculadora').tipo, 'calculadoras')
  assert.equal(lerComando('/iof').tipo, 'iof')
  assert.equal(lerComando('/usdbrl 1 mês').item.id, 'mercado-moeda-USD')
  assert.equal(lerComando('/selic 24 meses').item.id, 'selic')
  assert.deepEqual(lerComando('/selic 24 meses').periodo, { meses: 24, rotulo: '24 meses' })
})

test('cálculo parametrizado lê ponto e vírgula, compare e todas as modalidades', () => {
  const c = lerCalculo('/cálculo capitaldegiro;5MM;36meses;0 carência;1,5% ao mês;compare com BNDES finame materiais')
  assert.deepEqual([c.principal, c.comparar, c.valor, c.prazo, c.carencia, c.taxa, c.faltam],
    ['giro-pre', ['bndes-finame'], 5000000, 36, 0, 1.5, []])
  const todas = lerCalculo('/cálculo giro;1 milhão;24 meses;2 carência;2%;compare com todas')
  assert.equal(todas.comparar.length, 13)
  assert.ok(todas.comparar.includes('cdc') && todas.comparar.includes('cpr'))
})

test('campo que falta é pedido, nunca inventado; tooltip marca feito e atual', () => {
  const c = lerCalculo('/cálculo capitaldegiro;5MM')
  assert.ok(c.faltam.includes('prazo em meses') && c.faltam.includes('taxa ao mês'))
  const t = estadoTooltip('/cálculo capitaldegiro;5MM')
  assert.equal(t.campos[0].estado, 'feito')
  assert.equal(t.campos[2].estado, 'atual')
  assert.equal(t.fantasma, ';36meses')
})

test('tabela da auditoria: valor, taxa e prazo nunca lidos errado em silêncio', () => {
  const casos = [
    ['capitaldegiro;5 milhões;36meses;0 carência;1,5% ao mês', { principal: 'giro-pre', valor: 5000000, prazo: 36, carencia: 0, taxa: 1.5, faltam: [] }],
    ['4131;5MM;36 meses;0 carência;6% ao ano', { principal: '4131', valor: 5000000, prazo: 36, carencia: 0, taxa: 6, faltam: [] }],
    ['capitaldegiro;36 meses;0 carência;1,5% ao mês', { valor: null, prazo: 36 }],
    ['giro;5bi;36 meses;0 carência;1,5% ao mês', { valor: 5000000000, prazo: 36, faltam: [] }],
    ['capitaldegiro;5MM;36 meses;0 carência;18% ao ano', { taxa: null }],
    ['capitaldegiro;5MM;36 meses;0 carência;CDI + 3%', { taxa: null }],
    ['capitaldegiro;5MM;36,5 meses;0 carência;1,5% ao mês', { prazo: null }],
    ['capitaldegiro;5MM;6 meses de carência;36 meses;1,5% ao mês', { prazo: 36, carencia: 6, faltam: [] }],
    ['giro;-5MM;36 meses;0 carência;1,5% ao mês', { valor: null }],
    ['giro;5xyz;36 meses;0 carência;1,5% ao mês', { valor: null }],
  ]
  for (const [texto, esperado] of casos) {
    const c = lerCalculo(`/cálculo ${texto}`)
    for (const [k, v] of Object.entries(esperado)) assert.deepEqual(c[k], v, `${texto} -> ${k}`)
    if (!esperado.faltam) assert.ok(c.faltam.length > 0, `${texto} devia perguntar`)
  }
  const umMilhao = lerCalculo('/cálculo giro;1 milhão;24 meses;2 carência;2% ao mês')
  assert.equal(umMilhao.valor, 1000000)
})

test('comando defeituoso de arquivo não vira cartão', () => {
  assert.equal(comandoValido('/usdbrl'), true)
  assert.equal(comandoValido('/\ud800'), false)
  assert.equal(comandoValido({ toString: 1 }), false)
  assert.equal(comandoValido('/' + 'x'.repeat(600)), false)
  assert.equal(comandoValido('usdbrl'), false)
})

test('segunda conferência: escrita comum lida certa, ambígua vira pergunta e nunca outro número', () => {
  const ler = (t) => { const c = lerCalculo(`/cálculo ${t}`); return [[c.principal, c.valor, c.prazo, c.carencia, c.taxa], c.faltam.length] }
  const certo = (t, esperado) => assert.deepEqual(ler(t), [esperado, 0], t)
  const pergunta = (t, esperado) => { const [lido, n] = ler(t); assert.deepEqual(lido, esperado, t); assert.ok(n > 0, `${t} devia perguntar`) }
  const G = 'giro-pre', M = 5000000
  for (const v of ['5MM', '5 mi', '5 milhões', '5.000.000', 'R$ 5.000.000,00', '5 milhões de reais']) certo(`giro;${v};36 meses;0 carência;1,5% ao mês`, [G, M, 36, 0, 1.5])
  for (const v of ['5M', '5.0000', '5,000,000', '5 000 000', '1,5', '−5MM', '0']) pergunta(`giro;${v};36 meses;0 carência;1,5% ao mês`, [G, null, 36, 0, 1.5])
  for (const x of ['12% aa', '12% no ano', '12% por ano', '12% ano', 'TLP + 3%', 'SOFR + 3%', 'DI + 3%', 'IGP-M + 5%', '4,5% ao trimestre', '1,5% ao dia', '−1,5%', '1,5% + TAC 2%', '1,5% ou 2%'])
    pergunta(`giro;5MM;36 meses;0 carência;${x}`, [G, M, 36, 0, null])
  for (const [p, n] of [['1 ano e 6 meses', 18], ['2 anos e meio', 30], ['3 anos', 36], ['prazo de 36', 36]]) certo(`giro;5MM;${p};0 carência;1,5% ao mês`, [G, M, n, 0, 1.5])
  for (const p of ['12 a 36 meses', '180 dias', '0 meses']) pergunta(`giro;5MM;${p};0 carência;1,5% ao mês`, [G, M, null, 0, 1.5])
  for (const [k, n] of [['1 ano de carência', 12], ['carência de 6 meses', 6], ['sem carência', 0]]) certo(`giro;5MM;36 meses;${k};1,5% ao mês`, [G, M, 36, n, 1.5])
  pergunta('giro;5MM;36 meses;180 dias de carência;1,5% ao mês', [G, M, 36, null, 1.5])
  certo('giro 5MM 36 meses 1 ano de carência 1,5% ao mês', [G, M, 36, 12, 1.5])
  certo('giro 5MM 36 meses carência de 6 meses 1,5% ao mês', [G, M, 36, 6, 1.5])
  certo('giro 5MM 6 meses de carência 36 meses 1,5% ao mês', [G, M, 36, 6, 1.5])
  pergunta('giro 5MM 36 meses carência 6 meses 1,5% ao mês', [G, M, null, null, 1.5])
  pergunta('giro 5MM 12% por ano 36 meses 0 carência', [G, M, 36, 0, null])
  certo('bndes giro;5MM;36 meses;0 carência;1,5% ao ano', ['bndes-giro', M, 36, 0, 1.5])
  certo('finame tlp;5MM;36 meses;0 carência;1,5% ao ano', ['bndes-tlp', M, 36, 0, 1.5])
  certo('4131;5MM;36 meses;0 carência;6% ao ano', ['4131', M, 36, 0, 6])
  pergunta('4131;5MM;36 meses;0 carência;0,5% ao mês', ['4131', M, 36, 0, null])
  pergunta('giro;5MM;36 meses;0 carência;1,5% ao mês;10MM', [G, null, 36, 0, 1.5])
  pergunta('giro;5MM;36 meses;0 carência;1,5% ao mês;2% ao mês', [G, M, 36, 0, null])
  const comp = (t) => { const c = lerCalculo(`/cálculo giro;5MM;36 meses;0 carência;1,5% ao mês;${t}`); return [c.comparar, c.faltam.length] }
  assert.deepEqual(comp('compare com bndes giro'), [['bndes-giro'], 0])
  assert.deepEqual(comp('comparar com giro cdi'), [['giro-cdi'], 0])
  assert.deepEqual(comp('compare com leasing e 4131'), [['4131'], 1])
})

test('/iof lê meses e anos e não troca valor que não entendeu', () => {
  const iof = (t) => { const c = lerComando(`/iof ${t}`); return [c.valor, c.dias, c.faltam.length] }
  assert.deepEqual(iof('5MM 6 meses'), [5000000, 180, 0])
  assert.deepEqual(iof('5MM 12 meses'), [5000000, 365, 0])
  assert.deepEqual(iof('5MM 2 anos'), [5000000, 365, 0])
  assert.deepEqual(iof(''), [null, null, 2])
  assert.deepEqual(iof('12 meses'), [null, 365, 1])
  assert.deepEqual(iof('6 meses 5MM'), [5000000, 180, 0])
  for (const t of ['5MM -30 dias', '5MM 30,5 dias', '5MM 30 dias 60 dias', '5MM']) assert.equal(iof(t)[1], null, t)
  for (const t of ['5M 30 dias', '5,000,000 30 dias', '5 000 000 90 dias', '-5MM 30 dias']) { const [v, , n] = iof(t); assert.equal(v, null, t); assert.ok(n > 0, t) }
})

test('período e frequência não mudam o item escolhido', () => {
  for (const [t, id] of [['usdbrl 1 mês', 'mercado-moeda-USD'], ['usdbrl 1 ano', 'mercado-moeda-USD'], ['usdbrl mensal', 'mercado-moeda-USD'], ['usdbrl 12 meses mensal', 'mercado-moeda-USD'], ['selic 1 ano', 'selic']]) {
    assert.equal(buscarItens(separarPeriodo(t).busca, 10)[0].id, id, t)
    assert.equal(lerComando(`/${t}`).item.id, id, t)
  }
  assert.deepEqual(separarPeriodo('usdbrl 12 meses mensal'), { busca: 'usdbrl', sufixo: '12 meses mensal' })
  assert.equal(numeroPt('500.000'), 500000)
  assert.equal(numeroPt('500.000,00'), 500000)
  assert.equal(mesesPt('1 ano e 6 meses'), 18)
})

test('separadores ambíguos e taxa sem % precisam de confirmação antes da conta', () => {
  for (const valor of ['500,000', '5000,000', '5.000,000']) {
    assert.equal(numeroPt(valor), null)
    const giro = lerCalculo(`giro;${valor};36 meses;0 carência;1,5%`)
    assert.equal(giro.valor, null)
    assert.ok(giro.faltam.some(f => f.includes('valor')))
    assert.equal(lerComando(`/iof ${valor} 180 dias`).valor, null)
  }
  const taxa = lerCalculo('giro;5MM;36 meses;0 carência;taxa 12')
  assert.equal(taxa.taxa, null)
  assert.ok(taxa.faltam.some(f => f.includes('ao mês ou ao ano?')))
  assert.equal(lerCalculo('giro;5MM;12 meses;0 carência;0,948879% ao mês').taxa, 0.948879)
})

test('valor ambíguo e sinal negativo travam a conta no campo certo', () => {
  for (const t of ['0.500MM', '1.250MM', '1.500 milhões', '0.500']) assert.equal(numeroPt(t), null, t)
  assert.equal(numeroPt('5.000 mil'), 5000000)
  assert.equal(numeroPt('1,25MM'), 1250000)
  const c = (t) => lerCalculo(`/cálculo giro;5MM;36 meses;0 carência;1,5% ao mês;${t}`)
  assert.equal(c('valor -3MM').valor, null)
  assert.equal(c('taxa -0,2%').taxa, null)
  assert.equal(c('prazo -12 meses').prazo, null)
  for (const t of ['valor -3MM', 'taxa -0,2%', 'prazo -12 meses']) assert.ok(c(t).faltam.length > 0, t)
})

test('espaço depois da barra e acento separado abrem o mesmo comando', () => {
  for (const t of ['/ cálculo giro;5MM;36 meses;0 carência;1,5% ao mês', '/cálculo giro;5MM;36 meses;0 carência;1,5% ao mês'.normalize('NFD')]) {
    const c = lerComando(t)
    assert.equal(c.tipo, 'calculo', t)
    assert.deepEqual([c.calculo.valor, c.calculo.prazo, c.calculo.carencia, c.calculo.taxa], [5000000, 36, 0, 1.5], t)
  }
})

test('período composto, em fração ou zero', () => {
  const meses = (t) => { const c = lerComando(t); return [c.item.id, c.periodo?.meses ?? null] }
  assert.deepEqual(meses('/usdbrl 1 ano e 6 meses'), ['mercado-moeda-USD', 18])
  assert.deepEqual(meses('/usdbrl 1,5 anos'), ['mercado-moeda-USD', 18])
  assert.deepEqual(meses('/usdbrl 2 anos e meio'), ['mercado-moeda-USD', 30])
  assert.deepEqual(meses('/usdbrl 0 meses'), ['mercado-moeda-USD', null])
  assert.deepEqual(meses('/usdbrl 12 meses mensal'), ['mercado-moeda-USD', 12])
})

test('taxa sem unidade pergunta se é ao mês ou ao ano antes de calcular', () => {
  for (const m of ['giro', 'giro cdi', 'desconto', 'conta garantida', 'bndes giro', 'finame', 'bndes tlp', '4131', 'finimp', 'outra']) for (const x of ['1,5%', '12%', 'taxa 1,5', 'taxa de 12%']) {
    const c = lerCalculo(`/cálculo ${m};5MM;12 meses;0 carência;${x}`)
    assert.equal(c.taxa, null, `${m} ${x}`)
    assert.ok(c.taxaSemUnidade > 0, `${m} ${x}`)
    assert.ok(c.faltam.some((f) => f.includes('ao mês ou ao ano?')), `${m} ${x}`)
  }
  const com = lerCalculo('/cálculo giro 5MM 36 meses 0 carência 1,5%')
  assert.deepEqual([com.taxa, com.taxaSemUnidade], [null, 1.5])
  assert.deepEqual([lerCalculo('/cálculo giro;5MM;36 meses;0 carência;1,5% ao mês').taxa, lerCalculo('/cálculo finimp;5MM;6 meses;0 carência;6% a.a.').taxa], [1.5, 6])
  assert.equal(avisoUnidade(1.5, 'mês', 'giro-pre'), '')
  assert.match(avisoUnidade(12, 'ano', 'giro-pre'), /efetiva anual/)
  assert.doesNotMatch(avisoUnidade(1, 'mês', 'finimp'), /equivale/)
  assert.match(estadoTooltip('/cálculo giro;5MM;36 meses;0 carência').fantasma, /ao mês$/)
  assert.match(estadoTooltip('/cálculo finimp;5MM;6 meses;0 carência').fantasma, /ao ano$/)
})

test('a confirmação da taxa efetiva anual é exclusiva do Giro prefixado', () => {
  for (const m of ['giro', 'finimp', '4131', 'giro cdi', 'desconto']) {
    const c = lerCalculo(`${m};5MM;12 meses;0 carência;12% aa`)
    assert.equal(c.efetivaAnual, m === 'giro' ? 12 : null)
  }
  for (const entrada of ['12% aa;15% aa', 'CDI + 3%', 'SOFR + 3%', '0,05% ao dia', '12%']) {
    const c = lerCalculo('giro;5MM;12 meses;0 carência;' + entrada)
    assert.equal(c.efetivaAnual, null)
    assert.equal(c.taxa, null)
  }
})

test('Giro explica a unidade ou o indexador incompatível sem assumir taxa fixa', () => {
  for (const sep of [';', ' ']) {
    for (const [valor, motivo] of [['CDI + 3%', 'CDI é um indexador'], ['SOFR + 3%', 'SOFR é um indexador'], ['0,05% ao dia', 'taxa ao dia']]) {
      const c = lerCalculo(['giro', '5MM', '12 meses', '0 carência', valor].join(sep))
      assert.equal(c.valor, 5000000)
      assert.equal(c.taxa, null)
      assert.ok(c.faltam.some(a => a.includes(motivo)), c.faltam.join(' '))
    }
  }
  for (const caso of ['prazo 90 dias;0 carência', '36 meses;carência 90 dias']) {
    assert.match(lerCalculo(`giro;5MM;${caso};1% am`).faltam.join(' '), /dias.*meses inteiros/)
  }
})
