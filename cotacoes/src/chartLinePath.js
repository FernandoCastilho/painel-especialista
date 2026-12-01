// Degraus são apenas geometria: não adicionam observações à série ou ao tooltip.
export function chartLinePath(points, x, y, key = 'v', stepped = false) {
  return points.map((point, i) => {
    const px = x(point.t).toFixed(1), py = y(point[key]).toFixed(1)
    if (!i) return `M${px},${py}`
    return stepped ? `H${px}V${py}` : `L${px},${py}`
  }).join('')
}

const blocoCinco = t => Math.floor(t / 300000)
const temLacuna = (anterior, atual) => blocoCinco(atual.t) - blocoCinco(anterior.t) > 1

// A linha sólida só une observações de blocos consecutivos.
export function caminhoCincoMinutos(points, x, y) {
  return points.map((p, i) => {
    const semAmostra = i > 0 && temLacuna(points[i - 1], p)
    return `${i === 0 || semAmostra ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.bid).toFixed(1)}`
  }).join('')
}

// A ligação fina nas lacunas é só visual. Não cria cotações, marcadores nem pontos para seleção.
export function lacunasCincoMinutos(points, x, y) {
  return points.slice(1).map((p, i) => {
    const anterior = points[i]
    if (!temLacuna(anterior, p)) return ''
    return 'M' + x(anterior.t).toFixed(1) + ',' + y(anterior.bid).toFixed(1) + 'L' + x(p.t).toFixed(1) + ',' + y(p.bid).toFixed(1)
  }).join('')
}
