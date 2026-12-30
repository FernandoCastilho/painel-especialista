import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const raiz = new URL('../public/lousa/', import.meta.url)
const ler = nome => readFileSync(new URL(nome, raiz), 'utf8')

test('Lousa: o pacote no git está completo, com as licenças', () => {
  const html = ler('index.html')
  const arquivos = [...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(m => m[1])
  assert.ok(arquivos.length >= 2)
  for (const arquivo of arquivos) assert.ok(existsSync(new URL(arquivo, raiz)), arquivo)
  const licencas = ler('licencas.txt')
  for (const trecho of [/MIT License[\s\S]*Copyright \(c\) 2020/, /SIL OPEN FONT LICENSE Version 1\.1/]) assert.match(licencas, trecho)
  assert.ok(!existsSync(new URL('fonts/Liberation', raiz)), 'fonte sem licença aberta fica fora')
})

test('Lousa: o pacote não busca fontes em outro site', () => {
  // As chamadas de rede em uso são conferidas na tela por scripts/smoke-lousa.cjs.
  const codigo = readdirSync(new URL('assets/', raiz)).filter(n => n.endsWith('.js')).map(n => ler('assets/' + n)).join('\n')
  assert.ok(!/new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)/.test(codigo))
})

test('Lousa: marca própria no pacote inteiro; só o arquivo de licenças cita os autores', () => {
  const nomes = readdirSync(raiz, { recursive: true }).map(String)
  assert.deepEqual(nomes.filter(n => /excali/i.test(n)), [])
  const citam = nomes.filter(n => /\.(js|css|html)$/.test(n) && /excali/i.test(ler(n.replaceAll('\\', '/'))))
  assert.deepEqual(citam, [])
  const estranhos = nomes.filter(n => /\.js$/.test(n)).flatMap(n => ler(n.replaceAll('\\', '/')).match(/[\w./@-]*(lousa[\w-]*\.(?!invalid)(com|app|dev|net|org|io|appspot|firebase\w*|cloudfunctions)\b|\.(com|org|net|io)\/@?lousa)[\w./@-]*/g) ?? [])
  assert.deepEqual(estranhos, [], 'a troca do nome não pode criar endereço de site de terceiros')
})

test('Lousa: o editor de mapas vem no pacote, com a própria trava de rede', () => {
  const mapa = ler('mapas/index.html')
  // Só os scripts da própria página rodam: mudou um deles, troque o código sha256 dele na regra do topo do arquivo.
  const regra = mapa.match(/Content-Security-Policy" content="default-src 'none'; script-src ([^;]+);/)[1]
  const codigos = [...mapa.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`)
  assert.equal(regra, codigos.join(' '))
  assert.ok(!/<script[^>]+src=|<link[^>]+href=/.test(mapa), 'uma página só, sem arquivo de fora')
  assert.ok(!/cockpit|claude/i.test(mapa), 'sem resto do lugar de onde veio')
  assert.match(ler('index.html'), /connect-src 'self' data: blob:;.*frame-src 'self';/)
  assert.match(ler('licencas.txt'), /^Inter: Copyright/m)
})
