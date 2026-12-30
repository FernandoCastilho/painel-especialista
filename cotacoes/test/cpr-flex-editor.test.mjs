import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'

const output = buildSync({
  entryPoints: [fileURLToPath(new URL('../src/CprFlexEditor.jsx', import.meta.url))],
  format: 'cjs', platform: 'node', bundle: true, jsx: 'automatic',
  external: ['react', 'react/jsx-runtime'], write: false,
}).outputFiles[0].text

function montar(props = {}) {
  const state = []
  let i
  const react = { useId: () => 'teste', useState: initial => {
    const k = i++
    if (!(k in state)) state[k] = initial
    return [state[k], value => { state[k] = value }]
  } }
  const jsx = (type, props) => ({ type, props })
  const module = { exports: {} }
  new Function('require', 'module', output)(name => name === 'react' ? react : { jsx, jsxs: jsx }, module)
  const calls = []
  const render = () => {
    i = 0
    return module.exports.default({
      parcela: { data: '2027-02-26', total: 1000, juros: 42 }, indice: 2,
      onAplicar: valor => calls.push(valor), onCancelar: () => calls.push('cancelou'), ...props,
    })
  }
  return { render, calls }
}

function nodes(item) {
  if (Array.isArray(item)) return item.flatMap(nodes)
  if (typeof item !== 'object' || !item?.props) return []
  return [item, ...nodes(item.props.children)]
}
const date = tree => nodes(tree).find(n => n.props.type === 'date' || n.type?.name === 'DateBR')
const money = (tree, i) => nodes(tree).filter(n => typeof n.type === 'function' && n.type.name !== 'DateBR')[i]
const button = (tree, name) => nodes(tree).find(n => n.type === 'button' && n.props.children === name)
const role = (tree, name) => nodes(tree).find(n => n.props.role === name)

test('preserva vencimento, campos automáticos vazios e não envia o formulário externo', () => {
  const { render, calls } = montar()
  const tree = render()
  assert.equal(tree.type, 'tr')
  assert.equal(date(tree).props.value, '2027-02-26')
  assert.equal(money(tree, 0).props.value, '')
  assert.equal(money(tree, 1).props.value, '')
  assert.equal(button(tree, 'Aplicar').props.type, 'button')
  button(tree, 'Aplicar').props.onClick()
  assert.deepEqual(calls[0], { data: '2027-02-26', pagamento: '', juros: '' })
  button(tree, 'Cancelar').props.onClick()
  assert.deepEqual(calls[1], 'cancelou')
})

test('zero intermediário é explícito, anuncia carrego e separa juros manuais de automático', () => {
  const { render, calls } = montar({ intermediaria: true })
  money(render(), 0).props.onChange('0,00')
  money(render(), 1).props.onChange('0,00')
  assert.match(role(render(), 'status').props.children, /não geram novos juros/)
  button(render(), 'Aplicar').props.onClick()
  assert.deepEqual(calls[0], { data: '2027-02-26', pagamento: '0,00', juros: '0,00' })
  money(render(), 0).props.onChange('1.450,38')
  money(render(), 1).props.onChange('')
  const campoData = date(render())
  if (campoData.type?.name === 'DateBR') campoData.props.onChange('2027-03-01')
  else campoData.props.onChange({ target: { value: '2027-03-01' } })
  button(render(), 'Aplicar').props.onClick()
  assert.deepEqual(calls[1], { data: '2027-03-01', pagamento: '1450,38', juros: '' })
})

test('bloqueia zero não intermediário e valor inválido com alerta associado', () => {
  const { render, calls } = montar()
  money(render(), 0).props.onChange('0')
  assert.equal(button(render(), 'Aplicar').props.disabled, true)
  assert.match(role(render(), 'alert').props.children, /intermediária/)
  money(render(), 0).props.onChange('')
  money(render(), 1).props.onChange('1.23')
  assert.equal(money(render(), 1).props['aria-invalid'], true)
  assert.match(money(render(), 1).props['aria-describedby'], /teste-erro/)
  button(render(), 'Aplicar').props.onClick()
  assert.equal(calls.length, 0)
})

test('apresenta erro de ordem ou quitação vindo da calculadora', () => {
  const { render } = montar({ erro: 'A última parcela precisa quitar o saldo e os juros.' })
  assert.match(role(render(), 'alert').props.children, /quitar o saldo/)
})

test('reabrir e editar só o vencimento mantém pagamento zero e juros manuais fixados', () => {
  const { render, calls } = montar({ intermediaria: true,
    ajusteAtual: { data: '2027-02-28', pagamento: '0,00', juros: '42,00' },
  })
  assert.equal(date(render()).props.value, '2027-02-28')
  const campoData = date(render())
  if (campoData.type?.name === 'DateBR') campoData.props.onChange('2027-03-01')
  else campoData.props.onChange({ target: { value: '2027-03-01' } })
  button(render(), 'Aplicar').props.onClick()
  assert.deepEqual(calls[0], { data: '2027-03-01', pagamento: '0,00', juros: '42,00' })
  money(render(), 0).props.onChange('')
  money(render(), 1).props.onChange('')
  button(render(), 'Aplicar').props.onClick()
  assert.deepEqual(calls[1], { data: '2027-03-01', pagamento: '', juros: '' })
})
