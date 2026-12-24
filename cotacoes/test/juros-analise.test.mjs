// Leitura executiva da aba Juros: executa o cálculo com séries conhecidas e confere os números com valores obtidos à mão.
import test from 'node:test'
import assert from 'node:assert/strict'
import { base, KINDS, NOW } from './helpers/juros-base.mjs'
import { analiseGrafico, comSinal, correlacao, dadosJuros, dif, leituraExecutiva } from '../src/jurosAnalise.js'

const textos = (a) => [a.leitura.titulo, a.leitura.periodo, a.leitura.nota, ...a.leitura.pontos.map((p) => `${p.rotulo}: ${p.texto}`), ...a.rodape].join('\n')
const daLeitura = (l) => [l.resumo, l.mesa, l.observar, l.data, ...l.avisos, ...l.ligacoes.flatMap((x) => [x.titulo, x.fato, x.leitura])].filter(Boolean).join('\n')
const ponto = (a, rotulo) => a.leitura.pontos.find((p) => p.rotulo === rotulo)?.texto

test('contas: diferença entre os números exibidos e correlação de Pearson conhecida', () => {
  assert.equal(dif(13.654, 14.899), -1.25)
  assert.equal(dif(null, 1), null)
  assert.equal(comSinal(-1.08), '−1,08 p.p.')
  assert.equal(comSinal(0), 'Estável')
  assert.equal(comSinal(null), '—')
  const reta = Array.from({ length: 60 }, (_, i) => [i, 3 - 2 * i])
  assert.ok(Math.abs(correlacao(reta).r + 1) < 1e-12)
  assert.equal(correlacao(reta).n, 60)
  assert.equal(correlacao(reta.slice(1)), null, 'menos de 60 observações não vira correlação')
  assert.equal(correlacao(reta.map(([a]) => [a, 5])), null, 'série parada não tem correlação')
  // r = 0,8 à mão: x = 1..5, y = 2, 1, 4, 3, 5
  assert.ok(Math.abs(correlacao([[1, 2], [2, 1], [3, 4], [4, 3], [5, 5]], 5).r - 0.8) < 1e-12)
})

test('os 13 gráficos têm lâmpada e rodapé com data, fonte e a explicação separada do fato', () => {
  const d = dadosJuros(base())
  for (const k of KINDS) {
    const a = analiseGrafico(k, d), txt = textos(a)
    assert.match(a.leitura.periodo, /^Dados até \d{2}\/12\/2026$/, k)
    assert.equal(a.leitura.pontos.at(-1).rotulo, 'Como costuma reagir', k)
    assert.match(a.leitura.nota, /^Fonte: .+Não é previsão nem recomendação de investimento\.$/, k)
    assert.match(a.rodape[0], /\d{2}\/12\/2026.*Fonte: /, k)
    assert.equal(a.rodape.length, 2, k)
    assert.doesNotMatch(txt, /undefined|null|NaN|Infinity|\.\.|—| -\d/, k)
  }
})

test('números das lâmpadas conferidos à mão', () => {
  const d = dadosJuros(base())
  assert.match(ponto(analiseGrafico('cdi', d), 'Nível'), /13,65% a\.a\. em 23\/12\/2026, 0,10 p\.p\. abaixo da meta da Selic \(13,75%\)/)
  assert.match(ponto(analiseGrafico('cdi', d), '12 meses'), /caiu 0,25 p\.p\. desde 23\/12\/2025 \(13,90%\), em 1 corte\. A última mudança foi em 17\/09\/2026/)
  assert.match(ponto(analiseGrafico('cdif', d), 'O que a curva embute'), /13,49% a\.a\. em 1 ano, 0,16 p\.p\. abaixo do CDI de hoje \(13,65%\)/)
  // 1 a 2 anos: 1,1335² / 1,1349 − 1 = 13,21%
  assert.match(ponto(analiseGrafico('cdif', d), 'Caminho'), /13,21% a\.a\., no trecho de 1 ano a 2 anos/)
  assert.match(ponto(analiseGrafico('curva-br', d), '1 mês'), /1 ano caiu 1,08 p\.p\. e a de 5 anos caiu 1,67 p\.p\..*O longo caiu mais que o curto: a curva ficou menos inclinada/)
  assert.match(ponto(analiseGrafico('curva-us', d), '12 meses'), /2 anos subiu 1,38 p\.p\. e a de 10 anos subiu 0,89 p\.p\..*O curto subiu mais que o longo/)
  assert.match(ponto(analiseGrafico('sofr', d), 'Nível'), /dentro da faixa do Fed \(4,00% a 4,25%\)/)
  assert.match(ponto(analiseGrafico('sofr', d), 'Relação com o Fed'), /correlação \w+ \(0,\d{2}\).* em \d{3} dias úteis dos últimos 12 meses/)
  assert.match(ponto(analiseGrafico('fed', d), '12 meses'), /subiu 0,50 p\.p\., em 2 altas/)
  assert.match(ponto(analiseGrafico('fed', d), 'O que o mercado cobra'), /4,85%, 0,60 p\.p\. acima do teto da faixa/)
})

