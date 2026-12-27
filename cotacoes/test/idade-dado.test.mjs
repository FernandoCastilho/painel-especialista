import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { faixa, graficoComColeta, idadeDoItem, periodoLegivel, proximaDivulgacao } from '../src/idadeDado.js'

const ler = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'))
const registro = ler('src/idadeSetores.json'), estudos = ler('src/sectorStudies/studies.json')
// Cópia fixa da coleta de 27/12/2026. Nunca ler public/setores.json aqui: na publicação ele é o arquivo do site, que muda com a fonte.
const coleta = ler('test/fixtures/setores-2712.json').series
const HOJE = '2026-12-27'

test('faixas: até 3 dias úteis em dia, até 30 corridos a atualizar, depois antigo', () => {
  assert.equal(faixa(null, HOJE), 'em-dia')
  // qui 03/12 + 3 dias úteis = ter 08/12
  assert.equal(faixa('2026-12-03', '2026-12-08'), 'em-dia')
  assert.equal(faixa('2026-12-03', '2026-12-09'), 'atualizar')
  assert.equal(faixa('2026-12-03', '2027-01-02'), 'atualizar')
  assert.equal(faixa('2026-12-03', '2027-01-03'), 'antigo')
  // só o mês conhecido: conta do último dia dele
  assert.equal(faixa('2026-11', '2026-12-30'), 'atualizar')
  assert.equal(faixa('2026-11', '2026-12-31'), 'antigo')
})
test('o Natal não conta como dia útil', () => {
  assert.equal(faixa('2026-12-22', '2026-12-28'), 'em-dia')
  assert.equal(faixa('2026-12-22', '2026-12-29'), 'atualizar')
})
test('sem a coleta, a regra reproduz o levantamento de 27/12: 18 em dia, 10 a atualizar e 26 antigos nos gráficos', () => {
  const NOME = { fora: 'antigo', 'a atualizar': 'atualizar', 'em dia': 'em-dia' }
  const esperado = ler('test/fixtures/idade-inventario-2712.json'), conta = {}
  for (const [chave, oQue, situacao] of esperado) {
    const item = registro.estudos[chave].find((i) => (i.grafico ?? i.oQue) === oQue)
    const r = idadeDoItem(item, { hoje: HOJE }).faixa
    assert.equal(r, NOME[situacao], `${chave} ${oQue}`)
    if (item.grafico) conta[r] = (conta[r] ?? 0) + 1
  }
  assert.deepEqual(conta, { antigo: 26, atualizar: 10, 'em-dia': 18 })
})
test('todo gráfico de estudo tem idade cadastrada, com o período que ele mostra', () => {
  for (const s of estudos) for (const c of s.charts) {
    const item = registro.estudos[`${s.group}-${s.topicIndex}`]?.find((i) => i.grafico === c.id)
    assert.ok(item, `${s.group}-${s.topicIndex} ${c.id}: cadastre em src/idadeSetores.json`)
    assert.ok(!item.vivo || item.vivo.modo === 'mes' || String(c.years.at(-1)) === item.periodo, c.id)
  }
})
const comColeta = () => estudos.flatMap((s) => s.charts.map((c) => {
  const item = registro.estudos[`${s.group}-${s.topicIndex}`].find((i) => i.grafico === c.id), id = item.vivo?.serie
  return { s, c, id, antes: item, ...graficoComColeta(c, item, coleta[id], registro.series[id]) }
}))
test('com a coleta, 22 gráficos antigos e 4 a atualizar ficam em dia; sobram 4 antigos e 6 a atualizar', () => {
  const conta = {}
  for (const { item, id } of comColeta()) { const f = idadeDoItem(item, { serie: coleta[id], agenda: registro.series[id]?.agenda, hoje: HOJE }).faixa; conta[f] = (conta[f] ?? 0) + 1 }
  assert.deepEqual(conta, { antigo: 4, atualizar: 6, 'em-dia': 44 })
})
test('nos anos que o estudo já mostrava, a série coletada repete os números, salvo correção da fonte', () => {
  const diferentes = []
  for (const { c, chart, id, antes } of comColeta()) if (id && antes.vivo.modo !== 'mes') {
    c.years.forEach((ano, i) => { const j = chart.years.indexOf(ano); if (chart.series[0].values[j] !== c.series[0].values[i]) diferentes.push(`${c.id} ${ano}: ${c.series[0].values[i]} -> ${chart.series[0].values[j]}`) })
  }
  // O IBGE corrigiu a silvicultura de 2024 ao divulgar 2025.
  assert.deepEqual(diferentes, ['floresta-volume 2024: 65647 -> 64644'])
})
test('minerais não metálicos: 2025 entra e mostra a virada de +4,0% para -0,2%', () => {
  const { chart } = comColeta().find((x) => x.s.group === 'construcao' && x.s.topicIndex === 3)
  assert.deepEqual([chart.years.at(-2), chart.years.at(-1), ...chart.series[0].values.slice(-2)], [2024, 2025, 4, -0.2])
  assert.equal(chart.period, '2020–2025')
})
test('ano com menos de quatro trimestres não vira total anual', () => {
  const { chart } = comColeta().find((x) => x.c.id === 'sidra-anual-1092')
  assert.equal(chart.years.at(-1), 2025)
})
test('coleta mais curta ou ausente não substitui o gráfico do estudo', () => {
  const item = { oQue: 'x', periodo: '2025', vivo: { serie: 's', cat: 'a', modo: 'ano' } }, chart = { years: [2024, 2025], series: [{ label: 'x', values: [1, 2] }], method: '' }
  assert.equal(graficoComColeta(chart, item, undefined).chart, chart)
  assert.equal(graficoComColeta(chart, item, { conferidoEm: '2027-01-01T00:00:00Z', valores: { a: { 2024: 1 } } }).chart, chart)
})
test('dado novo visto pela coleta conta para o texto; data marcada que passou sem número acusa a coleta', () => {
  const item = { oQue: 'x', periodo: '2026-10' }
  assert.equal(idadeDoItem(item, { serie: { ultimo: '2026-11', visto: { '2026-11': '2027-01-07' } }, hoje: '2027-01-20' }).faixa, 'atualizar')
  const agenda = [['2027-01-07', '2026-11']], serie = { ultimo: '2026-10', visto: {} }
  assert.equal(idadeDoItem(item, { serie, agenda, hoje: '2027-01-08' }).faixa, 'em-dia')
  assert.deepEqual(idadeDoItem(item, { serie, agenda, hoje: '2027-01-20' }), { faixa: 'atualizar', novo: '2026-11', desde: '2027-01-07', coletaAtrasada: true })
  // item anual só se importa com a divulgação de dezembro
  assert.equal(idadeDoItem({ oQue: 'x', periodo: '2025' }, { serie, agenda, hoje: '2027-01-20' }).faixa, 'em-dia')
})
test('períodos legíveis', () => {
  assert.deepEqual(['2025', '2026-10', '2026-T3', '2026-S1', '2023-06-07'].map(periodoLegivel), ['2025', 'out/2026', '3º tri/2026', '1º sem/2026', '07/06/2023'])
})
test('o aviso traz o período mais novo e o dia em que o número do estudo foi superado, sem misturar os dois', () => {
  const sinapi = registro.estudos['construcao-0'].find((i) => i.serie === 'ibge-2296')
  const r = idadeDoItem(sinapi, { serie: coleta['ibge-2296'], hoje: HOJE })
  assert.deepEqual(r, { faixa: 'antigo', novo: '2026-11', desde: '2026-11-12' })
})
test('"Em dia" vence: 45 dias sem conferência, ou 7 dias sem a fonte responder', () => {
  const item = { oQue: 'x', periodo: '2025' }
  assert.equal(idadeDoItem(item, { conferidoEm: '2026-12-27', hoje: '2027-02-10' }).faixa, 'em-dia')
  assert.match(idadeDoItem(item, { conferidoEm: '2026-12-27', hoje: '2027-02-11' }).motivo, /conferida pela última vez em 27\/12\/2026/)
  const serie = { ultimo: '2026-10', visto: {}, conferidoEm: '2026-12-27T12:00:00Z' }
  assert.equal(idadeDoItem(item, { serie, conferidoEm: '2026-01-01', hoje: '2027-01-03' }).faixa, 'em-dia')
  assert.match(idadeDoItem(item, { serie, hoje: '2027-01-04' }).motivo, /não consegue atualizar este número desde 27\/12\/2026/)
})
test('nenhum gráfico continua "Em dia" se ninguém conferir nem coletar', () => {
  for (const { item, id } of comColeta()) assert.notEqual(idadeDoItem(item, { serie: coleta[id], agenda: registro.series[id]?.agenda, conferidoEm: registro.conferidoEm, hoje: '2027-06-30' }).faixa, 'em-dia', item.oQue)
})
test('correção da fonte em número já mostrado é percebida', () => {
  const item = { oQue: 'x', periodo: '2025', vivo: { serie: 's', cat: 'a', modo: 'ano' } }, chart = { years: [2024, 2025], series: [{ label: 'x', values: [1, 2] }], method: '' }
  const serie = (v) => ({ conferidoEm: '2027-01-01T00:00:00Z', valores: { a: { 2024: 1, 2025: v } } })
  assert.equal(graficoComColeta(chart, item, serie(2)).item.corrigido, false)
  assert.equal(graficoComColeta(chart, item, serie(2.1)).item.corrigido, true)
})
test('próxima divulgação: agenda da série, data da ficha ou "a conferir" quando já passou', () => {
  const agenda = [['2027-01-07', '2026-11'], ['2027-02-03', '2026-12']]
  assert.equal(proximaDivulgacao({ proxima: '2027-01-07' }, agenda, '2027-01-08'), '03/02/2027')
  assert.equal(proximaDivulgacao({ proxima: '2026-12-30' }, undefined, '2026-12-30'), '30/12/2026')
  assert.equal(proximaDivulgacao({ proxima: '2026-12-30' }, undefined, '2026-12-31'), 'prevista para 30/12/2026, a conferir')
  assert.equal(proximaDivulgacao({ proxima: '2027-01-07' }, agenda, '2027-02-04'), 'a conferir', 'agenda esgotada não volta para data velha')
  assert.equal(proximaDivulgacao({}, undefined, HOJE), 'sem data')
})
