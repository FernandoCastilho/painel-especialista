import test from 'node:test'
import assert from 'node:assert/strict'
import { marcasValor } from '../src/chartMarcas.js'

const xs = (n, w = 600) => Array.from({ length: n }, (_, i) => (i / (n - 1)) * w)

test('rótulos marcam último, primeiro, pico e vale', () => {
  const vals = [10, 12, 15, 13, 9, 11, 14]
  const m = marcasValor(vals, xs(vals.length))
  const idx = m.map((k) => k.i)
  for (const i of [0, 2, 4, 6]) assert.ok(idx.includes(i), `faltou o ponto ${i}`)
  assert.equal(m.find((k) => k.i === 4).vale, true)
  assert.equal(m.find((k) => k.i === 2).vale, false)
})

test('linha sem virada ganha pontos do meio, até quatro rótulos', () => {
  const vals = Array.from({ length: 50 }, (_, i) => 15 - i * 0.03)
  const m = marcasValor(vals, xs(50))
  assert.equal(m.length, 4)
  assert.deepEqual([m[0].i, m.at(-1).i], [0, 49])
})

test('rótulos não encavalam nem repetem valor', () => {
  const vals = Array.from({ length: 200 }, (_, i) => Math.sin(i / 3))
  const x = xs(200, 300)
  const m = marcasValor(vals, x)
  assert.ok(m.length <= 6)
  for (let k = 1; k < m.length; k++) assert.ok(x[m[k].i] - x[m[k - 1].i] >= 64)
  assert.equal(new Set(m.map((k) => vals[k.i])).size, m.length)
  assert.deepEqual(marcasValor([], []), [])
  assert.deepEqual(marcasValor([5, 5, 5], xs(3)).map((k) => k.i), [2])
})

test('formato do rótulo copia casas e % do valor mostrado', async () => {
  const { formatoComo } = await import('../src/chartMarcas.js')
  assert.equal(formatoComo('5,9657')(5.94181), '5,9418')
  assert.equal(formatoComo('4,63%')(3.8123), '3,81%')
  assert.equal(formatoComo('166.376')(165529.4), '165.529')
})

test('minigráfico rotula pico e vale; colados ou linha reta, menos rótulos', async () => {
  const { picoEVale } = await import('../src/chartMarcas.js')
  assert.deepEqual(picoEVale([1, 3, 2, 0, 2], [0, 25, 50, 75, 100], 100), [{ i: 1, vale: false }, { i: 3, vale: true }])
  assert.deepEqual(picoEVale([1, 3, 0, 2], [0, 10, 20, 100], 100), [{ i: 1, vale: false }])
  assert.deepEqual(picoEVale([2, 2, 2], [0, 50, 100], 100), [])
})

// Caixa do texto e distância até a linha, medidas aqui à parte da função testada.
const dentro = (lugar, texto, xs, ys) => {
  const w = texto.length * 6.7, l = lugar.ancora === 'start' ? lugar.x : lugar.ancora === 'end' ? lugar.x - w : lugar.x - w / 2
  for (let k = 1; k < xs.length; k++) for (let p = 0; p <= 200; p++) {
    const x = xs[k - 1] + (xs[k] - xs[k - 1]) * p / 200, y = ys[k - 1] + (ys[k] - ys[k - 1]) * p / 200
    if (x > l && x < l + w && y > lugar.y - 9 && y < lugar.y + 2) return true
  }
  return false
}

test('CDI em degraus: a linha não passa por cima de nenhum rótulo', async () => {
  const { lugarDosRotulos } = await import('../src/chartMarcas.js')
  // Um ano de CDI, dia a dia, com cinco cortes; o desenho desce quase na vertical.
  const vals = Array.from({ length: 250 }, (_, i) => 14.9 - 0.25 * [57, 86, 119, 152, 181].filter((d) => i >= d).length)
  // Larguras de celular a monitor; a menor deixa o último degrau mais curto que o próprio rótulo.
  for (const w of [220, 240, 280, 420, 536, 1100]) {
    const x = xs(250, w).map((v) => v + 58), y = vals.map((v) => 12 + (15.5 - v) / 2 * 200)
    const marcas = marcasValor(vals, x), textos = marcas.map(({ i }) => `${vals[i].toFixed(2).replace('.', ',')}% a.a.`)
    const lugares = lugarDosRotulos(marcas, x, y, textos, { topo: 12, base: 212, esq: 58, dir: 58 + w })
    assert.deepEqual(lugares.map((l) => l.i), marcas.map((m) => m.i), 'nenhum rótulo some')
    lugares.forEach((l, k) => {
      assert.equal(l.x, x[l.i], 'o rótulo continua preso ao ponto')
      assert.equal(dentro(l, textos[k], x, y), false, `linha sobre ${textos[k]} com ${w} px`)
    })
  }
})

