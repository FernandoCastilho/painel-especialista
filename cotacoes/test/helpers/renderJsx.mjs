// Ajudante do item 9/S9 (Passo 2): monta um componente .jsx/.js de verdade e devolve
// o que ele mostra — o mesmo palco que o `conta-garantida-ui.test.mjs` já usa,
// tirado para um lugar só para os próximos testes usarem.
//
// Como funciona, em poucas palavras: lê o arquivo, traduz o JSX com o esbuild,
// roda numa caixa de areia (vm) onde os arquivos vizinhos viram dublês ou módulos
// de verdade, e monta o componente com o mini-React (`hookRenderer`) que roda os
// hooks sem navegador. Depois o teste lê o texto, acha campos e botões, digita e clica.
//
// Validado em 15/12/2026 com o teste do ACC (acc-aprender.test.mjs), incluindo a
// prova do vermelho: sem o quadro de etapas no Aprender.jsx, o teste falha.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import { renderToStaticMarkup } from 'react-dom/server'
import { hookRenderer } from './hooks.mjs'

const nodeRequire = createRequire(import.meta.url)

// Abre um elemento (e os filhos dele) para ler o que ele mostra, mesmo quando o
// componente é uma função que só devolve outro elemento.
const open = (el, unwrap) => (el && typeof el.type === 'function' && unwrap?.(el) ? el.type(el.props) : el)
export const nodes = (el, unwrap) => Array.isArray(el) ? el.flatMap((child) => nodes(child, unwrap)) : el && typeof el === 'object' ? [open(el, unwrap), ...nodes(open(el, unwrap).props?.children, unwrap)] : []
export const textOf = (el, unwrap) => Array.isArray(el) ? el.map((child) => textOf(child, unwrap)).join('') : el && typeof el === 'object' && open(el, unwrap) !== el ? textOf(open(el, unwrap), unwrap) : el && typeof el === 'object' ? String(el.props?.className ?? '').split(/\s+/).includes('sr-only') ? '' : textOf(el.props?.children, unwrap) : typeof el === 'string' || typeof el === 'number' ? String(el) : ''

// Compila os arquivos listados e devolve os módulos, com o nome que o `require` usa.
// - `deps`: módulo pronto, carregado de verdade (ex.: `await import('../src/educacao.js')`).
// - `stubs`: dublê no lugar do módulo (ex.: componente vazio, `{}` para CSS, painel falso).
// - Qualquer import que não esteja em `deps` nem em `stubs` cai no `require` do Node:
//   vale para `react` e `react/jsx-runtime`; para `./Vizinho.jsx` ele ERRA de propósito,
//   para ninguém montar um teste que depende de um arquivo sem declarar o que ele é.
export async function loadModules(files, { deps = {}, stubs = {} } = {}) {
  const loaded = {}
  for (const file of files) {
    const source = await readFile(new URL('../../src/' + file, import.meta.url), 'utf8')
    const loader = file.endsWith('.jsx') ? 'jsx' : 'js'
    const { code } = await transform(source, { loader, format: 'cjs', jsx: 'automatic' })
    const module = { exports: {} }
    const require = (name) => {
      if (name in stubs) return stubs[name]
      if (name in deps) return deps[name]
      if (name.endsWith('.css')) return {}
      return nodeRequire(name)
    }
    runInNewContext(code, { module, exports: module.exports, require })
    loaded['./' + file] = module.exports
  }
  return loaded
}

// Monta o componente de entrada e devolve o controle dele.
// `props` são as propriedades do componente (ex.: `{ view: 'acc', goto: () => {} }`).
// `unwrap`, quando passado, diz quais componentes-função devem ser abertos na hora de
// ler a árvore (ex.: peças de roteiro que só devolvem outro elemento).
export async function renderJsx(t, { entry, files = [entry], deps = {}, stubs = {}, props = {}, unwrap } = {}) {
  const loaded = await loadModules(files, { deps, stubs })
  const render = hookRenderer(() => loaded['./' + entry].default(props))
  t.after(() => render.close())
  await render.settle()
  return {
    render,
    text: () => textOf(render.value, unwrap),
    html: () => renderToStaticMarkup(render.value),
    nodes: () => nodes(render.value, unwrap),
    field: (id) => nodes(render.value, unwrap).find((node) => node.props?.id === id),
    button: (text) => nodes(render.value, unwrap).find((node) => node.type === 'button' && (node.props['aria-label'] || textOf(node, unwrap)) === text),
    async change(id, value) {
      const node = this.field(id)
      if (!node) throw new Error(`Campo não encontrado: ${id}`)
      node.props.onChange(typeof node.type === 'function' ? value : { target: { value, checked: value } })
      await render.settle()
    },
    async click(text) {
      const node = this.button(text)
      if (!node) throw new Error(`Botão não encontrado: ${text}`)
      if (node.props.disabled) throw new Error(`Botão desativado: ${text}`)
      node.props.onClick()
      await render.settle()
    },
  }
}
