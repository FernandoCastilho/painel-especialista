/* global addEventListener, document, Event, KeyboardEvent, navigator, setTimeout, window */
// Listas nos textos e post-its da Lousa: botões no painel do texto, atalhos e continuação com Enter.
import { createElement as el } from "react";
import * as listas from "./listas-texto";
import "./listas.css";
{
  const api = () => window.lousaAPI;
  const aberto = () => document.querySelector("textarea.lousa-wysiwyg");
  const TECLA = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  let minha = false, antes = null, shift = false;
  const alinhamento = new Map(); // como o texto estava antes de virar lista, para voltar ao desligar

  // Troca só o trecho que mudou, pelo caminho do navegador, para o desfazer continuar valendo.
  const trocar = (campo, r) => {
    const a = campo.value, b = r.texto;
    if (a !== b) {
      let i = 0, f = 0;
      while (i < a.length && i < b.length && a[i] === b[i]) i++;
      while (f < a.length - i && f < b.length - i && a[a.length - 1 - f] === b[b.length - 1 - f]) f++;
      const novo = b.slice(i, b.length - f);
      minha = true;
      campo.focus({ preventScroll: true });
      campo.setSelectionRange(i, a.length - f);
      if (!document.execCommand(novo ? "insertText" : "delete", false, novo)) { campo.setRangeText(novo); campo.dispatchEvent(new Event("input")); }
      minha = false;
    }
    campo.setSelectionRange(r.ini, r.fim);
    marcar();
  };

  // Lista centralizada fica torta: ao virar lista, o texto vai para a esquerda.
  const alinhar = (textAlign) => {
    const t = api().getAppState().editingTextElement, e = t && api().getSceneElements().find((x) => x.id === t.id);
    if (!e || !textAlign || e.textAlign === textAlign) return;
    if (textAlign === "left") alinhamento.set(e.id, e.textAlign);
    const novo = { ...e, textAlign, version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() };
    api().updateScene({ elements: api().getSceneElementsIncludingDeleted().map((x) => (x.id === e.id ? novo : x)), appState: { editingTextElement: novo }, captureUpdate: "EVENTUALLY" });
  };

  const noCampo = (campo, acao) => {
    const { value, selectionStart: ini, selectionEnd: fim } = campo;
    if (acao === "mais" || acao === "menos") { const r = listas.nivelar(value, ini, fim, acao === "mais" ? 1 : -1); if (r) trocar(campo, r); return; }
    const r = listas.alternar(value, ini, fim, acao);
    trocar(campo, r);
    if (listas.tipoEm(r.texto, r.ini, r.fim)) alinhar("left");
    else if (!listas.temItem(r.texto, 0, r.texto.length)) { const id = api().getAppState().editingTextElement?.id; alinhar(alinhamento.get(id)); alinhamento.delete(id); }
  };

  // Item só selecionado: abre o texto dele, como o Enter do editor, e aplica em todas as linhas.
  const fazer = (acao) => {
    const campo = aberto();
    if (campo) {
      noCampo(campo, acao);
      // Aberto pelo celular, o painel fecha e devolve o cursor ao lugar de antes: repõe o certo.
      const { value, selectionStart: ini, selectionEnd: fim } = campo;
      setTimeout(() => { if (campo.isConnected && campo.value === value) campo.setSelectionRange(ini, fim); }, 60);
      return;
    }
    if (!umSo()) return;
    document.dispatchEvent(Object.assign(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }), { doPostIt: true }));
    let voltas = 0;
    const esperar = () => {
      const c = aberto();
      if (!c) { if (++voltas < 100) setTimeout(esperar, 10); return; }
      c.focus({ preventScroll: true });
      c.setSelectionRange(0, c.value.length);
      noCampo(c, acao);
      c.setSelectionRange(c.value.length, c.value.length);
    };
    esperar();
  };
  const umSo = () => {
    const s = api()?.getAppState();
    if (!s || s.viewModeEnabled) return false;
    const itens = api().getSceneElements().filter((e) => s.selectedElementIds[e.id] && !e.containerId);
    return itens.length === 1 && !itens[0].locked && !itens[0].customData && /^(text|stickynote|rectangle|diamond|ellipse)$/.test(itens[0].type);
  };

  addEventListener("keydown", (ev) => {
    shift = ev.shiftKey;
    const cmd = ev.ctrlKey || ev.metaKey, campo = ev.target?.matches?.("textarea.lousa-wysiwyg") ? ev.target : null;
    if (ev.isComposing || ev.altKey || window.lousaApresentacao?.ativa) return;
    let acao = null;
    if (cmd && ev.shiftKey && (campo || (!ev.target?.closest?.("input,textarea,select,dialog,[contenteditable=true]") && umSo()))) acao = { Digit7: "numeros", Digit8: "pontos" }[ev.code];
    // No post-it o Tab já cria o próximo (post-it.js, que ouve antes); ali o nível muda pelos botões ou por Ctrl+].
    else if (campo && listas.temItem(campo.value, campo.selectionStart, campo.selectionEnd)) acao = ev.key === "Tab" && !cmd ? (ev.shiftKey ? "menos" : "mais") : cmd ? { BracketRight: "mais", BracketLeft: "menos" }[ev.code] : null;
    if (!acao) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    fazer(acao);
  }, true);

  // beforeinput e não keydown: no teclado do celular a tecla não chega com nome.
  addEventListener("beforeinput", (ev) => {
    const campo = ev.target;
    if (minha || !campo.matches?.("textarea.lousa-wysiwyg")) return;
    const { value, selectionStart: ini, selectionEnd: fim } = campo;
    antes = value;
    if (!ev.cancelable || ev.isComposing) return;
    const quebra = ev.inputType === "insertLineBreak" || ev.inputType === "insertParagraph";
    const r = quebra ? listas.enter(value, ini, fim, shift) : ev.inputType === "deleteContentBackward" && ini === fim ? listas.apagar(value, ini) : null;
    if (!r) return;
    ev.preventDefault();
    trocar(campo, r);
    if (quebra) alinhar("left");
  }, true);

  addEventListener("input", (ev) => {
    const campo = ev.target;
    if (minha || antes === null || !campo.matches?.("textarea.lousa-wysiwyg")) return;
    const velho = antes, pos = campo.selectionStart;
    antes = null;
    if (/^insert(Composition)?Text$/.test(ev.inputType)) {
      const r = !ev.isComposing && listas.atalho(campo.value, pos);
      if (r) { trocar(campo, r); alinhar("left"); }
    } else if (/^(delete|insertFrom|insertLineBreak)/.test(ev.inputType)) {
      const texto = listas.renumerar(campo.value, velho);
      if (texto !== campo.value) trocar(campo, listas.comCursor(campo.value, texto, pos, campo.selectionEnd));
    }
  }, true);

  // Botão aceso conforme a linha do cursor. Fora do React, porque mover o cursor não redesenha o painel.
  const marcar = () => {
    const botoes = document.querySelectorAll(".listas-lousa [data-lista]");
    if (!botoes.length) return;
    const campo = aberto();
    let tipo = null, item = false;
    if (campo) { tipo = listas.tipoEm(campo.value, campo.selectionStart, campo.selectionEnd); item = listas.temItem(campo.value, campo.selectionStart, campo.selectionEnd); }
    else {
      const s = api().getAppState(), t = api().getSceneElements().find((e) => e.type === "text" && (s.selectedElementIds[e.id] || s.selectedElementIds[e.containerId]));
      if (t) { tipo = listas.tipoEm(t.originalText, 0, t.originalText.length); item = listas.temItem(t.originalText, 0, t.originalText.length); }
    }
    for (const b of botoes) {
      if (/^(mais|menos)$/.test(b.dataset.lista)) b.disabled = !item; else b.setAttribute("aria-pressed", String(b.dataset.lista === tipo));
    }
  };
  document.addEventListener("selectionchange", marcar);

  const BOTOES = [
    ["pontos", `Lista com marcadores (${TECLA}+Shift+8)`, "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"],
    ["numeros", `Lista numerada (${TECLA}+Shift+7)`, "M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v5M4 9h3M4 15.2c.6-1.4 3-1 2.7.5-.2 1-1.7 1.8-2.7 3.3h3"],
    ["menos", `Diminuir o nível (${TECLA}+[)`, "M4 5h16M11 10h9M11 14h9M4 19h16M7 9.5 4 12l3 2.5"],
    ["mais", `Aumentar o nível (${TECLA}+])`, "M4 5h16M11 10h9M11 14h9M4 19h16M4 9.5 7 12l-3 2.5"],
  ];
  const painel = () => (aberto() || umSo() ? el("fieldset", { className: "listas-lousa", ref: (x) => { if (x) setTimeout(marcar); } }, el("legend", null, "Lista"),
    el("div", { className: "buttonList" }, BOTOES.map(([acao, nome, d]) => el("button", {
      key: acao, type: "button", title: nome, "aria-label": nome.replace(/ \(.*/, ""), "data-lista": acao,
      onMouseDown: (ev) => ev.preventDefault(), // o texto aberto não perde o cursor
      onClick: () => fazer(acao),
    }, el("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", strokeWidth: acao === "pontos" ? 1.8 : 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, el("path", { d })))))) : null);
  window.listasNaLousa = { painel };
}
