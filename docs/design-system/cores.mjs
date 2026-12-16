// Exporta só as variáveis --p-* da raiz. Não inclui cores locais de séries ou slides.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const arquivo = new URL('../../cotacoes/src/Paleta.css', import.meta.url)
const css = readFileSync(arquivo, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

function cores(tema, mercado) {
  const raiz = `html:root[data-theme="${tema}"]`
  const geral = raiz + ':not(:has(main.app[data-tab="resumo"]))'
  const tokens = new Map()
  // Os blocos de regras aninhadas contêm seletores locais e não fazem parte da raiz.
  for (const [, seletor, bloco] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (seletor.trim() !== raiz && (mercado || seletor.trim() !== geral)) continue
    for (const [, nome, valor] of bloco.matchAll(/(--p-[\w-]+)\s*:\s*([^;]+)/g)) {
      tokens.set(nome, valor.trim())
    }
  }
  function resolver(nome, caminho = []) {
    if (caminho.includes(nome)) throw Error('Ciclo na paleta ' + nome)
    const valor = tokens.get(nome)
    const alias = /^var\((--p-[\w-]+)\)$/.exec(valor)
    if (alias) return resolver(alias[1], [...caminho, nome])
    if (!/^#[a-f\d]{6}$/i.test(valor)) throw Error('Cor sem resolução para ' + nome)
    return valor.toUpperCase()
  }
  if (!tokens.has('--p-card') || (!mercado && !tokens.has('--p-field'))) {
    throw Error('Confira os seletores de tema em Paleta.css')
  }
  return Object.fromEntries([...tokens.keys()].sort().map(nome => [nome, resolver(nome)]))
}

export function paletas() {
  return {
    painel: { escuro: cores('dark', false), claro: cores('light', false) },
    mercado: { escuro: cores('dark', true), claro: cores('light', true) },
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log(JSON.stringify(paletas(), null, 2))
}
