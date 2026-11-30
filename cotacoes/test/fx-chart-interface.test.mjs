import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { lerValor } from '../src/simulacaoCambio.js'

const chart = readFileSync(new URL('../src/HistoryChart.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

test('mantém notícias e maior movimento ao agrupar as cotações', () => {
  assert.doesNotMatch(chart, /eventos=\{active \? undefined|movimento=\{active \? undefined/)
  assert.match(chart, /<PlotView \{\.\.\.props\}/)
  assert.match(chart, /Math\.max\(g\.t0, Math\.min\(g\.t1, ev\.t\)\)/)
})

test('o balão usa a posição da própria bandeira e links com contraste local', () => {
  assert.match(chart, /posicaoBalaoNoticia\(naTela\(bandeiraAberta\.x, bandeiraAberta\.yb\)/)
  assert.match(css, /:root\[data-theme\] \.plot \.fx-balao a\s*\{[^}]*color:#1f2a6b/)
})

test('os dois eixos de câmbio são compactos e intraday prioriza apenas hora', () => {
  assert.match(chart, /intraday \? fmtTime\(t\) : dateLabel \? dateLabel\(t\) : rotuloData/)
  assert.equal((chart.match(/className="tick"/g) ?? []).length, 2)
  assert.match(css, /\.plot-fx\s+\.tick\s*\{\s*font-size:calc\(12px \* var\(--fx-k, 1\)\)/)
  assert.match(css, /\.plot-fx\s+\.vlabel\s*\{\s*font-size:calc\(12px \* var\(--fx-k, 1\)\)/)
  assert.match(chart, /'--fx-k': escalaTexto/)
  assert.match(chart, /labels && !\(cambio && intraday\)/)
})

test('o campo USD abre editável com cem mil na notação do painel', () => {
  const valor = chart.match(/useState\(\(\) => simular === 'USD' \? '([^']+)' : ''\)/)?.[1]
  assert.equal(lerValor(valor), 100000)
  assert.match(chart, /value=\{valorTxt\} onChange=\{\(e\) => setValorTxt\(e\.target\.value\)\}/)
})

test('a escala de 5 minutos mantém pontos reais e destaca lacunas com ligação fina contínua', async () => {
  const { caminhoCincoMinutos, lacunasCincoMinutos } = await import('../src/chartLinePath.js')
  const p = [{t: 60000, bid: 5}, {t: 340000, bid: 6}, {t: 920000, bid: 4}, {t: 1220000, bid: 4}]
  assert.equal(caminhoCincoMinutos(p, t => t / 60000, v => v), 'M1.0,5.0L5.7,6.0M15.3,4.0L20.3,4.0')
  assert.equal(typeof lacunasCincoMinutos, 'function')
  assert.equal(lacunasCincoMinutos(p, t => t / 60000, v => v), 'M5.7,6.0L15.3,4.0')
  assert.equal(lacunasCincoMinutos(p.slice(0, 2), t => t / 60000, v => v), '')
  assert.equal(lacunasCincoMinutos(p.slice(0, 1), t => t / 60000, v => v), '')
  assert.match(chart, /className="fx-ponto-5min"/)
  assert.match(chart, /className="fx-lacuna-5min"/)
  assert.match(chart, /Linha fina: sem cotações coletadas no intervalo/)
  const ponte = chart.match(/<path className="fx-lacuna-5min"[^>]+>/)?.[0] ?? ''
  assert.doesNotMatch(ponte, /strokeDasharray/)
  assert.match(ponte, /strokeLinecap="round"/)
  assert.match(chart, /className="fx-ponto-5min"[^>]+r="0.9"/)
})

test('o eixo do intradiário marca horas redondas de Brasília sem encavalar', async () => {
  const { marcasHora } = await import('../src/chartEixo.js')
  const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
  const t0 = Date.parse('2026-11-27T08:15:00Z'), t1 = Date.parse('2026-11-27T21:35:00Z')
  assert.deepEqual(marcasHora(t0, t1, 300).map(hora), ['06:00', '09:00', '12:00', '15:00', '18:00'])
  assert.deepEqual(marcasHora(t0, t1, 700).map(hora), ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00'])
  assert.equal(marcasHora(t0, t1, 1100).length, 13)
  for (const w of [260, 300, 440, 700, 1100]) {
    const m = marcasHora(t0, t1, w)
    const px = (m[1] - m[0]) / (t1 - t0) * w
    assert.ok(px >= 56, `${w}px: ${px.toFixed(0)}px entre horas`)
  }
  assert.deepEqual(marcasHora(t0, t0, 500), [t0])
  assert.match(chart, /intraday \? marcasHora\(t0, t1, iw, 56 \* escalaEixo\)/)
})

test('balão fica a 8 px abaixo da bandeira ou acima se faltar espaço', async () => {
  const { posicaoBalaoNoticia } = await import('../src/chartToque.js')
  const normal = posicaoBalaoNoticia({left: 160, top: 48}, {w: 720, top: 0, h: 240})
  assert.equal(normal.top, 56)
  assert.equal(normal.left, 8)
  const canto = posicaoBalaoNoticia({left: 380, top: 190}, {w: 390, top: 0, h: 240}, true)
  assert.equal(canto.top, 152)
  assert.equal(canto.left + canto.width, 382)
  assert.equal(canto.transform, 'translateY(-100%)')
})

test('a última cotação do topo não fica sob o botão de ampliar, com ou sem a legenda da linha fina', () => {
  assert.match(css, /\.chart-fullscreen:not\(\.is-expanded\) \.fx-quote-rail \{[^}]*margin-inline-end:52px/)
})
