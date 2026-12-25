// Leitura executiva da aba Juros: executa o cálculo com séries conhecidas e confere os números com valores obtidos à mão.
import test from 'node:test'
import assert from 'node:assert/strict'
import { base, KINDS, NOW } from './helpers/juros-base.mjs'
import { analiseGrafico, comSinal, correlacao, dadosJuros, dif, leituraExecutiva } from '../src/jurosAnalise.js'

const cmp = (id, date) => ({ id, label: id, date })
const textos = (a) => [a.leitura.titulo, a.leitura.periodo, a.leitura.nota, ...a.leitura.pontos.map((p) => `${p.rotulo}: ${p.texto}`), ...a.rodape].join('\n')
const daLeitura = (l) => [l.resumo, l.correlacao, l.mesa, l.observar, l.data, ...l.avisos, ...l.ligacoes.flatMap((x) => [x.titulo, x.fato, x.leitura])].filter(Boolean).join('\n')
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
    assert.equal(a.leitura.pontos[0].rotulo, 'Em resumo', k)
    assert.equal(a.leitura.pontos.at(-1).rotulo, 'Como costuma reagir', k)
    assert.match(a.leitura.nota, /^Fonte: .+Não é previsão nem recomendação de investimento\.$/, k)
    assert.match(a.rodape[0], /\d{2}\/12\/2026.*Fonte: /, k)
    assert.equal(a.rodape.length, 2, k)
    assert.doesNotMatch(txt, /undefined|null|NaN|Infinity|\.\.|—| -\d/, k)
  }
})

test('números das lâmpadas conferidos à mão', () => {
  const d = dadosJuros(base()), p = (k, r) => ponto(analiseGrafico(k, d), r)
  assert.match(p('cdi', 'Nível'), /13,65% a\.a\. em 23\/12\/2026, 0,10 p\.p\. abaixo da meta da Selic \(13,75%\)/)
  assert.equal(p('cdi', 'Em resumo'), 'o CDI não muda desde 17/09/2026, depois de 1 corte em 12 meses.')
  // 12 meses conta do primeiro ponto do gráfico (hoje menos 365 dias), igual ao "no período" da tela
  assert.equal(p('cdi', '12 meses'), 'caiu 0,25 p.p. desde 24/12/2025 (13,90%).')
  // 14,57 − 13,65 (CDI de 23/11 no arquivo de teste) = 0,92; 13,49 − 13,65 = −0,16
  assert.match(p('cdif', 'Em resumo'), /está 0,16 p\.p\. abaixo do CDI\. Em 23\/11\/2026, estava 0,92 p\.p\. acima dele/)
  // 1 a 2 anos: 1,1335² / 1,1349 − 1 = 13,21%
  assert.match(p('cdif', 'Além do gráfico, até 5 anos'), /a menor taxa embutida é 13,21% a\.a\., entre 1 ano e 2 anos à frente/)
  assert.match(p('curva-br', 'Em resumo'), /caíram mais em 5 anos \(1,67 p\.p\.\) que em 1 ano \(1,08 p\.p\.\)\. A curva ficou menos inclinada: a distância entre prazo curto e longo diminuiu\./)
  assert.match(p('curva-us', 'Em resumo'), /subiram mais em 2 anos \(1,38 p\.p\.\) que em 10 anos \(0,89 p\.p\.\)/)
  assert.match(p('sofr', 'Nível'), /dentro da faixa do Fed \(4,00% a 4,25%\)/)
  assert.match(p('sofr', 'Relação com o Fed'), /^o nível da SOFR .*\(correlação dos níveis de \d,\d{2} em \d{3} dias úteis, 12 meses\)/)
  assert.equal(p('fed', 'Em resumo'), 'o Fed subiu o juro 2 vezes em 12 meses. O teto da faixa foi de 3,75% para 4,25%.')
  assert.match(p('fed', 'Comparação com o mercado'), /4,85% em 24\/12\/2026, 0,60 p\.p\. acima do teto da faixa/)
})

test('€STR anterior à decisão do BCE: compara com a taxa daquele dia e avisa a mudança', () => {
  const a = analiseGrafico('estr', dadosJuros(base()))
  assert.match(ponto(a, 'Nível'), /2,45% em 22\/12\/2026, 0,05 p\.p\. abaixo da taxa de depósito do BCE naquele dia \(2,50%\)/)
  assert.match(ponto(a, 'Ainda não aparece aqui'), /a taxa do BCE passou a 2,75% em 23\/12\/2026/)
  const m = leituraExecutiva('exterior', dadosJuros(base()))
  assert.match(m.ligacoes.find((x) => /SOFR/.test(x.titulo)).fato, /até 22\/12\/2026, o €STR subiu 0,52 p\.p\. e a taxa do BCE subiu 0,50 p\.p\. sem contar a mudança de 23\/12\/2026\./)
})

