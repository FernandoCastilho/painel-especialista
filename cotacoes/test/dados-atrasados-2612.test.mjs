// Brent, yuan e €STR atrasados (26/12/2026). Reproduz os casos reais de 18 a 25/12, sem rede.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collect } from '../scripts/quotes-lib.mjs'
import { quotesAlertDecision } from '../scripts/quotes-watch.mjs'
import { EIA_HEADERS } from '../scripts/oil-lib.mjs'
import { buscarBce, estrEsperado, estrFile, estrRetido, targetFechado } from '../scripts/estr-lib.mjs'
import { staleDosArquivos, staleReport } from '../scripts/stale-lib.mjs'
import { brentAtrasado } from '../src/oilStatus.js'

const t = (iso) => Date.parse(iso)
const seg = (ms) => String(Math.floor(ms / 1000))
const q = (bid, at) => ({ bid: String(bid), ask: String(bid * 1.0002), high: String(bid * 1.002), low: String(bid * 0.998), pctChange: '0.03', varBid: '0.001', timestamp: seg(at) })
const yahooUsd = (bid, at) => ({ chart: { result: [{ meta: { regularMarketPrice: bid, regularMarketDayHigh: bid * 1.001, regularMarketDayLow: bid * 0.999, previousClose: bid - 0.0016, regularMarketTime: Number(seg(at)) }, timestamp: [Number(seg(at))], indicators: { quote: [{ close: [bid], high: [bid], low: [bid] }] } }] } })
const json = (v) => ({ ok: true, status: 200, json: async () => structuredClone(v) })
const DOLAR_PARADO = t('2026-12-23T22:06:17Z') // AwesomeAPI sem dólar novo em 24 e 25/12

async function rodada(dir, now, { yahooAt, cnhAt, usdAt = DOLAR_PARADO, yahooOk = true }) {
  const lote = { USDBRL: q(5.64, usdAt), EURBRL: q(6.06, cnhAt), JPYBRL: { ...q(0.0349, cnhAt) }, USDCNH: q(6.6845, cnhAt), EURUSD: q(1.07, cnhAt) }
  await collect({ dir, now, tries: 1, fetchFn: async (url) => {
    const u = String(url)
    if (u.includes('yahoo')) return yahooOk && u.includes('BRL%3DX') && !u.includes('EUR') && !u.includes('JPY') ? json(yahooUsd(5.6436, yahooAt)) : { ok: false, status: 429, json: async () => ({}) }
    if (/last\/USD-BRL(\?|$)/.test(u)) return json({ USDBRL: lote.USDBRL })
    if (/last\/USD-CNH(\?|$)/.test(u)) return json({ USDCNH: lote.USDCNH })
    if (/last\/EUR-USD(\?|$)/.test(u)) return json({ EURUSD: lote.EURUSD })
    return json(lote)
  } })
  return JSON.parse(await readFile(join(dir, 'quotes.json'), 'utf8'))
}
const pasta = async (ctx) => { const d = await mkdtemp(join(tmpdir(), 'atrasados-')); ctx.after(() => rm(d, { recursive: true, force: true })); return d }

test('yuan em feriado: usa o dólar da reserva que está na tela (caso de 25/12, 22h11 UTC)', async (ctx) => {
  const dir = await pasta(ctx)
  const f = await rodada(dir, t('2026-12-25T22:11:48Z'), { yahooAt: t('2026-12-25T22:10:02Z'), cnhAt: t('2026-12-25T21:59:58Z') })
  assert.equal(f.quotes.USDBRL.directSource, 'Yahoo Finance')
  assert.equal(f.cnh.stale, undefined)
  assert.equal(f.rejected.CNH, undefined)
  assert.equal(f.cnh.timestamp, t('2026-12-25T21:59:58Z'))
  assert.equal(f.cnh.bid, 5.6436 / Number(f.quotes.USDCNH.ask))
  // Rodada seguinte com o mercado parado: a reserva confirma o mesmo horário e o yuan não vira "retido".
  const g = await rodada(dir, t('2026-12-26T01:05:08Z'), { yahooAt: t('2026-12-25T22:10:02Z'), cnhAt: t('2026-12-25T21:59:58Z') })
  assert.equal(g.quotes.USDBRL.stale, undefined)
  assert.equal(g.cnh.stale, undefined)
  assert.equal(g.cnh.bid, f.cnh.bid)
  const intra = JSON.parse(await readFile(join(dir, 'intraday.json'), 'utf8'))
  assert.equal(intra.series.CNH.points.length, 1, 'confirmação não vira ponto novo no gráfico')
})

test('yuan: sem reserva, ou com mais de 1 h entre as pontas, continua retido', async (ctx) => {
  for (const caso of [{ yahooOk: false }, { yahooAt: t('2026-12-25T20:30:00Z') }]) {
    const f = await rodada(await pasta(ctx), t('2026-12-25T22:11:48Z'), { yahooAt: t('2026-12-25T22:10:02Z'), cnhAt: t('2026-12-25T21:59:58Z'), ...caso })
    assert.equal(f.cnh, null)
    assert.match(f.rejected.CNH, /min de diferença/)
  }
})

