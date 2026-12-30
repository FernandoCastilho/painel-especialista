import test from 'node:test'
import assert from 'node:assert/strict'
import { MARKET_QUERIES, balance, canonicalSource, freshOnly, googleUrl } from '../scripts/news-lib.mjs'
import { fillNewsFromPrevious } from '../scripts/prev-lib.mjs'
import { topHeadlines } from '../src/snapshot.js'
import { buildFeed } from '../src/feed.js'

test('googleUrl: janela padrão de 5 dias e janela curta para o mercado de hoje', () => {
  assert.match(decodeURIComponent(googleUrl('dólar', 'pt')), /dólar when:5d/)
  assert.match(decodeURIComponent(googleUrl('Ibovespa site:valor.globo.com', 'pt', '2d')), /Ibovespa site:valor\.globo\.com when:2d/)
  assert.equal(MARKET_QUERIES.length, 3)
})

test('freshOnly: descarta matéria velha ou sem horário', () => {
  const now = Date.parse('2026-10-29T12:00:00Z')
  const items = [{ t: now - 3600e3, title: 'novo' }, { t: now - 6 * 864e5, title: 'velho' }, { t: 0, title: 'sem data' }, { t: now - 2 * 864e5, title: 'ontem+' }]
  assert.deepEqual(freshOnly(items, now).map((i) => i.title), ['novo', 'ontem+'])
})

test('Valor Econômico entra no mercado de hoje e o balanceamento o mantém junto das demais fontes', () => {
  const v = { title: 'Ibovespa cai', source: canonicalSource({ source: 'Valor Econômico', sourceUrl: 'https://valor.globo.com' }), t: 3, link: 'https://v/1' }
  const o = { title: 'Dólar fecha', source: 'InfoMoney', t: 2, link: 'https://i/1' }
  assert.equal(v.source, 'Valor Econômico')
  assert.deepEqual(balance([o, v], 2).map((i) => i.source), ['Valor Econômico', 'InfoMoney'])
})

test('mercado hoje: aparece no feed, nas manchetes de destaque e é preservado se a coleta vier vazia', () => {
  const news = { news: { USD: [{ title: 'u', link: 'l1', t: 5 }], MERCADO: [{ title: 'm1', link: 'l2', t: 9 }, { title: 'm2', link: 'l3', t: 8 }, { title: 'm3', link: 'l4', t: 7 }, { title: 'm4', link: 'l5', t: 6 }] } }
  const feed = buildFeed(news.news, 'MERCADO', 10, 10)
  assert.deepEqual(feed.map((n) => n.title), ['m1', 'm2', 'm3', 'm4'])
  assert.deepEqual(buildFeed(news.news, 'ALL', 10, 10).map((n) => n.title).slice(0, 2), ['m1', 'm2'])
  const heads = topHeadlines(news, undefined, 3, 10)
  assert.deepEqual(heads.map((h) => h.code + ':' + h.title), ['MERCADO:m1', 'MERCADO:m2', 'MERCADO:m3', 'USD:u'])
  assert.deepEqual(topHeadlines({ news: { USD: [{ title: 'u', t: 1 }] } }, undefined, 3, 10).map((h) => h.code), ['USD'])
  const fresh = { USD: [], MERCADO: [] }
  const stale = fillNewsFromPrevious(fresh, { generatedAt: 123, news: { MERCADO: [{ title: 'antigo', link: 'x', t: 1 }] }, stale: {} }, 10)
  assert.equal(fresh.MERCADO[0].title, 'antigo'); assert.equal(stale.MERCADO, 123)
})

