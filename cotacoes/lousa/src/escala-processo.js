/* global window, document */
const quadro = (id) => window.lousaAPI?.getSceneElements().find((e) => e.id === id && e.type === "frame" && e.customData?.processo?.tipo === "quadro");
const permitido = (q) => q && !q.locked && !window.lousaAPI.getAppState().viewModeEnabled;
const limitar = (q, fator) => {
  const atual = q.customData.processo.escala || 1;
  return Math.min(8, Math.max(0.25, atual * fator)) / atual;
};

// Os pontos da seta e das dobras são locais. Os pontos de vínculo, em frações
// da caixa, continuam iguais. Cada item mantém o mesmo id, rotação e relações.
function escalar(e, x, y, k) {
  const ponto = ([a, b]) => [a * k, b * k];
  const novo = {
    ...e, x: x + (e.x - x) * k, y: y + (e.y - y) * k,
    width: e.width * k, height: e.height * k,
    version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now(),
  };
  if (e.fontSize) novo.fontSize = e.fontSize * k;
  if (e.points) novo.points = e.points.map(ponto);
  if (e.fixedSegments) novo.fixedSegments = e.fixedSegments.map((d) => ({ ...d, start: ponto(d.start), end: ponto(d.end) }));
  const p = e.customData?.processo;
  if (p) {
    const processo = { ...p, escala: (p.escala || 1) * k };
    if (p.lugar) {
      processo.lugar = { ...p.lugar };
      for (const campo of ["x", "y", "w"]) if (Number.isFinite(p.lugar[campo])) processo.lugar[campo] *= k;
    }
    novo.customData = { ...e.customData, processo };
  }
  return novo;
}

function aplicar(q, fator, x, y) {
  if (!permitido(q) || !Number.isFinite(fator) || fator <= 0) return;
  const k = limitar(q, fator);
  if (Math.abs(1 - k) < 0.0001) return;
  const a = window.lousaAPI;
  const elements = a.getSceneElementsIncludingDeleted().map((e) =>
    !e.isDeleted && (e.id === q.id || e.frameId === q.id) ? escalar(e, x, y, k) : e);
  a.updateScene({ elements, captureUpdate: "IMMEDIATELY" });
}

export function ajustarEscala(id, fator) {
  const q = quadro(id);
  if (q) aplicar(q, fator, q.x + q.width / 2, q.y + q.height / 2);
}

const cantos = [[0, 0], [1, 0], [0, 1], [1, 1]];
let ativo, cancelar;
const alcas = cantos.map(([direita, baixo]) => {
  const b = document.createElement("button");
  b.type = "button";
  b.tabIndex = -1;
  b.hidden = true;
  b.title = "Arraste para redimensionar todo o processo";
  b.setAttribute("aria-label", b.title);
  b.style.cssText = `position:fixed;z-index:3;width:38px;height:38px;transform:translate(-50%,-50%);padding:0;border:0;background:transparent;touch-action:none;cursor:${direita === baixo ? "nwse" : "nesw"}-resize`;
  const marca = document.createElement("span");
  marca.style.cssText = "display:block;margin:auto;width:10px;height:10px;border:2px solid white;background:#0131ff;border-radius:4px;box-shadow:0 0 0 1px #0131ff;pointer-events:none";
  b.append(marca);
  b.addEventListener("pointerdown", (ev) => {
    const q = quadro(ativo);
    if (!permitido(q) || cancelar || ev.button !== 0 || !ev.isPrimary) return;
    ev.preventDefault();
    ev.stopPropagation();
    const s = window.lousaAPI.getAppState(), z = s.zoom.value;
    const x = q.x + (1 - direita) * q.width, y = q.y + (1 - baixo) * q.height;
    const ax = (x + s.scrollX) * z + s.offsetLeft, ay = (y + s.scrollY) * z + s.offsetTop;
    const vx = (direita ? 1 : -1) * q.width * z, vy = (baixo ? 1 : -1) * q.height * z;
    const norma = vx * vx + vy * vy;
    if (!norma) return;
    // A diagonal parte sempre do canto oposto. O contorno é só uma prévia:
    // soltar cria um único passo de desfazer, cancelar não escreve na cena.
    const guia = document.createElement("div");
    guia.style.cssText = "position:fixed;z-index:3;pointer-events:none;box-sizing:border-box;border:2px dashed #0131ff;background:#0131ff10";
    document.body.append(guia);
    const escala = (e) => limitar(q, 1 + ((e.clientX - ev.clientX) * vx + (e.clientY - ev.clientY) * vy) / norma);
    const mover = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      const k = escala(e), w = vx * k, h = vy * k;
      Object.assign(guia.style, { left: `${Math.min(ax, ax + w)}px`, top: `${Math.min(ay, ay + h)}px`, width: `${Math.abs(w)}px`, height: `${Math.abs(h)}px` });
    };
    const controle = new window.AbortController(), opcoes = { capture: true, signal: controle.signal };
    const fim = () => {
      controle.abort();
      guia.remove();
      cancelar = null;
    };
    cancelar = fim;
    b.setPointerCapture(ev.pointerId);
    b.addEventListener("pointermove", mover, opcoes);
    b.addEventListener("pointerup", (e) => {
      if (e.pointerId !== ev.pointerId) return;
      fim();
      const atual = quadro(q.id);
      if (atual?.version === q.version) aplicar(atual, escala(e), x, y);
    }, opcoes);
    for (const n of ["lostpointercapture", "pointercancel"]) b.addEventListener(n, fim, opcoes);
    for (const n of ["blur", "pointerdown", "resize"]) window.addEventListener(n, fim, opcoes);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.stopImmediatePropagation(); fim(); }
    }, opcoes);
    mover(ev);
  });
  document.body.append(b);
  return b;
});

export function atualizarEscala(q, s, mostrar) {
  const exibir = mostrar && q && !q.locked && !s.viewModeEnabled && !s.editingTextElement && !s.openDialog
    && ["selection", "lasso"].includes(s.activeTool.type) && s.selectedElementIds[q.id] && Object.keys(s.selectedElementIds).length === 1;
  ativo = exibir ? q.id : null;
  if (!ativo) cancelar?.();
  alcas.forEach((b, i) => {
    b.hidden = !ativo;
    if (!ativo) return;
    const [dx, dy] = cantos[i], z = s.zoom.value;
    const x = (q.x + dx * q.width + s.scrollX) * z + s.offsetLeft;
    const y = (q.y + dy * q.height + s.scrollY) * z + s.offsetTop;
    b.hidden = x < s.offsetLeft || x > s.offsetLeft + s.width || y < s.offsetTop || y > s.offsetTop + s.height;
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
  });
}