test('vigia: yuan e euro/dólar parados no pregão geram aviso; em dia e em feriado, não', () => {
  const now = t('2026-12-23T17:00:00Z') // quarta, 14h de Brasília
  const quotes = { USDBRL: q(5.6, now), EURBRL: q(6, now), JPYBRL: q(0.035, now), USDCNH: q(6.68, now), EURUSD: q(1.07, now) }
  const cnh = (min, stale) => ({ bid: 0.84, timestamp: now - min * 60000, ...(stale ? { stale: true } : {}) })
  const em = (extra) => quotesAlertDecision({ generatedAt: now - 60000, now, quotes, ...extra })
  assert.equal(em({ cnh: cnh(2) }).alert, false)
  assert.equal(em({ cnh: cnh(10, true) }).alert, null)
  assert.match(em({ cnh: cnh(45, true) }).reason, /cotação do yuan está parada há 45 min/)
  assert.equal(em({ cnh: cnh(45, true) }).alert, true)
  assert.match(em({ cnh: cnh(2), quotes: { ...quotes, EURUSD: { ...q(1.07, now - 40 * 60000), stale: true } } }).reason, /paridade euro\/dólar está parada há 40 min/)
  const feriado = t('2026-12-25T17:00:00Z')
  assert.equal(quotesAlertDecision({ generatedAt: feriado - 60000, now: feriado, quotes: {}, cnh: { timestamp: DOLAR_PARADO, stale: true } }).alert, null)
})

