// Publica a calculadora de Capital de Giro como página estática, no mesmo
// caminho relativo da Lousa (`./giro/index.html`). A origem continua em
// `giro/dist`; esta cópia entra em `public/giro` para o Vite servir no
// desenvolvimento e no pacote de produção, inclusive no GitHub Pages.
import { cpSync, existsSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const origem = resolve(raiz, 'giro/dist')
const destino = resolve(raiz, 'public/giro')

if (!existsSync(origem) || !existsSync(resolve(origem, 'index.html'))) {
  throw new Error('Capital de Giro: falta giro/dist/index.html para publicar a página estática.')
}

rmSync(destino, { recursive: true, force: true })
cpSync(origem, destino, { recursive: true })
