// Carrega um componente e as peças locais que ele importa, traduzindo JSX com o esbuild.
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'

const nodeRequire = createRequire(new URL('../../src/loadJsxGraph-anchor.js', import.meta.url))

async function compile(file) {
  const source = await readFile(new URL('../../src/' + file, import.meta.url), 'utf8')
  const loader = file.endsWith('.jsx') ? 'jsx' : 'js'
  const { code } = await transform(source, { loader, format: 'cjs', jsx: 'automatic' })
  return code
}

function localName(name) {
  return name.startsWith('./') ? name.slice(2) : null
}

export async function loadJsxGraph(entry, { stubs = {}, globals = {} } = {}) {
  const codes = new Map()
  const pending = [entry]
  while (pending.length) {
    const file = pending.pop()
    if (codes.has(file) || file.endsWith('.css')) continue
    const stubKey = './' + file
    if (stubKey in stubs || file in stubs) continue
    const code = await compile(file)
    codes.set(file, code)
    for (const match of code.matchAll(/require\(["'](\.\/[^"']+)["']\)/g)) {
      const dep = localName(match[1])
      if (dep && !dep.endsWith('.css') && !(('./' + dep) in stubs) && !(dep in stubs)) pending.push(dep)
    }
  }
  const cache = {}
  const load = (file) => {
    const key = './' + file
    if (key in stubs) return stubs[key]
    if (file in stubs) return stubs[file]
    if (file.endsWith('.css')) return {}
    if (cache[file]) return cache[file].exports
    const module = { exports: {} }
    cache[file] = module
    const require = (name) => {
      if (name in stubs) return stubs[name]
      if (name.endsWith('.css')) return {}
      const dep = localName(name)
      if (dep) return load(dep)
      return nodeRequire(name)
    }
    runInNewContext(codes.get(file), { module, exports: module.exports, require, console, ...globals })
    return module.exports
  }
  return load(entry)
}
