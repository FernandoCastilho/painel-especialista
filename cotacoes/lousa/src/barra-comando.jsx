import { Component, useEffect, useMemo, useRef, useState } from "react";
import { restoreElements, CaptureUpdateAction } from "@excalidraw/excalidraw";
import { LIMITE_CARTOES, LOUSA_INDICE_META, buscarItens, comandoValido, estadoTooltip, lerComando, separarPeriodo, tituloValido } from "../../src/lousaComando.js";
import "./barra-comando.css";

// Barra / da Lousa (item 56): busca nos itens indexados do Painel e insere o cartão vivo no quadro.
// O cartão é um retângulo do quadro (move, redimensiona, duplica, apaga); por cima dele, uma
// janela do próprio Painel (?cartao=) desenha a peça ao vivo, também na apresentação.
const api = () => window.lousaAPI;
const digitando = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName ?? "") || e.target?.isContentEditable;
const idNovo = () => Math.random().toString(36).slice(2, 12);

const ehCartao = (e) => !e.isDeleted && e.customData && Object.hasOwn(e.customData, "lousaCartao");
// Ler um comando busca nos 660 itens: guarda o resultado para não repetir a cada repintura.
const lidos = new Map();
const fichaDo = (comando) => {
  if (!lidos.has(comando)) { if (lidos.size > 200) lidos.clear(); const { titulo, origem } = lerComando(comando); lidos.set(comando, { titulo, origem }); }
  return lidos.get(comando);
};
// Na apresentação, o cartão segue a mesma opacidade do desenho: some junto com a área dele.
const opacidadeDo = (e) => window.lousaApresentacao?.opacidades?.get(e.id)?.opacity ?? e.opacity ?? 100;
const contarCartoes = (a) => (a?.getSceneElements() ?? []).filter(ehCartao).length;

