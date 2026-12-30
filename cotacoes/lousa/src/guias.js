/* global addEventListener, clearTimeout, document, setTimeout, window */
// Guias de alinhamento da Lousa: linha pontilhada quando o item em movimento se alinha a outro
// (bordas com bordas, centro com centro). Só mostra: não puxa nem prende o item.
// Com "Encaixar em objetos" ligado, quem desenha as guias é o próprio editor.
{
  const PERTO = 3; // distância máxima, em pixels da tela, para considerar alinhado
  const SVG = "http://www.w3.org/2000/svg";
  const tela = document.createElementNS(SVG, "svg");
  tela.id = "guias";
  tela.setAttribute("aria-hidden", "true");
  tela.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2";
  document.body.append(tela);

  const solto = (e) => e.type === "arrow" || e.type === "line" || e.type === "freedraw";
  // Caixa em volta do elemento, já contando o giro: [esquerda, topo, direita, base]
  const caixa = (e) => {
    const xs = e.points?.map((p) => p[0]) ?? [0, e.width], ys = e.points?.map((p) => p[1]) ?? [0, e.height];
    const a = [e.x + Math.min(...xs), e.y + Math.min(...ys), e.x + Math.max(...xs), e.y + Math.max(...ys)];
    if (!e.angle) return a;
    const cx = (a[0] + a[2]) / 2, cy = (a[1] + a[3]) / 2, l = (a[2] - a[0]) / 2, h = (a[3] - a[1]) / 2;
    const s = Math.abs(Math.sin(e.angle)), c = Math.abs(Math.cos(e.angle));
    const L = e.type === "ellipse" ? Math.hypot(l * c, h * s) : l * c + h * s, H = e.type === "ellipse" ? Math.hypot(l * s, h * c) : l * s + h * c;
    return [cx - L, cy - H, cx + L, cy + H];
  };
  const juntar = (a, b) => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b);

  let api, vistos = new Set(), escolha = "", antes = "", apertado = false, prazo;
  const limpar = () => { clearTimeout(prazo); tela.replaceChildren(); };

  // eixo 0: linhas em pé (x igual); eixo 1: linhas deitadas (y igual)
  const alinhar = (minha, outras, eixo, folga) => {
    const linhas = new Map(), pontos = (b) => [b[eixo], (b[eixo] + b[eixo + 2]) / 2, b[eixo + 2]];
    for (const b of outras) pontos(b).forEach((v, i) => pontos(minha).forEach((m, j) => {
      if ((i === 1) !== (j === 1) || Math.abs(v - m) > folga) return;
      const chave = Math.round(v * 2) / 2, o = 1 - eixo, l = linhas.get(chave);
      const de = Math.min(b[o], minha[o], l?.de ?? Infinity), ate = Math.max(b[o + 2], minha[o + 2], l?.ate ?? -Infinity);
      linhas.set(chave, { v, de, ate });
    }));
    return linhas.values();
  };

  const mudou = (elementos, estado) => {
    if (estado.editingTextElement) return limpar();
    const ids = { ...estado.selectedElementIds };
    if (estado.newElement) ids[estado.newElement.id] = true;
    const meus = elementos.filter((e) => ids[e.id]), chave = meus.map((e) => e.id).join();
    const entrou = meus.some((e) => !vistos.has(e.id));
    if (entrou || vistos.size !== elementos.length) vistos = new Set(elementos.map((e) => e.id));
    const minha = meus.reduce((b, e) => juntar(b, caixa(e)), null);
    const { zoom: { value: zoom }, scrollX, scrollY, offsetLeft, offsetTop, width, height } = estado;
    const agora = `${minha}`, moveu = entrou || (chave === escolha && agora !== antes);
    escolha = chave; antes = agora;
    if (!minha || meus.every(solto) || estado.objectsSnapModeEnabled || estado.snapLines?.length) return limpar();
    if (!moveu) return;

    // Só o que aparece na tela serve de referência; um grupo conta como um item só.
    const grupos = new Map(), vista = [-scrollX, -scrollY, width / zoom - scrollX, height / zoom - scrollY];
    for (const e of elementos) {
      if (ids[e.id] || ids[e.frameId] || e.containerId || solto(e)) continue;
      const g = e.groupIds?.at(-1) ?? e.id;
      grupos.set(g, juntar(grupos.get(g), caixa(e)));
    }
    const outras = [...grupos.values()].filter((b) => b[2] >= vista[0] && b[0] <= vista[2] && b[3] >= vista[1] && b[1] <= vista[3]);
    const X = (x) => (x + scrollX) * zoom + offsetLeft, Y = (y) => (y + scrollY) * zoom + offsetTop;
    limpar();
    tela.style.stroke = estado.theme === "dark" ? "#ff7b7b" : "#d92d20";
    for (const eixo of [0, 1]) for (const { v, de, ate } of alinhar(minha, outras, eixo, PERTO / zoom)) {
      const l = document.createElementNS(SVG, "line"), p = eixo ? [X(de) - 12, Y(v), X(ate) + 12, Y(v)] : [X(v), Y(de) - 12, X(v), Y(ate) + 12];
      ["x1", "y1", "x2", "y2"].forEach((n, i) => l.setAttribute(n, p[i]));
      l.setAttribute("stroke-width", "2"); l.setAttribute("stroke-linecap", "round"); l.setAttribute("stroke-dasharray", "0.1 6");
      tela.append(l);
    }
    if (!apertado) prazo = setTimeout(limpar, 1200); // colou, inseriu ou moveu pelas setas do teclado
  };

  // Cada quadro aberto cria um editor novo: liga no que estiver valendo.
  const ligar = () => {
    if (!window.lousaAPI || api === window.lousaAPI) return;
    api = window.lousaAPI; escolha = antes = ""; limpar();
    vistos = new Set(api.getSceneElements().map((e) => e.id));
    api.onChange((elementos, estado) => mudou(elementos.filter((e) => !e.isDeleted), estado));
  };
  addEventListener("pointerdown", () => { ligar(); apertado = true; }, true);
  for (const t of ["keydown", "paste", "dragover"]) addEventListener(t, ligar, true);
  for (const t of ["pointerup", "pointercancel"]) addEventListener(t, () => { apertado = false; clearTimeout(prazo); prazo = setTimeout(limpar, 500); }, true);
  addEventListener("wheel", limpar, { capture: true, passive: true });
}
