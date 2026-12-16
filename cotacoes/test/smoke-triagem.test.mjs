import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'

// Triagem dos smokes (S9, 15/12/2026): todo scripts/smoke-*.cjs precisa ter destino
// conhecido — roda no CI, é ajudante chamado por outro smoke/teste, ou está na lista
// manual abaixo com o motivo. Smoke novo sem destino quebra este teste de propósito,
// para não nascer órfão sem ninguém decidir.
const MANUAIS = {
  // Dependem de dado que só existe no deploy (public/oil.json); registrado em TESTING.md.
  'smoke-oil-eia': 'depende de public/oil.json, gerado só no deploy',
  // Standalone válidos, ainda fora do CI: ligar exige editar o workflow (passo no Mac).
  'smoke-giro-praca': 'aguardando entrada no workflow do CI',
  'smoke-inadimplencia': 'aguardando entrada no workflow do CI (usa canal msedge fixo; trocar por smoke-launch antes)',
  'smoke-operacao-di': 'aguardando entrada no workflow do CI',
  'smoke-rpn-dock': 'aguardando entrada no workflow do CI',
}

test('smokes: nenhum órfão sem destino (CI, ajudante ou manual com motivo)', async () => {
  const scripts = (await readdir(new URL('../scripts/', import.meta.url))).filter(n => /^smoke-.*\.cjs$/.test(n))
  const workflows = await Promise.all(['cotacoes-ci.yml', 'pages.yml'].map(n => readFile(new URL(`../../.github/workflows/${n}`, import.meta.url), 'utf8')))
  const ci = workflows.join('\n')
  const fontes = {}
  for (const nome of scripts) fontes[nome] = await readFile(new URL(`../scripts/${nome}`, import.meta.url), 'utf8')
  const testes = (await readdir(new URL('./', import.meta.url))).filter(n => n.endsWith('.test.mjs'))
  let textoTestes = ''
  for (const nome of testes) textoTestes += await readFile(new URL(`./${nome}`, import.meta.url), 'utf8')
  const orfaos = []
  for (const nome of scripts) {
    const base = nome.replace(/\.cjs$/, '')
    if (ci.includes(base) || base in MANUAIS) continue
    const ajudante = scripts.some(outro => outro !== nome && fontes[outro].includes(base)) || textoTestes.includes(base)
    if (!ajudante) orfaos.push(base)
  }
  assert.deepEqual(orfaos, [], `smokes sem destino: ${orfaos.join(', ')} — ligue no CI, use como ajudante ou registre em MANUAIS com o motivo`)
  for (const base of Object.keys(MANUAIS)) assert.ok(scripts.includes(`${base}.cjs`), `${base} saiu da pasta; tire da lista manual`)
})
