/* global addEventListener, document, innerWidth, localStorage, window */
// Quadro de caracteres da Lousa: toca no caractere e ele entra no texto aberto, no ponto do cursor;
// sem texto aberto, vira um item novo no meio do quadro.
import "./caracteres.css";
{
  const GRUPOS = {
    "X e certo": "✘ X inclinado forte|✖ X forte|✗ X inclinado|✕ X fino|✓ Certo|✔ Certo forte|☑ Caixa com certo|☒ Caixa com X|☐ Caixa vazia|ⓧ x em círculo|Ⓧ X em círculo|⊗ Vezes em círculo|🅇 X em quadrado|🆇 X em quadrado cheio|𝕏 X duplo|𝐗 X negrito|𝗫 X negrito reto|𝓧 X manuscrito|𝔛 X gótico|× Vezes",
    "Setas": "→ Seta para a direita|← Seta para a esquerda|↑ Seta para cima|↓ Seta para baixo|↔ Seta dos dois lados|↕ Seta para cima e para baixo|↗ Seta subindo|↘ Seta descendo|⇒ Seta dupla para a direita|⇐ Seta dupla para a esquerda|⇔ Seta dupla dos dois lados|➔ Seta forte|➜ Seta redonda|➤ Ponta de seta|↳ Seta de continuação|↩ Seta de volta|↻ Girar para a direita|↺ Girar para a esquerda",
    "Marcadores e formas": "• Ponto|◦ Ponto vazio|▪ Quadradinho|● Círculo cheio|○ Círculo|■ Quadrado cheio|□ Quadrado|▲ Triângulo cheio|△ Triângulo|▼ Triângulo para baixo|▶ Triângulo para a direita|◀ Triângulo para a esquerda|◆ Losango cheio|◇ Losango|★ Estrela cheia|☆ Estrela|✦ Brilho|❖ Quatro losangos|♥ Coração|⚑ Bandeira|⚠ Atenção|☎ Telefone|✉ Carta|✎ Lápis",
    "Números": "① Um|② Dois|③ Três|④ Quatro|⑤ Cinco|⑥ Seis|⑦ Sete|⑧ Oito|⑨ Nove|⑩ Dez|❶ Um cheio|❷ Dois cheio|❸ Três cheio|❹ Quatro cheio|❺ Cinco cheio|❻ Seis cheio|❼ Sete cheio|❽ Oito cheio|❾ Nove cheio|❿ Dez cheio|½ Meio|¼ Um quarto|¾ Três quartos|¹ Um elevado|² Dois elevado|³ Três elevado",
    "Conta e moeda": "± Mais ou menos|÷ Dividido|≠ Diferente|≈ Aproximado|≤ Menor ou igual|≥ Maior ou igual|∞ Infinito|√ Raiz|∑ Soma|∆ Variação|π Pi|% Por cento|‰ Por mil|° Grau|€ Euro|£ Libra|¥ Iene|¢ Centavo",
    "Escrita": "– Traço médio|— Travessão|… Reticências|“ Abre aspas|” Fecha aspas|« Abre aspas angulares|» Fecha aspas angulares|§ Parágrafo de lei|¶ Marca de parágrafo|ª Ordinal feminino|º Ordinal masculino|© Direitos autorais|® Marca registrada|™ Marca|† Cruz|‡ Cruz dupla",
  };
  const GUARDA = "lousa-especialista-caracteres"; // últimos usados, só neste aparelho
  const api = () => window.lousaAPI;
  const el = (tag, props = {}, ...filhos) => { const x = Object.assign(document.createElement(tag), props); x.append(...filhos); return x; };
  const nomes = new Map(Object.values(GRUPOS).flatMap((g) => g.split("|").map((c) => [c.slice(0, c.indexOf(" ")), c.slice(c.indexOf(" ") + 1)])));
  const lerUsados = () => { try { return JSON.parse(localStorage.getItem(GUARDA)).filter((c) => nomes.has(c)).slice(0, 7); } catch { return []; } };
  let usados = lerUsados(), painel = null, postos = 0;

  const itemNovo = (c) => {
    const a = api(), s = a.getAppState(), z = s.zoom.value, fontSize = 36, lineHeight = 1.25, height = fontSize * lineHeight;
    const regua = document.createElement("canvas").getContext("2d");
    regua.font = `${fontSize}px Inter, sans-serif`;
    const width = Math.max(regua.measureText(c).width, 8), n = postos++ % 16;
    // Meio da parte do quadro que o painel não cobre; os seguintes vão ao lado, em fileiras de quatro.
    const r = painel?.getBoundingClientRect(), largo = innerWidth > 760, esquerda = largo ? 220 : 0;
    const px = largo && r ? (esquerda + r.left - s.offsetLeft) / 2 : s.width / 2, py = !largo && r ? (r.top - s.offsetTop) / 2 : s.height / 2;
    const dx = ((n % 4) - 1.5) * 48, dy = Math.floor(n / 4) * 52 - (largo ? 78 : 40)
    const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36), sorte = () => Math.floor(Math.random() * 2 ** 31);
    const e = {
      id, type: "text", x: (px + dx) / z - s.scrollX - width / 2, y: (py + dy) / z - s.scrollY - height / 2, width, height, angle: 0,
      strokeColor: window.lousaCores.textoNovo(s.currentItemStrokeColor), backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: s.currentItemOpacity,
      groupIds: [], frameId: null, index: null, roundness: null, seed: sorte(), version: 1, versionNonce: sorte(), isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: false,
      text: c, originalText: c, fontSize, fontFamily: s.currentItemFontFamily, textAlign: "left", verticalAlign: "top", containerId: null, autoResize: true, lineHeight,
    };
    a.setActiveTool({ type: "selection" });
    a.updateScene({ elements: [...a.getSceneElementsIncludingDeleted(), e], appState: { selectedElementIds: { [id]: true }, selectedGroupIds: {}, editingGroupId: null }, captureUpdate: "IMMEDIATELY" });
  };
  const inserir = (c) => {
    if (!api() || api().getAppState().viewModeEnabled) return;
    const texto = document.querySelector("textarea.lousa-wysiwyg");
    if (texto) { texto.focus({ preventScroll: true }); document.execCommand("insertText", false, c); } // mantém o desfazer
    else itemNovo(c);
    usados = [c, ...usados.filter((u) => u !== c)].slice(0, 7);
    try { localStorage.setItem(GUARDA, JSON.stringify(usados)); } catch { /* navegador sem armazenamento */ }
  };

  const fechar = () => { painel?.remove(); painel = null; };
  const grade = (lista) => el("div", { className: "grade" }, ...lista.map((c) => {
    const b = el("button", { type: "button", textContent: c, title: nomes.get(c), onclick: () => inserir(c) });
    b.setAttribute("aria-label", nomes.get(c));
    return b;
  }));
  const abrir = (botao) => {
    if (painel) return fechar();
    postos = 0;
    const x = el("button", { type: "button", textContent: "✕", title: "Fechar", onclick: fechar });
    x.setAttribute("aria-label", "Fechar caracteres");
    const grupos = el("div", { className: "grupos" });
    if (usados.length) grupos.append(el("p", { textContent: "Usados por último" }), grade(usados));
    for (const [nome, g] of Object.entries(GRUPOS)) grupos.append(el("p", { textContent: nome }), grade(g.split("|").map((c) => c.slice(0, c.indexOf(" ")))));
    painel = el("div", { id: "caracteres" }, el("header", {}, "Caracteres", x), grupos);
    painel.setAttribute("role", "dialog"); painel.setAttribute("aria-label", "Caracteres");
    painel.onmousedown = (ev) => ev.preventDefault(); // o texto aberto não perde o cursor
    painel.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") { fechar(); botao?.isConnected && botao.focus(); }
    };
    if (botao && innerWidth > 760) painel.style.top = `${botao.getBoundingClientRect().bottom + 12}px`;
    document.body.append(painel);
    if (!document.querySelector("textarea.lousa-wysiwyg")) painel.querySelector(".grade button").focus({ preventScroll: true });
  };
  // Abrir pelo botão da barra também não pode tirar o cursor do texto.
  addEventListener("mousedown", (ev) => { if (ev.target.closest?.("[data-testid=toolbar-caracteres]")) ev.preventDefault(); }, true);
  window.caracteresNaLousa = { menu: abrir };
}
