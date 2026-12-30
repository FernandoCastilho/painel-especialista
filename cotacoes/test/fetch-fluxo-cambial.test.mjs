import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = fileURLToPath(new URL('../', import.meta.url))
const guardado = () => JSON.parse(readFileSync(join(raiz, 'test/fixtures/fluxo-cambial.json'), 'utf8'))

// Roda o coletor de verdade numa pasta à parte, com relógio e Banco Central simulados.
// Séries falsas de 01/10/2020 até `ate`: comercial 3, financeiro -1, total 2, dólar 5.
function coleta({ hoje, ate, previo, falha = '' }) {
  const pasta = mkdtempSync(join(tmpdir(), 'fluxo-'))
  try {
    for (const d of ['scripts', 'src', 'public']) mkdirSync(join(pasta, d))
    for (const f of ['scripts/fetch-fluxo-cambial.mjs', 'scripts/fluxo-cambial-lib.mjs', 'scripts/prev-lib.mjs', 'src/newsWindow.js', 'src/holidays.js', 'src/b3Calendar2027.mjs', 'package.json']) copyFileSync(join(raiz, f), join(pasta, f))
    if (previo) writeFileSync(join(pasta, 'public/fluxo-cambial.json'), JSON.stringify(previo))
    writeFileSync(join(pasta, 'simula.mjs'), `
      const D = Date, salto = D.parse('${hoje}T15:00:00Z') - D.now()
      globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + salto) } static now() { return D.now() + salto } }
      globalThis.setTimeout = ((st) => (f, ms, ...a) => st(f, Math.min(ms, 1), ...a))(setTimeout)
      const V = { 13961: 2, 13962: 5, 13966: 2, 13967: 3, 13968: 4, 13969: 5, 13970: -1, 1: 5 }, chamadas = []
      process.on('exit', () => console.log('CHAMADAS ' + chamadas.length))
      globalThis.fetch = async (url) => {
        const [, code, de, ate] = /sgs\\.(\\d+)\\/.*dataInicial=([\\d/]+)&dataFinal=([\\d/]+)/.exec(url)
        chamadas.push(code)
        const historico = Number(de.slice(6)) < ${Number(hoje.slice(0, 4)) - 1}
        if ('${falha}' === 'tudo' || ('${falha}' === 'historico' && historico)) return new Response('', { status: 502 })
        const linhas = [], fim = Math.min(D.parse(ate.split('/').reverse().join('-')), D.parse('${ate}'))
        for (let t = D.parse(de.split('/').reverse().join('-')); t <= fim; t += 864e5) linhas.push({ data: new D(t).toISOString().slice(0, 10).split('-').reverse().join('/'), valor: String(V[code]) })
        return new Response(JSON.stringify(linhas))
      }`)
    const saida = execFileSync(process.execPath, ['--import', './simula.mjs', 'scripts/fetch-fluxo-cambial.mjs'], { cwd: pasta, encoding: 'utf8', env: { ...process.env, GITHUB_REPOSITORY: '', NODE_OPTIONS: '' } })
    return { s: JSON.parse(readFileSync(join(pasta, 'public/fluxo-cambial.json'), 'utf8')).series, chamadas: Number(/CHAMADAS (\d+)/.exec(saida)[1]) }
  } finally { rmSync(pasta, { recursive: true, force: true }) }
}

test('coleta: sem arquivo anterior grava o card e 60 meses fechados mais o parcial', () => {
  const { s, chamadas } = coleta({ hoje: '2026-12-28', ate: '2026-12-24' })
  assert.deepEqual([s.ate, !!s.stale, s.historico.meses.length, s.historico.meses.at(-1).m, chamadas], ['2026-12-24', false, 61, '2026-12', 11])
})

test('coleta: divulgação de 30/12 que não chegou mantém o histórico e não consulta de novo', () => {
  const previo = guardado()
  const { s, chamadas } = coleta({ hoje: '2026-12-31', ate: '2026-12-18', previo })
  assert.equal(s.stale, true)
  assert.deepEqual(s.historico, previo.series.historico)
  assert.equal(chamadas, 7)
})

test('coleta: até o dia da divulgação, o dado de 12 dias não é atraso', () => {
  const { s } = coleta({ hoje: '2026-12-30', ate: '2026-12-18' })
  assert.deepEqual([s.ate, s.stale, s.error], ['2026-12-18', false, null])
})

test('coleta: falha no histórico ou em tudo preserva o último histórico', () => {
  const previo = guardado()
  const parcial = coleta({ hoje: '2026-12-28', ate: '2026-12-24', previo, falha: 'historico' }).s
  assert.deepEqual([parcial.ate, !!parcial.stale], ['2026-12-24', false])
  assert.deepEqual(parcial.historico, previo.series.historico)
  const total = coleta({ hoje: '2026-12-28', ate: '2026-12-24', previo, falha: 'tudo' }).s
  assert.deepEqual([total.ate, total.stale], ['2026-12-18', true])
  assert.deepEqual(total.historico, previo.series.historico)
})

test('coleta: arquivo publicado antes desta versão, sem histórico, ganha histórico na primeira rodada', () => {
  const previo = guardado(); delete previo.series.historico; previo.series.checkedAt = '2026-12-28T14:00:00Z'
  assert.equal(coleta({ hoje: '2026-12-28', ate: '2026-12-24', previo }).s.historico.meses.length, 61)
})
