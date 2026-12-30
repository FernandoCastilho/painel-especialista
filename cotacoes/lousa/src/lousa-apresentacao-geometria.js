// Geometria pura do modo apresentação (item 52): ordem de leitura, linha e contraste.
// Sem DOM, para o teste rodar no Node.
const contem = (b, a) => a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
const igual = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
// Uma regra só de fileira, usada na ordem e na linha: sobreposição vertical de pelo menos metade da menor.
export const mesmaFileira = (a, b) => Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) >= Math.min(a.height, b.height) / 2;
export const ordenarAreas = (areas) => {
  // Área dentro de outra não vira tela; duplicada exata mantém a primeira (antes as duas sumiam).
  const fora = areas.filter((a, i) => !areas.some((b, j) => j !== i && contem(b, a) && (!igual(a, b) || j < i)));
  const fileiras = [];
  for (const a of [...fora].sort((p, q) => p.y - q.y || p.x - q.x)) {
    const f = fileiras.find((r) => r.some((b) => mesmaFileira(a, b)));
    if (f) f.push(a); else fileiras.push([a]);
  }
  return fileiras.flatMap((f) => f.sort((p, q) => p.x - q.x));
};
const mediana = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 1280; };
export const espessuraLinha = (areas) => Math.min(36, Math.max(6, mediana(areas.map((a) => a.width)) * 22 / 1280));
// Um trecho por área: corre por fora, encostada na borda de baixo (28 unidades), e liga à seguinte.
// Na mesma fileira, a linha desce abaixo da mais alta das duas: nunca cruza a vizinha.
export const trechosLinha = (areas) => areas.map((a, i) => {
  const prox = areas[i + 1];
  const y = (prox && mesmaFileira(a, prox) ? Math.max(a.y + a.height, prox.y + prox.height) : a.y + a.height) + 28;
  const x0 = a.x, x1 = a.x + a.width;
  let d = `M ${x0} ${y} L ${x1} ${y}`;
  if (prox) {
    const py = mesmaFileira(a, prox) ? y : prox.y + prox.height + 28;
    if (mesmaFileira(a, prox)) {
      const dist = Math.abs(prox.x - x1), alca = Math.min(600, Math.max(120, dist * 0.4));
      d += ` C ${x1 + alca} ${y}, ${prox.x - alca} ${py}, ${prox.x} ${py}`;
    } else {
      // A volta para a fileira de baixo passa sob a área mais alta da fileira, não só sob a última.
      const base = Math.max(...areas.filter((b) => mesmaFileira(a, b)).map((b) => b.y + b.height));
      const meioY = prox.y > base ? (base + prox.y) / 2 : base + 28, r = Math.min(220, Math.max(40, Math.abs(prox.y - base) / 2));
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
// Cor exata (sufixo ff): não inverte no tema escuro. Branco sobre marinho, marinho sobre claro.
export const corInicial = (fundo) => ["#ffffffff", "#0131ffff", "#000d3cff"].find((c) => contraste(c, fundo) >= 4.5) ?? "#000d3cff";
// Encaixa a área inteira (com folga para a linha embaixo) na janela da Lousa.
// Sem offsetLeft/offsetTop: o desenho já começa abaixo da barra; somar de novo cortava o topo.
export const encaixar = (a, largura, altura, margem = 56) => {
  const zoom = Math.max(0.05, Math.min((largura - margem * 2) / a.width, (altura - margem * 2 - 90) / (a.height + 70)));
  return { zoom, scrollX: largura / 2 / zoom - (a.x + a.width / 2), scrollY: (altura - 90) / 2 / zoom - (a.y + (a.height + 70) / 2) };
};
