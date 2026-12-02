const ink = '#f8faff'
const muted = '#c9d8ff'
const changeColors = { up: '#83f3b3', down: '#ffadb6', flat: muted }

export function renderPanoramaCard(items, slot) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Imagem indisponível')
  const bg = ctx.createLinearGradient(0, 0, 1080, 1350)
  bg.addColorStop(0, '#07216b')
  bg.addColorStop(1, '#000d3c')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 1080, 1350)

  function text(label, x, y, size, color = ink, weight = 600, maxWidth = 940) {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px system-ui, sans-serif'
    const fit = Math.min(size, Math.floor(size * maxWidth / ctx.measureText(label).width))
    if (fit < size) ctx.font = weight + ' ' + fit + 'px system-ui, sans-serif'
    ctx.fillText(label, x, y)
  }
  ctx.fillStyle = '#ff6200'
  ctx.fillRect(64, 62, 64, 8)
  text('PANORAMA DE MERCADO', 64, 119, 29, muted, 700)
  text('Panorama do dia', 64, 205, 75, ink, 800)
  const date = slot.day.split('-').reverse().join('/')
  const edition = slot.hour == null ? 'Últimos dados disponíveis' : 'Edição das ' + slot.hour + 'h · Brasília'
  text(date + ' · ' + edition, 66, 260, 32, muted)

  items.forEach((item, i) => {
    const hero = i === 0
    const x = hero || i % 2 === 1 ? 64 : 552
    const y = hero ? 304 : 602 + Math.floor((i - 1) / 2) * 264
    const w = hero ? 952 : 464
    ctx.beginPath()
    ctx.roundRect(x, y, w, hero ? 274 : 240, 30)
    ctx.fillStyle = hero ? '#123891' : '#10265e'
    ctx.fill()
    ctx.strokeStyle = '#4969bd'
    ctx.lineWidth = 2
    ctx.stroke()
    text(item.label, x + 28, y + 48, 35, muted, 700, w - 56)
    text(item.value, x + 28, y + (hero ? 144 : 116), hero ? 83 : 56, ink, 780, w - 56)
    const arrow = item.tone === 'up' ? '▲ ' : item.tone === 'down' ? '▼ ' : ''
    text(arrow + item.change, x + 28, y + (hero ? 200 : 169), 36, changeColors[item.tone], 700, w - 56)
    text(item.reference, x + 28, y + (hero ? 242 : 213), 25, muted, 500, w - 56)
  })
  text('Câmbio: variação na data da cotação.', 64, 1168, 29, muted)
  text('DI e CDS: variação contra a referência anterior.', 64, 1210, 29, muted)
  text('PME · Valores indicativos', 64, 1291, 28, ink, 650)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob?.size ? resolve(blob) : reject(new Error('PNG vazio')), 'image/png')
  })
}
