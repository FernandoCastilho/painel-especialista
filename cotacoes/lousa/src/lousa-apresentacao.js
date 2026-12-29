// Modo apresentação da Lousa (item 52): cada área com título vira uma tela.
/* global window, document, matchMedia, performance, requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout, setInterval, addEventListener */
// Reaproveita o motor (lápis, texto, guardar); a linha é só desenho por cima,
// nunca item do quadro: não entra em arquivo, PNG, SVG, copiar nem desfazer.
import { ordenarAreas, trechosLinha, espessuraLinha, corInicial, encaixar } from "./lousa-apresentacao-geometria";

const CORES = [["Laranja", "#ff6200"], ["Branco", "#ffffff"], ["Azul", "#0131ff"], ["Marinho", "#000d3c"]];
const api = () => window.lousaAPI;
const areas = () => ordenarAreas((api()?.getSceneElements() ?? []).filter((e) => e.type === "frame"));
const dentro = (e, a) => e.frameId === a.id || (e.x >= a.x && e.y >= a.y && e.x + e.width <= a.x + a.width && e.y + e.height <= a.y + a.height);
const moldura = () => window.frameElement ?? document.documentElement;
const cheia = () => { const m = moldura(); return m.ownerDocument.fullscreenElement === m || m.classList.contains("cheia"); };

