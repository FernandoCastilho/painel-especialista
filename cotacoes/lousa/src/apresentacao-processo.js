/* global window, document, ResizeObserver */
import "./apresentacao-processo.css";
import { papel, SELOS, etapaDoCartao } from "./itens-processo.js";

const tipo = e => papel(e)?.tipo;
const centroY = e => e.y + e.height / 2;
const ordemNoQuadro = (a, b) => a.x - b.x || a.y - b.y;
const ehEtapa = e => tipo(e) === "etapa" || tipo(e) === "marco";

// Segue as ligações na ordem do desenho. Cada seta aparece uma vez, inclusive as de retorno.
function roteiro(itens) {
  const etapas = itens.filter(e => ehEtapa(e) ||
    (!papel(e) && ["rectangle", "diamond", "ellipse", "stickynote"].includes(e.type) && !e.locked))
    .sort(ordemNoQuadro);
  const saidas = new Map(etapas.map(e => [e.id, []])), entradas = new Set();
  const vizinhas = new Map(etapas.map(e => [e.id, []]));
  const porId = new Map(etapas.map(e => [e.id, e]));
  for (const e of itens) {
    const de = e.startBinding?.elementId, para = e.endBinding?.elementId;
    if (e.type !== "arrow" || !porId.has(de) || !porId.has(para)) continue;
    saidas.get(de).push(e);
    entradas.add(para);
    vizinhas.get(de).push(para);
    vizinhas.get(para).push(de);
  }
  // Percorre cada cadeia antes das etapas soltas. Se todas as etapas da cadeia
  // têm entrada, a posição no quadro decide onde começar.
  const agrupadas = new Set(), inicios = [], soltas = [];
  for (const etapa of etapas) {
    if (agrupadas.has(etapa.id)) continue;
    if (!vizinhas.get(etapa.id).length) {
      soltas.push(etapa);
      continue;
    }
    const cadeia = [], pendentes = [etapa.id];
    agrupadas.add(etapa.id);
    while (pendentes.length) {
      const id = pendentes.pop();
      cadeia.push(porId.get(id));
      for (const vizinha of vizinhas.get(id)) {
        if (agrupadas.has(vizinha)) continue;
        agrupadas.add(vizinha);
        pendentes.push(vizinha);
      }
    }
    cadeia.sort(ordemNoQuadro);
    inicios.push(...cadeia.filter(e => !entradas.has(e.id)), ...cadeia.filter(e => entradas.has(e.id)));
  }
  const raias = itens.filter(e => tipo(e) === "raia");
  const faixa = new Map(itens.filter(e => tipo(e) === "faixa").map(e => [papel(e).chave, e]));
  const distancia = (r, e) => Math.abs(centroY(faixa.get(papel(r).chave) ?? r) - centroY(e));
  const vistos = new Set(), passos = [];
  for (const inicio of [...inicios, ...soltas]) {
    const pilha = [inicio];
    while (pilha.length) {
      const e = pilha.pop();
      if (e.type === "arrow") {
        passos.push({ item: e, tipo: "Ligação" });
        pilha.push(porId.get(e.endBinding.elementId));
      } else if (!vistos.has(e)) {
        const ator = raias.reduce((a, b) => !a || distancia(b, e) < distancia(a, e) ? b : a, null);
        if (ator && !vistos.has(ator)) {
          vistos.add(ator);
          passos.push({ item: ator, tipo: "Responsável", faixa: faixa.get(papel(ator).chave) });
        }
        vistos.add(e);
        passos.push({ item: e, tipo: "Etapa" });
        const proximas = saidas.get(e.id);
        for (let i = proximas.length - 1; i >= 0; i--) pilha.push(proximas[i]);
      }
    }
  }
  return passos;
}

const criar = (pai, tag, classe, texto = "") => {
  const el = document.createElement(tag);
  el.className = classe;
  el.textContent = texto;
  pai.append(el);
  return el;
};

