import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const raiz = new URL('../public/lousa/', import.meta.url)
const ler = nome => readFileSync(new URL(nome, raiz), 'utf8')

test('Lousa: o pacote no git está completo, com as licenças', () => {
  const html = ler('index.html')
  const arquivos = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(m => m[1])
  assert.ok(arquivos.length >= 2)
  for (const arquivo of arquivos) assert.ok(existsSync(new URL(arquivo, raiz)), arquivo)
  const licencas = ler('licencas.txt')
  for (const trecho of [/Copyright \(c\) 2020 Excalidraw/, /SIL OPEN FONT LICENSE Version 1\.1/]) assert.match(licencas, trecho)
  assert.ok(!existsSync(new URL('fonts/Liberation', raiz)), 'fonte sem licença aberta fica fora')
})

test('Lousa: o pacote não busca fontes em outro site', () => {
  // As chamadas de rede em uso são conferidas na tela por scripts/smoke-lousa.cjs.
  const codigo = readdirSync(new URL('assets/', raiz)).filter(n => n.endsWith('.js')).map(n => ler('assets/' + n)).join('\n')
  assert.ok(!/new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)/.test(codigo))
})