let montado = false;
const montar = () => {
  const pagina = document.querySelector(".pagina"), barra = document.querySelector(".barra"), area = document.querySelector(".area");
  if (montado || !pagina || !barra || !area || !api()) return;
  montado = true;
  const botao = document.createElement("button");
  botao.type = "button"; botao.className = "apresentar"; botao.textContent = "Apresentar";
  barra.insertBefore(botao, barra.querySelector("button[aria-label='Salvar arquivo']"));
  const rodape = document.createElement("footer"); rodape.className = "rodape-apresentacao";
  pagina.append(rodape);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("linha-apresentacao"); svg.setAttribute("aria-hidden", "true"); area.append(svg);

  let duracao = 8, menosMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let apresentando = false, atual = 0, tocando = false, ferramenta = null, cor = null, fim = false;
  let antes = null, opacidades = new Map(), criados = [], conhecidos = new Set(), relogio = 0, inicioTela = 0, decorrido = 0, ocioso = 0, voo = 0;
  const captura = document.createElement("div"); captura.className = "captura-apresentacao"; captura.hidden = true;
  const laserTela = document.createElement("canvas"); laserTela.className = "laser-apresentacao"; laserTela.hidden = true;
  const progresso = document.createElement("div"); progresso.className = "progresso-apresentacao"; progresso.hidden = true;
  const aviso = document.createElement("p"); aviso.className = "aviso-apresentacao"; aviso.setAttribute("aria-live", "polite"); aviso.hidden = true;
  const barraA = document.createElement("div"); barraA.className = "barra-apresentacao"; barraA.hidden = true;
  area.append(captura, laserTela, progresso, aviso, barraA);
  const dizer = (t, fica = 2600) => { aviso.textContent = t; aviso.hidden = !t; clearTimeout(dizer.t); if (t && fica) dizer.t = setTimeout(() => { aviso.hidden = true; }, fica); };

  const desenharLinha = (fracao = 1) => {
    if (!api()) return;
    const lista = areas(), s = api().getAppState(), z = s.zoom.value;
    svg.setAttribute("viewBox", `0 0 ${area.clientWidth} ${area.clientHeight}`);
    if (lista.length < 2 && !apresentando) { svg.innerHTML = ""; return; }
    if (!lista.length) { svg.innerHTML = ""; return; }
    const trechos = trechosLinha(lista);
    svg.innerHTML = trechos.map((d, i) => {
      const visivel = !apresentando || fim || i < atual || (i === atual && fracao > 0);
      if (!visivel) return "";
      return `<path d="${d}" stroke-width="${espessuraLinha(lista)}" transform="translate(${s.offsetLeft} ${s.offsetTop}) scale(${z}) translate(${s.scrollX} ${s.scrollY})" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${apresentando && i === atual && !fim ? 1 - fracao : 0}"/>`;
    }).join("");
  };

  const refrescarRodape = () => {
    const lista = areas();
    botao.disabled = !lista.length;
    botao.title = lista.length ? "Apresentar as áreas com título" : "Crie uma área com título para apresentar.";
    rodape.innerHTML = "";
    const ordem = document.createElement("span"); ordem.className = "ordem";
    if (!lista.length) ordem.innerHTML = '<span class="vazio">Crie uma área com título para apresentar.</span>';
    lista.forEach((a, i) => {
      if (i) { const t = document.createElement("span"); t.className = "traco"; ordem.append(t); }
      const b = document.createElement("button"); b.type = "button"; b.textContent = a.name || `Tela ${i + 1}`;
      b.addEventListener("click", () => comecar(i)); ordem.append(b);
    });
    const rotulo = document.createElement("label"); rotulo.textContent = "Cada tela fica ";
    const sel = document.createElement("select"); sel.setAttribute("aria-label", "Cada tela fica");
    for (const v of [5, 8, 15]) { const o = document.createElement("option"); o.value = v; o.textContent = `${v} s`; o.selected = v === duracao; sel.append(o); }
    sel.addEventListener("change", () => { duracao = Number(sel.value); });
    rotulo.append(sel);
    const rotuloM = document.createElement("label");
    const caixa = document.createElement("input"); caixa.type = "checkbox"; caixa.checked = menosMovimento;
    caixa.addEventListener("change", () => { menosMovimento = caixa.checked; });
    rotuloM.append(caixa, "Menos movimento");
    rodape.append(ordem, rotulo, rotuloM);
  };

  const visibilidade = (anterior = -1) => {
    const lista = areas(), a = lista[atual], ant = lista[anterior];
    const els = api().getSceneElementsIncludingDeleted().map((e) => {
      if (e.isDeleted) return e;
      let op = 0;
      if (fim) op = e.type === "frame" ? 0 : (lista.some((f) => dentro(e, f)) ? (opacidades.get(e.id) ?? e.opacity) : 0);
      else if (e.type !== "frame" && a && dentro(e, a)) op = opacidades.get(e.id) ?? e.opacity;
      else if (e.type !== "frame" && ant && dentro(e, ant)) op = Math.round((opacidades.get(e.id) ?? e.opacity) * 0.45);
      return op === e.opacity ? e : { ...e, opacity: op };
    });
    api().updateScene({ elements: els, captureUpdate: "NEVER" });
  };
  const camera = (alvo, ms, recuo = 0) => new Promise((ok) => {
    cancelAnimationFrame(voo);
    const s = api().getAppState(), de = { x: s.scrollX, y: s.scrollY, z: s.zoom.value }, t0 = performance.now();
    if (menosMovimento || !ms) { api().updateScene({ appState: { scrollX: alvo.scrollX, scrollY: alvo.scrollY, zoom: { value: alvo.zoom } }, captureUpdate: "NEVER" }); return ok(); }
    const passo = (t) => {
      const f = Math.min(1, (t - t0) / ms), e = f < 0.5 ? 2 * f * f : 1 - ((-2 * f + 2) ** 2) / 2;
      const z = (de.z + (alvo.zoom - de.z) * e) * (1 - recuo * Math.sin(Math.PI * f));
      api().updateScene({ appState: { scrollX: de.x + (alvo.scrollX - de.x) * e, scrollY: de.y + (alvo.scrollY - de.y) * e, zoom: { value: z } }, captureUpdate: "NEVER" });
      if (f < 1) voo = requestAnimationFrame(passo); else ok();
    };
    voo = requestAnimationFrame(passo);
  });
  const alvoDe = (a) => { const s = api().getAppState(); return encaixar(a, area.clientWidth, area.clientHeight, s.offsetLeft, s.offsetTop); };

  const montarBarra = () => {
    const lista = areas();
    progresso.innerHTML = lista.map((a, i) => `<button type="button" aria-label="Ir para ${a.name || `tela ${i + 1}`}"><i><b></b></i></button>`).join("");
    [...progresso.children].forEach((b, i) => b.addEventListener("click", () => ir(i)));
    const b = (nome, rotulo, fn, extra = "") => `<button type="button" data-acao="${nome}" aria-label="${rotulo}" title="${rotulo}" ${extra}>${rotulo}</button>`;
    barraA.innerHTML = [
      b("voltar", "Voltar", null), b("play", tocando ? "Pausar" : "Tocar", null), b("avancar", "Avançar", null),
      b("laser", "Laser", null, `aria-pressed="${ferramenta === "laser"}"`), b("lapis", "Lápis", null, `aria-pressed="${ferramenta === "lapis"}"`),
      b("texto", "Texto", null, `aria-pressed="${ferramenta === "texto"}"`), b("desfazer", "Desfazer", null, criados.length ? "" : "disabled"),
      `<button type="button" data-acao="sair" class="sair" aria-label="Sair"><span>Sair</span></button>`,
      ...(ferramenta === "lapis" || ferramenta === "texto" ? CORES.map(([n, c]) => `<button type="button" class="cor" data-cor="${c}" aria-label="Cor ${n}" aria-pressed="${cor === c}"><i style="background:${c}"></i></button>`).join("") : []),
    ].join("");
    barraA.querySelector("[data-acao=voltar]").onclick = () => ir(atual - 1);
    barraA.querySelector("[data-acao=avancar]").onclick = () => ir(atual + 1);
    barraA.querySelector("[data-acao=play]").onclick = () => (fim ? ir(0, true) : tocando ? pausar() : tocar());
    for (const t of ["laser", "lapis", "texto"]) barraA.querySelector(`[data-acao=${t}]`).onclick = () => pegar(ferramenta === t ? null : t);
    barraA.querySelector("[data-acao=desfazer]").onclick = desfazer;
    barraA.querySelector("[data-acao=sair]").onclick = sair;
    barraA.querySelectorAll("[data-cor]").forEach((el) => { el.onclick = () => { cor = el.dataset.cor; aplicarFerramenta(); montarBarra(); }; });
  };
  const aplicarFerramenta = () => {
    const a = areas()[atual]; if (!a) return;
    cor ??= corInicial(a.backgroundColor && a.backgroundColor !== "transparent" ? a.backgroundColor : "#000d3c");
    const z = api().getAppState().zoom.value;
    api().updateScene({ appState: { currentItemStrokeColor: cor, currentItemStrokeWidth: Math.max(1, 5 / z) }, captureUpdate: "NEVER" });
    api().setActiveTool({ type: ferramenta === "lapis" ? "freedraw" : ferramenta === "texto" ? "text" : "selection" });
    captura.className = "captura-apresentacao" + (ferramenta === "laser" ? " laser" : ferramenta ? " com-ferramenta" : "");
  };
  const pegar = (t) => {
    ferramenta = t;
    if (t && tocando) { pausar(); dizer("Pausado. O play continua daqui."); }
    aplicarFerramenta(); montarBarra(); acordar();
  };
  const desfazer = () => {
    const id = criados.pop(); if (!id) return;
    api().updateScene({ elements: api().getSceneElementsIncludingDeleted().map((e) => (e.id === id || e.containerId === id ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) } : e)), captureUpdate: "IMMEDIATELY" });
    montarBarra();
  };
  const avancarProgresso = () => {
    [...progresso.querySelectorAll("b")].forEach((el, i) => {
      el.style.width = fim || i < atual ? "100%" : i > atual ? "0" : `${Math.min(100, (decorrido + (tocando && !document.hidden ? performance.now() - inicioTela : 0)) / (duracao * 10))}%`;
    });
  };
  const tocar = () => {
    if (fim) return ir(0, true);
    ferramenta = null; aplicarFerramenta(); tocando = true; inicioTela = performance.now();
    clearTimeout(relogio); relogio = setTimeout(() => ir(atual + 1), Math.max(0, duracao * 1000 - decorrido));
    montarBarra(); acordar();
  };
  const pausar = () => { if (tocando) decorrido += performance.now() - inicioTela; tocando = false; clearTimeout(relogio); montarBarra(); };
  const acordar = () => {
    barraA.classList.remove("oculta"); captura.style.cursor = "";
    clearTimeout(ocioso);
    ocioso = setTimeout(() => { if (apresentando && tocando && !ferramenta) { barraA.classList.add("oculta"); captura.style.cursor = "none"; } }, 3000);
  };

  async function ir(i, recomecar = false) {
    const lista = areas(); if (!lista.length) return;
    clearTimeout(relogio); decorrido = 0;
    if (i >= lista.length) {
      fim = true; tocando = false; ferramenta = null; aplicarFerramenta(); visibilidade();
      const x = Math.min(...lista.map((a) => a.x)), y = Math.min(...lista.map((a) => a.y));
      const caixa = { x, y, width: Math.max(...lista.map((a) => a.x + a.width)) - x, height: Math.max(...lista.map((a) => a.y + a.height)) - y };
      await camera(alvoDe(caixa), 1500, 0.5); desenharLinha(1);
      dizer("Fim. Toque numa tela para voltar a ela.", 0); montarBarra(); avancarProgresso(); return;
    }
    const anterior = fim ? -1 : atual;
    fim = false; atual = Math.max(0, i);
    const a = lista[atual], longe = anterior >= 0 && Math.abs(a.y - lista[anterior].y) > 600;
    visibilidade(anterior);
    dizer(`Tela ${atual + 1} de ${lista.length}: ${a.name || ""}`, 1800);
    const vooMs = menosMovimento ? 170 : longe ? 1500 : 1150;
    const linha = (async () => { const t0 = performance.now(); while (apresentando && performance.now() - t0 < vooMs + 750) { desenharLinha(menosMovimento ? 1 : Math.min(1, (performance.now() - t0) / (vooMs + 750))); await new Promise(requestAnimationFrame); } desenharLinha(1); })();
    await camera(alvoDe(a), vooMs, longe ? 0.5 : 0.28); await linha;
    visibilidade(); aplicarFerramenta(); montarBarra(); avancarProgresso();
    if (tocando || recomecar) tocar();
  }

  async function comecar(i = 0) {
    const lista = areas(); if (!lista.length || apresentando) return;
    const s = api().getAppState();
    antes = { scrollX: s.scrollX, scrollY: s.scrollY, zoom: s.zoom.value, fundo: s.viewBackgroundColor, cheia: cheia() };
    opacidades = new Map(api().getSceneElements().map((e) => [e.id, e.opacity]));
    conhecidos = new Set(api().getSceneElementsIncludingDeleted().map((e) => e.id)); criados = []; cor = null; ferramenta = null; fim = false;
    apresentando = true; pagina.classList.add("apresentando");
    captura.hidden = laserTela.hidden = progresso.hidden = barraA.hidden = false;
    api().updateScene({ appState: { viewBackgroundColor: "#000d3cff", selectedElementIds: {} }, captureUpdate: "NEVER" });
    if (!antes.cheia) { const m = moldura(); try { await m.requestFullscreen(); } catch { m.classList.add("cheia"); } }
    tocando = true; atual = i; montarBarra(); acordar(); await ir(i, true);
  }
  async function sair() {
    if (!apresentando) return;
    apresentando = false; tocando = false; ferramenta = null; clearTimeout(relogio); cancelAnimationFrame(voo);
    const els = api().getSceneElementsIncludingDeleted().map((e) => (opacidades.has(e.id) ? { ...e, opacity: opacidades.get(e.id) } : e));
    api().updateScene({ elements: els, appState: { viewBackgroundColor: antes.fundo }, captureUpdate: "NEVER" });
    api().setActiveTool({ type: "selection" });
    captura.hidden = laserTela.hidden = progresso.hidden = barraA.hidden = aviso.hidden = true;
    await camera(antes, 1100);
    pagina.classList.remove("apresentando");
    const m = moldura();
    if (!antes.cheia && cheia()) { if (m.ownerDocument.fullscreenElement === m) await m.ownerDocument.exitFullscreen().catch(() => {}); m.classList.remove("cheia"); }
    if (criados.length) dizer("O que você riscou ficou nos quadros.");
    botao.focus(); refrescarRodape(); desenharLinha(1);
  }
  botao.addEventListener("click", () => comecar(0));

  // Riscos e textos novos ficam presos à área e entram no desfazer só da apresentação.
  setInterval(() => {
    if (!apresentando) return;
    const novos = api().getSceneElements().filter((e) => !conhecidos.has(e.id) && e.type !== "frame");
    for (const e of novos) { conhecidos.add(e.id); if (!e.containerId) criados.push(e.id); }
    if (novos.length) {
      const a = areas()[atual];
      if (a && !fim) api().updateScene({ elements: api().getSceneElementsIncludingDeleted().map((e) => (novos.some((n) => n.id === e.id) ? { ...e, frameId: a.id } : e)), captureUpdate: "NEVER" });
      montarBarra();
    }
    avancarProgresso();
  }, 250);

  let toqueX = null;
  captura.addEventListener("pointerdown", (e) => { toqueX = e.clientX; acordar(); });
  captura.addEventListener("pointerup", (e) => {
    if (ferramenta === "laser" || toqueX === null) return;
    const dx = e.clientX - toqueX; toqueX = null;
    if (fim) { const s = api().getAppState(), px = (e.offsetX - s.offsetLeft) / s.zoom.value - s.scrollX, py = (e.offsetY - s.offsetTop) / s.zoom.value - s.scrollY;
      const i = areas().findIndex((a) => px >= a.x && px <= a.x + a.width && py >= a.y && py <= a.y + a.height); if (i >= 0) ir(i); return; }
    ir(atual + (dx < -40 ? 1 : dx > 40 ? -1 : 1));
  });
  const rastro = [];
  captura.addEventListener("pointermove", (e) => {
    acordar();
    if (ferramenta !== "laser") return;
    rastro.push({ x: e.offsetX, y: e.offsetY, t: performance.now() });
    const ctx = laserTela.getContext("2d");
    laserTela.width = area.clientWidth; laserTela.height = area.clientHeight;
    const desenha = () => {
      const agora = performance.now();
      while (rastro.length && agora - rastro[0].t > 650) rastro.shift();
      ctx.clearRect(0, 0, laserTela.width, laserTela.height);
      if (!menosMovimento && rastro.length > 1) { ctx.beginPath(); rastro.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.strokeStyle = "#0131ff"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.stroke(); }
      const p = rastro[rastro.length - 1];
      if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 7); ctx.fillStyle = "#0131ff"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#fff"; ctx.stroke(); }
      if (rastro.length) requestAnimationFrame(desenha);
    };
    desenha();
  });

  const tecla = (e) => {
    if (!apresentando) return;
    const s = api().getAppState();
    if (s.editingTextElement || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? "")) return;
    const k = e.key.toLowerCase();
    const mapa = { arrowright: () => ir(atual + 1), pagedown: () => ir(atual + 1), " ": () => ir(atual + 1), arrowleft: () => ir(atual - 1), pageup: () => ir(atual - 1), home: () => ir(0), end: () => ir(areas().length), p: () => (tocando ? pausar() : tocar()), l: () => pegar(ferramenta === "laser" ? null : "laser"), d: () => pegar(ferramenta === "lapis" ? null : "lapis"), t: () => pegar(ferramenta === "texto" ? null : "texto") };
    if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); e.stopImmediatePropagation(); desfazer(); return; }
    if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); ferramenta ? pegar(null) : sair(); return; }
    if (mapa[k]) { e.preventDefault(); e.stopImmediatePropagation(); acordar(); mapa[k](); }
  };
  addEventListener("keydown", tecla, true);
  try { moldura().ownerDocument.addEventListener("keydown", tecla, true); } catch { /* fora do Painel */ }
  addEventListener("pointermove", acordar);
  // Em tela cheia o Esc é do navegador: sair dela fecha a apresentação direto.
  moldura().ownerDocument.addEventListener("fullscreenchange", () => { if (apresentando && antes && !antes.cheia && !cheia()) sair(); });
  document.addEventListener("visibilitychange", () => { if (apresentando && tocando) document.hidden ? pausar() : tocar(); });

  let assinatura = "";
  const ciclo = () => {
    const lista = areas(), s = api()?.getAppState();
    const nova = lista.map((a) => [a.id, a.name, a.x, a.y, a.width, a.height].join(":")).join("|") + (s ? `|${s.scrollX}|${s.scrollY}|${s.zoom.value}|${area.clientWidth}x${area.clientHeight}` : "");
    try { if (nova !== assinatura) { assinatura = nova; if (!apresentando) { refrescarRodape(); desenharLinha(1); } else desenharLinha(1); } } catch { assinatura = ""; }
    requestAnimationFrame(ciclo);
  };
  refrescarRodape(); ciclo();
};
setInterval(montar, 500);
