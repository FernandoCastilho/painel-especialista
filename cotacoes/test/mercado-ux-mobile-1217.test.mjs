import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MOBILE_PRIMARY, MORE_GROUPS } from '../src/navigationPriority.js'

const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')

test('Mercado mobile aprovado: topo enxuto, feriado em uma linha e cartões sem repetição', () => {
  const app = read('App.jsx')
  assert.match(app, /<Clock codes=\{\['BRL', 'USD', 'GBP'\]\} extraCodes=\{\['JPY', 'CNH'\]\} \/>/)
  assert.doesNotMatch(app, /<OnlineBadge \/><AvisosButton className="clocks-info"/)

  const clock = read('Clock.jsx')
  assert.match(clock, /place: 'Brasil'/)
  assert.match(clock, /place: 'Reino Unido'/)
  assert.match(clock, /className="clock-more"/)
  assert.match(clock, /Mostrar horários de/)

  const holiday = read('HolidayNotice.jsx')
  assert.match(holiday, /<details className="holiday-notice compact">/)
  assert.match(holiday, /Feriado \{dmShort\(first\.date\)\}/)
  assert.match(holiday, /sem liquidação em USD/)

  const desk = read('TerminalDesk.jsx')
  assert.match(desk, /Moedas · hoje/)
  assert.match(desk, /kpi-stale-badge/)
  // O selo ocupa a largura do cartão: com o teto de 62%, o texto saía do contorno no celular.
  const selo = read('Terminal.css').match(/\.kpi-stale-badge \{[^}]*\}/g)
  assert.equal(selo.length, 1)
  assert.match(selo[0], /max-width: 100%/)
  assert.doesNotMatch(selo[0], /nowrap/)
  assert.doesNotMatch(desk, /referência anterior/)
  assert.match(desk, /fechamento anterior/)
  assert.match(desk, /kpi-range-track/)
  assert.match(desk, /mín\/máx do dia/)
  assert.doesNotMatch(desk, /kpi-chart-date|máx\. gráfico|mín\. gráfico/)
  assert.doesNotMatch(desk, /fmt=\{formatoComo/)

  const css = read('Terminal.css')
  assert.match(css, /\.clock-more > summary \{[^}]*width: 44px; min-width: 44px; height: 44px/)
  assert.match(css, /\.holiday-notice\.compact > summary \{[^}]*min-height: 48px/)
  assert.match(css, /\.kpi-compact \.kpi-spark, \.kpi-compact \.kpi-range \{ display: none; \}/)
  assert.match(desk, /i\.rate \? ' kpi-compact'/)
  assert.doesNotMatch(css, /kpi-stale[^}]*opacity/)
})

test('navegação do celular tem quatro destinos mais o Mais', () => {
  assert.deepEqual(MOBILE_PRIMARY, ['resumo', 'juros', 'calculadora', 'setores'])
  assert.equal(MOBILE_PRIMARY.length + 1, 5)
  const more = MORE_GROUPS.flatMap((group) => group.ids)
  assert.ok(more.includes('cenarios'))
  assert.ok(more.includes('rpn'))
  assert.match(read('Nav.css'), /grid-template-columns:repeat\(5,minmax\(44px,1fr\)\)/)
})

test('reloginho no canto do card, sem linha atualizado e antigo com selo', () => {
  const desk = read('TerminalDesk.jsx')
  assert.match(desk, /className="kpi-clock"/)
  assert.match(desk, /kpi-clock-icon/)
  assert.doesNotMatch(desk, /kpi-fresh|atualizado \{freshTime\}/)
  assert.match(desk, /atualizado às \$\{freshLabel\}/)
  assert.match(desk, /staleLabel/)
  assert.match(desk, /otherDay/)
  assert.match(desk, /IBGE\{i\.note/)
  const css = read('Terminal.css')
  assert.match(css, /\.kpi-clock \{[^}]*tabular-nums/)
  assert.match(css, /\.kpi-help \{ top: 52px/)
  assert.doesNotMatch(css, /\.kpi-fresh/)
})
