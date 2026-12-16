// Manifesto e índice por ano das notas de M&A (S10, lado do repositório).
// Gera docs/ma-obsidian-manifest-2026.json (hashes das 305 notas de 2026, no mesmo
// formato do manifesto de 2025) e wiki/queries/ma/indice-por-ano.md (2025 + 2026).
// A gravação no vault do Obsidian continua sendo passo no computador do Fernando
// (docs/ma-obsidian-sync.ps1, hoje só para 2025): aqui só o repositório fica pronto
// e conferível. `--check` falha se manifesto/índice divergirem das notas.
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = new URL('../../', import.meta.url)
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex').toUpperCase()

export async function notasDoAno(ano) {
  const nomes = (await readdir(new URL(`wiki/queries/ma/${ano}/`, raiz))).filter(n => n.endsWith('.md')).sort()
  const notas = []
  for (const nome of nomes) {
    const bytes = await readFile(new URL(`wiki/queries/ma/${ano}/${nome}`, raiz))
    const titulo = bytes.toString('utf8').split('\n').find(l => l.startsWith('# '))?.slice(2).trim() ?? nome
    notas.push({ relative: `queries/ma/${ano}/${nome}`, sha256: sha256(bytes), titulo })
  }
  return notas
}

export async function manifesto2026() {
  const notas = await notasDoAno(2026)
  return JSON.stringify({ files: notas.map(({ relative, sha256: hash }) => ({ relative, sha256: hash })) }, null, 2) + '\n'
}

export async function indicePorAno() {
  const linhas = ['# Fusões e aquisições — índice por ano', '',
    'Índice das notas de M&A versionadas no repositório, gerado por `cotacoes/scripts/build-ma-manifest.mjs`.',
    'A cópia no Obsidian segue o manifesto de cada ano (`docs/ma-obsidian-manifest.json` para 2025,',
    '`docs/ma-obsidian-manifest-2026.json` para 2026); divergência não é sobrescrita na sincronização.', '']
  for (const ano of [2026, 2025]) {
    const notas = await notasDoAno(ano)
    linhas.push(`## ${ano} (${notas.length} notas)`, '')
    for (const nota of notas) linhas.push(`- [${nota.titulo}](${ano}/${nota.relative.split('/').pop()})`)
    linhas.push('')
  }
  return linhas.join('\n')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const saidas = [
    ['docs/ma-obsidian-manifest-2026.json', await manifesto2026()],
    ['wiki/queries/ma/indice-por-ano.md', await indicePorAno()],
  ]
  if (process.argv.includes('--check')) {
    for (const [caminho, esperado] of saidas) {
      const atual = await readFile(new URL(caminho, raiz), 'utf8').catch(() => null)
      if (atual !== esperado) throw new Error(`${caminho} divergente das notas. Execute node scripts/build-ma-manifest.mjs (em cotacoes/).`)
    }
    console.log('M&A: manifesto 2026 e índice por ano conferidos')
  } else {
    for (const [caminho, conteudo] of saidas) await writeFile(new URL(caminho, raiz), conteudo)
    console.log('M&A: manifesto 2026 e índice por ano gerados')
  }
}