test('etiqueta de moeda só quando a manchete fala da moeda ou de câmbio', async () => {
  const { mentionsCurrency } = await import('../scripts/news-lib.mjs')
  // casos reais que apareciam com etiqueta errada
  for (const [code, titulo] of [
    ['JPY', 'Samsung negocia compra da Modine'], ['JPY', 'Diretor da Expensify adquire ações'], ['USD', 'Braskem registra prejuízo de R$ 1,07 bilhão no 3º trimestre'],
    ['USD', 'Lucro da B3 cresce no trimestre'], ['EUR', 'Nasa anuncia mais de US$ 10 bi em contratos para base lunar'], ['JPY', 'WTI Trader Bias Not Far Off Shifting as Longs Unwind'],
    ['CNH', 'EUR/USD: forex de olho no BCE'], ['JPY', 'EUR/USD: forex de olho no BCE'], ['CNH', 'Câmbio: moedas emergentes recuam'], ['EUR', 'Forex: libra cai após dados do Reino Unido'],
    ['JPY', 'Moeda chinesa recua'], ['USD', 'Câmbio: won sul-coreano recua'], ['JPY', 'Câmbio: won sul coreano recua'], ['USD', 'Câmbio: won recua'], ['EUR', 'Forex: coroa sueca avança'],
    ['EUR', 'Volume diário de transações com Pix bate novo recorde'], ['JPY', 'Multicampeão do judô Teddy Riner anuncia candidatura à Presidência da França'],
  ]) assert.equal(mentionsCurrency(code, titulo), false, `${code}: ${titulo}`)
  for (const [code, titulo] of [
    ['USD', 'Dólar fecha em alta de 1,5%'], ['USD', 'Gold, EUR/USD Hit 2026 Lows as US Yields Erupt'], ['EUR', 'Euro cai face ao dólar pela terceira sessão'], ['EUR', 'BCE mantém juros'],
    ['JPY', 'O iene japonês paira perto de 160,00'], ['JPY', 'Japanese Yen hovers near 160.00'], ['JPY', 'Bank of Japan signals hike'], ['CNH', 'PBOC fixa o yuan mais forte'],
    ['EUR', 'EUR/USD: forex de olho no BCE'], ['CNH', 'Yuan cai após PBoC'], ['CNH', 'Moeda chinesa recua ante o dólar'], ['CNH', 'Moeda da China atinge mínima do ano'], ['CNH', 'Chinese currency slips'],
    ['JPY', 'Moeda japonesa cai ante o dólar'], ['USD', 'Moeda americana perde força ante o euro'], ['EUR', 'Moeda europeia sobe ante o dólar'],
    ['CNH', 'Banco central da China mantém juros'], ['CNH', "China's central bank holds rates"],
    ['EUR', 'Câmbio: moedas emergentes recuam'], ['USD', 'Dollar Retreats From 19-Month High'],
  ]) assert.equal(mentionsCurrency(code, titulo), true, `${code}: ${titulo}`)
  // basta a menção no título original ou no traduzido; código sem lista (Mercado hoje) não é filtrado
  assert.equal(mentionsCurrency('JPY', 'Mercado sobe', 'Yen rises'), true)
  assert.equal(mentionsCurrency('MERCADO', 'Lucro da Yduqs cresce 20%'), true)
})
test('a coleta por moeda aplica a regra antes de escolher as manchetes', async () => {
  const { readFile } = await import('node:fs/promises')
  const src = await readFile(new URL('../scripts/fetch-news.mjs', import.meta.url), 'utf8')
  assert.match(src, /freshOnly\(items\)\.filter\(\(it\) => mentionsCurrency\(code, it\.title\)\)/)
})
test('manchete em inglês é reconhecida para tradução, inclusive as que empatavam no "as"', async () => {
  const { isEnglish } = await import('../scripts/news-lib.mjs')
  for (const t of ['GBP/USD Tests 2026 Lows as Fed Hike Bets Overpower Strong UK GDP', 'Gold, EUR/USD Hit 2026 Lows as US Yields Erupt', 'WTI Trader Bias Not Far Off Shifting as Longs Unwind',
    'EUR/USD Near 1.1060 Exposes the Cost of Europe’s Energy Shock', 'Japanese Yen hovers near 160.00 as intervention fears limit downside']) assert.equal(isEnglish(t), true, t)
  for (const t of ['Euro cai face ao dólar pela terceira sessão consecutiva', 'Dólar a R$ 5,65 é o maior valor em 17 meses, e Ibovespa cai', 'Lucro da Yduqs cresce 20% no 3º trimestre',
    'Taiwan - Ações fecharam o pregão em alta e o Índice Taiwan Weighted avançou 1,55%', 'BB desaba e pressiona Ibovespa; dólar sobe a R$ 5,652', 'Volume diário de transações com Pix bate novo recorde']) assert.equal(isEnglish(t), false, t)
})

test('manchete em inglês sem palavras da lista é reconhecida pela grafia; português sem acento continua português', async () => {
  const { isEnglish } = await import('../scripts/news-lib.mjs')
  assert.equal(isEnglish('ECB cannot replace sound fiscal policy, presidential contender Knot warns'), true)
  assert.equal(isEnglish('BCE não pode substituir política fiscal responsável, alerta Knot'), false)
  assert.equal(isEnglish('Ibovespa sobe 2,35% na semana, apesar de cautela fiscal'), false)
  assert.equal(isEnglish('HELL/USD Hoje - Valor Hellhound em Dólar Americano'), false)
})

test('mesma matéria nas edições em inglês e em português: fica só a original em português', async () => {
  const { semTraducaoRepetida } = await import('../scripts/news-lib.mjs')
  const t = Date.parse('2026-11-15T09:00:00Z')
  const itens = [
    { title: 'BCE não pode substituir política fiscal sólida, alerta candidato presidencial Knot', original: 'ECB cannot replace sound fiscal policy, presidential contender Knot warns', source: 'Investing.com', t },
    { title: 'BCE não pode substituir política fiscal responsável, alerta Knot', source: 'Investing.com', t: t - 4 * 60e3 },
    { title: 'Euro cai frente ao dólar', original: 'Euro falls against dollar', source: 'Investing.com', t },
  ]
  const ficou = semTraducaoRepetida(itens)
  assert.deepEqual(ficou.map((n) => n.title), ['BCE não pode substituir política fiscal responsável, alerta Knot', 'Euro cai frente ao dólar'])
  // fonte diferente ou longe no tempo: não remove
  assert.equal(semTraducaoRepetida([{ ...itens[0], source: 'Reuters' }, itens[1]]).length, 2)
  assert.equal(semTraducaoRepetida([{ ...itens[0], t: t + 3 * 3600e3 }, itens[1]]).length, 2)
})
