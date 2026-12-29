/* global ClipboardEvent, DataTransfer, HTMLTextAreaElement, document, navigator, setTimeout, window */
// Copiar texto da Lousa: fora daqui ele chega sem formatação, em Arial 11.
// Dentro da Lousa nada muda: o desenho completo segue junto, no formato próprio (NOSSO), e é ele que o colar usa.
{
  const NOSSO = "application/vnd.lousa.clipboard+json";
  const ARIAL = "font-family:Arial,sans-serif;font-size:11pt;font-weight:normal;font-style:normal;text-decoration:none";
  const trocas = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
  const emArial = (texto) => '<meta charset="utf-8">' + texto.split("\n").map((linha) => {
    const seguro = linha.replace(/[&<>"]/g, (c) => trocas[c]).replace(/^ | (?= )/g, "&nbsp;");
    return `<p style="margin:0;${ARIAL}"><span style="${ARIAL}">${seguro || "<br>"}</span></p>`;
  }).join("");
  const digitavel = (e) => !!e?.closest?.("input, textarea, [contenteditable]:not([contenteditable=false])");

  // Texto dos elementos copiados; "" quando há algo além de textos e de formas com texto dentro.
  const textoDe = (elementos) => {
    const textos = elementos.filter((e) => e.type === "text"), donos = new Set(textos.map((e) => e.containerId));
    if (elementos.some((e) => e.type !== "text" && !donos.has(e.id))) return "";
    return textos.sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.originalText ?? e.text).join("\n");
  };
  // O que o editor copiou vem como JSON, tanto no evento quanto na caixa de texto provisória do "Recortar" e do menu.
  const doEditor = (json) => {
    try { const d = JSON.parse(json); return d.type === "lousa/clipboard" ? textoDe(d.elements) : ""; } catch { return ""; }
  };

  const copiar = (ev) => {
    const alvo = ev.target, caixa = alvo instanceof HTMLTextAreaElement;
    const editando = caixa && !!alvo.closest(".lousa"), provisoria = caixa && alvo.readOnly && alvo.parentNode === document.body;
    if (digitavel(alvo) && !editando && !provisoria) return;
    // Entra na fila do document depois do editor, que grava primeiro o formato próprio.
    document.addEventListener(ev.type, () => {
      const area = ev.clipboardData, desenho = editando ? "" : provisoria ? alvo.value : area.getData(NOSSO);
      const texto = editando ? alvo.value.slice(alvo.selectionStart, alvo.selectionEnd) : doEditor(desenho);
      if (!texto) return;
      if (desenho) area.setData(NOSSO, desenho);
      area.setData("text/plain", texto);
      area.setData("text/html", emArial(texto));
      ev.preventDefault();
      if (editando && ev.type === "cut") document.execCommand("delete"); // mantém o desfazer
    }, { once: true });
  };
  window.addEventListener("copy", copiar, true);
  window.addEventListener("cut", copiar, true);

  // Este caminho só leva texto puro. Recusado, o editor usa a caixa provisória, que passa por copiar().
  const area = navigator.clipboard, escrever = area?.writeText?.bind(area);
  if (escrever) area.writeText = (t) => {
    if (!doEditor(t)) return escrever(t);
    const foco = document.activeElement;
    setTimeout(() => document.activeElement === document.body && foco?.focus?.()); // a caixa provisória tira o foco do quadro
    return Promise.reject(new Error("copiar com formato"));
  };

  // O editor lê só o texto simples ao colar; aqui ele recebe o desenho completo que veio junto.
  window.addEventListener("paste", (ev) => {
    const desenho = ev.isTrusted && !digitavel(ev.target) && ev.clipboardData?.getData(NOSSO);
    if (!desenho || ev.clipboardData.getData("text/plain") === desenho) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const dados = new DataTransfer();
    dados.setData("text/plain", desenho);
    ev.target.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dados, bubbles: true, cancelable: true }));
  }, true);
}
