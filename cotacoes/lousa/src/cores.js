/* global document, window */
// Cores da Lousa: roda, fileira do Itaú e neutros no painel de preenchimento, e a cor automática do texto.
//
// Cor exata: "#rrggbbff" (ou "#rgbf"). O "ff" no fim é opacidade total, então a cor é a mesma, mas avisa o editor
// para não inverter no tema escuro. Sem o "ff" vale a regra antiga, e por isso o que já estava desenhado não muda.
// Texto automático: "#000001". Aparece preto no claro e branco no escuro.
{
  const AUTO = "#000001", PADRAO = "#1e1e1e", BRANCO = "#ffffffff", PRETO = "#1e1e1eff";
  const EXATA = /^#([0-9a-f]{6}ff|[0-9a-f]{3}f)$/i;
  const exata = (c) => typeof c === "string" && EXATA.test(c);
  // Em ordem, a partir do alto, no sentido do relógio.
  const RODA = [
    ["Amarelo", "#fefe54"], ["Limão", "#b1ee4a"], ["Verde", "#5cca3b"], ["Turquesa", "#449698"], ["Azul", "#1f3fa4"], ["Anil", "#3217a8"],
    ["Roxo", "#6616a0"], ["Magenta", "#bb2a6f"], ["Vermelho", "#eb3323"], ["Laranja", "#ee7c30"], ["Âmbar", "#f3ab3e"], ["Dourado", "#f7d348"],
  ];
  const CLAREIA = [0, 0.2, 0.4, 0.6, 0.8]; // da borda para o centro
  // Laranja e azul: medidos no site do banco. Azul-escuro: código do próprio site. Amarelo e verdes: medidos na paleta divulgada pelo banco em dezembro de 2023, que não tem rosa.
  const ITAU = [["Laranja", "#ff6200ff"], ["Amarelo", "#fed101ff"], ["Verde-claro", "#add331ff"], ["Verde", "#009318ff"], ["Azul", "#0131ffff"], ["Azul-escuro", "#000d3cff"]];
  const NOTAS = [["Amarelo", "#ffec99"], ["Rosa", "#fcc2d7"], ["Verde", "#b2f2bb"], ["Azul", "#a5d8ff"], ["Laranja", "#ffd8a8"], ["Roxo", "#d0bfff"]];
  const NEUTROS = [["Sem preenchimento", "transparent"], ["Branco", BRANCO], ["Cinza-claro", "#d4d4d4ff"], ["Cinza", "#8c8c8cff"], ["Cinza-escuro", "#4a4a4aff"], ["Preto", PRETO]];

  const tom = (hex, t) => "#" + [1, 3, 5].map((i) => { const n = parseInt(hex.slice(i, i + 2), 16); return Math.round(n + (255 - n) * t).toString(16).padStart(2, "0"); }).join("") + "ff";
  const ponto = (r, g) => { const a = (g * Math.PI) / 180; return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`; };
  const MIOLO = 17, FORA = 98, PASSO = (FORA - MIOLO) / 5;
  const FATIAS = RODA.flatMap(([nome, hex], i) => CLAREIA.map((t, k) => {
    const r1 = FORA - k * PASSO, r0 = r1 - PASSO, a = i * 30 - 15, b = a + 30;
    return { nome: `${nome}, tom ${k + 1} de 5`, cor: tom(hex, t), d: `M${ponto(r1, a)}A${r1} ${r1} 0 0 1 ${ponto(r1, b)}L${ponto(r0, b)}A${r0} ${r0} 0 0 0 ${ponto(r0, a)}Z` };
  }));

  // Desenha com o próprio jsx do editor. Não guarda estado: tudo vem do painel.
  const painel = (f, { cor, aoEscolher, arrasta, fora }) => {
    const pega = (c) => ({ onClick: () => aoEscolher(c), onPointerDown: arrasta ? (e) => arrasta.startSourceDrag(e, c) : undefined });
    const fatia = ({ nome, cor: c, d }) => f.jsx("path", { d, fill: c, role: "button", "aria-label": nome, "aria-pressed": cor === c, "data-cor": c, ...pega(c), children: f.jsx("title", { children: nome }) }, d);
    const marcada = FATIAS.find((x) => x.cor === cor);
    const fileira = (titulo, lista) => f.jsxs("div", { children: [
      f.jsx("div", { className: "color-picker__heading", children: titulo }),
      f.jsx("div", { className: "cores-fileira", children: lista.filter(([, c]) => !fora?.includes(c)).map(([nome, c]) => f.jsx("button", {
        type: "button", tabIndex: -1, title: nome, "aria-label": nome, "aria-pressed": cor === c, "data-cor": c,
        className: `color-picker__button color-picker__button--large has-outline${cor === c ? " active" : ""}${c === "transparent" ? " is-transparent" : ""}`,
        style: { "--swatch-color": c }, ...pega(c), children: f.jsx("div", { className: "color-picker__button-outline" }),
      }, c)) }),
    ] });
    // Post-it no celular: só as seis cores dele. A lista "fora" só vem preenchida quando o alvo é post-it.
    if (fora && document.querySelector(".lousa--mobile")) return f.jsx("div", { className: "cores-painel cores-notas", children: fileira("Post-it", NOTAS) });
    return f.jsxs("div", { className: "cores-painel", children: [
      f.jsxs("svg", { className: "cores-roda", viewBox: "-100 -100 200 200", role: "group", "aria-label": "Roda de cores", children: [
        ...FATIAS.map(fatia),
        f.jsx("circle", { r: MIOLO, fill: "#ffffff", role: "button", "aria-label": "Branco", "aria-pressed": cor === BRANCO, "data-cor": BRANCO, ...pega(BRANCO), children: f.jsx("title", { children: "Branco" }) }, "branco"),
        marcada && f.jsx("path", { className: "cores-marca", d: marcada.d }, "marca"),
        cor === BRANCO && f.jsx("circle", { className: "cores-marca", r: MIOLO - 1 }, "marca-branco"),
      ] }),
      fileira("Itaú", ITAU), fileira("Neutros", NEUTROS),
    ] });
  };

  // Texto dentro de forma pintada: preto ou branco, o que der mais contraste.
  const luz = (c) => { const h = c.length === 5 ? [...c.slice(1, 4)].map((x) => x + x).join("") : c.slice(1, 7); const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contraste = (fundo) => { const l = luz(fundo); return 1.05 / (l + 0.05) >= (l + 0.05) / (luz(PRETO) + 0.05) ? BRANCO : PRETO; };
  const automatica = (c) => [AUTO, PADRAO, BRANCO, PRETO].includes(c);

  window.lousaCores = {
    exata, AUTO, painel,
    paleta: Object.fromEntries(NEUTROS),
    aVista: ["transparent", BRANCO, "#0131ffff", "#ff6200ff"],
    // Código digitado ou cor pega na tela: vale como aparece.
    digitada: (c) => (/^#([0-9a-f]{6}|[0-9a-f]{3})$/i.test(c) ? c + (c.length === 7 ? "ff" : "f") : c),
    mostra: (c) => (exata(c) ? c.slice(0, c.length === 9 ? 7 : 4) : c),
    // Cor com que um texto novo nasce.
    textoNovo(atual, caixa, x, y) {
      if (atual !== PADRAO) return atual;
      // Solto por cima de uma forma pintada também precisa contrastar com ela.
      const fundo = caixa || window.lousaAPI?.getSceneElements().findLast((e) => e.backgroundColor !== "transparent" && !e.containerId && !["freedraw", "line", "arrow", "text"].includes(e.type) && x >= e.x && x <= e.x + e.width && y >= e.y && y <= e.y + e.height);
      return fundo && exata(fundo.backgroundColor) ? contraste(fundo.backgroundColor) : AUTO;
    },
    // Depois de pintar: acerta o texto de dentro, só se a cor dele for a automática.
    acertaTexto(antes, depois, muda) {
      const velho = new Map(antes.map((e) => [e.id, e])), nova = new Map();
      for (const e of depois) {
        const v = velho.get(e.id);
        if (!v || v === e || v.backgroundColor === e.backgroundColor) continue;
        const nota = e.type === "stickynote", pintada = exata(e.backgroundColor);
        if (!pintada && !exata(v.backgroundColor)) continue;
        const c = pintada ? contraste(e.backgroundColor) : nota ? PADRAO : AUTO;
        for (const b of e.boundElements ?? []) if (b.type === "text") nova.set(b.id, c);
        if (nota) nova.set(e.id, c);
      }
      return nova.size ? depois.map((e) => (nova.has(e.id) && automatica(e.strokeColor) && e.strokeColor !== nova.get(e.id) ? muda(e, { strokeColor: nova.get(e.id) }) : e)) : depois;
    },
    // O próximo post-it nasce com letra legível na cor escolhida.
    letraDaNota: (chaves, fundo, atual) => (chaves.includes("currentItemStickynoteBackgroundColor") && automatica(atual) ? { currentItemStickynoteStrokeColor: exata(fundo) ? contraste(fundo) : PADRAO } : {}),
  };
}
