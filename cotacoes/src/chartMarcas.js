// Pontos que ganham rótulo de valor dentro do gráfico: último, primeiro, máximo, mínimo e os picos e vales mais marcados.
// Se a linha não tiver virada (sobe ou desce sempre), entram pontos do meio, para o leitor ver alguns níveis ao longo dela.
// Rótulos sem encavalar (distância mínima em px) e sem repetir o mesmo valor. Devolve [{ i, vale }], em ordem.
export function marcasValor(vals, xs, { gap = 64, max = 6, min = 4 } = {}) {
  const n = vals.length
  if (!n) return []
  const hi = vals.indexOf(Math.max(...vals))
  const lo = vals.indexOf(Math.min(...vals))
  const viradas = viradasMarcadas(vals)
  const vales = new Set([lo, ...viradas.filter((v) => v.vale).map((v) => v.i)])
  const kept = []
  const cabe = (i) => kept.length < max && !kept.some((k) => Math.abs(xs[k] - xs[i]) < gap || vals[k] === vals[i])
  for (const i of [n - 1, 0, hi, lo, ...viradas.map((v) => v.i)]) if (cabe(i)) kept.push(i)
  // linha sem virada: preencher o maior vão entre rótulos com o ponto do meio, até `min` rótulos
  while (kept.length < min) {
    const ord = [...kept].sort((a, b) => a - b)
    let melhor = null
    for (let k = 1; k < ord.length; k++) {
      const meio = Math.round((ord[k - 1] + ord[k]) / 2)
      if (meio === ord[k - 1] || meio === ord[k] || !cabe(meio)) continue
      const vao = xs[ord[k]] - xs[ord[k - 1]]
      if (!melhor || vao > melhor.vao) melhor = { meio, vao }
    }
    if (!melhor) break
    kept.push(melhor.meio)
  }
  return kept.sort((a, b) => a - b).map((i) => ({ i, vale: vales.has(i) }))
}

// Picos e vales que revertem pelo menos 10% da amplitude da série (ignora o vaivém miúdo), do maior ao menor movimento.
function viradasMarcadas(vals) {
  const amp = Math.max(...vals) - Math.min(...vals)
  if (!(amp > 0)) return []
  const lim = amp * 0.1
  const out = []
  let ext = 0, dir = 0
  for (let i = 1; i < vals.length; i++) {
    const v = vals[i]
    if (dir >= 0 && v > vals[ext]) { if (dir === 0 && v - vals[0] < lim) continue; ext = i; dir = 1; continue }
    if (dir <= 0 && v < vals[ext]) { if (dir === 0 && vals[0] - v < lim) continue; ext = i; dir = -1; continue }
    if (dir === 0) continue
    if (Math.abs(v - vals[ext]) >= lim) {
      out.push({ i: ext, vale: dir < 0, mov: Math.abs(v - vals[ext]) })
      ext = i
      dir = -dir
    }
  }
  return out.filter((v) => v.i > 0 && v.i < vals.length - 1).sort((a, b) => b.mov - a.mov)
}

// Altura do rótulo: vale fica abaixo do ponto; perto da borda, do outro lado, para não sair do gráfico.
export function yRotulo(y, vale, topo, base) {
  const abaixo = vale ? y + 18 <= base : y - 9 < topo + 10
  return abaixo ? y + 16 : y - 9
}

// Alinhamento: primeiro rótulo encostado à esquerda, último à direita, os demais centralizados no ponto.
export function ancoraRotulo(i, n) {
  if (i === 0) return 'start'
  if (i === n - 1) return 'end'
  return 'middle'
}

// A linha passa por dentro da caixa do rótulo?
function linhaCruza(xs, ys, { l, r, t, b }) {
  for (let k = 1; k < xs.length; k++) {
    const x1 = xs[k - 1], x2 = xs[k], de = Math.max(l, x1), ate = Math.min(r, x2)
    if (de > ate) continue
    const em = (x) => x2 === x1 ? ys[k] : ys[k - 1] + ((x - x1) / (x2 - x1)) * (ys[k] - ys[k - 1])
    const y1 = x2 === x1 ? ys[k - 1] : em(de), y2 = em(ate)
    if (Math.max(y1, y2) >= t && Math.min(y1, y2) <= b) return true
  }
  return false
}

