import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { paletas } from '../../docs/design-system/cores.mjs'

const ler = caminho => readFile(new URL('../../' + caminho, import.meta.url), 'utf8')
const guia = await ler('DESIGN.md')
const { painel, mercado } = paletas()

test('a paleta publicada em JSON acompanha as quatro combinações de tela e tema', async () => {
  const json = JSON.parse(await ler('docs/design-system/cores.json'))
  assert.deepEqual(json, { painel, mercado },
    'Atualize a paleta com node docs/design-system/cores.mjs > docs/design-system/cores.json')
})

test('a tabela do guia usa as cores do Painel nos dois temas', () => {
  const linhas = [...guia.matchAll(/\| \x60(--p-[\w-]+)\x60 \| \x60(#[0-9A-F]{6})\x60 \| \x60(#[0-9A-F]{6})\x60 \|/g)]
  assert.ok(new Set(linhas.map(linha => linha[1])).size >= 15)
  for (const [, nome, escuro, claro] of linhas) {
    assert.equal(escuro, painel.escuro[nome], nome + ' no escuro')
    assert.equal(claro, painel.claro[nome], nome + ' no claro')
  }
})

test('o guia identifica a exceção do Mercado sem trocar os temas', () => {
  const tabela = guia.split('### Exceção de Mercado')[1].split('## ')[0]
  const linhas = tabela.split('\n\n').find(bloco => bloco.startsWith('| Mercado')).split('\n').slice(2)
  const nomes = ['--p-bg', '--p-card', '--p-fg', '--p-mut', '--p-accent']
  for (const [i, tema] of ['escuro', 'claro'].entries()) {
    const valores = linhas.flatMap(linha => linha.split('|')[i + 2].match(/#[0-9A-F]{6}/g))
    assert.deepEqual(valores, nomes.map(nome => mercado[tema][nome]))
  }
})

test('as cores locais do quadro de Mercado claro seguem o CSS do aplicativo', async () => {
  const css = await ler('cotacoes/src/Paleta.css')
  const quadro = css.split('html:root[data-theme="light"] body main.app[data-tab="resumo"] {')[1].split('}')[0]
  const locais = Object.fromEntries([...quadro.matchAll(/(--[\w-]+)\s*:\s*(#[\da-f]{6});/gi)]
    .map(([, nome, valor]) => [nome, valor.toUpperCase()]))
  const linhas = [...guia.matchAll(/\| \x60(--[\w-]+)\x60 \| \x60(#[0-9A-F]{6})\x60 \|$/gm)]
  assert.equal(linhas.length, 6)
  for (const [, nome, claro] of linhas) assert.equal(claro, locais[nome], nome)
})

test('o catálogo lê o CSS local e oferece exemplos para os dois temas e telas', async () => {
  const html = await ler('docs/design-system/index.html')
  assert.ok(html.includes('href="../../cotacoes/src/Paleta.css"'))
  for (const opcao of ['view="resumo"', 'view="calculadora"', 'mode="dark"', 'mode="light"']) {
    assert.ok(html.includes('data-' + opcao))
  }
  assert.doesNotMatch(html, /<(script|link|img)\b[^>]*(src|href)=["']https?:/i)
})
