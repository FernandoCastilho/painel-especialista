/* global KeyboardEvent, addEventListener, clearTimeout, document, innerWidth, matchMedia, setInterval, setTimeout, window */
// Post-it da Lousa. O elemento é a nota do próprio editor; aqui ficam só as três ajudas:
// Tab (ou o botão Próximo post-it, no toque) cria o próximo ao lado, a área cresce para caber o post-it e a área nova já abre para dar nome.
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

  const proximo = (caixa, toque) => {
    const a = api(), s = a.getAppState(), de = vivo(caixa.id);
    const texto = s.editingTextElement;
    passagem = "";
    caixa.campo.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    if (toque) { ponte.value = ""; ponte.focus({ preventScroll: true }); } // segura o teclado do celular aberto até o próximo campo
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
        const falta = passagem + ponte.value; passagem = null; ponte.value = "";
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

  /* ---------- Post-it e área: quem decide é o centro do post-it ---------- */
  const troca = (e, mais) => ({ ...e, ...mais, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() });
  const ehArea = (e) => e.type === "frame";
  // O post-it agrupado anda com o grupo inteiro.
  const junto = (lista, n) => { const g = n.groupIds.at(-1); return g ? lista.filter((e) => e.groupIds.includes(g) && !e.isDeleted) : [n]; };
  const contorno = (itens) => {
    let x = Infinity, y = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const e of itens) {
      const px = e.points?.map((p) => p[0]) ?? [0, e.width], py = e.points?.map((p) => p[1]) ?? [0, e.height];
      const ax = Math.min(...px), ay = Math.min(...py), l = Math.max(...px) - ax, t = Math.max(...py) - ay;
      const c = Math.abs(Math.cos(e.angle)), s = Math.abs(Math.sin(e.angle)), w = (l * c + t * s) / 2, h = (l * s + t * c) / 2, mx = e.x + ax + l / 2, my = e.y + ay + t / 2;
      x = Math.min(x, mx - w); y = Math.min(y, my - h); x2 = Math.max(x2, mx + w); y2 = Math.max(y2, my + h);
    }
    return { x, y, x2, y2, cx: (x + x2) / 2, cy: (y + y2) / 2 };
  };
  const dentro = (c, a) => c.cx >= a.x && c.cx <= a.x + a.width && c.cy >= a.y && c.cy <= a.y + a.height;
  const comTexto = (lista, itens) => { const ids = new Set(itens.map((e) => e.id)); return new Set(lista.filter((e) => ids.has(e.id) || ids.has(e.containerId)).map((e) => e.id)); };

  // A área recebe os post-its com o centro dentro dela e abre espaço: nenhum fica cortado nem para trás.
  const recolher = (lista, id) => {
    const area = lista.find((e) => e.id === id), a = { ...area }, entram = [], vistos = new Set();
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const n of lista) {
        if (n.type !== "stickynote" || n.isDeleted || n.locked || vistos.has(n.id) || (n.frameId && n.frameId !== id)) continue;
        const itens = junto(lista, n), c = contorno(itens);
        if (itens.some((e) => ehArea(e) || (e.frameId && e.frameId !== id)) || !dentro(c, a)) continue;
        for (const e of itens) vistos.add(e.id);
        entram.push(...itens); mudou = true;
        const x2 = a.x + a.width, y2 = a.y + a.height;
        const nx = c.x < a.x ? c.x - MARGEM / 2 : a.x, ny = c.y < a.y ? c.y - MARGEM / 2 : a.y;
        a.width = (c.x2 > x2 ? c.x2 + MARGEM / 2 : x2) - nx; a.height = (c.y2 > y2 ? c.y2 + MARGEM / 2 : y2) - ny; a.x = nx; a.y = ny;
      }
    }
    const seus = comTexto(lista, entram), novos = lista.filter((e) => seus.has(e.id) && e.frameId !== id).map((e) => troca(e, { frameId: id })), fora = new Set(novos.map((e) => e.id));
    const cresceu = ["x", "y", "width", "height"].some((k) => a[k] !== area[k]);
    if (!novos.length && !cresceu) return lista;
    return lista.filter((e) => !fora.has(e.id)).flatMap((e) => (e.id === id ? [...novos, cresceu ? troca(e, { x: a.x, y: a.y, width: a.width, height: a.height }) : e] : [e]));
  };
  // Post-its que acabaram de ser arrastados: centro dentro entra na área; centro fora sai dela.
  const acomodar = (lista, ids) => {
    const feitos = new Set();
    for (const id of ids) {
      if (feitos.has(id)) continue;
      const n = lista.find((e) => e.id === id), itens = junto(lista, n), c = contorno(itens);
      for (const e of itens) feitos.add(e.id);
      if (itens.some((e) => ehArea(e) || e.locked)) continue;
      const area = lista.findLast((e) => ehArea(e) && !e.isDeleted && dentro(c, e)), inteiro = area && c.x >= area.x && c.y >= area.y && c.x2 <= area.x + area.width && c.y2 <= area.y + area.height;
      // Área travada não cresce: fica nela só quem já é dela e cabe inteiro. O resto fica solto por cima.
      const alvo = area && (!area.locked || (inteiro && itens.every((e) => e.frameId === area.id))) ? area.id : null;
      if (itens.some((e) => e.frameId && e.frameId !== alvo)) { const seus = comTexto(lista, itens); lista = lista.map((e) => (seus.has(e.id) && e.frameId !== alvo ? troca(e, { frameId: null }) : e)); }
      if (alvo && !area.locked) lista = recolher(lista, alvo);
    }
    return lista;
  };

  const CAMPOS = ["x", "y", "width", "height", "angle"];
  const mexidos = (antes) => {
    const escolhidos = Object.keys(api().getAppState().selectedElementIds).map(vivo).filter(Boolean);
    if (escolhidos.some(ehArea)) return [];
    return escolhidos.filter((e) => { const o = antes.get(e.id); return e.type === "stickynote" && (!o || CAMPOS.some((k) => o[k] !== e[k])); }).map((e) => e.id);
  };
  // O motor chama esta no fim do arrasto, antes de anotar o passo: um desfazer só volta tudo.
  window.postItArea = {
    soltou(ferramenta, inicio, nova, lista, gravar) {
      if (!api()) return;
      const area = nova && lista.find((e) => e.id === nova.id && ehArea(e) && e.name === null && e.width > 20);
      const depois = area ? recolher(lista, area.id) : ["selection", "lasso"].includes(ferramenta?.type) ? acomodar(lista, mexidos(inicio.originalElements)) : lista;
      if (depois !== lista) gravar(depois);
    },
  };
  // Setas: espera a pessoa parar. A cada toque, a área iria crescendo atrás do post-it.
  let setas = null;
  const pararam = () => {
    const { a, antes, relogio } = setas; clearTimeout(relogio); setas = null;
    if (!a || api() !== a) return;
    // Anota o passo mesmo sem troca de área: o desfazer volta só as setas, não a ação anterior.
    const andou = (e) => { const o = antes.get(e.id); return o && CAMPOS.some((k) => o[k] !== e[k]); };
    const lista = a.getSceneElementsIncludingDeleted();
    if (lista.some(andou)) a.updateScene({ elements: acomodar(lista, mexidos(antes)).map((e) => (andou(e) ? troca(e, {}) : e)), captureUpdate: "IMMEDIATELY" });
  };
  addEventListener("keydown", (ev) => {
    if (!/^Arrow/.test(ev.key)) { if (setas && ev.key !== "Shift") pararam(); return; }
    if (!api() || ev.target.closest?.("input,textarea,select")) return;
    setas ??= { a: api(), antes: new Map(api().getSceneElements().map((e) => [e.id, { ...e }])) };
    clearTimeout(setas.relogio); setas.relogio = setTimeout(pararam, 700);
  }, true);
  addEventListener("pointerdown", () => { if (setas) pararam(); }, true);
  // Área recém-desenhada já abre com o nome em edição.
  const soltou = (ferramenta) => {
    const a = api();
    if (ferramenta?.type === "frame") setTimeout(() => {
      if (!a || api() !== a) return; // o quadro fechou nesse meio tempo
      const s = a.getAppState(), area = Object.keys(s.selectedElementIds).map(vivo).find((e) => e && ehArea(e));
      if (!s.newElement && area?.name === null && area.width > 20) a.updateScene({ appState: { editingFrame: area.id }, captureUpdate: "NEVER" });
    }, 60);
  };

  /* ---------- Toque: o botão faz o papel do Tab ---------- */
  const ponte = Object.assign(document.createElement("textarea"), { className: "post-it-ponte", tabIndex: -1 });
  ponte.setAttribute("aria-hidden", "true");
  const botao = Object.assign(document.createElement("button"), { type: "button", className: "post-it-proximo", hidden: true, textContent: "Próximo post-it" });
  const semTeclado = matchMedia("(pointer:coarse)");
  document.body.append(ponte, botao);
  const editado = () => { const id = api()?.getAppState().editingTextElement?.containerId, n = id && vivo(id); return n?.type === "stickynote" ? n : null; };
  const posicionar = () => {
    const n = (semTeclado.matches || document.querySelector(".lousa--mobile")) && document.querySelector("textarea.lousa-wysiwyg") && editado();
    botao.hidden = !n;
    if (!n) return;
    const s = api().getAppState(), z = s.zoom.value, w = botao.offsetWidth, h = botao.offsetHeight;
    const dir = (n.x + n.width + s.scrollX) * z + s.offsetLeft, topo = (n.y + s.scrollY) * z + s.offsetTop, pe = topo + n.height * z;
    const y = topo - h - 8 >= s.offsetTop + 4 ? topo - h - 8 : Math.min(pe + 8, s.offsetTop + s.height - h - 8);
    Object.assign(botao.style, { left: `${Math.max(8, Math.min(innerWidth - w - 8, dir - w))}px`, top: `${y}px` });
  };
  for (const t of ["pointerdown", "mousedown"]) botao.addEventListener(t, (ev) => ev.preventDefault()); // o campo não perde o foco
  botao.addEventListener("click", () => {
    const campo = document.querySelector("textarea.lousa-wysiwyg"), n = campo && editado();
    if (n && passagem === null) proximo({ id: n.id, campo }, true);
  });

  let ligado = null;
  setInterval(() => {
    const a = api();
    if (!a || a === ligado) return;
    ligado = a; a.onChange(() => setTimeout(() => { caber(); posicionar(); }, 0)); a.onPointerUp(soltou);
  }, 400);
}