test('Brasil: usa os seis gráficos, com os números deles', () => {
  const l = leituraExecutiva('brasil', dadosJuros(base()))
  assert.deepEqual(l.cards.map((c) => [c.nome, c.valor]), [['CDI', '13,65%'], ['CDI futuro, 1 ano', '13,49%'], ['DI x pré, 5 anos', '13,66%'], ['Cupom cambial, 1 ano', '6,33%'], ['NTN-B 2035', 'IPCA + 7,33%'], ['NTN-B 2060', 'IPCA + 7,18%']])
  assert.deepEqual(l.cards.slice(0, 4).map((c) => c.mes), [0, -1.08, -1.67, 0.46])
  assert.equal(l.ligacoes.length, 4)
  const titulos = l.ligacoes.map((x) => x.titulo).join(' ')
  for (const g of ['CDI', 'CDI futuro', 'DI x pré', 'cupom cambial', 'NTN-B', 'Curvas do DI e da NTN-B']) assert.ok(titulos.includes(g), g)
  // Cupom é taxa linear/360: 1,1349 / (1 + 0,0633 × 365/360) − 1 = 6,65% e 1,1457 / (1 + 0,0587 × 365/360) − 1 = 8,13%
  assert.match(daLeitura(l), /embutem alta do dólar de 6,65% a\.a\. Em 23\/11\/2026, embutiam 8,13%\. O DI de 1 ano caiu 1,08 p\.p\. e o cupom subiu 0,46 p\.p\./)
  assert.match(l.mesa, /13,49% em 1 ano e 13,35% em 2 anos, contra CDI de 13,65%/)
  assert.match(l.correlacao, /as variações diárias das taxas de 2030 e 2060 .*correlação de \d,\d{2} em \d{3} dias úteis/)
  assert.equal(l.data, 'Dados de 23/12/2026')
  assert.deepEqual(l.avisos, [])
})

test('Mundo: usa os sete gráficos, com os números deles', () => {
  const l = leituraExecutiva('exterior', dadosJuros(base()))
  assert.deepEqual(l.cards.map((c) => c.valor), ['4,19%', '4,25%', '2,45%', '2,75%', '1,50%', '5,04%', '3,30%'])
  assert.equal(l.ligacoes.length, 5)
  // CDI 13,65 − Fed 4,25 = 9,40; há 12 meses, 13,90 − 3,75 = 10,15
  assert.equal(l.resumo, 'Em 12 meses, o juro básico subiu nos EUA, na zona do euro e no Japão. As taxas de um dia subiram 0,29 p.p. em dólar (SOFR) e 0,52 p.p. em euro (€STR). A distância entre o CDI e o teto do Fed caiu de 10,15 para 9,40 p.p.')
  assert.match(daLeitura(l), /o juro de 10 anos subiu 0,89 p\.p\. nos EUA e subiu 0,34 p\.p\. na zona do euro/)
  assert.match(l.correlacao, /^o nível da SOFR .* o teto do Fed .*; o nível do €STR .* a taxa do BCE /)
  assert.equal(l.data, 'Último dado de cada gráfico, entre 22/12/2026 e 24/12/2026')
})

test('CDI futuro: menor trecho inclui o de hoje, e "fim da curva" só quando é o fim', () => {
  const b = base(), br = b.curves.data.br, texto = () => ponto(analiseGrafico('cdif', dadosJuros(b)), 'Além do gráfico, até 5 anos')
  br.curves['2026-12-23'] = br.curves['2026-11-23'] // curva que sobe desde o começo
  assert.match(texto(), /a menor taxa embutida é 13,83% a\.a\., entre hoje e 3 meses à frente/)
  br.curves['2026-12-23'] = [[63, 13.6], [126, 13.9], [252, 14.5], [504, 15], [756, 14.9], [1260, 13.9]] // sobe e depois cai
  assert.match(texto(), /está no fim da curva: 12,42% a\.a\., entre 3 anos e 5 anos à frente/)
})

test('inclinação: curva invertida fica "mais" ou "menos invertida", nunca "menos inclinada"', () => {
  const b = base(), br = b.curves.data.br, resumo = (hoje5, mes5) => {
    br.curves['2026-12-23'] = [[1, 13], [252, 13], [1260, hoje5]]; br.curves['2026-11-23'] = [[1, 13], [252, 13], [1260, mes5]]
    return ponto(analiseGrafico('curva-br', dadosJuros(b)), 'Em resumo')
  }
  assert.match(resumo(11.5, 12.5), /ficou mais invertida/)
  assert.match(resumo(12.5, 11.5), /ficou menos invertida/)
  assert.match(resumo(12.5, 13.5), /passou a ficar invertida/)
  assert.match(resumo(13.5, 12.5), /deixou de ser invertida/)
  assert.match(resumo(14.5, 13.5), /ficou mais inclinada/)
})

