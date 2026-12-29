// Geometria pura do modo apresentação (item 52): ordem de leitura, linha e contraste.
// Sem DOM, para o teste rodar no Node.
export const ordenarAreas = (areas) => {
  const fora = areas.filter((a) => !areas.some((b) => b !== a && a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height));
  const fileiras = [];
  for (const a of [...fora].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const f = fileiras.find((r) => r.some((b) => Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) >= Math.min(a.height, b.height) / 2));
    if (f) f.push(a); else fileiras.push([a]);
  }
  return fileiras.flatMap((f) => f.sort((p, q) => p.x - q.x));
};
const mediana = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 1280; };
export const espessuraLinha = (areas) => Math.min(36, Math.max(6, mediana(areas.map((a) => a.width)) * 22 / 1280));
// Um trecho por área: corre por fora, encostada na borda de baixo (28 unidades), e liga à seguinte.
export const trechosLinha = (areas) => areas.map((a, i) => {
  const y = a.y + a.height + 28, x0 = a.x, x1 = a.x + a.width, prox = areas[i + 1];
  let d = `M ${x0} ${y} L ${x1} ${y}`;
  if (prox) {
    const py = prox.y + prox.height + 28, mesmaFileira = Math.abs(prox.y - a.y) < Math.min(a.height, prox.height) / 2;
    if (mesmaFileira) {
      const dist = Math.abs(prox.x - x1), alca = Math.min(600, Math.max(120, dist * 0.4));
      d += ` C ${x1 + alca} ${y}, ${prox.x - alca} ${py}, ${prox.x} ${py}`;
    } else {
      const meioY = (a.y + a.height + prox.y) / 2, r = Math.min(220, Math.max(40, (prox.y - a.y - a.height) / 2));
      d += ` C ${x1 + r} ${y}, ${x1 + r} ${meioY}, ${x1} ${meioY} L ${prox.x} ${meioY} C ${prox.x - r} ${meioY}, ${prox.x - r} ${py}, ${prox.x} ${py}`;
    }
  }
  return d;
});
const lum = (hex) => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex ?? ""); if (!m) return null;
  const c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)]; return x === null || y === null ? 1 : (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const corInicial = (fundo) => ["#ffffff", "#0131ff", "#000d3c"].find((c) => contraste(c, fundo) >= 4.5) ?? "#000d3c";
// Encaixa a área inteira (com folga para a linha embaixo) na janela.
export const encaixar = (a, largura, altura, offsetLeft = 0, offsetTop = 0, margem = 56) => {
  const zoom = Math.min((largura - margem * 2) / a.width, (altura - margem * 2 - 90) / (a.height + 70));
  return { zoom, scrollX: (largura / 2 - offsetLeft) / zoom - (a.x + a.width / 2), scrollY: ((altura - 90) / 2 - offsetTop) / zoom - (a.y + (a.height + 70) / 2) };
};
