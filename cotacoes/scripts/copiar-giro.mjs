// Publica a calculadora de Capital de Giro como página estática, no mesmo
// caminho relativo da Lousa (`./giro/index.html`). A origem continua em
// `giro/dist`; esta cópia entra em `public/giro` para o Vite servir no
// desenvolvimento e no pacote de produção, inclusive no GitHub Pages.
//
// Item 54 (29/12/2026): cada arquivo .js/.css chamado pela página ganha a
// versão do próprio conteúdo no endereço (`motor.js?v=<hash>`). Sem isso, na
// primeira abertura depois de uma mudança, a página nova vinha da rede e os
// arquivos de nome fixo vinham da cópia velha guardada no navegador — conta
// velha com tela nova. Com a versão no endereço, arquivo mudado é endereço
// novo: nem o service worker antigo tem cópia dele, então busca na rede.
// Arquivo igual mantém o endereço e continua abrindo sem rede.
import { createHash } from 'node:crypto'
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export function versionarIndice(html, versaoDe) {
  return html.replace(/(src|href)="([^":]+\.(?:js|css))"/g, (trecho, atributo, arquivo) => {
    const versao = versaoDe(arquivo)
    return versao ? `${atributo}="${arquivo}?v=${versao}"` : trecho
  })
}

function copiar() {
  const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const origem = resolve(raiz, 'giro/dist')
  const destino = resolve(raiz, 'public/giro')

  if (!existsSync(origem) || !existsSync(resolve(origem, 'index.html'))) {
    throw new Error('Capital de Giro: falta giro/dist/index.html para publicar a página estática.')
  }

  rmSync(destino, { recursive: true, force: true })
  cpSync(origem, destino, { recursive: true })
  const indice = resolve(destino, 'index.html')
  const versaoDe = (arquivo) => {
    const caminho = resolve(destino, arquivo)
    return existsSync(caminho) ? createHash('sha256').update(readFileSync(caminho)).digest('hex').slice(0, 12) : ''
  }
  writeFileSync(indice, versionarIndice(readFileSync(indice, 'utf8'), versaoDe))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) copiar()