function inserir(comando) {
  const a = api(); if (!a) return { ok: false, aviso: "O quadro ainda está abrindo. Tente de novo." };
  if (!comandoValido(comando)) return { ok: false, aviso: "Comando inválido ou longo demais. Confira e tente de novo." };
  if (contarCartoes(a) >= LIMITE_CARTOES) return { ok: false, aviso: `Limite de ${LIMITE_CARTOES} cartões vivos neste quadro. Apague um cartão para inserir outro.` };
  const s = a.getAppState(), z = s.zoom.value;
  const largura = Math.min(760, Math.max(340, (s.width - 80) / z)), altura = Math.min(560, Math.max(300, (s.height - 140) / z));
  const x = s.width / 2 / z - s.scrollX - largura / 2, y = s.height / 2 / z - s.scrollY - altura / 2;
  const cartao = lerComando(comando);
  const [el] = restoreElements([{
    id: idNovo(), type: "rectangle", x, y, width: largura, height: altura, angle: 0,
    strokeColor: "#294766ff", backgroundColor: "#0d2038ff", fillStyle: "solid", strokeWidth: 1, strokeStyle: "solid",
    roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: { type: 3 }, seed: Math.floor(Math.random() * 2 ** 31),
    version: 1, versionNonce: Math.floor(Math.random() * 2 ** 31), isDeleted: false, boundElements: null, updated: Date.now(),
    link: null, locked: false, customData: { lousaCartao: comando, titulo: cartao.titulo },
  }], null, { repairBindings: true });
  a.updateScene({ elements: [...a.getSceneElementsIncludingDeleted(), el], appState: { selectedElementIds: { [el.id]: true } }, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  return { ok: true };
}

class ProtecaoCartao extends Component {
  state = { falhou: false };
  static getDerivedStateFromError() { return { falhou: true }; }
  render() {
    return this.state.falhou
      ? <div className="cartao-invalido" style={this.props.estilo} role="alert">Este cartão não pôde ser montado. Os outros cartões e o quadro não foram afetados. Selecione pela alça e apague se quiser.</div>
      : this.props.children;
  }
}

function moverCartao(id, mudanca) {
  const a = api(); if (!a) return;
  a.updateScene({
    elements: a.getSceneElementsIncludingDeleted().map((e) => (e.id === id ? { ...e, ...mudanca(e), version: e.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31) } : e)),
    appState: { selectedElementIds: { [id]: true } },
    captureUpdate: CaptureUpdateAction.EVENTUALLY,
  });
}

function CartaoVivo({ e, s, vivo }) {
  const z = s.zoom.value;
  const estilo = {
    left: s.offsetLeft + (e.x + s.scrollX) * z, top: s.offsetTop + (e.y + s.scrollY) * z,
    width: e.width * z, height: e.height * z, opacity: opacidadeDo(e) / 100, visibility: opacidadeDo(e) ? undefined : "hidden",
    transform: e.angle ? `rotate(${e.angle}rad)` : undefined, transformOrigin: "center",
  };
  const valido = comandoValido(e.customData.lousaCartao);
  const titulo = tituloValido(e.customData.titulo, valido ? fichaDo(e.customData.lousaCartao).titulo : "Cartão inválido");
  const origem = valido ? fichaDo(e.customData.lousaCartao).origem : null;
  const arrastar = (modo) => (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const x0 = ev.clientX, y0 = ev.clientY, base = { x: e.x, y: e.y, width: e.width, height: e.height };
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
    const mover = (m) => {
      const dx = (m.clientX - x0) / z, dy = (m.clientY - y0) / z;
      moverCartao(e.id, () => modo === "mover"
        ? { x: base.x + dx, y: base.y + dy }
        : { width: Math.max(260, base.width + dx), height: Math.max(200, base.height + dy) });
    };
    const soltar = () => { removeEventListener("pointermove", mover); removeEventListener("pointerup", soltar); removeEventListener("pointercancel", soltar); };
    addEventListener("pointermove", mover); addEventListener("pointerup", soltar); addEventListener("pointercancel", soltar);
  };
  const selecionar = () => api()?.updateScene({ appState: { selectedElementIds: { [e.id]: true } }, captureUpdate: CaptureUpdateAction.NEVER });
  return <ProtecaoCartao estilo={estilo}>
    <div className="cartao-vivo" style={estilo}>
      {valido && vivo
        ? <iframe title={`Cartão vivo: ${titulo}`} src={`../index.html?cartao=${encodeURIComponent(e.customData.lousaCartao)}`} loading="lazy" />
        : <div className="cartao-invalido" role="alert">{valido
          ? `Limite de ${LIMITE_CARTOES} cartões vivos: este fica pausado. Apague outro cartão para ele voltar.`
          : "Cartão com comando inválido (arquivo com defeito). O quadro continua aberto: selecione pela alça e apague este retângulo."}</div>}
      <button type="button" className="cartao-alca" aria-label={`Pegar cartão ${titulo}. Arraste para mover; duplo clique abre a tela de origem.`}
        title="Arraste para mover · duplo clique abre a origem"
        onPointerDown={arrastar("mover")} onClick={selecionar}
        onDoubleClick={(ev) => { ev.preventDefault(); if (origem) window.open(`../index.html${origem}`, "_blank", "noopener"); }}>
        <span aria-hidden="true">⠿</span> {titulo}
      </button>
      <button type="button" className="cartao-canto" aria-label={`Redimensionar cartão ${titulo}`} title="Arraste para redimensionar"
        onPointerDown={arrastar("tamanho")} onClick={selecionar} />
    </div>
  </ProtecaoCartao>;
}

function CartoesVivos() {
  const [, pintar] = useState(0);
  const assinatura = useRef("");
  useEffect(() => {
    let vivo = true;
    const passo = () => {
      if (!vivo) return;
      try {
        const a = api(), s = a?.getAppState();
        const els = (a?.getSceneElements() ?? []).filter(ehCartao);
        const nova = els.map((e) => [e.id, e.x, e.y, e.width, e.height, e.angle, opacidadeDo(e), comandoValido(e.customData.lousaCartao) ? e.customData.lousaCartao : "invalido"].join(":")).join("|")
          + (s ? `|${s.scrollX}|${s.scrollY}|${s.zoom.value}|${s.offsetLeft}|${s.offsetTop}` : "");
        if (nova !== assinatura.current) { assinatura.current = nova; pintar((n) => n + 1); }
      } catch { /* quadro trocando */ }
      requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    return () => { vivo = false; };
  }, []);
  const a = api(), s = a?.getAppState();
  if (!s) return null;
  const els = (a.getSceneElements() ?? []).filter(ehCartao);
  let vivos = 0;
  return <div className="cartoes-vivos">
    {els.map((e) => {
      const vivo = comandoValido(e.customData.lousaCartao) && vivos < LIMITE_CARTOES;
      if (vivo) vivos++;
      return <CartaoVivo key={e.id} e={e} s={s} vivo={vivo} />;
    })}
  </div>;
}

export default function BarraComando() {
  const [aberta, setAberta] = useState(false), [texto, setTexto] = useState("/"), [sel, setSel] = useState(0), [aviso, setAviso] = useState("");
  const campo = useRef(null);
  const escrito = texto.normalize("NFC");
  const calculo = /^\/\s*(calculo|cálculo)\b/i.test(escrito);
  const direto = calculo || /^\/\s*(calculadora|iof)\b/i.test(escrito);
  // Período e frequência saem da busca e voltam junto do item escolhido, por Enter, toque ou Tab.
  const { busca, sufixo } = useMemo(() => separarPeriodo(escrito.replace(/^\/\s*/, "")), [escrito]);
  const resultados = useMemo(() => (calculo ? [] : buscarItens(busca, 10)), [busca, calculo]);
  const comPeriodo = (item) => (sufixo ? `${item.comando} ${sufixo}` : item.comando);
  const tooltip = useMemo(() => estadoTooltip(texto), [texto]);
  const abrir = () => { setAberta(true); setTexto("/"); setSel(0); setAviso(""); requestAnimationFrame(() => campo.current?.focus()); };
  const fechar = () => { setAberta(false); api()?.focus?.(); };
  const confirmar = (comando) => {
    const c = comando.trim();
    if (!c || c === "/") return;
    const r = inserir(c.startsWith("/") ? c : `/${c}`);
    if (r.ok) fechar(); else setAviso(r.aviso);
  };
  useEffect(() => {
    const tecla = (e) => {
      if (window.lousaApresentacao?.ativa || aberta || digitando(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "/") { e.preventDefault(); e.stopImmediatePropagation(); abrir(); }
    };
    addEventListener("keydown", tecla, true);
    return () => removeEventListener("keydown", tecla, true);
  }, [aberta]);
  const aoTeclar = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); fechar(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setSel((n) => Math.min(resultados.length - 1, n + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((n) => Math.max(0, n - 1)); }
    else if (e.key === "Tab") {
      e.preventDefault();
      if (tooltip?.fantasma) setTexto(texto + tooltip.fantasma);
      else if (resultados[sel]) setTexto(comPeriodo(resultados[sel]) + " ");
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (direto) confirmar(texto);
      else if (resultados[sel]) confirmar(comPeriodo(resultados[sel]));
      else setAviso("Nada no índice com esse nome: nada foi inserido.");
    }
  };
  return <>
    <CartoesVivos />
    <button type="button" className="barra-comando-botao" onClick={abrir} aria-label="Inserir item do Painel (barra /)" title="Inserir item do Painel ( / )">/</button>
    {aberta && <div className="barra-comando-fundo" onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div className="barra-comando" role="dialog" aria-modal="true" aria-label="Inserir item do Painel">
        <label className="barra-comando-campo">
          <span>Inserir item do Painel</span>
          <input ref={campo} value={texto} onChange={(e) => { setTexto(e.target.value); setSel(0); setAviso(""); }} onKeyDown={aoTeclar}
            placeholder="/usdbrl 12 meses mensal · /dado caminhão · /calculadora · /cálculo …" autoComplete="off" spellCheck={false} />
        </label>
        {tooltip && <div className="barra-comando-tooltip" role="status">
          <code>{tooltip.sintaxe}</code>
          <div className="barra-comando-chips">{tooltip.campos.map((c) =>
            <span key={c.nome} className={c.estado}>{c.estado === "feito" ? "✓ " : ""}{c.nome}</span>)}</div>
          <p>Separe por ponto e vírgula. Tab completa{tooltip.fantasma ? `: ${tooltip.fantasma}` : ""}. {tooltip.faltam.length ? `Falta: ${tooltip.faltam.join(", ")}.` : "Enter insere o cálculo."}</p>
        </div>}
        {!calculo && <ul className="barra-comando-lista" role="listbox" aria-label="Itens do Painel">
          {resultados.map((item, i) => <li key={item.id}>
            <button type="button" role="option" aria-selected={i === sel} className={i === sel ? "sel" : ""}
              onMouseEnter={() => setSel(i)} onClick={() => confirmar(comPeriodo(item))}>
              <code>{item.comando}</code>
              <span><b>{item.nome}</b><small>{item.grupo} · {item.subgrupo} · {item.estado}</small></span>
              {item.estado !== "bloco vivo" && <em>falta bloco</em>}
            </button></li>)}
          {!resultados.length && !direto && <li className="vazio">Nada no índice com esse nome. Confira a escrita ou tente o nome do assunto.</li>}
        </ul>}
        {direto && <button type="button" className="barra-comando-inserir" onClick={() => confirmar(texto)}>{calculo ? "Inserir cálculo" : /iof/i.test(escrito) ? "Inserir IOF" : "Inserir calculadoras"}</button>}
        {aviso && <p role="alert">{aviso}</p>}
        <footer>↑↓ navegar · Tab completar · Enter inserir · Esc fechar · {LOUSA_INDICE_META.total} itens indexados · até {LIMITE_CARTOES} cartões vivos por quadro</footer>
      </div>
    </div>}
  </>;
}
