import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { antesDaAbertura, dadosHorariosDecision } from '../scripts/data-schedules.mjs'

const yml = (f) => readFileSync(new URL(`../../.github/workflows/${f}`, import.meta.url), 'utf8')
// Horários em UTC; Brasília = UTC-3. 02/12/2026 é quarta (pregão); 05/12/2026 é sábado; 24/12/2026 é feriado da B3.
test('espera da abertura: só de 4h a 9h04 em dia de pregão', () => {
  assert.equal(antesDaAbertura(Date.parse('2026-12-02T06:59:00Z')), false) // 3h59
  assert.equal(antesDaAbertura(Date.parse('2026-12-02T07:00:00Z')), true) // 4h
  assert.equal(antesDaAbertura(Date.parse('2026-12-02T10:43:00Z')), true) // 7h43 (partida de hoje que terminou sem esperar)
  assert.equal(antesDaAbertura(Date.parse('2026-12-02T12:04:00Z')), true) // 9h04
  assert.equal(antesDaAbertura(Date.parse('2026-12-02T12:05:00Z')), false) // 9h05: já é pregão
  assert.equal(antesDaAbertura(Date.parse('2026-12-05T10:00:00Z')), false) // sábado
  assert.equal(antesDaAbertura(Date.parse('2026-12-24T10:00:00Z')), false) // feriado da B3
})
test('bases e notícias: no pregão, a partir das 9h30, de hora em hora', () => {
  const now = Date.parse('2026-12-02T12:30:00Z') // 9h30
  assert.equal(dadosHorariosDecision({ ultimaColeta: '2026-12-02T09:11:45Z', now }).run, true)
  assert.equal(dadosHorariosDecision({ ultimaColeta: '2026-12-02T09:11:45Z', now: Date.parse('2026-12-02T12:29:00Z') }).run, false) // 9h29
  assert.equal(dadosHorariosDecision({ ultimaColeta: '2026-12-02T12:00:00Z', now }).run, false) // 30 min atrás
  assert.equal(dadosHorariosDecision({ ultimaColeta: '2026-12-02T11:35:00Z', now }).run, true) // 55 min
  assert.equal(dadosHorariosDecision({ ultimaColeta: '', now }).run, false) // leitura falhou: não dispara
  assert.equal(dadosHorariosDecision({ ultimaColeta: '2026-12-02T09:11:45Z', now: Date.parse('2026-12-02T21:30:00Z') }).run, false) // 18h30
  assert.equal(dadosHorariosDecision({ ultimaColeta: '2026-12-04T09:00:00Z', now: Date.parse('2026-12-05T13:00:00Z') }).run, false) // sábado
})
test('quotes.yml espera a abertura, dispara as bases e pages.yml aceita a atualização horária sem Trends e sem IBGE', () => {
  const q = yml('quotes.yml')
  assert.match(q, /actions: write/)
  assert.match(q, /while antes_da_abertura && \[ "\$\(date \+%s\)" -lt "\$deadline" \]/)
  assert.match(q, /select\(\.event != "push"\)/)
  assert.match(q, /gh workflow run pages\.yml --repo "\$GITHUB_REPOSITORY" --ref "\$GITHUB_REF_NAME" -f dados_horarios=true/)
  assert.match(q, /collect_and_publish\n\s+atualizar_bases\n/)
  const p = yml('pages.yml')
  assert.match(p, /dados_horarios:[\s\S]*?default: false/)
  assert.match(p, /institutional-news:[\s\S]*?inputs\.dados_horarios == true\) \}\}/)
  assert.doesNotMatch(p, /TRENDS_COLLECT:.*dados_horarios/)
  assert.doesNotMatch(p, /fetch-ibge[^\n]*\n[^\n]*dados_horarios/)
  assert.match(p, /if: github.event_name == 'workflow_dispatch' && inputs.refresh_data == true\n\s+run: python3 scripts\/fetch-ibge-cbs\.py/)
})
