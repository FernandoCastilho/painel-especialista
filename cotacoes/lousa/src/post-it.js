/* global KeyboardEvent, addEventListener, document, innerWidth, setInterval, setTimeout, window */
// Post-it da Lousa. O elemento é a nota do próprio editor; aqui ficam só as três ajudas:
// Tab cria o próximo ao lado, a área cresce para caber o post-it e a área nova já abre para dar nome.
import "./post-it.css";
{
  const FOLGA = 20, MARGEM = 24;
  const api = () => window.lousaAPI;
  const vivo = (id) => api().getSceneElements().find((e) => e.id === id);
  let passagem = null; // teclas digitadas enquanto o próximo post-it abre

  // Primeiro lugar livre à direita. Numa área, ao chegar na borda, desce para a fileira de baixo.
  const lugar = (de, w, h) => {
    const todos = api().getSceneElements(), area = de.frameId && todos.find((e) => e.id === de.frameId);
    const outros = todos.filter((e) => !e.containerId && e.type !== "frame" && e.type !== "magicframe" && (!area || e.frameId === area.id));
    let x = de.x + de.width + FOLGA, y = de.y;
    for (let n = 0; n < 2000; n++) {
      if (area && x + w > area.x + area.width - FOLGA / 2 && x > area.x + MARGEM) {
        const fileira = outros.filter((e) => e.type === "stickynote" && e.y < y + h && e.y + e.height > y);
        x = area.x + Math.min(MARGEM, Math.max(0, (area.width - w) / 2));
        y = Math.max(y + 1, ...fileira.map((e) => e.y + e.height + FOLGA));
      }
      const bate = outros.find((e) => x < e.x + e.width && x + w > e.x && y < e.y + e.height && y + h > e.y);
      if (!bate) break;
      x = bate.x + bate.width + FOLGA;
    }
    return { x, y };
  };

  const proximo = (caixa) => {
    const a = api(), s = a.getAppState(), de = vivo(caixa.id);
    const texto = s.editingTextElement;
    passagem = "";
    caixa.campo.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    const depois = vivo(de.id), h = depois.baseHeight || depois.width, w = depois.width, { x, y } = lugar(depois, w, h);
    const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36), sorte = () => Math.floor(Math.random() * 2 ** 31);
    const novo = { ...depois, id, x, y, width: w, height: h, baseHeight: h, angle: 0, groupIds: [], boundElements: null, index: null, link: null, locked: false, seed: sorte(), version: 1, versionNonce: sorte(), updated: Date.now(), created: Date.now() };
    const lista = [...a.getSceneElementsIncludingDeleted()], area = novo.frameId && vivo(novo.frameId);
    if (area) { // o item da área fica logo antes dela na ordem do editor
      const i = lista.findIndex((e) => e.id === area.id), falta = y + h + MARGEM - (area.y + area.height);
      if (falta > 0) lista[i] = { ...area, height: area.height + falta, version: area.version + 1, versionNonce: sorte(), updated: Date.now() };
      lista.splice(i, 0, novo);
    } else lista.push(novo);
    // Se o próximo cair fora da vista, o quadro anda até ele.
    const z = s.zoom.value, painel = innerWidth > 760 ? 230 : 20, barra = 16;
    let { scrollX, scrollY } = s;
    const dir = (x + w + scrollX) * z - (s.width - 40), baixo = (y + h + scrollY) * z - (s.height - 80);
    if (dir > 0) scrollX -= dir / z + Math.min(w, Math.max(0, (s.width - painel) / z - w - 80));
    else if ((x + scrollX) * z < painel) scrollX = painel / z - x;
    if (baixo > 0) scrollY -= baixo / z; else if ((y + scrollY) * z < barra) scrollY = barra / z - y;
    a.updateScene({
      elements: lista, captureUpdate: "IMMEDIATELY",
      appState: {
        scrollX, scrollY, selectedElementIds: { [id]: true }, selectedGroupIds: {}, editingGroupId: null,
        currentItemStickynoteBackgroundColor: novo.backgroundColor, currentItemStickynoteStrokeColor: novo.strokeColor,
        ...(texto && { currentItemFontSize: texto.baseFontSize ?? texto.fontSize, currentItemFontFamily: texto.fontFamily, currentItemTextAlign: texto.textAlign }),
      },
    });
    let voltas = 0;
    const abrir = () => {
      const campo = document.querySelector("textarea.lousa-wysiwyg");
      if (campo && api().getAppState().editingTextElement?.containerId === id) {
        const falta = passagem; passagem = null;
        campo.focus();
        if (falta) { campo.setSelectionRange(0, 0); document.execCommand("insertText", false, falta); campo.setSelectionRange(campo.value.length, campo.value.length); }
        return;
      }
      if (++voltas > 200) { passagem = null; return; }
      if (!campo && api().getAppState().selectedElementIds[id] && vivo(id) && voltas % 12 === 1)
        document.dispatchEvent(Object.assign(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }), { doPostIt: true }));
      setTimeout(abrir, 4);
    };
    setTimeout(abrir, 0);
  };

  addEventListener("keydown", (ev) => {
    if (ev.doPostIt) return;
    if (passagem !== null) {
      if (ev.isTrusted && !ev.ctrlKey && !ev.metaKey && (ev.key.length === 1 || ev.key === "Enter" || ev.key === "Tab")) {
        ev.preventDefault(); ev.stopImmediatePropagation();
        if (ev.key !== "Tab") passagem += ev.key === "Enter" ? "\n" : ev.key;
      }
      return;
    }
    if (ev.key !== "Tab" || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return;
    const campo = ev.target;
    if (!campo.matches?.("textarea.lousa-wysiwyg")) return;
    const id = api()?.getAppState().editingTextElement?.containerId, nota = id && vivo(id);
    if (nota?.type !== "stickynote") return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (!ev.repeat) proximo({ id, campo });
  }, true);

  // Texto longo dentro de uma área: a área desce junto, para nada ficar cortado.
  const caber = () => {
    const t = api()?.getAppState().editingTextElement, nota = t?.containerId && vivo(t.containerId);
    if (nota?.type !== "stickynote" || !nota.frameId) return;
    const area = vivo(nota.frameId), falta = area && nota.y + nota.height + MARGEM / 2 - (area.y + area.height);
    if (!(falta > 0.5)) return;
    api().updateScene({ elements: api().getSceneElementsIncludingDeleted().map((e) => (e.id === area.id ? { ...e, height: e.height + falta, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() } : e)), captureUpdate: "EVENTUALLY" });
  };

  // A área recém-desenhada já abre com o nome em edição.
  const nomear = (ferramenta) => {
    if (ferramenta?.type !== "frame") return;
    setTimeout(() => {
      if (!api()) return; // o quadro fechou nesse meio tempo
      const s = api().getAppState(), area = Object.keys(s.selectedElementIds).map(vivo).find((e) => e?.type === "frame");
      if (area && area.name === null && !s.newElement && area.width > 20) api().updateScene({ appState: { editingFrame: area.id }, captureUpdate: "NEVER" });
    }, 60);
  };

  let ligado = null;
  setInterval(() => {
    const a = api();
    if (!a || a === ligado) return;
    ligado = a; a.onChange(() => setTimeout(caber, 0)); a.onPointerUp(nomear);
  }, 400);
}