test('€STR anterior à decisão do BCE: compara com a taxa daquele dia e avisa a mudança', () => {
  const a = analiseGrafico('estr', dadosJuros(base()))
  assert.match(ponto(a, 'Nível'), /2,45% em 22\/12\/2026, 0,05 p\.p\. abaixo da taxa de depósito do BCE naquele dia \(2,50%\)/)
  assert.match(ponto(a, 'Ainda não aparece aqui'), /o BCE foi a 2,75% em 23\/12\/2026/)
  const m = leituraExecutiva('exterior', dadosJuros(base()))
  assert.match(m.ligacoes.find((x) => /SOFR/.test(x.titulo)).fato, /€STR subiu 0,52 p\.p\. e a taxa do BCE, no mesmo intervalo, subiu 0,50 p\.p\./)
})

test('Brasil: usa os seis gráficos, com os números deles', () => {
  const l = leituraExecutiva('brasil', dadosJuros(base()))
  assert.deepEqual(l.cards.map((c) => [c.nome, c.valor]), [['CDI', '13,65%'], ['CDI futuro, 1 ano', '13,49%'], ['DI x pré, 5 anos', '13,66%'], ['Cupom cambial, 1 ano', '6,33%'], ['NTN-B 2035', 'IPCA + 7,33%'], ['NTN-B 2060', 'IPCA + 7,18%']])
  assert.deepEqual(l.cards.slice(0, 4).map((c) => c.mes), [0, -1.08, -1.67, 0.46])
  assert.equal(l.ligacoes.length, 4)
  const titulos = l.ligacoes.map((x) => x.titulo).join(' ')
  for (const g of ['CDI', 'CDI futuro', 'DI x pré', 'cupom cambial', 'NTN-B', 'Curvas do DI e da NTN-B']) assert.ok(titulos.includes(g), g)
  // Cupom é taxa linear/360: 1,1349 / (1 + 0,0633 × 365/360) − 1 = 6,65% e 1,1457 / (1 + 0,0587 × 365/360) − 1 = 8,13%
  assert.match(daLeitura(l), /embutem alta do dólar de 6,65% a\.a\. Em 23\/11\/2026 eram 8,13%: o DI de 1 ano caiu 1,08 p\.p\. e o cupom subiu 0,46 p\.p\./)
  assert.match(l.mesa, /0,16 p\.p\. abaixo do CDI de hoje em 1 ano e 0,30 p\.p\. abaixo dele em 2 anos/)
  assert.match(l.resumo, /^Em 1 mês: em queda, CDI futuro, DI de 5 anos/)
  assert.equal(l.data, 'Dados de 23/12/2026')
  assert.deepEqual(l.avisos, [])
})

test('Mundo: usa os sete gráficos, com os números deles', () => {
  const l = leituraExecutiva('exterior', dadosJuros(base()))
  assert.deepEqual(l.cards.map((c) => c.valor), ['4,19%', '4,25%', '2,45%', '2,75%', '1,50%', '5,04%', '3,30%'])
  assert.equal(l.ligacoes.length, 5)
  assert.match(daLeitura(l), /o juro de 10 anos subiu 0,89 p\.p\. nos EUA e subiu 0,34 p\.p\. na zona do euro, na mesma direção/)
  // CDI 13,65 − Fed 4,25 = 9,40; há 12 meses, 13,90 − 3,75 = 10,15
  assert.match(daLeitura(l), /O CDI está 9,40 p\.p\. acima do teto do Fed\. Há 12 meses estava 10,15 p\.p\. acima dele/)
  assert.equal(l.data, 'Dados de 22/12/2026 a 24/12/2026')
})

