// Modo apresentação da Lousa (item 52): cada área com título vira uma tela.
/* global window, document, matchMedia, performance, requestAnimationFrame, cancelAnimationFrame, setTimeout, clearTimeout, setInterval, addEventListener */
// Reaproveita o motor (lápis, texto, guardar); a linha é só desenho por cima,
// nunca item do quadro: não entra em arquivo, PNG, SVG, copiar nem desfazer.
// Estado provisório (opacidade, fundo, cor do lápis) nunca é gravado: opacidade vai por
// setElementRenderOverrides e o fundo/preferências originais ficam em window.lousaApresentacao,
// que a gravação da cena lê para guardar o valor de antes, não o da apresentação.
import { getCommonBounds } from "@excalidraw/excalidraw";
import { ordenarAreas, trechosLinha, espessuraLinha, corInicial, encaixar } from "./lousa-apresentacao-geometria";

const CORES = [["Laranja", "#ff6200ff"], ["Branco", "#ffffffff"], ["Azul", "#0131ffff"], ["Marinho", "#000d3cff"]];
const FUNDO = "#000d3cff";
const api = () => window.lousaAPI;
const areasDoQuadro = () => ordenarAreas((api()?.getSceneElements() ?? []).filter((e) => e.type === "frame"));
// Item do dono que passa um pouco da borda também pertence à tela: basta encostar.
// Item preso a uma área que não é tela (dentro de outra, ou repetida) vale pela posição.
const toca = (e, a) => (e.frameId && areasDoQuadro().some((f) => f.id === e.frameId) ? e.frameId === a.id : e.x < a.x + a.width && e.x + e.width > a.x && e.y < a.y + a.height && e.y + e.height > a.y);
const moldura = () => window.frameElement ?? document.documentElement;
const cheia = () => { const m = moldura(); return m.ownerDocument.fullscreenElement === m || m.classList.contains("cheia"); };
const NS = "http://www.w3.org/2000/svg";

