// Gera e confere o índice da barra / da Lousa (item 56).
// Fonte: scripts/lousa-indice-fonte.json (inventário). A conferência cruza o inventário com os
// catálogos vivos (blocos da apresentação, calculadoras, conceitos e rotas da busca):
// bloco/catálogo que mudar sem atualizar o inventário reprova aqui, em vez de envelhecer calado.
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { CALCULATOR_CATALOG } from '../src/calculatorGroups.js'
import { CONCEITOS } from '../src/educacao.js'
import { SEARCH_PAGES } from './build-search-index.mjs'
import { CATALOGO_SETORIAL } from '../src/centralSetorial.js'
import { SECTOR_HIGHLIGHTS } from '../src/sectorHighlights.js'
import { INSUMOS } from '../src/insumos.js'

const fonte = JSON.parse(await readFile(new URL('./lousa-indice-fonte.json', import.meta.url), 'utf8'))
const estudosDisponiveis = JSON.parse(await readFile(new URL('../src/sectorStudies/catalog.generated.json', import.meta.url), 'utf8'))
const itens = fonte.itens
const erros = []
const ids = new Set(), comandos = new Set()
for (const [id, comando, nome, , grupo, , tipo, , , , blocoId, estado] of itens) {
  if (ids.has(id)) erros.push(`id repetido: ${id}`)
  if (comandos.has(comando)) erros.push(`comando repetido: ${comando}`)
  ids.add(id); comandos.add(comando)
  if (!nome || !grupo || !tipo) erros.push(`item incompleto: ${id}`)
  if (estado === 'bloco vivo' && !blocoId) erros.push(`bloco vivo sem blocoId: ${id}`)
  if (estado !== 'bloco vivo' && blocoId) erros.push(`item sem bloco com blocoId: ${id}`)
}

// Blocos vivos: ids literais e prefixos dinâmicos dos arquivos da apresentação.
const literais = new Set(), prefixos = []
for (const arq of ['apresentarBlocos.jsx', 'apresentarNoticias.jsx', 'apresentarSetores.jsx']) {
  const texto = await readFile(new URL(`../src/${arq}`, import.meta.url), 'utf8')
  for (const m of texto.matchAll(/\bid:\s*'([^']+)'/g)) literais.add(m[1])
  for (const m of texto.matchAll(/\bid:\s*`([^`$]+)\$\{/g)) prefixos.push(m[1])
}
for (const g of CATALOGO_SETORIAL) {
  if (SECTOR_HIGHLIGHTS[g.id]) literais.add(`setores-leitura-${g.id}`)
  g.topics.forEach((_, i) => {
    const chave = `${g.id}-${i}`
    if (estudosDisponiveis.includes(chave)) for (const parte of ['resumo', 'cadeia', 'indicadores', 'perguntas']) literais.add(`setores-${chave}-${parte}`)
  })
}
for (const i of INSUMOS) if (i.move?.length) literais.add(`setores-insumo-${i.id}`)
const blocoExiste = (blocoId) => literais.has(blocoId) || prefixos.some((p) => blocoId.startsWith(p))
for (const item of itens) if (item[11] === 'bloco vivo' && !blocoExiste(item[10])) erros.push(`blocoId não existe mais: ${item[0]} -> ${item[10]}`)

// Catálogos vivos precisam estar representados no inventário.
const textoIndice = itens.map((i) => `${i[0]} ${i[1]} ${i[2]} ${i[3]}`.toLowerCase()).join('\n')
for (const c of CALCULATOR_CATALOG)
  if (!textoIndice.includes(c.id.toLowerCase()) && !textoIndice.includes(c.title.toLowerCase())) erros.push(`calculadora fora do índice: ${c.id}`)
for (const c of CONCEITOS)
  if (!ids.has(`aprender-${c.id}`) && !textoIndice.includes(c.nome.toLowerCase())) erros.push(`conceito fora do índice: ${c.id}`)
const rotas = new Set(Object.values(SEARCH_PAGES).map(([rota]) => rota))
for (const rota of rotas)
  if (![...ids].some((id) => id === `rota-${rota.replaceAll('/', '-')}`) && !textoIndice.includes(rota)) erros.push(`rota fora do índice: ${rota}`)

const contar = (pos) => Object.fromEntries([...itens.reduce((m, i) => m.set(i[pos], (m.get(i[pos]) ?? 0) + 1), new Map())].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')))
const meta = {
  geradoEm: fonte.meta.geradoEm, baseMain: fonte.meta.baseMain, total: itens.length,
  porEstado: contar(11), porGrupo: contar(4), porTipo: contar(6),
}
const saida = `// Índice da barra / da Lousa (item 56), gerado por scripts/build-lousa-indice.mjs do inventário scripts/lousa-indice-fonte.json.\n`
  + `// ${meta.total} itens: ${meta.porEstado['bloco vivo']} bloco vivo, ${meta.porEstado['falta bloco']} falta bloco, ${meta.porEstado['não inserível']} não inserível. Não editar à mão.\n`
  + `export const LOUSA_INDICE_META = ${JSON.stringify(meta)}\n`
  + `export const LOUSA_INDICE = ${JSON.stringify(itens)}\n`

if (erros.length) {
  console.error(`Índice da Lousa desatualizado (${erros.length}):\n- ${erros.slice(0, 30).join('\n- ')}`)
  process.exit(1)
}
const destino = new URL('../src/lousaIndice.generated.js', import.meta.url)
if (process.argv.includes('--check')) {
  if (saida !== await readFile(destino, 'utf8')) {
    console.error('Índice da Lousa desatualizado. Execute node scripts/build-lousa-indice.mjs.')
    process.exit(1)
  }
  console.log(`Lousa: índice conferido (${meta.total} itens, catálogos vivos representados)`)
} else {
  await writeFile(destino, saida)
  console.log(`Lousa: índice gerado (${meta.total} itens)`)
}
if (process.argv[1] && resolve(process.argv[1]) !== fileURLToPath(import.meta.url)) { /* importado */ }
