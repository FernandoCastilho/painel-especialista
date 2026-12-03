import test from 'node:test'
import assert from 'node:assert/strict'
import { arquivoComHorario, bandeirasPublicadas, janelaNoticiasPublicadas } from '../src/fxPublicationEvidence.js'

const dia = '2026-12-03'
const t = hora => Date.parse(`${dia}T${hora}:00-03:00`)
const noticia = (id, hora, extra = {}) => ({ title: id, t: t(hora), source: 'Fonte fictícia', link: 'https://example.org/' + id, ...extra })

test('bandeira começa em publicação real, sem se ancorar no movimento; filtra horários e dados insuficientes', () => {
  const pontos = [{ t: t('09:00'), bid: 5 }, { t: t('10:30'), bid: 6 }, { t: t('11:00'), bid: 4 }]
  const a = noticia('primeira', '09:07'), b = noticia('segunda', '09:13')
  const outros = [noticia('dia-apenas', '09:08', { semHora: true }), noticia('hora-cheia-ambígua', '10:00'),
    noticia('depois', '11:01'), noticia('antes', '08:59'), noticia('sem-fonte', '09:17', { source: null }),
    noticia('data-diferente', '09:17', { t: Date.parse('2026-12-03T01:17:00Z') }),
    noticia('sem-link', '09:17', { link: 'javascript:void(0)' })]
  const eventos = bandeirasPublicadas(pontos, [[b, ...outros], [a, b]], dia)
  assert.deepEqual(eventos, [{ t: a.t, bid: 5, dia, tom: 'news', itens: [a, b] }])
})

test('arquivo histórico só confirma dias com horário em Brasília, sem extrapolar para cinco anos', () => {
  const boas = noticia('manchete', '09:17'), imprecisa = noticia('incerta', '10:00')
  const arquivo = { moedas: { USD: { dias: { [dia]: { itens: [boas, imprecisa] }, '2021-12-03': { itens: [imprecisa] } } } } }
  assert.deepEqual(janelaNoticiasPublicadas(arquivo, '2021-12-03', dia), [dia])
  assert.deepEqual(janelaNoticiasPublicadas(arquivo, '2021-12-03', '2025-12-03'), [])
  assert.deepEqual(arquivoComHorario(arquivo, [dia]).moedas.USD.dias[dia].itens, [boas])
})
