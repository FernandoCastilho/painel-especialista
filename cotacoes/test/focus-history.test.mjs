// Histórico do Focus: um ponto por semana, anos da tabela, mesclagem com o publicado e janela de 52 semanas.
import test from 'node:test'
import assert from 'node:assert/strict'
import { anosDe, arquivoHistorico, mesclar, semanaDe, semanal, ultimaData } from '../scripts/focus-history-lib.mjs'

const now = Date.parse('2026-11-04T12:00:00Z')
const row = (Indicador, Data, DataReferencia, Mediana) => ({ Indicador, Data, DataReferencia, Mediana, baseCalculo: 0 })

test('semana a semana: fica o último dia de cada semana; só os anos da tabela e os indicadores conhecidos', () => {
  assert.deepEqual(anosDe(now), ['2026', '2027'])
  assert.equal(semanaDe('2026-11-04'), '2026-11-02') // quarta -> segunda da semana
  assert.equal(semanaDe('2026-11-01'), '2026-10-26') // domingo -> segunda anterior
  const rows = [row('Selic', '2026-10-26', 2026, 12.6), row('Selic', '2026-10-30', 2026, 12.5), row('Selic', '2026-10-28', 2026, 12.55), row('Selic', '2026-11-03', 2026, 12.5),
    row('Selic', '2026-10-30', 2027, 10.5), row('Selic', '2026-10-30', 2028, 9.5), row('PIB Total', '2026-10-30', 2026, 1.7), row('IGP-M', '2026-10-30', 2026, 4), row('Câmbio', '2026-10-30', 2026, 'x')]
  const s = semanal(rows, anosDe(now))
  assert.deepEqual(s.Selic['2026'], [{ d: '2026-10-30', v: 12.5 }, { d: '2026-11-03', v: 12.5 }])
  assert.deepEqual(s.Selic['2027'], [{ d: '2026-10-30', v: 10.5 }])
  assert.equal(s.Selic['2028'], undefined)
  assert.deepEqual(s.PIB['2026'], [{ d: '2026-10-30', v: 1.7 }])
  assert.equal(s['IGP-M'], undefined)
  assert.equal(s['Câmbio'], undefined)
})

test('mesclagem: semana nova substitui a antiga, pontos velhos saem da janela, anos fora da tabela caem', () => {
  const previous = { series: { Selic: { 2026: [{ d: '2025-10-24', v: 15 }, { d: '2026-10-23', v: 12.6 }, { d: '2026-10-29', v: 12.55 }], 2025: [{ d: '2026-10-23', v: 15 }] } } }
  const novos = { Selic: { 2026: [{ d: '2026-10-30', v: 12.5 }, { d: '2026-11-03', v: 12.5 }] }, IPCA: { 2027: [{ d: '2026-11-03', v: 4.1 }] } }
  const m = mesclar(previous, novos, now)
  assert.deepEqual(m.Selic['2026'], [{ d: '2026-10-23', v: 12.6 }, { d: '2026-10-30', v: 12.5 }, { d: '2026-11-03', v: 12.5 }])
  assert.equal(m.Selic['2025'], undefined)
  assert.deepEqual(m.IPCA['2027'], [{ d: '2026-11-03', v: 4.1 }])
  assert.equal(ultimaData(m), '2026-11-03')
  assert.equal(ultimaData({}), null)
  const f = arquivoHistorico(m, now)
  assert.equal(f.semanas, 52); assert.deepEqual(f.anos, ['2026', '2027']); assert.equal(f.stale, false); assert.equal(f.series, m)
  assert.deepEqual(mesclar(null, {}, now), {})
})

test('boletim só conta como completo com os quatro indicadores, nos dois anos, na mesma data', async () => {
  const { dataCompleta, datasRecentes } = await import('../scripts/focus-history-lib.mjs')
  const { focusCompleto, focusDue } = await import('../scripts/focus-collector.mjs')
  const anos = ['2026', '2027'], nomes = ['Selic', 'IPCA', 'PIB Total', 'Câmbio']
  const linhas = (data, muda = () => ({})) => nomes.flatMap((i) => anos.map((a) => ({ ...row(i, data, a, 4), ...muda(i, a) })))
  const data = (rows) => { const d = datasRecentes(semanal(rows, anos), anos); return focusCompleto(d, d.length) }
  assert.deepEqual(semanal([row('IPCA', '2026-12-24', '2026', null)], anos), {}, 'mediana nula não vira zero')
  assert.equal(data(linhas('2026-12-24')), '2026-12-24')
  assert.equal(data(linhas('2026-12-24', (i) => i === 'Selic' ? {} : { Data: '2026-12-18' })), null, 'Selic adiantada')
  const antigas = linhas('2026-12-18')
  for (const muda of [{ Mediana: null }, { Data: '2026-12-18' }]) {
    const rows = [...antigas, ...linhas('2026-12-24', (i, a) => i === 'IPCA' && a === '2026' ? muda : {})]
    assert.equal(data(rows), null, 'IPCA de 2026 ausente ou nulo, 2027 presente')
    const completa = dataCompleta(semanal(rows, anos), anos)
    assert.equal(completa, '2026-12-18')
    assert.equal(focusDue(completa, Date.parse('2026-12-29T13:17:00Z')), true, 'a rodada das 10h17 busca de novo')
  }
  assert.equal(dataCompleta({}, anos), null)
})