// O palco usa uma cópia visual do desenho. Não toca na câmera, no histórico nem na cena.
export function apresentarProcesso(frameId) {
  if (document.querySelector(".ap-processo")) return;
  const cena = window.lousaAPI?.getSceneElements() ?? [];
  const quadro = cena.find(e => e.id === frameId && tipo(e) === "quadro");
  if (!quadro) return;
  const itens = cena.filter(e => e.frameId === frameId && !e.isDeleted);
  const textos = new Map(itens.filter(e => e.type === "text").map(e => [e.containerId ?? e.id, e.originalText || e.text]));
  const nome = e => textos.get(e?.id) || "";
  const passos = roteiro(itens);
  const cartoes = itens.filter(e => tipo(e) === "cartao");
  const etapas = itens.filter(ehEtapa);
  const cartoesPorEtapa = new Map();
  for (const cartao of cartoes) {
    const id = etapaDoCartao(cartao, etapas)?.id;
    if (!cartoesPorEtapa.has(id)) cartoesPorEtapa.set(id, []);
    cartoesPorEtapa.get(id).push(cartao);
  }
  const dialogo = criar(document.body, "dialog", "ap-processo");
  const cab = criar(dialogo, "div", "ap-cab");
  criar(cab, "strong", "", nome(itens.find(e => tipo(e) === "titulo")) || quadro.name || "Processo").id = "ap-titulo";
  dialogo.setAttribute("aria-labelledby", "ap-titulo");
  const sair = criar(cab, "button", "", "Sair");
  sair.onclick = () => dialogo.close();
  const palco = criar(dialogo, "div", "ap-palco");
  palco.setAttribute("aria-hidden", "true");
  const desenho = criar(palco, "div", "ap-desenho");
  const base = itens.filter(e => ["fase", "faixa"].includes(tipo(e)));
  const limites = [...base, ...cartoes, ...passos.map(p => p.item)].filter(e => e.type !== "arrow");
  const pontos = passos.filter(p => p.item.type === "arrow").flatMap(({ item: s }) =>
    s.points.map(([x, y]) => ({ x: x + s.x, y: y + s.y, width: 0, height: 0 })));
  limites.push(...pontos);
  const x = Math.min(...limites.map(e => e.x)) - 18, y = Math.min(...limites.map(e => e.y)) - 18;
  const largura = Math.max(...limites.map(e => e.x + e.width)) - x + 18;
  const altura = Math.max(...limites.map(e => e.y + e.height)) - y + 18;
  const caixa = (e, classe, titulo) => {
    const el = criar(desenho, "div", classe);
    Object.assign(el.style, { left: (e.x - x) + "px", top: (e.y - y) + "px", width: e.width + "px", height: e.height + "px", transform: "rotate(" + (e.angle || 0) + "rad)" });
    if (titulo) criar(el, "b", "", titulo);
    return el;
  };
  const rotuloDoCartao = e => papel(e).n ? "Ponto de atenção " + papel(e).n : "Ponto de atenção";
  const desenharCartao = (item, etapa) => {
    const el = caixa(item, "ap-cartao");
    const numero = /^\s*(\d{1,3})\b/.exec(nome(etapa))?.[1];
    criar(el, "small", "", rotuloDoCartao(item) + (numero ? " · Etapa " + numero : ""));
    criar(el, "b", "", nome(item));
    return el;
  };
  const seta = e => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg"), linha = document.createElementNS(ns, "polyline");
    const pontos = e.points.map(([a, b]) => [a + e.x - x, b + e.y - y]);
    linha.setAttribute("points", pontos.map(p => p.join(",")).join(" "));
    const [a, b] = pontos.at(-1), [c, d] = pontos.at(-2);
    const ponta = document.createElementNS(ns, "path");
    ponta.setAttribute("d", "M0,0 L-12,-6 L-12,6 Z");
    ponta.setAttribute("transform", "translate(" + a + " " + b + ") rotate(" + Math.atan2(b - d, a - c) * 180 / Math.PI + ")");
    svg.append(linha, ponta);
    desenho.append(svg);
    if (nome(e)) {
      const meio = linha.getPointAtLength(linha.getTotalLength() / 2);
      const nota = criar(desenho, "span", "ap-nota", nome(e));
      Object.assign(nota.style, { left: meio.x + "px", top: meio.y + "px" });
      return [svg, nota];
    }
    return [svg];
  };
  const legenda = criar(dialogo, "div", "ap-legenda");
  legenda.setAttribute("aria-live", "polite");
  const rodape = criar(dialogo, "div", "ap-nav");
  const voltar = criar(rodape, "button", "", "Anterior");
  const contador = criar(rodape, "span", "");
  const avancar = criar(rodape, "button", "ap-avancar", "Próximo");
  dialogo.showModal();
  const observar = new ResizeObserver(() => {
    const z = Math.min(palco.clientWidth / largura, palco.clientHeight / altura);
    desenho.style.transform = "scale(" + z + ")";
  });
  if (passos.length || cartoes.length) {
    Object.assign(desenho.style, { width: largura + "px", height: altura + "px" });
    observar.observe(palco);
    for (const fase of base.filter(e => tipo(e) === "fase")) caixa(fase, "ap-fase", nome(fase));
    for (const cartao of cartoesPorEtapa.get(undefined) ?? []) desenharCartao(cartao);
  }
  if (!passos.length) {
    legenda.textContent = "Inclua uma etapa para apresentar o processo.";
    rodape.hidden = true;
  }
  let atual = -1;
  const exibidos = [];
  function mostrar(i) {
    if (i < 0 || i >= passos.length || i === atual) return;
    if (i < atual) exibidos.pop().forEach(el => el.remove());
    const { item, tipo: papelAtual, faixa } = passos[i];
    const { detalhe, seloLivre, esforco, cliente } = papel(item) ?? {};
    const fixos = [SELOS[esforco]?.n && SELOS[esforco], cliente && SELOS.cliente].filter(Boolean);
    const atencoes = cartoesPorEtapa.get(item.id) ?? [];
    if (i > atual) {
      if (item.type === "arrow") exibidos.push(seta(item));
      else if (tipo(item) === "raia") {
        const ator = caixa(item, "ap-ator", nome(item));
        ator.style.backgroundColor = item.backgroundColor;
        const fundo = faixa && caixa(faixa, "ap-raia");
        if (fundo) fundo.style.backgroundColor = faixa.backgroundColor;
        exibidos.push(fundo ? [ator, fundo] : [ator]);
      } else {
        const etapa = caixa(item, "ap-etapa", nome(item));
        if (detalhe) criar(etapa, "small", "", detalhe);
        if (seloLivre) criar(etapa, "span", "", seloLivre);
        if (fixos.length) {
          const selos = criar(etapa, "div", "ap-selos");
          for (const selo of fixos) {
            const badge = criar(selos, "span", "ap-selo-fixo", selo.n || selo.nome);
            badge.title = selo.nome;
            badge.style.backgroundColor = selo.cor;
            badge.style.color = selo.letra;
          }
        }
        exibidos.push([etapa, ...atencoes.map(cartao => desenharCartao(cartao, item))]);
      }
    }
    atual = i;
    exibidos.forEach((grupo, indice) => grupo.forEach(el => el.classList.toggle("ap-atual", indice === atual)));
    legenda.replaceChildren();
    criar(legenda, "span", "", papelAtual);
    const fluxo = item.type === "arrow" && !nome(item) ? "Siga a seta" : "";
    criar(legenda, "strong", "", nome(item) || fluxo || "Sem título");
    const descricoes = [detalhe, seloLivre, ...fixos.map(selo => [selo.n, selo.nome].filter(Boolean).join(" ")),
      ...atencoes.map(cartao => [rotuloDoCartao(cartao), nome(cartao)].filter(Boolean).join(": "))].filter(Boolean);
    if (descricoes.length) criar(legenda, "small", "", descricoes.join(" · "));
    contador.textContent = (i + 1) + " de " + passos.length;
    voltar.disabled = i === 0;
    avancar.disabled = i === passos.length - 1;
  }
  voltar.onclick = () => mostrar(atual - 1);
  avancar.onclick = () => mostrar(atual + 1);
  const tecla = ev => {
    if (!dialogo.open) return;
    ev.stopImmediatePropagation();
    if (ev.key === "Escape") { ev.preventDefault(); dialogo.close(); }
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      ev.preventDefault();
      if (!ev.repeat) mostrar(atual + (ev.key === "ArrowRight" ? 1 : -1));
    }
    if (ev.repeat && (ev.key === "Enter" || ev.key === " ")) ev.preventDefault();
  };
  window.addEventListener("keydown", tecla, true);
  dialogo.onclose = () => {
    observar.disconnect();
    window.removeEventListener("keydown", tecla, true);
    dialogo.remove();
  };
  mostrar(0);
  if (!avancar.disabled && passos.length) avancar.focus();
}