// Onde escrever cada rótulo. Fica no lugar de sempre; só sai dele quando a linha do gráfico passaria por cima do texto:
// aí começa ou termina no ponto, ou troca de lado, no primeiro lugar livre da linha e dos outros rótulos.
// Embaixo pode passar 4 px do pé do gráfico, ainda longe das datas.
// Linha muito agitada (NTN-B, SOFR): sem lugar junto do ponto, o rótulo se afasta até o primeiro vão livre e leva `guia`,
// a altura em que começa o traço fino que liga o texto ao ponto.
export function lugarDosRotulos(marcas, xs, ys, textos, { topo, base, esq, dir, corpo = 12, fixos = false, degrau = false }) {
  const n = xs.length
  // Série desenhada em degrau: a linha anda na horizontal até a data seguinte e só então muda de nível.
  const lx = degrau ? xs.flatMap((x, k) => k ? [x, x] : [x]) : xs, ly = degrau ? ys.flatMap((y, k) => k ? [ys[k - 1], y] : [y]) : ys
  const caixa = ({ x, y, ancora }, texto) => {
    const w = texto.length * corpo * 0.6, l = ancora === 'start' ? x : ancora === 'end' ? x - w : x - w / 2
    return { l, r: l + w, t: y - corpo * 0.8, b: y + corpo * 0.2 }
  }
  const lugares = marcas.map(({ i, vale }) => ({ i, x: xs[i], y: yRotulo(ys[i], vale, topo, base), ancora: ancoraRotulo(i, n) }))
  if (!fixos) lugares.forEach((lugar, k) => {
    if (!linhaCruza(lx, ly, caixa(lugar, textos[k]))) return
    const outras = lugares.filter((o) => o !== lugar).map((o) => caixa(o, textos[lugares.indexOf(o)]))
    const acima = ys[lugar.i] - 9, abaixo = ys[lugar.i] + 16
    const alturas = lugar.y === acima ? [acima, abaixo] : [abaixo, acima]
    const longe = Array.from({ length: Math.ceil((base - topo) / 4) }, (_, p) => [acima - 4 * (p + 1), abaixo + 4 * (p + 1)]).flat()
    const candidatos = (lista, guia) => lista.flatMap((y) => ['start', 'end', 'middle'].map((ancora) => ({ x: lugar.x, y, ancora, ...(guia && { guia: y < ys[lugar.i] ? y + 4 : y - corpo }) })))
    const livre = [...candidatos(alturas), ...candidatos(longe, true)].find((c) => {
      const q = caixa(c, textos[k])
      return q.l >= esq && q.r <= dir && q.t >= topo - 2 && q.b <= base + 4 && !linhaCruza(lx, ly, q)
        && !outras.some((o) => q.l < o.r + 4 && o.l < q.r + 4 && q.t < o.b && o.t < q.b)
    })
    if (livre) Object.assign(lugar, livre)
  })
  return lugares
}

// Formato de um rótulo copiado do valor já mostrado no quadro: mesmas casas decimais e "%" quando houver ("5,9657", "4,63%", "166.376").
export function formatoComo(texto) {
  const s = String(texto ?? '')
  const casas = s.match(/\d,(\d+)/)?.[1].length ?? 0
  const pct = s.includes('%') ? '%' : ''
  return (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}${pct}`
}

// Pico e vale de um minigráfico (índices da máxima e da mínima). Sem rótulo se a linha for reta ou os dois ficarem colados (menos de 25% da largura).
export function picoEVale(vals, xs, largura) {
  const hi = vals.indexOf(Math.max(...vals))
  const lo = vals.indexOf(Math.min(...vals))
  if (!vals.length || vals[hi] === vals[lo]) return []
  const marcas = [{ i: hi, vale: false }]
  if (Math.abs(xs[hi] - xs[lo]) >= largura * 0.25) marcas.push({ i: lo, vale: true })
  return marcas
}
