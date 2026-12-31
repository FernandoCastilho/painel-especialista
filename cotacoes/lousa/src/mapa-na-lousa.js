/* global Image, MutationObserver, addEventListener, clearTimeout, console, document, innerWidth, setTimeout, window */
// Mapa mental dentro da Lousa.
// O bloco é um elemento de imagem com o mapa inteiro em customData.mapa = { v, folha, imagens }.
// Quem desenha e edita é o editor de mapas (public/mapas/index.html), transparente, por cima do quadro.
import "./mapa-na-lousa.css";
import { comCenas } from "./quadros";
{
  const raiz = document.documentElement, api = () => window.lousaAPI;
  const novoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const sorte = () => Math.floor(Math.random() * 2 ** 31);
  const ehMapa = (e) => e?.type === "image" && !!e.customData?.mapa?.folha;
  const achar = (id) => api().getSceneElements().find((e) => e.id === id);
  const avisar = (message, duration = 4000) => api()?.setToast({ message, duration, closable: true });

  /* ---------- Editor escondido, criado uma vez ---------- */
  let quadro, editor;
  const ligar = () => (editor ??= new Promise((ok, no) => {
    quadro = document.createElement("iframe");
    quadro.id = "mapaBloco"; quadro.title = "Mapa mental"; quadro.src = "./mapas/index.html";
    quadro.allow = "clipboard-read; clipboard-write; fullscreen"; quadro.tabIndex = -1; quadro.setAttribute("aria-hidden", "true");
    const prazo = setTimeout(() => no(new Error("o editor de mapas não abriu")), 20000);
    quadro.onload = async () => {
      try { const m = quadro.contentWindow.mapaBloco; await m.pronto; clearTimeout(prazo); ok(m); } catch (e) { clearTimeout(prazo); no(e); }
    };
    document.body.append(quadro);
  }).catch((e) => { quadro?.remove(); editor = null; throw e; }));

  /* ---------- Desenho do bloco ---------- */
  const porMapa = new WeakMap(), porTexto = new Map(), ultima = new Map(); // ultima: evita piscar enquanto a nova não fica pronta
  const texto = (mapa) => { let c = porMapa.get(mapa); if (!c) porMapa.set(mapa, (c = { t: JSON.stringify([mapa.folha, mapa.imagens]) })); return c; };
  const preparar = (mapa, tema) => {
    const c = texto(mapa), chave = `${tema}|${c.t}`;
    let x = porTexto.get(chave);
    if (!x) {
      x = { ficha: null };
      x.pronto = ligar().then(async (m) => {
        const d = m.desenho(mapa.folha, mapa.imagens, tema === "dark");
        if (!d) throw new Error("mapa inválido");
        const image = new Image();
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(d.svg)}`;
        await image.decode();
        x.ficha = { image, mimeType: "image/png", d }; // "png": as cores do escuro já vêm prontas, a Lousa não deve inverter
        api()?.pintaDeNovo?.();
        return x.ficha;
      });
      x.pronto.catch((e) => { console.warn("mapa", e); setTimeout(() => porTexto.delete(chave), 5000); });
      porTexto.set(chave, x);
      if (porTexto.size > 80) porTexto.delete(porTexto.keys().next().value);
    }
    c[tema] = x;
    return x;
  };
  const imagem = (e, tema) => {
    if (!ehMapa(e)) return undefined;
    const t = tema === "dark" ? "dark" : "light", x = texto(e.customData.mapa)[t] ?? preparar(e.customData.mapa, t), k = `${e.id}|${t}`;
    if (x.ficha) ultima.set(k, x.ficha);
    return x.ficha ?? ultima.get(k);
  };

  // Uma foto do bloco acompanha o quadro, para quem abrir o arquivo sem este editor. Se faltar, é refeita aqui.
  const foto = async (mapa) => {
    const { image, d } = await preparar(mapa, "light").pronto, escala = Math.min(2, 4096 / d.w, 4096 / d.h), c = document.createElement("canvas");
    c.width = Math.round(d.w * escala); c.height = Math.round(d.h * escala);
    c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  };
  const fazendo = new Set();
  const guardarFoto = async (a, fileId, mapa) => {
    if (fazendo.has(fileId)) return;
    fazendo.add(fileId);
    try { a.addFiles([{ id: fileId, mimeType: "image/png", dataURL: await foto(mapa), created: Date.now() }]); } catch (e) { console.warn("mapa", e); } finally { fazendo.delete(fileId); }
  };
  const conferir = () => {
    const a = api();
    if (!a || aberto) return;
    const f = a.getFiles();
    for (const e of a.getSceneElements()) if (ehMapa(e) && !f[e.fileId]) guardarFoto(a, e.fileId, e.customData.mapa);
  };

  /* ---------- Colocar um mapa no quadro ---------- */
  const trocar = (id, campos, captureUpdate) => {
    const elements = api().getSceneElementsIncludingDeleted().map((e) => (e.id === id ? { ...e, ...campos, version: e.version + 1, versionNonce: sorte(), updated: Date.now() } : e));
    api().updateScene({ elements, captureUpdate });
  };
  const elemento = (mapa, d, x, y) => ({
      id: novoId(), type: "image", x, y, width: d.w, height: d.h, angle: 0, strokeColor: "transparent", backgroundColor: "transparent", fillStyle: "solid",
      strokeWidth: 1, strokeStyle: "solid", roughness: 0, opacity: 100, groupIds: [], frameId: null, index: null, roundness: null, seed: sorte(), version: 1, versionNonce: sorte(),
      isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: false, status: "saved", fileId: `mapa-${novoId()}`, scale: [1, 1], crop: null, customData: { mapa: { v: 1, ...mapa } },
  });
  const colocar = async (mapa, editar) => {
    const a = api(), m = await ligar(), d = m.desenho(mapa.folha, mapa.imagens, false);
    if (!d) return avisar("Este mapa não pôde ser aberto.");
    await preparar(mapa, a.getAppState().theme === "dark" ? "dark" : "light").pronto;
    const s = a.getAppState(), z = s.zoom.value, cx = s.width / 2 / z - s.scrollX, cy = s.height / 2 / z - s.scrollY;
    const e = elemento(mapa, d, cx - d.w / 2, cy - d.h / 2), { id, fileId } = e;
    // Lugar ocupado: vai para baixo de tudo, em vez de cobrir o que já está no quadro.
    const outros = a.getSceneElements(), cobre = outros.some((o) => o.x < e.x + e.width && o.x + o.width > e.x && o.y < e.y + e.height && o.y + o.height > e.y);
    if (cobre) e.y = Math.max(...outros.map((o) => o.y + o.height)) + 40;
    a.setActiveTool({ type: "selection" });
    a.updateScene({ elements: [...a.getSceneElementsIncludingDeleted(), e], appState: { selectedElementIds: { [id]: true }, selectedGroupIds: {}, editingGroupId: null }, captureUpdate: "IMMEDIATELY" });
    guardarFoto(a, fileId, mapa);
    if (editar) { if (cobre) a.setViewport({ target: [achar(id)], fit: "scale-down", animation: false, offsets: { ui: true } }); return abrir(id, true); }
    if (cobre || d.w * z > s.width * 0.9 || d.h * z > s.height * 0.8) a.setViewport({ target: [achar(id)], fit: "scale-down", animation: false, offsets: { ui: true } });
    foco();
    avisar("Mapa copiado para o quadro. Dois cliques para editar.");
  };

  /* ---------- Editar no lugar ---------- */
  let aberto = null, abrindo = false;
  const foco = () => document.querySelector(".lousa")?.focus({ preventScroll: true });
  const medidas = (mapa) => aberto.m.desenho(mapa.folha, mapa.imagens, false);
  // Onde o tema central (0,0 do mapa) está no quadro. Ele não sai do lugar quando o mapa cresce.
  const caixa = (d, o, s) => ({ x: o.x + d.x * s, y: o.y + d.y * s, width: d.w * s, height: d.h * s });
  const passar = (captureUpdate, mapa = { v: 1, ...aberto.m.atual() }, mais = {}) => {
    if (!achar(aberto.id)) return false;
    aberto.ultimo = JSON.stringify({ ...mapa, v: undefined });
    trocar(aberto.id, { ...caixa(medidas(mapa), aberto.o, aberto.s), angle: 0, scale: [1, 1], crop: null, customData: { ...achar(aberto.id).customData, mapa }, ...mais }, captureUpdate);
    return true;
  };
  const acompanhar = (v) => {
    const { o, s, a } = aberto, p = aberto.m.palco(), q = quadro.getBoundingClientRect(), st = a.getAppState(), zoom = v.k / s;
    a.updateScene({ appState: { zoom: { value: zoom }, scrollX: (q.left + p.left + v.x - st.offsetLeft) / zoom - o.x, scrollY: (q.top + p.top + v.y - st.offsetTop) / zoom - o.y } });
  };
  const encaixar = () => {
    const r = document.querySelector(".lousa").getBoundingClientRect();
    Object.assign(quadro.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, colorScheme: raiz.dataset.theme === "light" ? "light" : "dark" });
  };
  const abrir = async (id, editarTexto) => {
    const a = api(), e = achar(id);
    if (aberto || abrindo || !ehMapa(e) || e.locked || a.getAppState().viewModeEnabled) return;
    abrindo = true;
    try {
      const m = await ligar(), mapa = e.customData.mapa, d = m.desenho(mapa.folha, mapa.imagens, false);
      if (!d) return void avisar("Este mapa não pôde ser aberto.");
      if (api() !== a || achar(id) !== e) return;
      const s = e.width / d.w || 1;
      encaixar();
      aberto = { id, a, m, s, o: { x: e.x - d.x * s, y: e.y - d.y * s }, antes: "" };
      const st = a.getAppState(), z = st.zoom.value, p = m.palco(), q = quadro.getBoundingClientRect();
      const v = { k: z * s, x: (aberto.o.x + st.scrollX) * z + st.offsetLeft - q.left - p.left, y: (aberto.o.y + st.scrollY) * z + st.offsetTop - q.top - p.top };
      // Longe demais para ler: aproxima pelo centro do bloco.
      if (v.k < 0.55) { const k = 0.8, mx = v.x + (d.x + d.w / 2) * v.k, my = v.y + (d.y + d.h / 2) * v.k; v.x = mx - (d.x + d.w / 2) * k; v.y = my - (d.y + d.h / 2) * k; v.k = k; }
      a.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {}, editingGroupId: null, croppingElementId: null }, captureUpdate: "NEVER" });
      a.setElementRenderOverrides(new Map([[id, { opacity: 0 }]]));
      raiz.classList.add("comMapa"); quadro.removeAttribute("aria-hidden"); quadro.focus();
      m.abre({ mapa, vista: v, moveu: acompanhar, gravou: () => passar("EVENTUALLY"), sair: fechar, arquivo: tentarArquivo, todos: salvarTodos });
      aberto.antes = JSON.stringify(m.atual());
      if (editarTexto) m.edita();
    } finally { abrindo = false; }
  };
  const fechar = async () => {
    if (!aberto) return;
    const { id, a, m, antes, ultimo = antes } = aberto, final = m.fecha(), mapa = { v: 1, ...final }, texto = JSON.stringify(final), fileId = `mapa-${novoId()}`;
    // Também conta o que a gravação automática já pôs no quadro: um tópico novo e cancelado não pode ficar lá, vazio.
    const mudou = texto !== antes || texto !== ultimo;
    const existe = mudou ? passar("IMMEDIATELY", mapa, { fileId }) : !!achar(id);
    aberto = null;
    if (existe && mudou) guardarFoto(a, fileId, mapa);
    const tirar = () => {
      a.setElementRenderOverrides(new Map());
      if (aberto) return;
      raiz.classList.remove("comMapa"); quadro.setAttribute("aria-hidden", "true"); quadro.blur(); foco();
    };
    if (existe) {
      a.updateScene({ appState: { selectedElementIds: { [id]: true } }, captureUpdate: "NEVER" });
      // Só troca o editor pelo bloco quando o desenho novo está pronto: nada pisca.
      await Promise.race([preparar(achar(id).customData.mapa, a.getAppState().theme === "dark" ? "dark" : "light").pronto.catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    }
    tirar();
  };

  addEventListener("resize", () => {
    if (!aberto) return;
    encaixar();
    const { o, s, a, m } = aberto, st = a.getAppState(), p = m.palco(), q = quadro.getBoundingClientRect(), z = st.zoom.value;
    m.vista({ k: z * s, x: (o.x + st.scrollX) * z + st.offsetLeft - q.left - p.left, y: (o.y + st.scrollY) * z + st.offsetTop - q.top - p.top });
  });
  new MutationObserver(() => { if (aberto) encaixar(); }).observe(raiz, { attributes: true, attributeFilter: ["data-theme"] });
  // Tocar na barra da Lousa encerra a edição antes de a barra agir.
  document.addEventListener("pointerdown", () => { if (aberto) fechar(); }, true);
  // Saindo da página no meio da edição: a Lousa chama isto antes de guardar o quadro.
  const garantir = () => {
    if (!aberto) return false;
    const final = aberto.m.garante();
    if (JSON.stringify(final) === (aberto.ultimo ?? aberto.antes)) return aberto.ultimo !== undefined; // aberto e não mexido: nada a guardar
    return passar("EVENTUALLY", { v: 1, ...final });
  };
  addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.isComposing || aberto || !api() || menu || ev.target.closest?.("input,textarea,button,select,dialog,[contenteditable=true],[role=dialog]")) return;
    const s = api().getAppState(), ids = Object.keys(s.selectedElementIds), e = ids.length === 1 && achar(ids[0]);
    if (!ehMapa(e) || s.editingTextElement) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    abrir(e.id);
  }, true);

  /* ---------- Botão Mapa ---------- */
  let menu = null;
  const fecharMenu = () => { menu?.remove(); menu = null; };
  /* ---------- Arquivos ---------- */
  const escolher = () => { const i = document.createElement("input"); i.type = "file"; i.accept = ".mapaftc,.json,.md,.markdown,.txt,.xmind,.zip"; i.onchange = () => i.files[0] && tentarArquivo(i.files[0]); i.click(); };
  const tentarArquivo = async (f) => {
    try {
      const m = await ligar(), { mapas, fora } = await m.le(f);
      if (aberto) await fechar();
      for (const x of mapas) await colocar(x, false);
      avisar(`${mapas.length === 1 ? "Mapa aberto no quadro." : `${mapas.length} mapas abertos no quadro.`} Dois cliques para editar.${fora ? ` ${fora} ${fora === 1 ? "imagem ou anexo ficou" : "imagens ou anexos ficaram"} de fora.` : ""}`, 6000);
    } catch (e) { console.warn("mapa", e); const t = e.frase ?? "Não consegui abrir este arquivo."; aberto ? aberto.m.avisa(t) : avisar(t); }
  };
  // Um arquivo só, com os mapas de todos os quadros fora da lixeira.
  const salvarTodos = async () => {
    try {
      const m = await ligar();
      if (aberto) passar("EVENTUALLY");
      await new Promise((r) => setTimeout(r, 700)); // o quadro aberto termina de gravar
      const blocos = (await comCenas()).flatMap((q) => (q.cena?.elements ?? []).filter((e) => !e.isDeleted && ehMapa(e)).map((e) => ({ quadro: q.nome, mapa: e.customData.mapa })));
      if (!blocos.length) return avisar("Ainda não há mapas para salvar.");
      await m.salvaTodos([], blocos);
      avisar("Arquivo pronto, com os mapas de todos os quadros.", 6000);
    } catch (e) { console.warn("mapa", e); avisar("Não deu certo agora. Tente de novo."); }
  };
  const tentar = (f) => async () => { fecharMenu(); try { await f(); } catch (e) { console.warn("mapa", e); avisar("Não deu certo agora. Tente de novo."); } };
  const abrirMenu = (botao) => {
    if (menu) return fecharMenu();
    const el = (tag, props = {}, ...f) => { const x = Object.assign(document.createElement(tag), props); x.append(...f); return x; };
    menu = el("div", { id: "menuMapa" });
    menu.setAttribute("role", "dialog"); menu.setAttribute("aria-label", "Mapa mental");
    menu.append(el("button", { type: "button", className: "novo", textContent: "Mapa novo", onclick: tentar(async () => colocar((await ligar()).novo(), true)) }));
    menu.append(el("button", { type: "button", onclick: () => { fecharMenu(); escolher(); } }, el("b", { textContent: "Abrir arquivo" }), el("small", { textContent: "Mapa .mapaftc, .xmind, Markdown ou texto" })));
    menu.append(el("button", { type: "button", onclick: () => { fecharMenu(); salvarTodos(); } }, el("b", { textContent: "Salvar todos os mapas" }), el("small", { textContent: "Um só arquivo .mapaftc, sem a lixeira" })));
    menu.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") { fecharMenu(); botao?.isConnected ? botao.focus() : foco(); return; }
      if (!/^Arrow(Up|Down)$/.test(ev.key)) return;
      ev.preventDefault();
      const b = [...menu.querySelectorAll("button")], i = b.indexOf(document.activeElement);
      b[(i + (ev.key === "ArrowDown" ? 1 : -1) + b.length) % b.length].focus();
    };
    document.body.append(menu);
    const r = botao?.getBoundingClientRect(), w = menu.offsetWidth;
    if (r?.width && innerWidth > 760) Object.assign(menu.style, { left: `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`, top: `${r.bottom + 10}px` });
    else Object.assign(menu.style, { left: "12px", right: "12px", bottom: "72px" });
    menu.querySelector("button").focus({ preventScroll: true });
  };
  document.addEventListener("pointerdown", (ev) => { if (menu && !menu.contains(ev.target) && !ev.target.closest?.("[data-testid=toolbar-mapa]")) fecharMenu(); }, true);

  // Chamado quando um quadro abre: refaz as fotos que não vieram e deixa o editor pronto para o primeiro uso.
  let relogio;
  const quadroAberto = () => { fecharMenu(); clearTimeout(relogio); relogio = setTimeout(() => { conferir(); ligar().catch((e) => console.warn("mapa", e)); }, 1200); };
  // Quem troca de quadro chama garantir() antes. Aqui o quadro já saiu da tela.
  const quadroFechou = () => { if (aberto) { aberto.m.fecha(); aberto = null; raiz.classList.remove("comMapa"); } fecharMenu(); };

  window.mapaNaLousa = { imagem, abrir, menu: abrirMenu, ehMapa, quadroAberto, quadroFechou, garantir };
}
