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

test('conversores de moedas não criam bandeira nem contaminam uma notícia do mesmo horário', () => {
  const pontos = [{ t: t('15:55'), bid: 5.65 }, { t: t('16:15'), bid: 5.66 }]
  const conversores = ['1 TWD em USPXon', '1 FBEQon em TWD', '1 FLCBon em TWD'].map((titulo, i) => noticia('conversor-' + i, '16:03', { title: titulo + ': Taxa de câmbio em tempo real', source: 'WEEX' }))
  const legitima = noticia('real', '16:04', { title: 'Câmbio em tempo real: dólar sobe frente ao real após dado dos EUA' })
  assert.deepEqual(bandeirasPublicadas(pontos, [conversores], dia), [])
  assert.deepEqual(bandeirasPublicadas(pontos, [conversores, [legitima]], dia).map(({ t, itens }) => [t, itens]), [[legitima.t, [legitima]]])
  const arquivo = { moedas: { USD: { dias: { [dia]: { itens: conversores } } } } }
  assert.deepEqual(janelaNoticiasPublicadas(arquivo, dia, dia), [])
  assert.deepEqual(arquivoComHorario(arquivo, [dia]).moedas.USD.dias[dia].itens, [])
})