let montado = false;
const montar = () => {
  const pagina = document.querySelector(".pagina"), barra = document.querySelector(".barra"), area = document.querySelector(".area");
  if (montado || !pagina || !barra || !area || !api()) return;
  montado = true;
  const botao = document.createElement("button");
  botao.type = "button"; botao.className = "apresentar"; botao.title = "Apresentar";
  botao.setAttribute("aria-label", "Apresentar");
  const tela = document.createElementNS(NS, "svg");
  tela.setAttribute("viewBox", "0 0 24 24"); tela.setAttribute("width", 22); tela.setAttribute("height", 22);
  tela.setAttribute("aria-hidden", "true");
  const icone = document.createElementNS(NS, "path");
  icone.setAttribute("d", "M2 3h20v15H2z M12 18v3 M7 21h10 M10 7l5 3.5-5 3.5z");
  icone.setAttribute("stroke", "currentColor"); icone.setAttribute("stroke-width", 1.8); icone.setAttribute("fill", "none");
  tela.append(icone); botao.append(tela);
  barra.insertBefore(botao, barra.querySelector("button[aria-label='Salvar arquivo']"));
  const rodape = document.createElement("footer"); rodape.className = "rodape-apresentacao";
  pagina.append(rodape);
  const svg = document.createElementNS(NS, "svg");
  svg.classList.add("linha-apresentacao"); svg.setAttribute("aria-hidden", "true"); area.append(svg);

  let duracao = 8, menosMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // O enquadramento sem áreas é só da câmera. Não se insere nada na cena.
  let unica = null;
  const areas = () => unica ? [unica] : areasDoQuadro();
  let apresentando = false, atual = 0, tocando = false, ferramenta = null, cor = null, fim = false;
  let antes = null, criados = [], conhecidos = new Set();
  let relogio = 0, inicioTela = 0, correndo = false, retomar = false, decorrido = 0, ocioso = 0, voo = 0, voando = false, cancelarVoo = null, geracao = 0;
  const captura = document.createElement("div"); captura.className = "captura-apresentacao"; captura.hidden = true;
  const laserTela = document.createElement("canvas"); laserTela.className = "laser-apresentacao"; laserTela.hidden = true;
  const progresso = document.createElement("div"); progresso.className = "progresso-apresentacao"; progresso.hidden = true;
  const aviso = document.createElement("p"); aviso.className = "aviso-apresentacao"; aviso.setAttribute("aria-live", "polite"); aviso.hidden = true;
  const barraA = document.createElement("div"); barraA.className = "barra-apresentacao"; barraA.hidden = true;
  area.append(captura, laserTela, progresso, aviso, barraA);
  const dizer = (t, fica = 2600) => { aviso.textContent = t; aviso.hidden = !t; clearTimeout(dizer.t); if (t && fica) dizer.t = setTimeout(() => { aviso.hidden = true; }, fica); };

  // Linha laranja só na apresentação (decisão de Fernando, 29/12/2026 às 22h40).
  // As faixas marinho cobrem só o contorno e o nome da área: o conteúdo preso continua visível.
  const desenharLinha = (fracao = 1) => {
    if (!api()) return;
    svg.setAttribute("viewBox", `0 0 ${area.clientWidth} ${area.clientHeight}`);
    svg.replaceChildren();
    if (!apresentando || unica) return;
    const lista = areas(); if (!lista.length) return;
    const s = api().getAppState(), z = s.zoom.value;
    const g = document.createElementNS(NS, "g");
    g.setAttribute("transform", `scale(${z}) translate(${s.scrollX} ${s.scrollY})`);
    for (const a of lista) {
      const t = Math.max(2, 3 / z), nome = 26 / z;
      for (const [x, y, w, h] of [
        [a.x - t, a.y - nome, a.width + 2 * t, nome + t], [a.x - t, a.y + a.height - t, a.width + 2 * t, 2 * t],
        [a.x - t, a.y, 2 * t, a.height], [a.x + a.width - t, a.y, 2 * t, a.height],
      ]) {
        const r = document.createElementNS(NS, "rect");
        r.setAttribute("x", x); r.setAttribute("y", y); r.setAttribute("width", w); r.setAttribute("height", h);
        r.setAttribute("fill", a.backgroundColor && a.backgroundColor !== "transparent" ? a.backgroundColor : palco());
        g.append(r);
      }
    }
    trechosLinha(lista).forEach((d, i) => {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", d); p.setAttribute("stroke-width", espessuraLinha(lista));
      p.setAttribute("pathLength", "1"); p.setAttribute("stroke-dasharray", "1");
      p.setAttribute("stroke-dashoffset", i === atual && !fim ? 1 - fracao : 0);
      // A linha inteira fica à vista durante o play; o trecho que ainda vem fica apagado.
      if (!fim && i > atual) p.setAttribute("stroke-opacity", "0.25");
      g.append(p);
    });
    svg.append(g);
  };

  // Palco marinho no tema escuro. No claro, o fundo do próprio quadro: texto escuro sobre marinho não se lê.
  const palco = () => (api().getAppState().theme === "dark" ? FUNDO : /^#/.test(antes?.fundo ?? "") ? antes.fundo : "#ffffff");

  const refrescarRodape = () => {
    const lista = areas();
    rodape.replaceChildren();
    const ordem = document.createElement("span"); ordem.className = "ordem";
    if (!lista.length) { const v = document.createElement("span"); v.className = "vazio"; v.textContent = "Sem áreas: o quadro inteiro será uma tela. Para várias telas, use a ferramenta Área com título (tecla F)."; ordem.append(v); }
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
    rodape.append(ordem);
    if (lista.length) rodape.append(rotulo, rotuloM);
  };

  // Só desenho: nenhum item do quadro muda de opacidade, então fechar a aba no meio do play
  // reabre o quadro como estava. A área não recebe opacidade 0 (o motor multiplicaria a dos filhos).
  const visibilidade = (anterior = -1) => {
    if (!apresentando || !api() || unica) return;
    const lista = areas(), a = lista[atual], ant = lista[anterior];
    const mapa = new Map();
    for (const e of api().getSceneElements()) {
      if (e.type === "frame") continue;
      let op = 0;
      if (fim) op = lista.some((f) => toca(e, f)) || criados.includes(e.id) ? e.opacity : 0;
      else if (a && (toca(e, a) || criados.includes(e.id))) op = e.opacity;
      else if (ant && toca(e, ant)) op = Math.round(e.opacity * 0.45);
      if (op !== e.opacity) mapa.set(e.id, { opacity: op });
    }
    api().setElementRenderOverrides(mapa);
    // Os cartões vivos são janelas por cima do desenho: leem daqui a mesma opacidade.
    if (window.lousaApresentacao?.ativa) window.lousaApresentacao.opacidades = mapa;
  };
  // O alvo pode ser uma função: tela cheia ou celular girado no meio do voo mudam o destino, sem interromper a passagem.
  const camera = (destino, ms, recuo = 0) => new Promise((ok) => {
    const alvoAgora = () => (typeof destino === "function" ? destino() : destino);
    cancelarVoo?.();
    const s = api().getAppState(), de = { x: s.scrollX, y: s.scrollY, z: s.zoom.value }, t0 = performance.now();
    let viva = true;
    cancelarVoo = () => { if (!viva) return; viva = voando = false; cancelAnimationFrame(voo); ok(); };
    if (menosMovimento || !ms) {
      const alvo = alvoAgora();
      api().updateScene({ appState: { scrollX: alvo.scrollX, scrollY: alvo.scrollY, zoom: { value: alvo.zoom } }, captureUpdate: "NEVER" });
      viva = false; return ok();
    }
    voando = true;
    const passo = (t) => {
      if (!viva) return;
      const alvo = alvoAgora();
      const f = Math.min(1, (t - t0) / ms), e = f < 0.5 ? 2 * f * f : 1 - ((-2 * f + 2) ** 2) / 2;
      const z = (de.z + (alvo.zoom - de.z) * e) * (1 - recuo * Math.sin(Math.PI * f));
      // O último quadro usa o destino exato, sem o erro numérico da interpolação.
      const posicao = f === 1
        ? { scrollX: alvo.scrollX, scrollY: alvo.scrollY, zoom: { value: alvo.zoom } }
        : { scrollX: de.x + (alvo.scrollX - de.x) * e, scrollY: de.y + (alvo.scrollY - de.y) * e, zoom: { value: z } };
      api().updateScene({ appState: posicao, captureUpdate: "NEVER" });
      if (f < 1) voo = requestAnimationFrame(passo); else { viva = voando = false; ok(); }
    };
    voo = requestAnimationFrame(passo);
  });
  const alvoDe = (a) => {
    if (!unica) return encaixar(a, area.clientWidth, area.clientHeight);
    const w = area.clientWidth, h = Math.max(1, area.clientHeight - barraA.offsetHeight - 28);
    const zoom = Math.min(3, (w - 32) / a.width, Math.max(1, h - 32) / a.height);
    return { zoom, scrollX: w / 2 / zoom - a.x - a.width / 2, scrollY: h / 2 / zoom - a.y - a.height / 2 };
  };
  const caixaDe = (lista) => {
    const x = Math.min(...lista.map((a) => a.x)), y = Math.min(...lista.map((a) => a.y));
    return { x, y, width: Math.max(...lista.map((a) => a.x + a.width)) - x, height: Math.max(...lista.map((a) => a.y + a.height)) - y };
  };
  const reenquadrar = () => {
    // Durante o voo a câmera já persegue o alvo novo; parar o voo aqui deixava a apresentação presa na primeira tela.
    if (!apresentando || voando) return;
    const lista = areas(); if (!lista.length) return;
    camera(alvoDe(fim ? caixaDe(lista) : lista[atual]), 0);
    desenharLinha(1);
  };

  const montarBarra = () => {
    const lista = areas();
    progresso.replaceChildren(...lista.map((a, i) => {
      const b = document.createElement("button"); b.type = "button";
      b.setAttribute("aria-label", `Ir para ${a.name || `tela ${i + 1}`}`);
      const trilho = document.createElement("i"); trilho.append(document.createElement("b")); b.append(trilho);
      b.addEventListener("click", () => ir(i));
      return b;
    }));
    const botaoA = (nome, rotulo, fn, pressionado) => {
      const b = document.createElement("button"); b.type = "button"; b.dataset.acao = nome;
      b.setAttribute("aria-label", rotulo); b.title = rotulo; b.textContent = rotulo;
      if (pressionado !== undefined) b.setAttribute("aria-pressed", String(pressionado));
      b.onclick = fn; return b;
    };
    const botoes = [
      botaoA("voltar", "Voltar", () => ir(fim ? atual : atual - 1)),
      botaoA("play", tocando ? "Pausar" : "Tocar", () => (tocando ? pausar() : tocar())),
      botaoA("avancar", "Avançar", () => ir(atual + 1)),
      botaoA("laser", "Laser", () => pegar(ferramenta === "laser" ? null : "laser"), ferramenta === "laser"),
      botaoA("lapis", "Lápis", () => pegar(ferramenta === "lapis" ? null : "lapis"), ferramenta === "lapis"),
      botaoA("texto", "Texto", () => pegar(ferramenta === "texto" ? null : "texto"), ferramenta === "texto"),
      botaoA("desfazer", "Desfazer", desfazer),
    ];
    botoes.at(-1).disabled = unica ? !notas.childElementCount : !criados.length;
    const sairB = botaoA("sair", "Sair", sair); sairB.className = "sair";
    const rotuloSair = document.createElement("span"); rotuloSair.textContent = "Sair"; sairB.replaceChildren(rotuloSair);
    botoes.push(sairB);
    if (ferramenta === "lapis" || ferramenta === "texto") for (const [nome, c] of CORES) {
      const b = document.createElement("button"); b.type = "button"; b.className = "cor"; b.dataset.cor = c;
      b.setAttribute("aria-label", `Cor ${nome}`); b.setAttribute("aria-pressed", String(cor === c));
      const amostra = document.createElement("i"); amostra.style.background = c.slice(0, 7); b.append(amostra);
      b.onclick = () => { cor = c; aplicarFerramenta(); montarBarra(); };
      botoes.push(b);
    }
    barraA.replaceChildren(...botoes.filter(b => !unica || !["play", "avancar"].includes(b.dataset.acao)));
  };
  const aplicarFerramenta = () => {
    const a = areas()[atual]; if (!a || !apresentando) return;
    cor ??= corInicial(a.backgroundColor && a.backgroundColor !== "transparent" ? a.backgroundColor : palco());
    if (unica) {
      captura.className = "captura-apresentacao" + (ferramenta === "laser" ? " laser" : !ferramenta ? " interativa" : "");
      return;
    }
    const z = api().getAppState().zoom.value;
    api().updateScene({ appState: { currentItemStrokeColor: cor, currentItemStrokeWidth: Math.max(1, 5 / z) }, captureUpdate: "NEVER" });
    api().setActiveTool({ type: ferramenta === "lapis" ? "freedraw" : ferramenta === "texto" ? "text" : "selection", locked: !!ferramenta });
    captura.className = "captura-apresentacao" + (ferramenta === "laser" ? " laser" : ferramenta ? " com-ferramenta" : "");
  };
  const pegar = (t) => {
    ferramenta = t;
    if (t && tocando) { pausar(); dizer("Pausado. O play continua daqui."); }
    aplicarFerramenta(); montarBarra(); acordar();
  };
  const desfazer = () => {
    if (unica) { notas.lastElementChild?.remove(); montarBarra(); return; }
    const id = criados.pop(); if (!id) return;
    api().updateScene({ elements: api().getSceneElementsIncludingDeleted().map((e) => (e.id === id || e.containerId === id ? { ...e, isDeleted: true, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) } : e)), captureUpdate: "IMMEDIATELY" });
    montarBarra();
  };
  const avancarProgresso = () => {
    [...progresso.querySelectorAll("b")].forEach((el, i) => {
      el.style.width = fim || i < atual ? "100%" : i > atual ? "0" : `${Math.min(100, (decorrido + (correndo && !document.hidden ? performance.now() - inicioTela : 0)) / (duracao * 10))}%`;
    });
  };
  const tocar = () => {
    if (!apresentando || unica) return;
    if (fim) { tocando = true; return ir(0); }
    ferramenta = null; aplicarFerramenta(); tocando = correndo = true; inicioTela = performance.now();
    clearTimeout(relogio); relogio = setTimeout(() => ir(atual + 1), Math.max(0, duracao * 1000 - decorrido));
    montarBarra(); acordar();
  };
  const pausar = () => { if (correndo) decorrido += performance.now() - inicioTela; tocando = correndo = false; clearTimeout(relogio); montarBarra(); };
  const acordar = () => {
    barraA.classList.remove("oculta"); captura.style.cursor = "";
    clearTimeout(ocioso);
    ocioso = setTimeout(() => { if (apresentando && tocando && !ferramenta) { barraA.classList.add("oculta"); captura.style.cursor = "none"; } }, 3000);
  };

  async function ir(i) {
    const lista = areas(); if (!lista.length || !apresentando) return;
    if (unica) {
      ferramenta = null; aplicarFerramenta(); montarBarra();
      await camera(() => alvoDe(unica), 350);
      return;
    }
    const minha = ++geracao;
    const viva = () => apresentando && minha === geracao;
    clearTimeout(relogio); decorrido = 0; correndo = false;
    if (i >= lista.length) {
      fim = true; tocando = false; ferramenta = null; aplicarFerramenta(); visibilidade();
      await camera(() => alvoDe(caixaDe(lista)), 1500, 0.5);
      if (!viva()) return;
      desenharLinha(1);
      dizer("Fim. Toque numa tela para voltar a ela.", 0); montarBarra(); avancarProgresso(); return;
    }
    const anterior = fim ? -1 : atual;
    fim = false; atual = Math.max(0, i);
    const a = lista[atual], longe = anterior >= 0 && Math.abs(a.y - lista[anterior].y) > 600;
    visibilidade(anterior);
    dizer(`Tela ${atual + 1} de ${lista.length}: ${a.name || ""}`, 1800);
    const vooMs = menosMovimento ? 170 : longe ? 1500 : 1150;
    const linha = (async () => {
      const t0 = performance.now();
      while (viva() && performance.now() - t0 < vooMs + 750) {
        desenharLinha(menosMovimento ? 1 : Math.min(1, (performance.now() - t0) / (vooMs + 750)));
        await new Promise(requestAnimationFrame);
      }
      if (viva()) desenharLinha(1);
    })();
    await camera(() => alvoDe(a), vooMs, longe ? 0.5 : 0.28);
    if (!viva()) return;
    await linha;
    if (!viva()) return;
    visibilidade(); aplicarFerramenta(); montarBarra(); avancarProgresso();
    if (tocando) tocar();
  }

  async function comecar(i = 0) {
    if (apresentando) return;
    if (!areasDoQuadro().length) {
      const elementos = api().getSceneElements();
      if (!elementos.length) { dizer("O quadro está vazio. Desenhe ou insira algo para apresentar.", 4500); return; }
      const [x, y, x2, y2] = getCommonBounds(elementos);
      unica = { x, y, width: Math.max(1, x2 - x), height: Math.max(1, y2 - y) };
    }
    dizer("");
    pagina.classList.toggle("unica", !!unica);
    const s = api().getAppState();
    antes = {
      api: api(), tema: s.theme, scrollX: s.scrollX, scrollY: s.scrollY, zoom: s.zoom.value, fundo: s.viewBackgroundColor, cheia: cheia(),
      corLapis: s.currentItemStrokeColor, larguraLapis: s.currentItemStrokeWidth,
      ferramenta: s.activeTool?.type ?? "selection", travada: !!s.activeTool?.locked,
    };
    conhecidos = new Set(api().getSceneElementsIncludingDeleted().map((e) => e.id));
    criados = []; cor = null; ferramenta = null; fim = false;
    apresentando = true; geracao++;
    window.lousaApresentacao = { ativa: true, fundo: antes.fundo, corLapis: antes.corLapis, larguraLapis: antes.larguraLapis, scrollX: antes.scrollX, scrollY: antes.scrollY, zoom: antes.zoom };
    pagina.classList.add("apresentando");
    captura.hidden = laserTela.hidden = barraA.hidden = false;
    progresso.hidden = !!unica;
    api().updateScene({ appState: { viewBackgroundColor: palco(), selectedElementIds: {} }, captureUpdate: "NEVER" });
    if (!antes.cheia) {
      const m = moldura(); try { await m.requestFullscreen(); } catch { if (apresentando) m.classList.add("cheia"); }
      // Saiu antes de a tela cheia abrir: não deixar a pessoa presa nela.
      if (!apresentando && m.ownerDocument.fullscreenElement === m) await m.ownerDocument.exitFullscreen().catch(() => {});
    }
    if (!apresentando) return;
    tocando = !unica; atual = i; montarBarra(); acordar(); await ir(i);
  }

  // O motor já prende à área o que nasce dentro dela. Prender de novo aqui usava a tela atual, não a do risco,
  // e o que ia para a área errada era recortado e sumia.
  const verNovos = () => {
    const novos = api().getSceneElements().filter((e) => !conhecidos.has(e.id) && e.type !== "frame");
    for (const e of novos) { conhecidos.add(e.id); if (!e.containerId) criados.push(e.id); }
    return novos.length > 0;
  };

  async function sair() {
    if (!apresentando) return;
    apresentando = false; geracao++; tocando = false; ferramenta = null;
    clearTimeout(relogio); cancelarVoo?.();
    verNovos();
    // O quadro pode ter mudado por outra janela: o que era do quadro de antes nunca é escrito no novo.
    const mesmo = api() === antes.api;
    if (!mesmo) window.lousaApresentacao = { ativa: false };
    api().setElementRenderOverrides(new Map());
    notas.replaceChildren(); entrada.remove(); traco = null;
    if (mesmo) api().updateScene({
      appState: { viewBackgroundColor: antes.fundo, currentItemStrokeColor: antes.corLapis, currentItemStrokeWidth: antes.larguraLapis },
      captureUpdate: "NEVER",
    });
    api().setActiveTool({ type: antes.ferramenta === "freedraw" || antes.ferramenta === "text" ? antes.ferramenta : "selection", locked: antes.travada });
    captura.hidden = laserTela.hidden = progresso.hidden = barraA.hidden = aviso.hidden = true;
    desenharLinha(1);
    if (mesmo) await camera(antes, 1100);
    unica = null; pagina.classList.remove("apresentando", "unica");
    window.lousaApresentacao = { ativa: false };
    const m = moldura();
    if (!antes.cheia && cheia()) { if (m.ownerDocument.fullscreenElement === m) await m.ownerDocument.exitFullscreen().catch(() => {}); m.classList.remove("cheia"); }
    if (criados.length) dizer("O que você riscou ficou nos quadros.");
    botao.focus(); refrescarRodape(); desenharLinha(1);
  }
  botao.addEventListener("click", () => comecar(0));

  setInterval(() => {
    if (!apresentando) return;
    if (api() !== antes.api) { sair(); return; }
    const tema = api().getAppState().theme;
    if (tema !== antes.tema) { // tema trocado no meio, também pelo modo automático: o fundo acompanha
      antes.tema = tema;
      api().updateScene({ appState: { viewBackgroundColor: palco() }, captureUpdate: "NEVER" }); desenharLinha(1);
    }
    if (!unica && verNovos()) { visibilidade(); montarBarra(); }
    avancarProgresso();
  }, 250);
  area.addEventListener("contextmenu", (e) => { if (apresentando) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener("resize", reenquadrar);
  addEventListener("orientationchange", () => setTimeout(reenquadrar, 60));

  let toqueX = null;
  // Na tela única, lápis e texto ficam em uma camada temporária, inclusive sobre cartões.
  const notas = document.createElementNS(NS, "svg");
  notas.classList.add("anotacoes-unicas"); area.append(notas);
  const entrada = document.createElement("input");
  entrada.className = "texto-unico"; entrada.setAttribute("aria-label", "Texto da apresentação");
  let traco = null;
  entrada.onkeydown = (e) => {
    if (e.key === "Escape") entrada.value = "";
    if (e.key === "Enter" || e.key === "Escape") entrada.blur();
  };
  entrada.onblur = () => {
    if (entrada.value.trim() && unica && apresentando) {
      const texto = document.createElementNS(NS, "text");
      texto.setAttribute("x", entrada.offsetLeft); texto.setAttribute("y", entrada.offsetTop + 20);
      texto.setAttribute("fill", cor); texto.setAttribute("font-size", 20); texto.textContent = entrada.value;
      notas.append(texto); montarBarra();
    }
    entrada.remove();
  };
  captura.addEventListener("pointerdown", (e) => {
    toqueX = e.clientX; acordar();
    if (!unica || e.button) return;
    if (ferramenta === "lapis") {
      captura.setPointerCapture(e.pointerId);
      traco = document.createElementNS(NS, "path");
      traco.setAttribute("d", "M" + e.offsetX + " " + e.offsetY + "l0 0");
      traco.setAttribute("stroke", cor); traco.setAttribute("stroke-width", 4);
      traco.setAttribute("stroke-linecap", "round"); traco.setAttribute("fill", "none"); notas.append(traco);
    } else if (ferramenta === "texto") {
      e.preventDefault(); // Impede que o clique na captura retire o foco do campo recém-aberto.
      entrada.value = ""; area.append(entrada);
      entrada.style.left = Math.min(e.offsetX, area.clientWidth - entrada.offsetWidth) + "px";
      entrada.style.top = Math.min(e.offsetY, area.clientHeight - entrada.offsetHeight) + "px";
      entrada.focus();
    }
  });
  captura.addEventListener("pointercancel", () => { traco = null; toqueX = null; });
  captura.addEventListener("pointerup", (e) => {
    if (unica) { if (traco) { traco = null; montarBarra(); } return; }
    if (e.button || ferramenta === "laser" || toqueX === null) return;
    const dx = e.clientX - toqueX; toqueX = null;
    if (fim) {
      const s = api().getAppState(), px = e.offsetX / s.zoom.value - s.scrollX, py = e.offsetY / s.zoom.value - s.scrollY;
      const i = areas().findIndex((a) => px >= a.x && px <= a.x + a.width && py >= a.y && py <= a.y + a.height);
      if (i >= 0) ir(i); return;
    }
    ir(atual + (dx < -40 ? 1 : dx > 40 ? -1 : 1));
  });
  const rastro = []; let rastreando = false;
  captura.addEventListener("pointermove", (e) => {
    acordar();
    if (traco) traco.setAttribute("d", traco.getAttribute("d") + "L" + e.offsetX + " " + e.offsetY);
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
      rastreando = rastro.length > 0;
      if (rastreando) requestAnimationFrame(desenha);
    };
    if (!rastreando) desenha(); // um laço só, por mais que o ponteiro ande
  });

  const tecla = (e) => {
    if (!apresentando) return;
    const s = api().getAppState();
    if (s.editingTextElement || e.target === entrada) return; // escrevendo: o Esc é do campo de texto, que fecha e guarda o que foi escrito
    const editando = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? "") || document.activeElement?.isContentEditable;
    if (editando && e.key !== "Escape") return;
    const k = e.key.toLowerCase();
    const mapa = { arrowright: () => ir(atual + 1), pagedown: () => ir(atual + 1), " ": () => ir(atual + 1), arrowleft: () => ir(fim ? atual : atual - 1), pageup: () => ir(fim ? atual : atual - 1), home: () => ir(0), end: () => ir(areas().length), p: () => (tocando ? pausar() : tocar()), l: () => pegar(ferramenta === "laser" ? null : "laser"), d: () => pegar(ferramenta === "lapis" ? null : "lapis"), t: () => pegar(ferramenta === "texto" ? null : "texto") };
    const emBotao = /BUTTON/.test(document.activeElement?.tagName ?? "");
    if (e.key === "Tab" || (emBotao && (e.key === "Enter" || e.key === " "))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if ((e.ctrlKey || e.metaKey) && k === "z" && !e.shiftKey) { desfazer(); return; }
    if (e.key === "Escape") { ferramenta ? pegar(null) : sair(); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && mapa[k]) { acordar(); mapa[k](); }
  };
  addEventListener("keydown", tecla, true);
  try { moldura().ownerDocument.addEventListener("keydown", tecla, true); } catch { /* fora do Painel */ }
  addEventListener("pointermove", acordar);
  moldura().ownerDocument.addEventListener("fullscreenchange", () => {
    if (!apresentando || !antes) return;
    if (!antes.cheia && !cheia()) sair(); else setTimeout(reenquadrar, 60);
  });
  document.addEventListener("visibilitychange", () => { 
    if (!apresentando) return;
    if (document.hidden) { retomar = tocando; if (tocando) pausar(); } else if (retomar) { retomar = false; if (!voando) tocar(); else tocando = true; }
  });

  let assinatura = "";
  const ciclo = () => {
    const lista = areas(), s = api()?.getAppState();
    const nova = lista.map((a) => [a.id, a.name, a.x, a.y, a.width, a.height].join(":")).join("|") + (s ? `|${s.scrollX}|${s.scrollY}|${s.zoom.value}|${area.clientWidth}x${area.clientHeight}` : "");
    try {
      if (nova !== assinatura) {
        assinatura = nova;
        if (!apresentando) refrescarRodape();
        desenharLinha(1);
      }
    } catch { assinatura = ""; }
    requestAnimationFrame(ciclo);
  };
  refrescarRodape(); ciclo();
};
setInterval(montar, 500);