test('EIA: Brent e as quatro séries diárias se identificam; a outra fonte do arquivo não muda', () => {
  assert.match(EIA_HEADERS['user-agent'], /cotacoes-coleta/)
  const ler = (f) => readFileSync(new URL(`../scripts/${f}`, import.meta.url), 'utf8')
  assert.match(ler('fetch-oil.mjs'), /fetch\(OIL_SOURCE_URL, \{ headers: EIA_HEADERS/)
  assert.match(ler('fetch-commodities.mjs'), /sourceUrl, EIA_HEADERS\)/)
  assert.match(ler('fetch-commodities.mjs'), /get\(PINK_PAGE_URL\)/)
})

test('Brent: aviso de dado antigo só depois da data que a EIA marcou', () => {
  const novo = { observationDate: '2026-12-22', nextReleaseDate: '2026-12-30' }
  assert.equal(brentAtrasado(novo, new Date('2026-12-29T15:00:00Z')), false)
  assert.equal(brentAtrasado(novo, new Date('2026-12-31T15:00:00Z')), true)
  assert.equal(brentAtrasado({ observationDate: '2026-12-15', nextReleaseDate: '2026-12-23' }, new Date('2026-12-25T23:35:00Z')), true)
  assert.equal(brentAtrasado({ observationDate: '2026-12-22' }, new Date('2026-12-29T15:00:00Z')), true) // sem data prevista: regra de 4 dias
})

test('alerta de coleta: teria avisado do Brent em 21/12 e não dá alarme falso', () => {
  const lido = '2026-12-18T20:17:49Z' // última leitura boa antes do bloqueio
  const oil = { stale: true, generatedAt: lido, nextReleaseDate: '2026-12-23' }
  const commodities = { commodities: [{ id: 'wti', stale: true, checkedAt: lido, nextReleaseDate: '2026-12-23' }, { id: 'soybeans', stale: true, checkedAt: '2026-12-01T00:00:00Z' }] }
  assert.deepEqual(staleReport({ oil, commodities }, t('2026-12-18T22:59:00Z')), []) // 1ª falha: ainda não
  const itens = staleReport({ oil, commodities }, t('2026-12-21T20:30:00Z')) // segunda, 17h30: um dia útil inteiro sem ler
  assert.deepEqual(itens.map((i) => i.key), ['brent', 'wti'])
  assert.match(itens[0].detail, /petróleo Brent \(EIA\): \d+(\.\d+)? h sem atualizar/)
  // Coleta boa: fica quieto entre uma publicação e outra; se a EIA passar 2 dias da data marcada, avisa.
  const bom = { stale: false, generatedAt: '2026-12-29T15:00:00Z', nextReleaseDate: '2026-12-30' }
  assert.deepEqual(staleDosArquivos({ oil: bom }, t('2026-12-31T15:00:00Z')).oil, {})
  assert.deepEqual(Object.keys(staleDosArquivos({ oil: bom }, t('2027-01-02T15:00:00Z')).oil), ['brent'])
  assert.deepEqual(staleReport({}, t('2026-12-21T20:30:00Z')), [])
})

test('€STR: calendário do BCE e última data que já deveria existir', () => {
  assert.equal(targetFechado('2026-12-25'), true); assert.equal(targetFechado('2026-12-24'), false)
  assert.equal(targetFechado('2026-04-03'), true); assert.equal(targetFechado('2026-04-06'), true); assert.equal(targetFechado('2026-05-01'), true)
  assert.equal(estrEsperado(t('2026-12-24T07:30:00Z')), '2026-12-22') // 8h30 de Frankfurt: ainda dentro da margem
  assert.equal(estrEsperado(t('2026-12-24T08:30:00Z')), '2026-12-23')
  assert.equal(estrEsperado(t('2026-12-25T20:42:00Z')), '2026-12-23') // Natal
  assert.equal(estrEsperado(t('2026-12-27T20:00:00Z')), '2026-12-23') // domingo
  assert.equal(estrEsperado(t('2026-12-28T12:00:00Z')), '2026-12-24')
})

test('€STR: falha de leitura só vira atraso na tela quando falta número; o alerta conta desde a última leitura boa', () => {
  const lido = '2026-12-25T14:56:00Z'
  const ate = (date) => estrFile([{ date: '2026-12-21', value: 2.44 }, { date, value: 2.44 }], lido)
  const natal = estrRetido(ate('2026-12-23'), new Error('tempo esgotado'), t('2026-12-25T20:42:00Z'))
  assert.equal(natal.series.stale, false); assert.equal(natal.series.checkedAt, lido); assert.equal(natal.series.error, 'tempo esgotado')
  assert.equal(estrRetido(ate('2026-12-22'), new Error('x'), t('2026-12-24T15:00:00Z')).series.stale, true)
  assert.deepEqual(staleReport({ estr: natal }, t('2026-12-25T20:50:00Z')), [])
  assert.deepEqual(staleReport({ estr: natal }, t('2026-12-28T20:30:00Z')).map((i) => i.key), ['estr'])
  assert.deepEqual(staleDosArquivos({ estr: ate('2026-12-23') }).estr, {})
})

test('BCE lento: tenta de novo uma vez e só desiste depois da segunda falha', async () => {
  let n = 0
  assert.equal(await buscarBce('https://exemplo', { espera: 0, fetchFn: async () => { if (++n === 1) throw new Error('timeout'); return { ok: true, text: async () => 'csv' } } }), 'csv')
  assert.equal(n, 2)
  await assert.rejects(buscarBce('https://exemplo', { espera: 0, fetchFn: async () => ({ ok: false, status: 503 }) }), /BCE HTTP 503/)
  // O passo precisa caber as duas esperas (2 × 60 s) mais a leitura do arquivo anterior.
  const pages = readFileSync(new URL('../../.github/workflows/pages.yml', import.meta.url), 'utf8')
  for (const s of ['fetch-estr.mjs', 'fetch-euro-curve.mjs']) assert.match(pages, new RegExp(`${s.replace('.', '\\.')}\\n\\s+timeout-minutes: 5`))
})

test('€STR: BCE responde bem, mas com série velha: marca atraso e avisa no fim do dia útil', () => {
  const lido = '2026-12-29T20:00:00Z' // terça, 17h de Brasília: já deveria existir 28/12
  assert.equal(estrEsperado(t(lido)), '2026-12-28')
  const velho = estrFile([{ date: '2026-12-24', value: 2.44 }], lido, { stale: true })
  assert.deepEqual(staleReport({ estr: velho }, t('2026-12-29T13:00:00Z')), []) // 10h: ainda não
  assert.deepEqual(staleReport({ estr: velho }, t('2026-12-29T20:30:00Z')).map((i) => i.key), ['estr'])
  // Depois que avisa, o alerta não apaga e reacende enquanto a série não andar (inclusive na virada do ano).
  for (let h = t('2026-12-29T20:30:00Z'); h < t('2027-01-05T00:00:00Z'); h += 36e5) assert.equal(staleReport({ estr: velho }, h).length, 1, new Date(h).toISOString())
  // Uma falha de leitura depois da série velha não apaga o alerta.
  const falhou = estrRetido(velho, new Error('tempo esgotado'), t('2026-12-29T20:30:00Z'))
  assert.deepEqual(staleReport({ estr: falhou }, t('2026-12-29T20:30:00Z')).map((i) => i.key), ['estr'])
  assert.match(readFileSync(new URL('../scripts/fetch-estr.mjs', import.meta.url), 'utf8'), /stale: points\.at\(-1\)\.date < estrEsperado/)
})

test('EIA com próxima data absurda não silencia a tela nem o alerta; vigia não dá "em dia" sem yuan', () => {
  const erro = { stale: false, releaseDate: '2026-12-02', nextReleaseDate: '2036-12-09', generatedAt: '2026-12-29T15:00:00Z' }
  assert.equal(brentAtrasado(erro, new Date('2026-12-20T15:00:00Z')), false)
  assert.equal(brentAtrasado(erro, new Date('2026-12-24T15:00:00Z')), true)
  assert.deepEqual(Object.keys(staleDosArquivos({ oil: erro }, t('2026-12-29T15:00:00Z')).oil), ['brent'])
  const now = t('2026-12-23T17:00:00Z')
  assert.equal(quotesAlertDecision({ generatedAt: now - 60000, now, quotes: { USDBRL: q(5.6, now) }, cnh: null }).alert, null)
  assert.equal(quotesAlertDecision({ generatedAt: now - 45 * 60000, now, quotes: { USDBRL: q(5.6, now - 45 * 60000) }, cnh: null }).alert, true)
})