test('Fed e Treasury de 2 anos: acima do teto, dentro da faixa e abaixo do piso', () => {
  const b = base(), us = b.curves.data.us, leitura = (v) => {
    us.curves['2026-12-24'] = us.curves['2026-12-24'].map((p) => (p[0] === 2 ? [2, v, '2 Yr'] : p))
    return leituraExecutiva('exterior', dadosJuros(b)).ligacoes.find((x) => /Fed e Treasuries/.test(x.titulo)).leitura
  }
  assert.match(leitura(4.85), /acima do teto.*sem corte por perto/)
  for (const v of [4.25, 4.2, 4]) assert.match(leitura(v), /dentro da faixa do Fed.*juro parecido/)
  assert.match(leitura(3.9), /abaixo da faixa do Fed.*espera corte/)
})

test('série de apoio velha ou pendente não entra na comparação da lâmpada', () => {
  const b = base()
  b.macro.data.stale = { selic: NOW }
  assert.doesNotMatch(ponto(analiseGrafico('cdi', dadosJuros(b)), 'Nível'), /Selic/)
  b.policy.data.series.FED.checkedAt = '2026-10-20T12:00:00Z'
  b.curves.data.us = { compare: [cmp('hoje', '2025-12-24')], curves: { '2025-12-24': b.curves.data.us.curves['2025-12-24'] } }
  const d = dadosJuros(b)
  assert.doesNotMatch(textos(analiseGrafico('sofr', d)).replace(/Fonte:.*/g, ''), /faixa do Fed/)
  assert.doesNotMatch(textos(analiseGrafico('curva-cc', d)), /acima do Treasury|abaixo do Treasury/)
})

test('CDI mais novo que a curva da B3: compara na data da curva e não diz que o CDI está parado', () => {
  const b = base()
  for (const c of ['br', 'cc']) { const x = b.curves.data[c]; x.curves['2026-12-18'] = x.curves['2026-12-23']; delete x.curves['2026-12-23']; x.compare[0].date = '2026-12-18' }
  b.macro.data.cdi = b.macro.data.cdi.map(([t, v]) => [t, t >= Date.parse('2026-12-22') ? 13.15 : v])
  const d = dadosJuros(b), l = leituraExecutiva('brasil', d)
  assert.doesNotMatch(l.resumo, /CDI parado/)
  assert.match(daLeitura(l), /Em 18\/12\/2026, o CDI estava em 13,65%\. A curva embute média de 13,49%/)
  assert.match(daLeitura(l), /Entre 23\/11\/2026 e 18\/12\/2026, o CDI ficou estável/)
  assert.match(ponto(analiseGrafico('cdif', d), 'Em resumo'), /^em 18\/12\/2026, a média embutida para os 12 meses seguintes estava 0,16 p\.p\. abaixo do CDI daquele dia\. O CDI mudou depois\.$/)
  assert.match(l.mesa, /contra CDI de 13,65% em 18\/12\/2026/)
  assert.match(ponto(analiseGrafico('cdif', d), 'O que a curva embute'), /contra CDI de 13,65% em 18\/12\/2026/)
})

test('sem comparação de 1 mês numa das curvas, não vira "ficou estável"', () => {
  const b = base()
  b.curves.data.br.compare = b.curves.data.br.compare.filter((c) => c.id !== 'm1')
  assert.doesNotMatch(daLeitura(leituraExecutiva('brasil', dadosJuros(b))), /O DI de 1 ano ficou estável/)
})

test('taxa de um dia que ainda não reagiu à decisão não "acompanhou" o Fed', () => {
  const b = base()
  b.macro.data.sofr = b.macro.data.sofr.map(([t], i, a) => [t, i > a.length / 2 ? 3.67 : 3.65])
  assert.match(ponto(analiseGrafico('sofr', dadosJuros(b)), 'Em resumo'), /^em 12 meses, a SOFR subiu 0,02 p\.p\. e o teto da faixa do Fed subiu 0,50 p\.p\.$/)
  b.macro.data.sofr = b.macro.data.sofr.map(([t, v], i, a) => [t, i > a.length / 2 ? 3.75 : v])
  assert.match(leituraExecutiva('exterior', dadosJuros(b)).resumo, /As taxas de um dia subiram 0,10 p\.p\. em dólar \(SOFR\) e 0,52 p\.p\. em euro/)
})