test('rótulo livre não sai do lugar, nem quando o gráfico pede lugares fixos', async () => {
  const { ancoraRotulo, lugarDosRotulos, yRotulo } = await import('../src/chartMarcas.js')
  const lugarAntigo = (m, x, y) => m.map(({ i, vale }) => ({ i, x: x[i], y: yRotulo(y[i], vale, 12, 262), ancora: ancoraRotulo(i, x.length) }))
  const folga = { topo: 12, base: 262, esq: 0, dir: 600 }
  const x = xs(5), y = [200, 60, 200, 60, 200], marcas = [{ i: 1, vale: false }, { i: 3, vale: false }]
  assert.deepEqual(lugarDosRotulos(marcas, x, y, ['1,00%', '1,00%'], folga), lugarAntigo(marcas, x, y))
  const degrau = [50, 50, 100, 100, 100], xd = [0, 100, 101, 110, 600], md = [{ i: 3, vale: false }]
  assert.notDeepEqual(lugarDosRotulos(md, xd, degrau, ['14,65% a.a.'], folga), lugarAntigo(md, xd, degrau))
  assert.deepEqual(lugarDosRotulos(md, xd, degrau, ['14,65% a.a.'], { ...folga, fixos: true }), lugarAntigo(md, xd, degrau))
})

test('série desenhada em degrau: a conferência segue o degrau, na alta e na queda', async () => {
  const { lugarDosRotulos } = await import('../src/chartMarcas.js')
  for (const niveis of [[15, 14.5, 14.25, 13.75], [10.5, 11.25, 12.25, 13.25]]) {
    const datas = [0, 0.24, 0.52, 0.78, 1], vals = [...niveis, niveis.at(-1)]
    const lo = Math.min(...vals) - 0.5, hi = Math.max(...vals) + 0.5
    for (const w of [240, 536, 1100]) {
      const x = datas.map((d) => 58 + d * w), y = vals.map((v) => 12 + (hi - v) / (hi - lo) * 200)
      const marcas = marcasValor(vals, x), textos = marcas.map(({ i }) => `${vals[i].toFixed(2).replace('.', ',')}% a.a.`)
      const lx = x.flatMap((v, k) => k ? [v, v] : [v]), ly = y.flatMap((v, k) => k ? [y[k - 1], v] : [v])
      lugarDosRotulos(marcas, x, y, textos, { topo: 12, base: 212, esq: 58, dir: 58 + w, degrau: true })
        .forEach((l, k) => assert.equal(dentro(l, textos[k], lx, ly), false, `linha sobre ${textos[k]} com ${w} px`))
    }
  }
})

test('linha muito agitada: o rótulo se afasta até um vão livre e leva o traço que o liga ao ponto', async () => {
  const { lugarDosRotulos } = await import('../src/chartMarcas.js')
  // Começo e fim no meio de um vaivém forte, como na NTN-B e na SOFR: junto do ponto não há lugar.
  const vals = Array.from({ length: 120 }, (_, i) => 7.4 + (i % 2 ? 0.35 : -0.35) * (i > 40 && i < 80 ? 0.2 : 1))
  vals[0] = vals[119] = 7.4
  for (const w of [205, 240, 420]) {
    const x = xs(120, w).map((v) => v + 58), y = vals.map((v) => 12 + (8.5 - v) / 2.5 * 200)
    const marcas = [{ i: 0, vale: false }, { i: 119, vale: false }], textos = ['7,40%', '7,40%']
    lugarDosRotulos(marcas, x, y, textos, { topo: 12, base: 212, esq: 58, dir: 58 + w }).forEach((l, k) => {
      assert.equal(l.x, x[l.i], 'o rótulo continua na data do ponto')
      assert.equal(dentro(l, textos[k], x, y), false, `linha sobre ${textos[k]} com ${w} px`)
      assert.ok(Number.isFinite(l.guia), 'rótulo afastado tem o traço')
      assert.ok(l.y >= 12 && l.y <= 216, 'fica dentro do gráfico')
      const largura = textos[k].length * 7.2, esquerda = l.ancora === 'start' ? l.x : l.ancora === 'end' ? l.x - largura : l.x - largura / 2
      assert.ok(esquerda >= 58 - 1e-6 && esquerda + largura <= 58 + w + 1e-6, 'não passa das laterais')
    })
  }
})
