/* global KeyboardEvent, Path2D, PointerEvent, addEventListener, document, innerHeight, performance, removeEventListener, requestAnimationFrame, setInterval, setTimeout, window */
import "./processo.css";
import { editarCampos } from "./editar-processo.js";
import { apresentarProcesso } from "./apresentacao-processo.js";
import { atualizarEscala, ajustarEscala } from "./escala-processo.js";
// Processo na Lousa: fases no alto, raias ao lado, etapas ligadas por setas, selos e pontos de atenção.
// Tudo é item comum do editor (retângulo, texto, seta, área); o papel de cada um fica em customData.processo.
// Selos, número do ponto e marca-texto das setas não são itens: são pintados junto com o dono, e por isso nunca se soltam dele.
{
  const api = () => window.lousaAPI;
  const sorte = () => Math.floor(Math.random() * 2 ** 31), novoId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  const P = (e) => e?.customData?.processo, tipo = (e) => P(e)?.tipo;
  const vivos = () => api().getSceneElements(), achar = (id) => vivos().find((e) => e.id === id);

  /* ---------- Aparência ---------- */
  const SELOS = {
    digital: { nome: "Digital", dica: "robô ou sistema executa", n: 1, cor: "#1f8a4c", letra: "#ffffff", fundo: "#e4f5eaff", borda: "#1f8a4cff" },
    assistida: { nome: "Assistida", dica: "manual, com apoio do sistema", n: 2, cor: "#f2b705", letra: "#1b2540", fundo: "#fff5d1ff", borda: "#b98900ff" },
    onerosa: { nome: "Onerosa", dica: "manual, com digitação ou conferência", n: 3, cor: "#d9480f", letra: "#ffffff", fundo: "#fde6dbff", borda: "#d9480fff" },
    cliente: { nome: "Cliente participa", cor: "#0131ff" },
    gargalo: { nome: "Gargalo manual", cor: "#12151f" },
  };
  const LIMPA = { fundo: "#ffffffff", borda: "#46557aff" }, LETRA = "#1b2540ff", BRANCA = "#ffffffff";
  const FASES = ["#0131ffff", "#2a3fb0ff", "#101c6bff"], RAIAS = [["#1d3b8bff", "#e3eafc"], ["#0f766eff", "#d9f1ee"], ["#6d3fa0ff", "#efe6f8"], ["#475569ff", "#e8ecf1"], ["#9a4a14ff", "#fbeadd"]];
  const cicla = (lista, i) => lista[i % lista.length];
  const M = 32, ROTULO = 46, LARGA = 200, ALTA = 112, VAO = 44, FOLGA = 26, FASE = 46, CARTAO = 212;

  /* ---------- Itens ---------- */
  const base = (type, x, y, width, height, papel, mais) => ({
    id: novoId(), type, x, y, width, height, angle: 0, strokeColor: "transparent", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid", roughness: 0, opacity: 100,
    groupIds: [], frameId: null, index: null, roundness: null, seed: sorte(), version: 1, versionNonce: sorte(), isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: false,
    customData: { processo: papel }, ...mais,
  });
  const escrito = (dono, texto, fontSize, cor, negrito, mais) => {
    const t = base("text", dono.x, dono.y, 10, fontSize * 1.15, undefined, {
      strokeColor: cor, strokeWidth: 1, text: texto, originalText: texto, fontSize, fontFamily: 2, textAlign: "center", verticalAlign: "middle", containerId: dono.id, autoResize: true, lineHeight: 1.15, angle: dono.angle,
      customData: negrito ? { negrito: true } : undefined, frameId: dono.frameId, ...mais,
    });
    dono.boundElements = [...(dono.boundElements ?? []), { type: "text", id: t.id }];
    return [dono, t];
  };
  const novaEtapa = (f, x, y, texto, selo) => {
    const s = SELOS[selo] ?? LIMPA;
    return escrito(base("rectangle", x, y, LARGA, ALTA, { tipo: "etapa", chave: novoId(), ...(SELOS[selo] && { esforco: selo }) }, { frameId: f, roundness: { type: 3 }, backgroundColor: s.fundo, strokeColor: s.borda }), texto, 16, LETRA);
  };
  const novoMarco = (f, x, y, texto) => escrito(base("rectangle", x, y, LARGA, 44, { tipo: "marco", chave: novoId() }, { frameId: f, roundness: { type: 2 }, backgroundColor: "#0131ffff" }), texto, 15, BRANCA, true);
  const novoCartao = (f, etapa, n, texto) => escrito(base("rectangle", 0, 0, CARTAO, 66, { tipo: "cartao", chave: P(etapa).chave, etapa: etapa.id, n }, { frameId: f, roundness: { type: 3 }, backgroundColor: "#12151fff", strokeColor: "#5b6478ff", strokeWidth: 1 }), texto, 16, BRANCA, true);
  const novaFase = (f, i, x, texto) => escrito(base("rectangle", x, 0, 300, FASE, { tipo: "fase", chave: novoId() }, { frameId: f, backgroundColor: cicla(FASES, i) }), texto, 18, BRANCA, true);
  const novaRaia = (f, i, y, texto) => {
    const chave = novoId();
    return [novaFaixa(f, i, y, chave), ...escrito(base("rectangle", 0, y, 130, ROTULO, { tipo: "raia", chave, cor: i }, { frameId: f, angle: (3 * Math.PI) / 2, roundness: { type: 3 }, backgroundColor: cicla(RAIAS, i)[0] }), texto, 17, BRANCA, true)];
  };
  const novaFaixa = (f, i, y, chave) => base("rectangle", 0, y, 600, 130, { tipo: "faixa", chave }, { frameId: f, locked: true, backgroundColor: cicla(RAIAS, i)[1], strokeWidth: 1 });
  const novaLegenda = (f, selo) => escrito(base("rectangle", 0, 0, 200, 30, { tipo: "legenda", selo }, { frameId: f }), SELOS[selo].nome + (SELOS[selo].dica ? `: ${SELOS[selo].dica}` : ""), 15, "#000001", false, { textAlign: "left" });

  // Lado por onde a seta sai ou chega: ponto fixo no meio da borda, um pouco para fora.
  // Lado já usado por outra seta: a próxima sai mais para o canto, e as duas não se confundem.
  const VAGAS = [0.5001, 0.25, 0.75, 0.375, 0.625, 0.15, 0.85, 0.31, 0.69], vaga = (n) => VAGAS[(n ?? 0) % VAGAS.length];
  const PONTO = { d: (e, n) => [1 + 5 / e.width, vaga(n)], e: (e, n) => [-5 / e.width, vaga(n)], b: (e, n) => [vaga(n), 1 + 5 / e.height], c: (e, n) => [vaga(n), -5 / e.height] };
  const ladoFixo = ([x, y]) => (x > 1 ? "d" : x < 0 ? "e" : y > 1 ? "b" : "c");
  const usos = (lista) => { // quantas setas já estão em cada lado de cada etapa
    const conta = {};
    for (const s of lista) if (s.type === "arrow" && !s.isDeleted) for (const b of [s.startBinding, s.endBinding]) if (b?.fixedPoint) { const k = b.elementId + ladoFixo(b.fixedPoint); conta[k] = (conta[k] ?? 0) + 1; }
    return conta;
  };
  const meio = (e) => [e.x + e.width / 2, e.y + e.height / 2];
  const lados = (a, b) => {
    const [ax, ay] = meio(a), [bx, by] = meio(b), sobe = by < ay, mesma = Math.abs(ay - by) < Math.min(a.height, b.height) / 2;
    if (mesma) return b.x >= a.x + a.width ? ["d", "e"] : bx > ax ? ["c", "c"] : ["b", "b"];
    if (Math.abs(ax - bx) < a.width / 2) return sobe ? ["c", "b"] : ["b", "c"];
    if (bx > ax) return ["d", sobe ? "b" : "c"];
    return [sobe ? "c" : "b", sobe ? "b" : "c"];
  };
  const novaSeta = (f, a, b, ls, tracejada, usados = {}) => {
    const [la, lb] = ls ?? lados(a, b), pa = PONTO[la](a, usados[a.id + la]), pb = PONTO[lb](b, usados[b.id + lb]), x = a.x + pa[0] * a.width, y = a.y + pa[1] * a.height, w = b.x + pb[0] * b.width - x, h = b.y + pb[1] * b.height - y;
    const s = base("arrow", x, y, Math.abs(w), Math.abs(h), { tipo: "seta" }, {
      frameId: f, strokeColor: "#334155", strokeStyle: tracejada ? "dashed" : "solid", elbowed: true, points: [[0, 0], [w, h]], fixedSegments: null, startIsSpecial: null, endIsSpecial: null,
      startBinding: { elementId: a.id, mode: "orbit", fixedPoint: pa }, endBinding: { elementId: b.id, mode: "orbit", fixedPoint: pb }, startArrowhead: null, endArrowhead: "triangle", polygon: false,
    });
    for (const e of [a, b]) e.boundElements = [...(e.boundElements ?? []), { type: "arrow", id: s.id }];
    return s;
  };

  /* ---------- Leitura do processo ---------- */
  const ehQuadro = (e) => tipo(e) === "quadro" && e.type === "frame" && !e.isDeleted;
  const doQuadro = (f) => vivos().filter((e) => e.frameId === f);
  const comum = (e) => !P(e) || !!P(e).comum; // desenhado à mão pela pessoa: entra no alinhamento, mas mantém o tamanho
  const ehPasso = (e) => !!e && !e.isDeleted && !e.locked && !!e.frameId && (tipo(e) === "etapa" || tipo(e) === "marco" || (!P(e) && ["rectangle", "diamond", "ellipse", "stickynote"].includes(e.type)));
  const noProcesso = (e) => ehPasso(e) && ehQuadro(achar(e.frameId));
  const textoDe = (e, lista = vivos()) => { const id = e.boundElements?.find((b) => b.type === "text")?.id; return id ? lista.find((t) => t.id === id && !t.isDeleted) : undefined; };
  const numeroDe = (e, lista) => /^\s*(\d{1,3})\b/.exec(textoDe(e, lista)?.originalText ?? "")?.[1];
  // Na cópia de um processo inteiro os ids mudam e a chave não: o cartão acha a etapa da própria área.
  const ehDona = (e) => tipo(e) === "etapa" || tipo(e) === "marco";
  const par = (cartao, etapas) => etapas.find((e) => e.id === P(cartao).etapa && e.frameId === cartao.frameId) ?? etapas.find((e) => e.frameId === cartao.frameId && P(e)?.chave === P(cartao).chave);
  const cartaoDe = (etapa, lista) => {
    const { chave } = P(etapa) ?? {};
    if (!chave) return undefined;
    for (const c of lista) if (tipo(c) === "cartao" && !c.isDeleted && c.frameId === etapa.frameId && P(c).chave === chave && (P(c).etapa === etapa.id || !lista.some((e) => e.id === P(c).etapa && e.frameId === etapa.frameId && !e.isDeleted))) return c;
    return undefined;
  };

  /* ---------- Gravar ---------- */
  const inserir = (novos, captureUpdate, appState) => {
    const lista = [...api().getSceneElementsIncludingDeleted()], f = novos.find((e) => e.frameId)?.frameId, i = lista.findIndex((e) => e.id === f);
    // Faixas embaixo de tudo na área; o resto logo antes dela, na ordem do editor.
    const fundo = novos.filter((e) => tipo(e) === "faixa"), resto = novos.filter((e) => tipo(e) !== "faixa"), chao = lista.findIndex((e) => e.frameId === f);
    if (i < 0) lista.push(...fundo, ...resto); else { lista.splice(i, 0, ...resto); lista.splice(chao < 0 ? i : chao, 0, ...fundo); }
    api().updateScene({ elements: lista, appState, captureUpdate });
  };
  let junto = false; // várias mudanças que a pessoa vê como uma só: um passo de desfazer
  const deUmaVez = (faz) => { junto = true; try { faz(); } finally { junto = false; } fechaPasso(); };
  const trocar = (mudancas, captureUpdate) => {
    const elements = api().getSceneElementsIncludingDeleted().map((e) => (mudancas.has(e.id) ? { ...e, ...mudancas.get(e.id), version: e.version + 1, versionNonce: sorte(), updated: Date.now() } : e));
    api().updateScene({ elements, captureUpdate: junto ? "EVENTUALLY" : captureUpdate });
  };
  const fechaPasso = () => { if (junto) return; api().motor().fecha(); api().updateScene({ elements: api().getSceneElementsIncludingDeleted() }); }; // tudo o que mudou desde o passo anterior vira um passo só
  const escolher = (id) => ({ selectedElementIds: { [id]: true }, selectedGroupIds: {}, editingGroupId: null, selectedLinearElement: null });
  const editar = (id) => {
    api().updateScene({ appState: escolher(id), captureUpdate: "EVENTUALLY" });
    setTimeout(() => document.dispatchEvent(Object.assign(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }), { doPostIt: true })), 30);
  };

  /* ---------- Reorganizar ---------- */
  const longe = (v, a, b) => (v < a ? a - v : v > b ? v - b : 0);
  const perto = (lista, dist) => lista.reduce((m, x) => (m === null || dist(x) < dist(m) ? x : m), null);
  const segura = (e, q) => tipo(q) === "quadro" && (tipo(e) === "raia" ? doQuadro(q.id).some((x) => tipo(x) === "faixa" && P(x).chave === P(e).chave && segura(x, q)) : tipo(e) === "faixa") && (tipo(e) === "raia" || e.x < q.x + q.width && e.x + e.width > q.x && e.y < q.y + q.height && e.y + e.height > q.y);
  const completar = (f) => { // toda raia tem uma faixa só; faixa sem raia sai
    const soltas = new Map(); // nome de raia que se soltou da área, com o fundo ainda nela: volta
    for (const x of doQuadro(f)) {
      if (tipo(x) !== "faixa" || doQuadro(f).some((r) => tipo(r) === "raia" && P(r).chave === P(x).chave)) continue;
      const r = perto(vivos().filter((e) => tipo(e) === "raia" && !e.frameId && P(e).chave === P(x).chave), (e) => Math.abs(meio(e)[1] - meio(x)[1])), txt = r && textoDe(r);
      if (r) soltas.set(r.id, { frameId: f });
      if (txt) soltas.set(txt.id, { frameId: f });
    }
    if (soltas.size) trocar(soltas, "EVENTUALLY");
    const itens = doQuadro(f), raias = itens.filter((e) => tipo(e) === "raia").sort((a, b) => meio(a)[1] - meio(b)[1]), faixas = itens.filter((e) => tipo(e) === "faixa"), usadas = new Set(), novas = [], muda = new Map();
    raias.forEach((r) => {
      const fx = faixas.find((x) => P(x).chave === P(r).chave && !usadas.has(x.id));
      if (fx) return usadas.add(fx.id);
      const chave = novoId();
      muda.set(r.id, { customData: { ...r.customData, processo: { ...P(r), chave, lugar: undefined } } });
      novas.push(novaFaixa(f, P(r).cor ?? 0, meio(r)[1] - 65, chave));
    });
    for (const x of faixas) if (!usadas.has(x.id)) muda.set(x.id, { isDeleted: true });
    // Fundo que se soltou da área e ficou preso por baixo dela sai: a raia já tem o seu.
    const quadro = achar(f);
    for (const x of vivos()) if (tipo(x) === "faixa" && !x.frameId && raias.some((r) => P(r).chave === P(x).chave) && segura(x, quadro)) muda.set(x.id, { isDeleted: true });
    if (muda.size) trocar(muda, "EVENTUALLY");
    if (novas.length) inserir(novas, "EVENTUALLY");
  };
  // Leva o cartão, com o texto, para a fileira do processo onde a etapa está.
  const levarCartao = (c, e, muda, fila = new Map()) => {
    const q = achar(e.frameId), t = textoDe(c), la = vivos().filter((x) => x.frameId === q.id && tipo(x) === "cartao" && x.id !== c.id), x = fila.get(q.id) ?? (la.length ? Math.max(...la.map((k) => k.x + k.width)) + 18 : q.x + M), y = la[0]?.y ?? q.y + 90;
    fila.set(q.id, x + c.width + 18);
    muda.set(c.id, { frameId: q.id, x, y, customData: { ...c.customData, processo: { ...P(c), etapa: e.id, chave: P(e).chave } } });
    if (t) muda.set(t.id, { frameId: q.id, x: t.x + x - c.x, y: t.y + y - c.y });
  };
  // Cartão e etapa: cada etapa com a sua chave, e cartão que mudou de dona acompanha. Cartão sem etapa nunca é apagado.
  const cartaoSolto = (lista) => lista.filter((c) => tipo(c) === "cartao" && !c.frameId);
  const precisaReligar = (quadros, lista) => { // etapa repetida na mesma área, ou cartão solto cuja etapa está em uma delas
    const vistas = new Set();
    for (const e of lista) if (ehDona(e) && e.frameId) { const k = e.frameId + P(e).chave; if (vistas.has(k)) return true; vistas.add(k); }
    return cartaoSolto(lista).some((c) => quadros.some((q) => vistas.has(q.id + P(c).chave) && !lista.some((x) => tipo(x) === "cartao" && x.frameId === q.id && P(x).chave === P(c).chave)));
  };
  const religar = (f) => {
    const tudo = vivos(), itens = tudo.filter((e) => e.frameId === f), donas = itens.filter(ehDona), cartoes = itens.filter((e) => tipo(e) === "cartao"), muda = new Map(), chaves = new Set();
    const papel = (e, c) => muda.set(e.id, { ...muda.get(e.id), customData: { ...e.customData, processo: { ...P(e), ...c } } });
    const comCartao = new Set(), sobra = [];
    for (const c of cartoes) { const e = par(c, donas); if (e && !comCartao.has(e.id)) comCartao.add(e.id); else if (e) sobra.push(c); }
    for (const e of donas) { // etapa duplicada ganha chave própria, e fica com o cartão duplicado junto, se houver
      const repetida = chaves.has(P(e).chave) || cartoes.some((c) => P(c).chave === P(e).chave && par(c, donas) !== e);
      chaves.add(P(e).chave);
      if (!repetida) continue;
      const chave = novoId(), i = comCartao.has(e.id) ? -1 : sobra.findIndex((c) => P(c).chave === P(e).chave);
      papel(e, { chave });
      if (i >= 0) papel(sobra.splice(i, 1)[0], { chave, etapa: e.id });
      else for (const c of cartoes) if (par(c, donas) === e) papel(c, { chave, etapa: e.id });
    }
    const fila = new Map();
    for (const c of cartoes) { // a etapa foi levada para outro processo: o cartão vai junto
      const e = !par(c, donas) && tudo.find((x) => x.id === P(c).etapa && ehDona(x) && x.frameId && x.frameId !== f && ehQuadro(achar(x.frameId)));
      if (e && !cartaoDe(e, tudo)) levarCartao(c, e, muda, fila);
    }
    for (const c of cartaoSolto(tudo)) { // colado junto com a etapa, mas fora da área
      const e = donas.find((x) => P(x).chave === P(c).chave && !comCartao.has(x.id) && !muda.has(x.id));
      if (e && !muda.has(c.id)) { comCartao.add(e.id); levarCartao(c, e, muda, fila); }
    }
    for (const t of tudo) if (t.containerId && !muda.has(t.id)) { const d = cartoes.find((c) => c.id === t.containerId); if (d && !muda.has(d.id) && t.frameId !== f) muda.set(t.id, { frameId: f }); }
    if (muda.size) trocar(muda, "EVENTUALLY");
  };
  // Processo que cresceu empurra o que estava depois dele, em vez de cobrir.
  const abrirEspaco = (f, antes, m) => {
    const q = achar(f), todos = vivos(), dx = q.x + q.width - antes.x2, dy = q.y + q.height - antes.y2;
    for (const [dist, eixo] of [[dy, "y"], [dx, "x"]]) {
      if (dist <= 0) continue;
      const lado = eixo === "y" ? "height" : "width", outro = eixo === "y" ? "x" : "y", compr = eixo === "y" ? "width" : "height", fim = eixo === "y" ? antes.y2 : antes.x2, blocos = new Map();
      for (const e of todos) {
        if (e.id === f || e.frameId === f || (e.type === "text" && e.containerId) || (e.type === "arrow" && (e.startBinding || e.endBinding))) continue;
        const k = e.type === "frame" ? e.id : e.frameId ?? e.groupIds.at(-1) ?? e.id, b = blocos.get(k) ?? { itens: [], a: Infinity, f: -Infinity, i: Infinity, z: -Infinity };
        b.itens.push(e);
        if (!e.frameId) { b.a = Math.min(b.a, e[eixo]); b.f = Math.max(b.f, e[eixo] + e[lado]); b.i = Math.min(b.i, e[outro]); b.z = Math.max(b.z, e[outro] + e[compr]); }
        blocos.set(k, b);
      }
      // Só anda o que o processo alcança, e o que cada um deles alcançar em seguida.
      const parados = new Set([...blocos.values()].filter((b) => b.a >= fim - 1)), andam = [], tocados = [{ i: q[outro], z: q[outro] + q[compr], f: fim, d: 40 }];
      for (let t = tocados.pop(); t; t = tocados.pop()) for (const b of [...parados]) if (b.a >= t.f - 1 && b.a < t.f + dist + t.d && b.i < t.z && b.z > t.i) { parados.delete(b); andam.push(b); tocados.push({ ...b, d: 0 }); }
      const vao = new Set(andam.flatMap((b) => b.itens.map((e) => e.id))), refazer = new Set(), anda = (e) => m.cena.mutateElement(e, { [eixo]: e[eixo] + dist });
      for (const s of todos) { // seta presa só no que andou vai inteira, com as curvas dela; presa também no que ficou, é refeita
        const pontas = s.type === "arrow" ? [s.startBinding, s.endBinding].filter(Boolean).map((b) => b.elementId) : [];
        if (!pontas.some((id) => vao.has(id))) continue;
        const ficou = pontas.find((id) => !vao.has(id));
        if (ficou) refazer.add(ficou); else { anda(s); const t = textoDe(s, todos); if (t) anda(t); }
      }
      for (const b of andam) for (const e of b.itens) { anda(e); const t = textoDe(e, todos); if (t) anda(t); }
      for (const id of refazer) { const e = achar(id); if (e) m.setas(e); }
    }
  };
  // O comando da barra só translada as etapas. Os títulos e os caminhos manuais
  // continuam vinculados, sem reconstruir a grade nem redimensionar o quadro.
  const alinhar = (f) => {
    const a = api(), q = achar(f);
    if (!ehQuadro(q) || q.locked || a.getAppState().viewModeEnabled) return;
    const itens = doQuadro(f), fases = itens.filter((e) => tipo(e) === "fase");
    const faixas = itens.filter((e) => tipo(e) === "faixa"), celulas = new Map();
    for (const e of itens) {
      if (!ehPasso(e) || comum(e) || e.groupIds.length) continue;
      const [x, y] = meio(e);
      const fase = perto(fases, (g) => longe(x, g.x, g.x + g.width));
      const faixa = perto(faixas, (r) => longe(y, r.y, r.y + r.height));
      const chave = [fase?.id, faixa?.id].join("/");
      if (!celulas.has(chave)) celulas.set(chave, { fase, faixa, etapas: [] });
      celulas.get(chave).etapas.push(e);
    }
    const m = a.motor(), movidas = [];
    for (const { fase, faixa, etapas } of celulas.values()) {
      etapas.sort((a, b) => meio(a)[0] - meio(b)[0]);
      const sobra = fase ? fase.width - etapas.reduce((s, e) => s + e.width, 0) : 0;
      // Se não couberem lado a lado, mantém a distribuição manual nesse eixo.
      if (etapas.length > 1 && sobra <= 0) continue;
      const espaco = sobra / (etapas.length + 1);
      let x = (fase?.x ?? 0) + espaco;
      for (const e of etapas) {
        const dx = fase && sobra >= 0 ? x - e.x : 0;
        const dy = faixa && faixa.height >= e.height ? meio(faixa)[1] - meio(e)[1] : 0;
        x += e.width + espaco;
        if (Math.abs(dx) + Math.abs(dy) < 0.01) continue;
        const t = textoDe(e, itens);
        for (const item of t ? [e, t] : [e]) m.cena.mutateElement(item, { x: item.x + dx, y: item.y + dy });
        movidas.push(e);
      }
    }
    for (const e of movidas) m.setas(e);
    if (movidas.length) fechaPasso();
  };

  // Montagem e expansão ao criar novos itens. Não é o comando da barra.
  const organizar = (f, inicial = false) => {
    api().updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {}, editingGroupId: null, selectedLinearElement: null } });
    completar(f);
    religar(f);
    const m = api().motor(), quadro = achar(f), antes = { x2: quadro.x + quadro.width, y2: quadro.y + quadro.height }, itens = doQuadro(f), de = (t) => itens.filter((e) => tipo(e) === t), mut = (e, c) => m.cena.mutateElement(e, c), papel = (e, c) => mut(e, { customData: { ...e.customData, processo: { ...P(e), ...c } } });
    const refaz = (e, c) => { mut(e, c); const t = textoDe(e, itens); if (t) m.texto(t, e); };
    const X = quadro.x, Y = quadro.y, faixas = de("faixa"), raias = de("raia").sort((a, b) => meio(a)[1] - meio(b)[1]), fases = de("fase").sort((a, b) => a.x - b.x);
    // 0. Desenho da pessoa que cerca etapas é moldura, e item agrupado ou solto acompanha a etapa mais próxima.
    const dentro = (a, b) => a !== b && b.x > a.x - 4 && b.x + b.width < a.x + a.width + 4 && b.y > a.y - 4 && b.y + b.height < a.y + a.height + 4;
    const possiveis = itens.filter(ehPasso), molduras = [], passos = [], grupos = new Map();
    for (const e of possiveis) if (!P(e) && possiveis.some((b) => dentro(e, b) && b.width * b.height < e.width * e.height)) molduras.push(e);
    for (const e of possiveis.filter((x) => !molduras.includes(x)).sort((a, b) => !!P(b) - !!P(a) || b.width * b.height - a.width * a.height)) {
      const g = e.groupIds.at(-1);
      if (g && grupos.has(g) && !P(e)) continue; // desenho agrupado acompanha a etapa, ou o maior do grupo
      if (g && !grupos.has(g)) grupos.set(g, e);
      passos.push(e);
    }
    const era = new Map(passos.map((e) => [e.id, [e.x, e.y, e.width, e.height]])), volta = molduras.map((e) => {
      const d = passos.filter((b) => dentro(e, b));
      return { e, d, folga: d.length && [Math.min(...d.map((b) => b.x)) - e.x, Math.min(...d.map((b) => b.y)) - e.y, e.x + e.width - Math.max(...d.map((b) => b.x + b.width)), e.y + e.height - Math.max(...d.map((b) => b.y + b.height))].map((v) => Math.min(Math.max(v, 8), 60)) };
    });
    const soltos = itens.filter((e) => !P(e) && !passos.includes(e) && !molduras.includes(e) && !(e.type === "text" && e.containerId) && !(e.startBinding || e.endBinding)).map((e) => {
      const [x, y] = e.points ? [e.x + e.points.at(-1)[0] / 2, e.y + e.points.at(-1)[1] / 2] : meio(e), dono = grupos.get(e.groupIds.at(-1)) ?? perto(passos, (b) => longe(x, b.x, b.x + b.width) + longe(y, b.y, b.y + b.height));
      return { e, dono };
    });
    // 1. De quem é cada etapa: vale a grade da última arrumação, e não onde o título acabou de ser arrastado.
    const central = (v, padrao) => (v.length ? v.sort((a, b) => a - b)[Math.floor(v.length / 2)] : padrao), guardados = passos.filter((e) => P(e)?.lugar);
    const X0 = central(guardados.map((e) => e.x - P(e).lugar.x), X), Y0 = central(guardados.map((e) => e.y - P(e).lugar.y), Y); // a área pode ter sido aumentada pela esquerda ou por cima
    const vao = (e) => { const l = P(e).lugar; return l && Math.abs(l.w - e.width) < 1 ? [X0 + l.x, X0 + l.x + l.w] : [e.x, e.x + e.width]; };
    const onde = new Map(passos.map((e) => {
      const [cx, cy] = meio(e), l = P(e)?.lugar, parado = l && Math.abs(X0 + l.x - e.x) < 1 && Math.abs(Y0 + l.y - e.y) < 1;
      const fx = perto(faixas, (r) => longe(cy, r.y, r.y + r.height)), raia = raias.find((r) => P(r).chave === P(fx)?.chave) ?? null;
      const fase = (parado && fases.find((g) => P(g).chave === l.fase)) || perto(fases, (g) => longe(cx, ...vao(g)));
      return [e.id, { e, cx, cy, raia, fase }];
    }));
    // Mede o texto sem impor tamanho padrão às etapas já editadas.
    if (inicial) for (const e of passos) refaz(e, {});
    const altura = (e) => e.height;
    // 3. Colunas de cada fase: quem está um em cima do outro divide a coluna.
    const grade = (fases.length ? fases : [null]).map((g) => {
      const colunas = [];
      for (const o of [...onde.values()].filter((v) => v.fase === g).sort((a, b) => a.cx - b.cx || a.cy - b.cy)) {
        const c = colunas.at(-1);
        if (c && !c.some((v) => v.raia === o.raia) && o.cx - c[0].cx < o.e.width * 0.45) c.push(o); else colunas.push([o]);
      }
      return { g, colunas };
    });
    // O vão entre duas colunas aumenta para caber o texto da seta que passa por ele.
    const todasColunas = grade.flatMap(({ g, colunas }) => colunas.map((c, i) => ({ c, ultima: i === colunas.length - 1, g }))), vaoDepois = new Map(todasColunas.map(({ c }) => [c, VAO]));
    for (const s of itens) {
      const t = s.type === "arrow" && textoDe(s, itens);
      if (!t) continue;
      const [i, j] = [s.startBinding, s.endBinding].map((b) => todasColunas.findIndex(({ c }) => c.some((v) => v.e.id === b?.elementId))).sort((a, b) => a - b);
      if (i < 0 || j !== i + 1) continue;
      const { c, ultima } = todasColunas[i];
      vaoDepois.set(c, Math.max(vaoDepois.get(c), t.width + 52 - (ultima ? VAO : 0)));
    }
    // 4. Cartões no alto, em fileiras; legenda e título medem a largura mínima.
    const titulo = de("titulo")[0], etapas = itens.filter(ehDona), centroDe = (e) => { const v = onde.get(e.id); return v ? [v.cx, v.cy] : meio(e); }, cartoes = de("cartao").map((c) => ({ c, e: par(c, etapas) })).sort((a, b) => (a.e && b.e ? centroDe(a.e)[0] - centroDe(b.e)[0] || centroDe(a.e)[1] - centroDe(b.e)[1] : a.e ? -1 : b.e ? 1 : P(a.c).n - P(b.c).n));
    const legendas = de("legenda").sort((a, b) => a.y - b.y || a.x - b.x);
    for (const l of legendas) { const t = textoDe(l, itens); refaz(l, { width: 900, height: 30 }); if (t) refaz(l, { width: t.width + 16 }); }
    // Nome comprido de raia ou de fase aumenta a coluna ou a fileira dele, sem invadir o vizinho.
    const alturaDe = (r) => Math.max(110, ...[...onde.values()].filter((v) => v.raia === r).map((v) => altura(v.e) + FOLGA * 2));
    for (const r of raias) refaz(r, { width: alturaDe(r), height: ROTULO });
    const rotulo = Math.max(ROTULO, ...raias.map((r) => r.height));
    const x0 = X + M + rotulo + 12, larguras = grade.map(({ colunas }) => Math.max(230, VAO + colunas.reduce((s, c) => s + Math.max(...c.map((v) => v.e.width)) + vaoDepois.get(c), 0)));
    const total = Math.max(larguras.reduce((s, w) => s + w, 0), 620), sobra = (total - larguras.reduce((s, w) => s + w, 0)) / larguras.length, largura = M * 2 + rotulo + 12 + total;
    let y = Y + M;
    if (titulo) { mut(titulo, { x: X + M, y }); y += titulo.height + 26; }
    if (cartoes.length) {
      const cabem = Math.max(1, Math.floor((largura - 2 * M + 18) / (CARTAO + 18)));
      for (const { c } of cartoes) { refaz(c, { width: CARTAO, height: 66 }); const t = textoDe(c, itens); if (t) refaz(c, { height: Math.max(66, t.height + 32) }); } // folga para a etiqueta
      y += 10;
      for (let i = 0; i < cartoes.length; i += cabem) {
        const linha = cartoes.slice(i, i + cabem), h = Math.max(...linha.map(({ c }) => c.height));
        linha.forEach(({ c, e }, k) => { papel(c, { n: i + k + 1, ...(e && { etapa: e.id, chave: P(e).chave }) }); refaz(c, { x: X + M + k * (CARTAO + 18), y, height: h }); });
        y += h + 28;
      }
    }
    grade.forEach(({ g }, i) => g && refaz(g, { width: larguras[i] + sobra - (i < grade.length - 1 ? 4 : 0), height: FASE }));
    const faseAlta = Math.max(FASE, ...fases.map((g) => g.height)), topo = y, yFaixas = fases.length ? topo + faseAlta + 12 : topo;
    // 5. Raias: altura pela etapa mais alta que mora nela.
    const centro = new Map();
    y = yFaixas;
    for (const r of raias.length ? raias : [null]) {
      const h = alturaDe(r);
      centro.set(r, y + h / 2);
      if (r) {
        const fx = faixas.find((x) => P(x).chave === P(r).chave);
        refaz(r, { width: h, height: rotulo, angle: (3 * Math.PI) / 2, x: X + M + rotulo / 2 - h / 2, y: y + h / 2 - rotulo / 2 });
        if (fx) mut(fx, { x: x0, y, width: total, height: h, locked: true, angle: 0 });
      }
      y += h + 8;
    }
    // 6. Etapas nas colunas, centradas na raia.
    let x = x0;
    grade.forEach(({ g, colunas }, i) => {
      const w = larguras[i] + sobra, miolo = VAO + colunas.reduce((s, c) => s + Math.max(...c.map((v) => v.e.width)) + vaoDepois.get(c), 0);
      if (g) { refaz(g, { x, y: topo, width: w - (i < grade.length - 1 ? 4 : 0), height: faseAlta }); papel(g, { lugar: { x: x - X, w: g.width } }); }
      let cx = x + VAO + (colunas.length ? (w - miolo) / 2 : 0);
      for (const c of colunas) {
        const lc = Math.max(...c.map((v) => v.e.width));
        for (const v of c) {
          const h = altura(v.e);
          refaz(v.e, { x: cx + (lc - v.e.width) / 2, y: (centro.get(v.raia) ?? centro.values().next().value) - h / 2 });
          if (P(v.e)) papel(v.e, { lugar: { x: v.e.x - X, y: v.e.y - Y, fase: g ? P(g).chave : null } });
        }
        cx += lc + vaoDepois.get(c);
      }
      x += w;
    });
    // Os vínculos do editor atualizam os extremos sem apagar pontos e dobras.
    for (const { e, d, folga } of volta) if (folga) { const x = Math.min(...d.map((b) => b.x)) - folga[0], y1 = Math.min(...d.map((b) => b.y)) - folga[1]; refaz(e, { x, y: y1, width: Math.max(...d.map((b) => b.x + b.width)) + folga[2] - x, height: Math.max(...d.map((b) => b.y + b.height)) + folga[3] - y1 }); }
    for (const { e, dono } of soltos) if (dono) { const [ax, ay, aw, ah] = era.get(dono.id); mut(e, { x: e.x + dono.x + dono.width / 2 - ax - aw / 2, y: e.y + dono.y + dono.height / 2 - ay - ah / 2 }); const t = textoDe(e, itens); if (t) m.texto(t, e); }
    for (const e of itens) if (e.boundElements?.some((b) => b.type === "arrow")) m.setas(e);
    // 8. Legenda embaixo.
    y += 16;
    let lx = X + M + 30;
    for (const l of legendas) {
      if (lx + l.width > X + largura - M && lx > X + M + 30) { lx = X + M + 30; y += 38; }
      refaz(l, { x: lx, y });
      lx += l.width + 44;
    }
    const sobras = [...soltos, ...volta].map(({ e }) => (e.points ? [e.x + Math.max(...e.points.map((v) => v[0])), e.y + Math.max(...e.points.map((v) => v[1]))] : [e.x + e.width, e.y + e.height])); // nota solta não fica cortada para fora
    mut(quadro, { width: Math.max(largura, ...sobras.map((v) => v[0] - X + M)), height: Math.max(y + (legendas.length ? 30 : 0) + M - 8 - Y, ...sobras.map((v) => v[1] - Y + M)) });
    if (!inicial) abrirEspaco(f, antes, m);
    fechaPasso();
  };

  /* ---------- Modelo inicial ---------- */
  const colocar = () => {
    const a = api();
    if (!a || a.getAppState().viewModeEnabled) return;
    const s = a.getAppState(), z = s.zoom.value;
    const cx = s.width / 2 / z - s.scrollX, cy = s.height / 2 / z - s.scrollY;
    const quadro = base("frame", cx - 500, cy - 400, 1000, 800, { tipo: "quadro", v: 1 }, { name: "Processo", strokeColor: "#bbbbbb" }), f = quadro.id;
    const X = quadro.x + 90, Y = quadro.y + 150, titulo = base("text", quadro.x, quadro.y, 400, 41, { tipo: "titulo" }, {
      frameId: f, strokeColor: "#000001", strokeWidth: 1, text: "Pedido do cliente", originalText: "Pedido do cliente", fontSize: 36, fontFamily: 2, textAlign: "left", verticalAlign: "top", containerId: null, autoResize: true, lineHeight: 1.15 });
    titulo.customData.negrito = true;
    const fases = ["Entrada", "Análise", "Conclusão"].flatMap((t, i) => novaFase(f, i, X + i * 300, t));
    const raias = ["Cliente", "Atendimento", "Operações"].flatMap((t, i) => novaRaia(f, i, Y + i * 160, t));
    const etapas = [
      ["01 Envia o pedido", "Anexa os documentos", "Portal"],
      ["02 Confere os dados", "Valida o cadastro", "Conferência"],
      ["03 Dá o retorno", "Envia o protocolo", "E-mail"],
    ].map(([nome, detalhe, seloLivre], i) => {
      const par = novaEtapa(f, X + 50 + i * 300, Y + 10 + i * 160, nome);
      Object.assign(P(par[0]), { detalhe, seloLivre });
      return par;
    });
    const setas = etapas.slice(1).map(([destino], i) => novaSeta(f, etapas[i][0], destino, undefined, true));
    const legenda = Object.keys(SELOS).flatMap((k, i) => { const l = novaLegenda(f, k); l[0].x = quadro.x + i; return l; });
    a.setActiveTool({ type: "selection" });
    deUmaVez(() => {
      a.updateScene({ elements: [...a.getSceneElementsIncludingDeleted(), ...raias.filter((r) => tipo(r) === "faixa"), titulo, ...fases, ...raias.filter((r) => tipo(r) !== "faixa"), ...legenda, ...setas, ...etapas.flat(), quadro], appState: { selectedElementIds: {}, selectedGroupIds: {}, editingGroupId: null }, captureUpdate: "EVENTUALLY" });
      organizar(f, true);
      // A dimensão final depende da fonte. Centraliza o bloco inteiro depois da medição.
      const q = achar(f), dx = cx - meio(q)[0], dy = cy - meio(q)[1], m = a.motor();
      for (const e of [q, ...doQuadro(f)]) m.cena.mutateElement(e, { x: e.x + dx, y: e.y + dy });
    });
    ativo = f;
    // A câmera enquadra o bloco uma única vez, reservando o espaço real dos controles.
    requestAnimationFrame(() => {
      if (api() !== a || !achar(f)) return;
      conferir();
      const q = achar(f), estado = a.getAppState();
      const topo = 36, altura = barra.getBoundingClientRect().top - estado.offsetTop - topo - 18;
      const k = Math.max(0.1, Math.min(z, (estado.width - 42) / q.width, Math.max(100, altura) / q.height));
      a.updateScene({ appState: { zoom: { value: k }, scrollX: estado.width / (2 * k) - cx,
        scrollY: (topo + altura / 2) / k - cy }, captureUpdate: "NEVER" });
    });
    document.querySelector(".lousa")?.focus({ preventScroll: true });
  };

  const editarEtapa = (e) => {
    if (!e || e.locked || api().getAppState().viewModeEnabled) return;
    const id = e.id, t = textoDe(e);
    editarCampos({ ...P(e), titulo: t?.originalText ?? t?.text }, ({ titulo, detalhe, seloLivre }) => {
      const etapa = achar(id);
      if (!etapa || etapa.locked) return;
      const texto = textoDe(etapa), m = api().motor();
      deUmaVez(() => {
        m.cena.mutateElement(etapa, { customData: { ...etapa.customData, processo: { ...P(etapa), detalhe, seloLivre } } });
        if (texto) {
          m.cena.mutateElement(texto, { text: titulo, originalText: titulo });
          m.texto(texto, etapa);
        } else {
          const [dono, novo] = escrito({ ...etapa }, titulo, 16, LETRA);
          m.cena.mutateElement(etapa, { boundElements: dono.boundElements });
          inserir([novo], "EVENTUALLY");
          m.texto(achar(novo.id), achar(id));
        }
        m.setas(achar(id));
      });
    });
  };

  /* ---------- Selos ---------- */
  const comPapel = (e) => P(e) ?? { tipo: "etapa", chave: novoId(), comum: true };
  const NOSSAS = new Set(["transparent", ...[LIMPA, SELOS.digital, SELOS.assistida, SELOS.onerosa].flatMap((s) => [s.fundo, s.borda])]);
  const vestir = (e, esforco) => {
    const s = SELOS[esforco] ?? LIMPA, pinta = tipo(e) !== "marco" && e.type !== "stickynote" && NOSSAS.has(e.backgroundColor); // cor escolhida pela pessoa fica
    return { customData: { ...e.customData, processo: { ...comPapel(e), esforco } }, ...(pinta && { backgroundColor: s.fundo, strokeColor: s.borda }) };
  };
  const proximoN = (f) => Math.max(0, ...doQuadro(f).filter((c) => tipo(c) === "cartao").map((c) => P(c).n)) + 1;
  // Põe o selo na etapa. `tira` volta atrás se ela já o tem (toque no botão).
  const selar = (e, selo, tira) => {
    if (SELOS[selo].n) return trocar(new Map([[e.id, vestir(e, tira && P(e)?.esforco === selo ? undefined : selo)]]), "IMMEDIATELY");
    if (selo === "cliente") return trocar(new Map([[e.id, { customData: { ...e.customData, processo: { ...comPapel(e), cliente: !(tira && P(e)?.cliente) } } }]]), "IMMEDIATELY");
    const tem = cartaoDe(e, vivos());
    if (tem) { if (tira) tirar(e, "gargalo"); return; }
    if (!P(e)) { trocar(new Map([[e.id, { customData: { ...e.customData, processo: comPapel(e) } }]]), "EVENTUALLY"); e = achar(e.id); }
    inserir(novoCartao(e.frameId, e, proximoN(e.frameId), "Descreva o ponto de atenção"), "EVENTUALLY");
    arrumarCartoes(e.frameId);
  };
  const tirar = (e, selo) => {
    if (selo === "livre") return;
    if (SELOS[selo].n) return trocar(new Map([[e.id, vestir(e, undefined)]]), "IMMEDIATELY");
    if (selo === "cliente") return trocar(new Map([[e.id, { customData: { ...e.customData, processo: { ...P(e), cliente: false } } }]]), "IMMEDIATELY");
    const c = cartaoDe(e, vivos()), t = c && textoDe(c);
    if (c) trocar(new Map([c, t].filter(Boolean).map((x) => [x.id, { isDeleted: true }])), "IMMEDIATELY");
  };
  const mudarDeEtapa = (de, para, selo) => {
    if (selo === "livre") {
      if (tipo(para) !== "etapa" || tipo(de) !== "etapa") return;
      // Se o destino já tem selo, troca os dois em vez de perder o texto.
      const rotulo = (e, texto) => [e.id, { customData: { ...e.customData, processo: { ...P(e), seloLivre: texto } } }];
      trocar(new Map([rotulo(de, P(para).seloLivre), rotulo(para, P(de).seloLivre)]), "IMMEDIATELY");
      return;
    }
    if (selo === "gargalo") {
      if (cartaoDe(para, vivos())) return api().setToast({ message: "Essa etapa já tem um ponto de atenção.", duration: 3000 });
      const papel = comPapel(para), c = cartaoDe(de, vivos());
      const muda = new Map([[para.id, { customData: { ...para.customData, processo: papel } }], [c.id, { customData: { ...c.customData, processo: { ...P(c), etapa: para.id, chave: papel.chave } } }]]);
      if (c.frameId !== para.frameId) levarCartao(c, { ...para, customData: { ...para.customData, processo: papel } }, muda);
      return trocar(muda, "IMMEDIATELY");
    }
    if (selo === "cliente") return trocar(new Map([[de.id, { customData: { ...de.customData, processo: { ...P(de), cliente: false } } }], [para.id, { customData: { ...para.customData, processo: { ...comPapel(para), cliente: true } } }]]), "IMMEDIATELY");
    trocar(new Map([[de.id, vestir(de, undefined)], [para.id, vestir(para, selo)]]), "IMMEDIATELY");
  };
  // Cartão novo entra na fileira do alto sem mexer nas etapas; sem lugar, o processo inteiro se arruma.
  const arrumarCartoes = (f) => {
    const q = achar(f), todos = doQuadro(f).filter((e) => tipo(e) === "cartao").sort((a, b) => P(a).n - P(b).n), novo = todos.at(-1), antes = todos.at(-2), t = textoDe(novo), m = api().motor();
    if (!antes || antes.x + antes.width + 18 + CARTAO > q.x + q.width - M) return organizar(f);
    m.cena.mutateElement(novo, { x: antes.x + antes.width + 18, y: antes.y });
    m.texto(t, novo);
    fechaPasso();
  };

  /* ---------- Novos pela barra ---------- */
  const somar = (o) => {
    const f = ativo, q = f && achar(f);
    if (!q || api().getAppState().viewModeEnabled) return;
    const itens = doQuadro(f), de = (t) => itens.filter((e) => tipo(e) === t);
    if (o === "fase") { const n = de("fase"), novo = novaFase(f, n.length, Math.max(q.x + q.width, ...n.map((e) => e.x + e.width + 1)), `Fase ${n.length + 1}`); inserir(novo, "EVENTUALLY"); organizar(f); return editar(novo[0].id); }
    if (o === "raia") { const n = de("raia"), novo = novaRaia(f, n.length, Math.max(q.y, ...de("faixa").map((e) => e.y + e.height)) + 10, `Raia ${n.length + 1}`); inserir(novo, "EVENTUALLY"); organizar(f); return editar(novo[1].id); }
    const passos = itens.filter(ehPasso), sel = passos.find((e) => api().getAppState().selectedElementIds[e.id]), ref = sel ?? perto(passos, (e) => -e.x), faixa = de("faixa")[0];
    const cy = ref ? meio(ref)[1] : faixa ? meio(faixa)[1] : q.y + q.height / 2;
    let x = ref ? ref.x + ref.width + VAO : (faixa?.x ?? q.x + 90) + VAO;
    for (let k = 0; k < 200; k++) { const bate = passos.find((e) => x < e.x + e.width + 12 && x + LARGA + 12 > e.x && cy - ALTA / 2 < e.y + e.height && cy + ALTA / 2 > e.y); if (!bate) break; x = bate.x + bate.width + VAO; }
    const novo = criarEtapa(f, x, cy - ALTA / 2, sel);
    if (x + LARGA > (faixa ? faixa.x + faixa.width - 8 : q.x + q.width - M)) organizar(f); else fechaPasso();
    editarEtapa(novo);
  };
  // Etapa nova, já ligada à de origem quando há uma. Quem chama fecha o passo do desfazer.
  const criarEtapa = (f, x, y, origem, lado) => {
    const n = Math.max(0, ...doQuadro(f).map((e) => (tipo(e) === "etapa" ? +numeroDe(e) || 0 : 0))) + 1, novo = novaEtapa(f, x, y, `${String(n).padStart(2, "0")} Nova etapa`), m = api().motor();
    inserir(novo, "EVENTUALLY");
    const e = achar(novo[0].id);
    m.texto(achar(novo[1].id), e);
    if (origem) ligar(origem.id, e.id, lado, undefined, "EVENTUALLY");
    return achar(e.id);
  };
  const ligar = (de, para, lado, chegada, captureUpdate = "IMMEDIATELY") => {
    const a = { ...achar(de) }, b = { ...achar(para) }, ls = lados(a, b), igual = vivos().find((s) => s.type === "arrow" && s.startBinding?.elementId === de && s.endBinding?.elementId === para);
    if (igual) return igual.id;
    const s = novaSeta(a.frameId === b.frameId ? a.frameId : null, a, b, [lado ?? ls[0], chegada ?? ls[1]], tipo(a) === "marco", usos(vivos()));
    trocar(new Map([[a.id, { boundElements: a.boundElements }], [b.id, { boundElements: b.boundElements }]]), "EVENTUALLY");
    const lista = [...api().getSceneElementsIncludingDeleted()], i = Math.min(...[a, b].map((e) => lista.findIndex((x) => x.id === e.id)));
    lista.splice(i, 0, s);
    api().updateScene({ elements: lista, captureUpdate: "EVENTUALLY" });
    api().motor().setas(achar(a.id));
    if (captureUpdate === "IMMEDIATELY") fechaPasso();
    return s.id;
  };

  /* ---------- Pintura: o mesmo desenho serve para a tela, o PNG e o SVG ---------- */
  const bola = (x, y, cor, texto, letra) => [{ c: [x, y, 13], f: cor, s: "#ffffff", l: 2 }, { t: texto, x, y, f: letra, n: 15 }];
  const selo = (qual, x, y, n) => {
    if (qual === "livre") return bola(x, y, "#143b85", "T", "#fff");
    const s = SELOS[qual];
    if (s.n) return bola(x, y, s.cor, String(s.n), s.letra);
    if (qual === "cliente") return [{ c: [x, y, 13], f: s.cor, s: "#ffffff", l: 2 }, { c: [x, y - 3.5, 3.6], f: "#ffffff" }, { p: `M${x - 6.5} ${y + 7}a6.5 6 0 0 1 13 0z`, f: "#ffffff" }];
    return n ? bola(x, y, s.cor, String(n), "#ffffff") : [{ c: [x, y, 13], f: s.cor, s: "#ffffff", l: 2 }, ...aviso(x, y - 0.5, "#ffffff", s.cor)];
  };
  const aviso = (x, y, cor, miolo) => [{ p: `M${x} ${y - 7}L${x + 7.5} ${y + 6}L${x - 7.5} ${y + 6}Z`, f: cor }, { t: "!", x, y: y + 1.5, f: miolo, n: 10 }];
  const medida = document.createElement("canvas").getContext("2d");
  const campos = (e, p, lista) => {
    const w = e.width, h = e.height, k = Math.min(w / LARGA, h / ALTA);
    const itens = [], tamanho = 13 * k;
    if (k <= 0) return itens;
    medida.font = "bold " + tamanho + "px " + FONTE;
    const linha = (texto, largura) => {
      const v = Array.from(String(texto).slice(0, 100));
      while (v.length && medida.measureText(v.join("") + (v.length < texto.length ? "…" : "")).width > largura) v.pop();
      return v.join("") + (v.length < texto.length ? "…" : "");
    };
    if (typeof p.seloLivre === "string" && p.seloLivre) {
      const t = linha(p.seloLivre, w - 62 * k), l = medida.measureText(t).width + 20 * k;
      itens.push({ r: [(w - l) / 2, 8 * k, l, 22 * k, 11 * k], f: "#143b85" },
        { t, x: w / 2, y: 19 * k, f: "#ffffff", n: tamanho });
    }
    if (typeof p.detalhe === "string" && p.detalhe) {
      const t = textoDe(e, lista), y = h - 16 * k;
      if ((t?.height ?? 0) / 2 + 7 * k < y - h / 2) itens.push({ t: linha(p.detalhe, w - 16 * k), x: w / 2, y, f: "#43516b", n: tamanho });
    }
    return itens;
  };
  const desenho = (e, lista, fase, escuro) => {
    const p = P(e);
    if (!fase) {
      if (e.type !== "text" || !e.containerId) return null;
      const dono = lista.find((x) => x.id === e.containerId);
      return dono?.type === "arrow" && ehLigacao(dono, lista) ? [{ r: [-7, -3, e.width + 14, e.height + 6, 5], f: escuro ? "#7a5600" : "#ffe45c" }] : null;
    }
    if (!p) return null;
    const { width: w, height: h } = e;
    if (p.tipo === "etapa" || p.tipo === "marco") {
      const c = cartaoDe(e, lista);
      return [...campos(e, p, lista), ...(SELOS[p.esforco]?.n ? selo(p.esforco, 3, 3) : []), ...(p.cliente ? selo("cliente", w - 3, 3) : []), ...(c ? selo("gargalo", w - 3, h - 3, P(c).n) : [])];
    }
    if (p.tipo === "cartao") {
      const etapa = par(e, lista.filter((x) => (tipo(x) === "etapa" || tipo(x) === "marco") && !x.isDeleted)), n = etapa && numeroDe(etapa, lista), t = n ? `Etapa ${n}` : "Ponto de atenção", lw = t.length * 7 + 30;
      return [{ r: [22, -12, lw, 20, 10], f: "#f2b705" }, ...aviso(36, -2, "#12151f", "#f2b705").map((o) => (o.t ? { ...o, n: 9 } : o)), { t, x: 48, y: -1.5, f: "#12151f", n: 12, a: "left" }, ...selo("gargalo", 5, 1, p.n)];
    }
    if (p.tipo === "legenda" && SELOS[p.selo]) return selo(p.selo, -10, h / 2);
    return null;
  };
  const ehLigacao = (e, lista = vivos()) => e?.type === "arrow" && (tipo(e) === "seta" || (!!e.frameId && tipo(lista.find((f) => f.id === e.frameId)) === "quadro"));
  const FONTE = "Arial, Helvetica, sans-serif";
  const listas = new WeakMap(); // a lista do quadro, montada uma vez por pintura
  const emLista = (mapa) => { const agora = performance.now(), g = listas.get(mapa); if (g && agora - g.t < 12 && g.n === mapa.size) return g.l; const l = [...mapa.values()]; listas.set(mapa, { t: agora, n: mapa.size, l }); return l; };
  const interessa = (e, fase) => (fase ? P(e) : e.type === "text" && e.containerId);
  // O texto de uma seta é desenhado no meio dela, onde quer que o registro dele esteja.
  const lugarDoRotulo = (e, mapa, linear) => { const s = !e.angle && mapa.get(e.containerId); return s?.type === "arrow" ? linear.getBoundTextElementPosition(s, e, mapa) : e; };
  const pinta = (e, mapa, ctx, st, estado, config, fase, linear) => {
    if (!interessa(e, fase)) return;
    const itens = desenho(e, emLista(mapa), fase, config.theme === "dark");
    if (!itens?.length) return;
    ctx.save();
    const d = config.isExporting ? { x: 0, y: 0 } : estado.offset;
    const em = fase ? e : lugarDoRotulo(e, mapa, linear);
    ctx.translate(em.x + st.scrollX + d.x, em.y + st.scrollY + d.y);
    if (e.angle && fase) { ctx.translate(e.width / 2, e.height / 2); ctx.rotate(e.angle); ctx.translate(-e.width / 2, -e.height / 2); }
    for (const o of itens) {
      ctx.fillStyle = o.f;
      if (o.t) { ctx.font = `bold ${o.n}px ${FONTE}`; ctx.textAlign = o.a ?? "center"; ctx.textBaseline = "alphabetic"; ctx.fillText(o.t, o.x, o.y + o.n * 0.36); continue; }
      const forma = new Path2D(o.p);
      if (o.c) forma.arc(o.c[0], o.c[1], o.c[2], 0, Math.PI * 2);
      if (o.r) forma.roundRect(...o.r);
      ctx.fill(forma);
      if (o.s) { ctx.strokeStyle = o.s; ctx.lineWidth = o.l; ctx.stroke(forma); }
    }
    ctx.restore();
  };
  const svg = (e, mapa, raiz, x, y, config, fase, linear) => {
    if (!interessa(e, fase)) return;
    const itens = desenho(e, emLista(mapa), fase, config.theme === "dark");
    if (!itens?.length) return;
    if (!fase) { const em = lugarDoRotulo(e, mapa, linear); x += em.x - e.x; y += em.y - e.y; }
    const no = (nome, a, texto) => { const n = raiz.ownerDocument.createElementNS("http://www.w3.org/2000/svg", nome); for (const k in a) n.setAttribute(k, a[k]); if (texto) n.textContent = texto; return n; };
    const g = no("g", { transform: `translate(${x} ${y})${e.angle && fase ? ` rotate(${(e.angle * 180) / Math.PI} ${e.width / 2} ${e.height / 2})` : ""}`, opacity: e.opacity / 100 });
    for (const o of itens) {
      const cor = { fill: o.f, ...(o.s && { stroke: o.s, "stroke-width": o.l }) };
      g.append(o.t ? no("text", { ...cor, x: o.x, y: o.y + o.n * 0.36, "font-size": o.n, "font-weight": "bold", "font-family": FONTE, "text-anchor": o.a === "left" ? "start" : "middle" }, o.t) : o.c ? no("circle", { ...cor, cx: o.c[0], cy: o.c[1], r: o.c[2] }) : o.r ? no("rect", { ...cor, x: o.r[0], y: o.r[1], width: o.r[2], height: o.r[3], rx: o.r[4] }) : no("path", { ...cor, d: o.p }));
    }
    raiz.append(g);
  };
  // Fase: seta larga. No editor de fábrica o mesmo item aparece como retângulo.
  const forma = (e, gerador, opcoes) => {
    if (tipo(e) !== "fase") return null;
    const { width: w, height: h } = e, b = Math.min(18, w / 4);
    return gerador.polygon([[0, 0], [w - b, 0], [w, h / 2], [w - b, h], [0, h], [b, h / 2]], opcoes);
  };

  /* ---------- Apagar leva o par junto ---------- */
  const apagar = (todos, ids) => {
    const vai = todos.filter((e) => ids[e.id] && !e.isDeleted), mais = {};
    for (const e of vai) {
      if (ehQuadro(e)) { for (const x of todos) if (x.frameId === e.id) mais[x.id] = true; continue; }
      if (!e.frameId) continue;
      const naArea = todos.filter((x) => !x.isDeleted && x.frameId === e.frameId);
      if (tipo(e) === "raia") for (const x of naArea) if (tipo(x) === "faixa" && P(x).chave === P(e).chave) mais[x.id] = true;
      if (ehDona(e)) { const c = cartaoDe(e, naArea); if (c) mais[c.id] = true; }
      if (ehPasso(e)) for (const b of e.boundElements ?? []) { const s = b.type === "arrow" && todos.find((x) => x.id === b.id && !x.isDeleted); if (s && ehLigacao(s, todos)) mais[s.id] = true; }
    }
    for (const c of todos) if (mais[c.id]) for (const b of c.boundElements ?? []) if (b.type === "text") mais[b.id] = true;
    return Object.keys(mais).length ? mais : null;
  };

  // Recortar a etapa leva o cartão dela, para colar os dois.
  const recortar = (todos, estado) => {
    const mais = {};
    for (const e of todos) { const c = estado.selectedElementIds[e.id] && !e.isDeleted && ehDona(e) && e.frameId && cartaoDe(e, todos); if (c) mais[c.id] = true; }
    return Object.keys(mais).length ? { ...estado, selectedElementIds: { ...estado.selectedElementIds, ...mais } } : estado;
  };

  /* ---------- Na tela: barra, alças e arrasto ---------- */
  const el = (tag, props = {}, ...filhos) => { const x = Object.assign(document.createElement(tag), props); x.append(...filhos); return x; };
  const SVG = "http://www.w3.org/2000/svg";
  const icone = (itens, lado = 28) => {
    const s = document.createElementNS(SVG, "svg"); s.setAttribute("viewBox", "-14 -14 28 28"); s.setAttribute("width", lado); s.setAttribute("height", lado); s.setAttribute("aria-hidden", "true");
    for (const o of itens) { const n = document.createElementNS(SVG, o.t ? "text" : o.c ? "circle" : "path"); n.setAttribute("fill", o.f); if (o.s) { n.setAttribute("stroke", o.s); n.setAttribute("stroke-width", 1); } if (o.t) { n.textContent = o.t; for (const [k, v] of Object.entries({ x: o.x, y: o.y + o.n * 0.36, "font-size": o.n, "font-weight": "bold", "font-family": FONTE, "text-anchor": "middle" })) n.setAttribute(k, v); } else if (o.c) { n.setAttribute("cx", o.c[0]); n.setAttribute("cy", o.c[1]); n.setAttribute("r", o.c[2]); } else n.setAttribute("d", o.p); s.append(n); }
    return s;
  };
  let ativo = null; // área do processo que a barra comanda
  const barra = el("div", { id: "processoBarra", hidden: true }), caixaSelos = el("div", { className: "selos" }), caixaAcoes = el("div", { className: "acoes" });
  barra.setAttribute("role", "toolbar"); barra.setAttribute("aria-label", "Processo");
  for (const [k, s] of Object.entries(SELOS)) {
    const b = el("button", { type: "button", title: `${s.nome}: arraste para uma etapa, ou escolha a etapa e clique aqui` }, icone(selo(k, 0, 0)), el("span", { textContent: s.nome }));
    b.dataset.selo = k;
    b.addEventListener("pointerdown", (ev) => { if (ev.button === 0) { ev.preventDefault(); arrastarSelo(ev, k, null, () => tocar(k)); } });
    b.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); tocar(k); } });
    caixaSelos.append(b);
  }
  for (const [o, nome, dica] of [["etapa", "+ Etapa", "Etapa nova, ligada à escolhida"], ["fase", "+ Fase", "Fase nova no alto"], ["raia", "+ Raia", "Raia nova embaixo"], ["editar", "Editar etapa", "Título, detalhe e selo da etapa"], ["menor", "−", "Reduzir o processo"], ["maior", "+", "Ampliar o processo"], ["apresentar", "Apresentar fluxo", "Mostrar o processo passo a passo"], ["organizar", "Reorganizar", "Alinha as etapas sem alterar tamanhos nem dobras"]]) {
    const b = el("button", { type: "button", textContent: nome, title: dica });
    b.dataset.acao = o;
    if (o === "maior" || o === "menor") b.setAttribute("aria-label", dica);
    const agir = () => {
      if (!ativo || !achar(ativo)) return;
      if (o === "organizar") return alinhar(ativo);
      if (o === "apresentar") return apresentarProcesso(ativo);
      if (o === "menor" || o === "maior") return ajustarEscala(ativo, o === "menor" ? 1 / 1.15 : 1.15);
      if (o === "editar") {
        const etapa = doQuadro(ativo).find(e => tipo(e) === "etapa" && api().getAppState().selectedElementIds[e.id]);
        if (etapa) return editarEtapa(etapa);
        return api().setToast({ message: "Selecione uma etapa para editar o título, o detalhe e o selo.", duration: 3500 });
      }
      somar(o);
    };
    b.addEventListener("click", agir);
    b.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); if (!ev.repeat) agir(); } });
    b.addEventListener("keyup", (ev) => { if (ev.key === " ") { ev.preventDefault(); ev.stopPropagation(); } });
    caixaAcoes.append(b);
  }
  barra.append(caixaSelos, caixaAcoes);
  const alcas = el("div", { id: "processoAlcas", hidden: true }), fio = document.createElementNS(SVG, "svg"), alvo = el("div", { id: "processoAlvo", hidden: true });
  fio.id = "processoFio"; fio.setAttribute("aria-hidden", "true");
  const linha = document.createElementNS(SVG, "path"); fio.append(linha);
  const NOMES = { d: "direita", e: "esquerda", b: "baixo", c: "cima" };
  for (const l of "dbec") { const b = el("button", { type: "button", title: "Arraste até outra etapa para ligar" }); b.dataset.lado = l; b.tabIndex = -1; b.setAttribute("aria-label", `Ligar pelo lado de ${NOMES[l]}`); b.addEventListener("pointerdown", (ev) => { if (ev.button === 0) puxar(ev, l); }); alcas.append(b); }
  document.body.append(barra, alvo, fio, alcas);

  const cena = (x, y) => { const s = api().getAppState(), z = s.zoom.value; return [(x - s.offsetLeft) / z - s.scrollX, (y - s.offsetTop) / z - s.scrollY]; };
  const tela = (x, y) => { const s = api().getAppState(), z = s.zoom.value; return [(x + s.scrollX) * z + s.offsetLeft, (y + s.scrollY) * z + s.offsetTop]; };
  const noQuadro = (x, y) => document.elementFromPoint(x, y)?.tagName === "CANVAS";
  const passoEm = (x, y, sobra = 0) => { const l = vivos(); for (let i = l.length - 1; i >= 0; i--) { const e = l[i]; if (x >= e.x - sobra && x <= e.x + e.width + sobra && y >= e.y - sobra && y <= e.y + e.height + sobra && noProcesso(e)) return e; } return undefined; };
  const areaEm = (x, y) => vivos().find((e) => ehQuadro(e) && x >= e.x && x <= e.x + e.width && y >= e.y && y <= e.y + e.height);
  const marcar = (e) => {
    alvo.hidden = !e;
    if (!e) return;
    const [a, b] = tela(e.x, e.y), [c, d] = tela(e.x + e.width, e.y + e.height);
    Object.assign(alvo.style, { left: `${a - 5}px`, top: `${b - 5}px`, width: `${c - a + 10}px`, height: `${d - b + 10}px` });
  };
  let arrasto = null;
  // Um arrasto por vez, com Esc para desistir.
  const seguir = (ev, { mover, soltar, fim }) => {
    arrasto?.();
    const id = ev.pointerId, move = (x) => { if (x.pointerId === id) { x.stopPropagation(); mover(x); } }, solta = (x) => { if (x.pointerId !== id) return; x.stopPropagation(); acaba(); soltar(x); }, tecla = (x) => { if (x.key === "Escape") { x.preventDefault(); x.stopImmediatePropagation(); acaba(); } };
    const desiste = (x) => { if (!x.pointerId || x.pointerId === id) acaba(); };
    const outro = (x) => { // segundo dedo: é pinça de zoom, e o primeiro toque volta para o quadro
      if (x.pointerId === id) return;
      acaba();
      if (ev.target.tagName === "CANVAS") { const d = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: ev.pointerType, isPrimary: true, clientX: ev.clientX, clientY: ev.clientY, button: 0, buttons: 1, view: window }); d.doProcesso = true; ev.target.dispatchEvent(d);
        const fim = (y) => { if (y.pointerId !== id) return; for (const n of ["pointerup", "pointercancel"]) removeEventListener(n, fim, true); setTimeout(() => api()?.updateScene({ appState: { cursorButton: "up" } })); };
        for (const n of ["pointerup", "pointercancel"]) addEventListener(n, fim, true);
      }
    };
    const acaba = arrasto = () => { arrasto = null; for (const [n, g] of [["pointermove", move], ["pointerup", solta], ["pointercancel", desiste], ["blur", desiste], ["keydown", tecla], ["pointerdown", outro]]) removeEventListener(n, g, true); marcar(null); fim?.(); };
    for (const [n, g] of [["pointermove", move], ["pointerup", solta], ["pointercancel", desiste], ["blur", desiste], ["keydown", tecla], ["pointerdown", outro]]) addEventListener(n, g, true);
  };
  const tocar = (k) => {
    const ids = api().getAppState().selectedElementIds, passos = vivos().filter((e) => ids[e.id] && noProcesso(e));
    if (!passos.length) return api().setToast({ message: "Arraste o selo para dentro de uma etapa, ou escolha a etapa antes de clicar.", duration: 4000 });
    if (passos.length === 1) return selar(passos[0], k, true);
    deUmaVez(() => { for (const e of passos) selar(achar(e.id), k); });
  };
  const arrastarSelo = (ev, k, origem, clique) => {
    const x0 = ev.clientX, y0 = ev.clientY;
    let fantasma = null;
    seguir(ev, {
      mover: (x) => {
        if (!fantasma) { if (Math.hypot(x.clientX - x0, x.clientY - y0) < 6) return; fantasma = el("div", { className: "processo-fantasma" }, icone(selo(k, 0, 0), 34)); document.body.append(fantasma); }
        fantasma.style.transform = `translate(${x.clientX - 17}px,${x.clientY - 17}px)`;
        marcar(noQuadro(x.clientX, x.clientY) ? passoEm(...cena(x.clientX, x.clientY), 6) : null);
      },
      soltar: (x) => {
        if (!fantasma) return clique?.();
        if (!noQuadro(x.clientX, x.clientY)) return;
        const p = cena(x.clientX, x.clientY), e = passoEm(...p, 6), de = origem && achar(origem);
        if (origem) { if (!de || e?.id === de.id) return; return e ? mudarDeEtapa(de, e, k) : tirar(de, k); }
        if (e) return selar(e, k);
        const area = areaEm(...p);
        if (!area) return;
        if (k !== "cliente") return api().setToast({ message: "Solte o selo dentro de uma etapa.", duration: 3000 });
        const m = novoMarco(area.id, p[0] - LARGA / 2, p[1] - 22, "Ação do cliente"); // fora das etapas, vira um marco do cliente
        inserir(m, "EVENTUALLY"); api().motor().texto(achar(m[1].id), achar(m[0].id)); fechaPasso(); editar(m[0].id);
      },
      fim: () => fantasma?.remove(),
    });
  };

  /* Alças nas bordas: puxar uma até outra etapa cria a seta. */
  let sob = null;
  const mostraAlcas = (e) => {
    sob = e?.id ?? null; alcas.hidden = !e;
    if (!e) return;
    const [a, b] = tela(e.x, e.y), [c, d] = tela(e.x + e.width, e.y + e.height), F = 17, escolhida = api().getAppState().selectedElementIds[e.id];
    const em = { d: [c + F, (b + d) / 2], e: [a - F, (b + d) / 2], b: [(a + c) / 2, d + F], c: [(a + c) / 2 + (escolhida ? 26 : 0), b - F] }; // escolhida, a de cima dá lugar à de girar
    for (const x of alcas.children) x.style.transform = `translate(${em[x.dataset.lado][0]}px,${em[x.dataset.lado][1]}px)`;
  };
  const livre = () => { const s = api()?.getAppState(); return s && (s.activeTool.type === "selection" || s.activeTool.type === "lasso") && !s.viewModeEnabled && !s.editingTextElement && !s.openDialog && !s.selectedElementsAreBeingDragged && !s.isResizing && !s.isRotating && s.cursorButton !== "down" && s.zoom.value >= 0.1; };
  const ladoDe = (e, x, y) => { const w = (x - meio(e)[0]) / e.width, h = (y - meio(e)[1]) / e.height; return Math.abs(w) > Math.abs(h) ? (w > 0 ? "d" : "e") : h > 0 ? "b" : "c"; };
  const puxar = (ev, lado) => {
    const e = sob && achar(sob);
    if (!e) return;
    ev.preventDefault(); ev.stopPropagation();
    const p = PONTO[lado](e), [x0, y0] = tela(e.x + p[0] * e.width, e.y + p[1] * e.height);
    const destino = (x) => { const q = cena(x.clientX, x.clientY), d = noQuadro(x.clientX, x.clientY) && passoEm(...q, 10); return [d && d.id !== e.id ? d : null, q]; };
    mostraAlcas(null); linha.setAttribute("d", ""); fio.classList.add("puxando");
    seguir(ev, {
      mover: (x) => {
        const [d] = destino(x), dx = x.clientX - x0, dy = x.clientY - y0, deitado = lado === "d" || lado === "e";
        linha.setAttribute("d", deitado ? `M${x0} ${y0}h${dx / 2}v${dy}H${x.clientX}` : `M${x0} ${y0}v${dy / 2}h${dx}V${x.clientY}`);
        marcar(d);
      },
      soltar: (x) => {
        const [d, q] = destino(x);
        if (d) {
          // Soltou perto de uma borda: chega por ela. Soltou no meio: pelo lado mais direto.
          const borda = Math.min(q[0] - d.x, d.x + d.width - q[0], q[1] - d.y, d.y + d.height - q[1]) < 14, id = ligar(e.id, d.id, lado, borda ? ladoDe(d, ...q) : undefined);
          api().updateScene({ appState: escolher(id), captureUpdate: "EVENTUALLY" });
          return api().setToast({ message: "Etapas ligadas. Dois cliques na seta para escrever nela.", duration: 3500 });
        }
        if (!noQuadro(x.clientX, x.clientY) || Math.hypot(x.clientX - x0, x.clientY - y0) < 60 || areaEm(...q)?.id !== e.frameId) return;
        const l = { d: [0, 0.5], e: [1, 0.5], b: [0.5, 0], c: [0.5, 1] }[lado], novo = criarEtapa(e.frameId, q[0] - l[0] * LARGA, q[1] - l[1] * ALTA, e, lado); // no vazio da área, nasce uma etapa já ligada
        fechaPasso(); editarEtapa(novo);
      },
      fim: () => { fio.classList.remove("puxando"); linha.setAttribute("d", ""); },
    });
  };
  addEventListener("pointermove", (ev) => {
    if (arrasto || ev.pointerType === "touch" || !api()) return;
    if (ev.target.closest?.("#processoAlcas")) return;
    if (ev.buttons || !livre() || !noQuadro(ev.clientX, ev.clientY)) return sob && mostraAlcas(null);
    const q = cena(ev.clientX, ev.clientY), z = api().getAppState().zoom.value, e = passoEm(...q) ?? passoEm(...q, 30 / z);
    if (e || sob) mostraAlcas(e);
  }, { passive: true });

  /* Selo já posto e legenda: pegar com o dedo ou o mouse e arrastar. */
  const seloEm = (x, y) => {
    const lista = vivos(), r = Math.min(20, Math.max(13, 13 / api().getAppState().zoom.value));
    let dono = null; // por dentro da etapa vale só o desenho do selo; por fora, um pouco mais
    const bate = (cx, cy) => Math.hypot(x - cx, y - cy) <= (dono && x > dono.x && x < dono.x + dono.width && y > dono.y && y < dono.y + dono.height ? 13 : r);
    for (let i = lista.length - 1; i >= 0; i--) {
      const e = lista[i], p = P(e);
      if (!p || !e.frameId) continue;
      dono = e;
      if (p.tipo === "legenda" && (bate(e.x - 10, e.y + e.height / 2) || (x >= e.x && x <= e.x + e.width && y >= e.y && y <= e.y + e.height))) return { k: p.selo, legenda: e.id };
      if ((p.tipo !== "etapa" && p.tipo !== "marco") || e.angle) continue;
      if (p.seloLivre && p.tipo === "etapa") {
        const r = campos(e, p, lista)[0]?.r;
        if (r && x >= e.x + r[0] && x <= e.x + r[0] + r[2] && y >= e.y + r[1] && y <= e.y + r[1] + r[3]) return { k: "livre", origem: e.id };
      }
      if (SELOS[p.esforco]?.n && bate(e.x + 3, e.y + 3)) return { k: p.esforco, origem: e.id };
      if (p.cliente && bate(e.x + e.width - 3, e.y + 3)) return { k: "cliente", origem: e.id };
      if (bate(e.x + e.width - 3, e.y + e.height - 3) && cartaoDe(e, lista)) return { k: "gargalo", origem: e.id };
    }
    return null;
  };
  addEventListener("dblclick", ev => {
    if (ev.target.tagName !== "CANVAS" || !livre()) return;
    const e = passoEm(...cena(ev.clientX, ev.clientY));
    if (tipo(e) !== "etapa") return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    editarEtapa(e);
  }, true);
  let ultimo = { t: 0 };
  addEventListener("pointerdown", (ev) => {
    if (ev.doProcesso || ev.button !== 0 || !ev.isPrimary || ev.target.tagName !== "CANVAS" || ev.shiftKey || ev.altKey || !livre()) return;
    const achou = seloEm(...cena(ev.clientX, ev.clientY));
    if (!achou) return;
    const s = api().getAppState(), dono = achou.origem ?? achou.legenda;
    if (achou.origem && s.selectedElementIds[dono] && Object.keys(s.selectedElementIds).length === 1) { // escolhida, os cantos são das alças de tamanho; o selo cede a parte de fora
      const e = achar(dono), [x, y] = cena(ev.clientX, ev.clientY);
      if (x < e.x - 2 || x > e.x + e.width + 2 || y < e.y - 2 || y > e.y + e.height + 2) return;
    }
    ev.stopImmediatePropagation(); ev.preventDefault();
    mostraAlcas(null);
    arrastarSelo(ev, achou.k, achou.origem ?? null, () => {
      const agora = performance.now(), duplo = ultimo.id === dono && agora - ultimo.t < 450;
      ultimo = duplo ? { t: 0 } : { id: dono, t: agora };
      if (duplo) return achou.k === "livre" ? editarEtapa(achar(dono)) : editar(dono);
      api().updateScene({ appState: escolher(dono), captureUpdate: "EVENTUALLY" });
      document.querySelector(".lousa")?.focus({ preventScroll: true });
    });
  }, true);

  /* ---------- Acompanhar o quadro ---------- */
  const visivel = (e, s) => { const [a, b] = tela(e.x, e.y), [c, d] = tela(e.x + e.width, e.y + e.height); return c > s.offsetLeft + 20 && a < s.offsetLeft + s.width - 20 && d > s.offsetTop + 60 && b < s.offsetTop + s.height - 60; };
  const conferir = () => {
    const a = api(), s = a?.getAppState();
    if (!s) return;
    const quadros = vivos().filter(ehQuadro), ids = s.selectedElementIds, escolhido = quadros.length && vivos().find((e) => ids[e.id] && (ehQuadro(e) || quadros.some((q) => q.id === e.frameId)));
    if (escolhido) ativo = ehQuadro(escolhido) ? escolhido.id : escolhido.frameId;
    const vis = quadros.filter((q) => visivel(q, s));
    if (!vis.some((q) => q.id === ativo)) ativo = vis[0]?.id ?? null;
    barra.hidden = !ativo || s.viewModeEnabled || !!s.openDialog || document.documentElement.classList.contains("comMapa");
    if (!barra.hidden) {
      const compacta = !!document.querySelector(".lousa--mobile"), larga = !compacta && s.width >= 1120, media = !compacta && !larga && s.width >= 760; // compacta: acima da barra de baixo; larga: na mesma linha de desfazer e ajuda; média: ao lado do painel de aparência
      Object.assign(barra.style, { left: `${s.offsetLeft + (larga ? 62 : media ? 107 : 0) + s.width / 2}px`, maxWidth: `${s.width - (media ? 235 : larga ? 310 : 16)}px`, bottom: `${innerHeight - s.offsetTop - s.height + (larga ? 10 : media ? 70 : 118)}px` });
    }
    atualizarEscala(ativo && achar(ativo), s, !barra.hidden);
    document.documentElement.classList.toggle("comProcesso", !barra.hidden);
    if (!barra.hidden) { const t = barra.getBoundingClientRect().top, raiz = document.documentElement.style; raiz.setProperty("--processo-topo", `${s.offsetTop + s.height - t + 10}px`); raiz.setProperty("--processo-chao", `${innerHeight - t + 10}px`); }
    const campo = document.querySelector("textarea.lousa-wysiwyg"), dono = campo && s.editingTextElement?.containerId && achar(s.editingTextElement.containerId);
    if (dono?.type === "arrow" && ehLigacao(dono)) {
      const t = achar(s.editingTextElement.id);
      if (t && !t.originalText && !campo.value && (t.fontFamily !== 2 || t.fontSize !== 14)) a.motor().cena.mutateElement(t, { fontFamily: 2, fontSize: 14, lineHeight: 1.15, strokeColor: "#000001" }); campo.style.background = s.theme === "dark" ? "#7a5600" : "#ffe45c"; campo.style.borderRadius = "4px"; }
    if (s.cursorButton !== "down" && quadros.length && precisaReligar(quadros, vivos())) for (const q of quadros) religar(q.id);
    if (arrasto) return;
    const so = Object.keys(ids).length === 1 && achar(Object.keys(ids)[0]);
    if (!livre()) { if (sob) mostraAlcas(null); } else if (so && toque && noProcesso(so)) mostraAlcas(so); else if (sob) mostraAlcas(toque ? null : achar(sob));
  };
  let toque = false;
  addEventListener("pointerdown", (ev) => { toque = ev.pointerType === "touch"; }, { capture: true, passive: true });
  let ligado = null, marcado = false;
  setInterval(() => { const a = api(); if (a && a !== ligado) { ligado = a; ativo = null; a.onChange(() => { if (!marcado) { marcado = true; requestAnimationFrame(() => { marcado = false; conferir(); }); } }); conferir(); } else if (!a && !barra.hidden) { atualizarEscala(null, null, false); barra.hidden = true; document.documentElement.classList.remove("comProcesso"); } }, 400);

  window.processoNaLousa = { menu: colocar, organizar: alinhar, pinta, svg, forma, apagar, recortar, ehLigacao, faixa: (e) => tipo(e) === "faixa", segura };
}