test('Treasury só entra no cupom com data de até 7 dias antes; curva plana não tem "menor taxa"', () => {
  const b = base(), us = b.curves.data.us, comUmAno = [[1, 4.75, '1 Yr'], ...us.curves['2026-12-24']]
  us.curves['2026-12-21'] = comUmAno
  assert.match(ponto(analiseGrafico('curva-cc', dadosJuros(b)), 'Nível'), /do Treasury de mesmo prazo/)
  us.curves = { '2026-12-24': comUmAno, '2026-11-24': comUmAno }
  assert.doesNotMatch(ponto(analiseGrafico('curva-cc', dadosJuros(b)), 'Nível'), /Treasury/)
  b.curves.data.br.curves['2026-12-23'] = [[1, 13.65], [252, 13.65], [1260, 13.65]]
  assert.match(ponto(analiseGrafico('cdif', dadosJuros(b)), 'Além do gráfico, até 5 anos'), /praticamente a mesma em todos os trechos, perto de 13,65%/)
})

test('correlação negativa e fraca têm palavra própria', () => {
  const b = base(), n = b.ntnb.dates.length
  b.ntnb.series['2030-08-15'] = b.ntnb.dates.map((_, i) => 7 + (i % 2) / 10)
  b.ntnb.series['2060-08-15'] = b.ntnb.dates.map((_, i) => 7 - (i % 2) / 10)
  assert.match(ponto(analiseGrafico('ntnb-curva', dadosJuros(b)), 'Curto e longo'), /têm ligação inversa \(correlação de −1,00/)
  b.ntnb.series['2060-08-15'] = b.ntnb.dates.map((_, i) => 7 + (Math.floor(i / 2) % 2) / 10)
  assert.match(ponto(analiseGrafico('ntnb-curva', dadosJuros(b)), 'Curto e longo'), /têm pouca ligação/)
  assert.ok(n > 60)
})

test('o texto muda com o dado: curva que sobe e dólar embutido em queda', () => {
  const b = base(), { br, cc } = b.curves.data
  br.curves['2026-12-23'] = br.curves['2026-12-23'].map(([d, v]) => [d, v + 2])
  assert.match(ponto(analiseGrafico('cdif', dadosJuros(b)), 'Em resumo'), /está 1,84 p\.p\. acima do CDI/)
  assert.match(leituraExecutiva('brasil', dadosJuros(b)).resumo, /Em alta: CDI futuro/)
  br.curves['2026-12-23'] = [[1, 13.65], [63, 13.5], [126, 13], [252, 12], [504, 11.5], [756, 11], [1260, 10.5], [2520, 10]]
  cc.curves['2026-12-23'] = [[63, 14], [252, 14], [1260, 14]]
  assert.match(ponto(analiseGrafico('curva-br', dadosJuros(b)), 'Formato'), /invertida: a taxa de 5 anos está 1,50 p\.p\. abaixo da de 1 ano/)
  assert.match(ponto(analiseGrafico('curva-cc', dadosJuros(b)), 'Dólar embutido'), /embutem queda do dólar de \d,\d{2}% a\.a\. Em 23\/11\/2026, embutiam alta do dólar/)
})

test('dado antigo sai da leitura cruzada, dado ausente vira aviso e nada quebra', () => {
  const b = base()
  b.estr.data.series.points = b.estr.data.series.points.filter((p) => p.date <= '2026-12-10')
  const l = leituraExecutiva('exterior', dadosJuros(b))
  assert.ok(!l.cards.some((c) => c.nome === '€STR'))
  assert.deepEqual(l.avisos, ['Dado antigo, fora desta leitura: €STR (10/12/2026).'])
  assert.equal(analiseGrafico('estr', dadosJuros(b)).leitura.pontos[0].rotulo, 'Atenção')

  const semCdi = base(); semCdi.macro.data.cdi = semCdi.macro.data.cdi.filter(([x]) => x < Date.parse('2026-12-01'))
  assert.match(leituraExecutiva('exterior', dadosJuros(semCdi)).avisos[0], /Dado antigo, fora desta leitura: CDI/)

  const semCurvas = dadosJuros({ ...base(), curves: { data: null } })
  assert.equal(analiseGrafico('curva-br', semCurvas), null)
  assert.equal(leituraExecutiva('brasil', semCurvas).avisos[0], 'Sem dado agora: DI x pré e cupom cambial.')

  const vazio = dadosJuros({ now: NOW })
  for (const k of KINDS) assert.equal(analiseGrafico(k, vazio), null, k)
  for (const r of ['brasil', 'exterior']) assert.deepEqual(leituraExecutiva(r, vazio).cards, [])
})

test('faltando qualquer arquivo ou data de comparação, sobra texto certo ou nenhum', () => {
  const alvos = [
    (b) => delete b.macro.data.cdi, (b) => { b.macro.data.stale = { cdi: NOW, sofr: NOW } }, (b) => { b.policy.data.series.FED.checkedAt = '2026-10-01T00:00:00Z' }, (b) => delete b.macro.data.selic, (b) => delete b.macro.data.sofr, (b) => { b.macro = undefined },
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