test('o texto muda com o dado: curva que sobe, curva invertida e dólar embutido em queda', () => {
  const b = base(), { br, cc } = b.curves.data
  br.curves['2026-12-23'] = br.curves['2026-12-23'].map(([d, v]) => [d, v + 2])
  let d = dadosJuros(b)
  assert.match(ponto(analiseGrafico('cdif', d), 'O que a curva embute'), /1,84 p\.p\. acima do CDI de hoje/)
  assert.match(leituraExecutiva('brasil', d).resumo, /em alta, CDI futuro/)
  br.curves['2026-12-23'] = [[1, 13.65], [63, 13.5], [126, 13], [252, 12], [504, 11.5], [756, 11], [1260, 10.5], [2520, 10]]
  cc.curves['2026-12-23'] = [[63, 14], [252, 14], [1260, 14]]
  d = dadosJuros(b)
  assert.match(ponto(analiseGrafico('curva-br', d), 'Formato'), /invertida: a taxa de 5 anos está 1,50 p\.p\. abaixo da de 1 ano/)
  assert.match(ponto(analiseGrafico('cdif', d), 'Caminho'), /cai até o fim da curva/)
  assert.match(ponto(analiseGrafico('curva-cc', d), 'Dólar embutido'), /embutem queda do dólar de \d,\d{2}% a\.a\. Em 23\/11\/2026 era alta do dólar/)
})

test('dado antigo sai da leitura cruzada, dado ausente vira aviso e nada quebra', () => {
  const b = base()
  b.estr.data.series.points = b.estr.data.series.points.filter((p) => p.date <= '2026-12-10')
  const l = leituraExecutiva('exterior', dadosJuros(b))
  assert.ok(!l.cards.some((c) => c.nome === '€STR'))
  assert.deepEqual(l.avisos, ['Dado antigo, fora desta leitura: €STR (10/12/2026).'])
  assert.equal(analiseGrafico('estr', dadosJuros(b)).leitura.pontos[0].rotulo, 'Atenção')

  const semCurvas = dadosJuros({ ...base(), curves: { data: null } })
  assert.equal(analiseGrafico('curva-br', semCurvas), null)
  assert.match(leituraExecutiva('brasil', semCurvas).avisos[0], /^Sem dado agora: DI x pré e CDI futuro e cupom cambial\.$/)

  const vazio = dadosJuros({ now: NOW })
  for (const k of KINDS) assert.equal(analiseGrafico(k, vazio), null, k)
  for (const r of ['brasil', 'exterior']) assert.deepEqual(leituraExecutiva(r, vazio).cards, [])
})

test('faltando qualquer arquivo ou data de comparação, sobra texto certo ou nenhum', () => {
  const alvos = [
    (b) => delete b.macro.data.cdi, (b) => delete b.macro.data.selic, (b) => delete b.macro.data.sofr, (b) => { b.macro = undefined },
    (b) => delete b.curves.data.br, (b) => delete b.curves.data.cc, (b) => delete b.curves.data.us, (b) => { b.euro = { data: null } },
    (b) => { b.curves.data.br.compare.length = 1 }, (b) => { b.curves.data.cc.compare.length = 1 }, (b) => { b.curves.data.us.compare.length = 1 }, (b) => { b.euro.data.compare.length = 1 },
    (b) => { b.curves.data.br.curves['2026-12-23'].length = 4 }, (b) => { b.curves.data.cc.curves['2026-12-23'].length = 2 },
    (b) => delete b.policy.data.series.FED, (b) => delete b.policy.data.series.ECB, (b) => delete b.policy.data.series.BOJ, (b) => { b.policy.data.series.FED.points.length = 1 }, (b) => { b.policy.data.series.ECB.usagePending = true }, (b) => { b.policy = null },
    (b) => { b.estr = null }, (b) => { b.ntnb = null }, (b) => { b.ntnb.curve.compare.length = 1 }, (b) => { b.macro.data.cdi = b.macro.data.cdi.slice(-3) }, (b) => { b.macro.data.sofr = b.macro.data.sofr.slice(-3) },
  ]
  for (const [i, x] of alvos.entries()) for (const [j, y] of alvos.entries()) {
    const b = base()
    try { x(b); y(b) } catch { continue } // a segunda falta atinge o que a primeira já tirou
    const d = dadosJuros(b)
    const txt = [...KINDS.map((k) => analiseGrafico(k, d)).filter(Boolean).map(textos), ...['brasil', 'exterior'].map((r) => daLeitura(leituraExecutiva(r, d)))].join('\n')
    assert.doesNotMatch(txt, /undefined|null|NaN|Infinity|\.\./, `faltas ${i} e ${j}`)
  }
})
