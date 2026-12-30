import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LIMITE_BUSCAS_MS, TEMAS, coletarTemas } from '../scripts/temas-lib.mjs'

const NOW = Date.parse('2026-12-28T13:55:00Z')
const materia = { title: 'Dólar fecha em alta com juros dos EUA', link: 'https://example.org/dolar', source: 'Valor Econômico', t: NOW - 3600e3 }
const prevOf = (id) => id === 'moeda-usd' ? [materia] : []

// Cada busca avança um relógio de teste, sem esperar de verdade.
function fonte(demora, responde) {
  let t = 0, chamadas = 0
  return {
    relogio: () => t, pausa: async (ms) => { t += ms },
    buscar: async () => { t += demora; chamadas++; return responde() },
    total: () => t, chamadas: () => chamadas,
  }
}
const recusa = () => ({ ok: false, status: 503 })
const vazio = () => ({ ok: true, status: 200, text: async () => '<rss></rss>' })

test('fonte lenta recusando tudo: a coleta termina antes do corte do passo e guarda o que já estava publicado', async () => {
  const f = fonte(10e3, recusa)
  const r = await coletarTemas({ prevOf, now: NOW, ...f })
  const corte = Number(readFileSync(new URL('../../.github/workflows/pages.yml', import.meta.url), 'utf8').match(/run: node scripts\/fetch-temas\.mjs\s+timeout-minutes: (\d+)/)[1]) * 60e3
  // Folga de 66 s: leitura do arquivo publicado (3 tentativas de 20 s mais as esperas de 2 e 4 s), que vem antes das buscas.
  assert.ok(f.total() + 66e3 < corte, `levou ${f.total() / 1000} s; o passo é cortado em ${corte / 1000} s`)
  assert.deepEqual(r.porTema['moeda-usd'].map((i) => i.link), [materia.link])
  assert.deepEqual(Object.keys(r.porTema), TEMAS.map((t) => t.id))
  assert.equal(r.answered, 0)
  assert.equal(r.errors.length, r.asked)
  assert.match(r.errors.at(-1), /sem tempo nesta rodada/)
})

test('dia normal: todas as buscas são feitas dentro do limite', async () => {
  const f = fonte(300, vazio)
  const r = await coletarTemas({ prevOf, now: NOW, ...f })
  assert.ok(f.total() < LIMITE_BUSCAS_MS)
  assert.equal(f.chamadas(), r.asked); assert.equal(r.answered, r.asked); assert.deepEqual(r.errors, [])
  assert.equal(r.porTema['moeda-usd'].length, 1)
})
