import "./cores"; // antes do motor, que já usa as cores ao carregar
import { Component, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Excalidraw as Quadro, MainMenu, WelcomeScreen, Footer, restoreElements, exportScene, loadFromBlob, CaptureUpdateAction } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import "./estilo.css";
import * as quadros from "./quadros";
// Ajudas da Lousa. Falam com o editor por window.lousaAPI e entram antes dele, para ouvir o teclado primeiro.
import "./mapa-na-lousa";
import "./copiar-texto";
import "./guias";
import "./caracteres";
import "./post-it";
import "./listas"; // depois do post-it: o Tab dele vem primeiro
import "./processo";
import "./zoom-na-selecao";
import "./laser-reto";
import "./faixa-do-menu.css";
import "./cores.css";
import "./lousa-apresentacao";
import "./lousa-apresentacao.css";
import BarraComando from "./barra-comando";

window.EXCALIDRAW_ASSET_PATH = new URL("./", document.baseURI).href; // fontes só da nossa pasta

// Só o que vale guardar da tela: posição, grade e estilo escolhido. O tema é o do Painel.
const PREFERENCIAS = /^(currentItem|scroll[XY]$|zoom$|viewBackgroundColor$|grid|objectsSnapMode|zenMode)/;
const filtrar = (estado) => {
  const saida = Object.fromEntries(Object.entries(estado).filter(([k]) => PREFERENCIAS.test(k)));
  // Apresentação aberta: fundo marinho, cor do lápis e câmera são provisórios.
  // Guardar o valor de antes, para fechar a aba no meio do play não mudar o quadro.
  const ap = window.lousaApresentacao;
  if (ap?.ativa) {
    saida.viewBackgroundColor = ap.fundo;
    saida.currentItemStrokeColor = ap.corLapis;
    saida.currentItemStrokeWidth = ap.larguraLapis;
    saida.scrollX = ap.scrollX; saida.scrollY = ap.scrollY; saida.zoom = { value: ap.zoom };
  }
  return saida;
};
const restaurar = (elements) => restoreElements(elements, null, { repairBindings: true });
const comImagem = (files) => Object.values(files ?? {}).filter((f) => typeof f?.dataURL === "string");
const ERRO = "Não foi possível guardar neste navegador. Salve o arquivo.";
const ERRO_LER = "Não foi possível abrir os quadros guardados. Nada foi apagado. Recarregue a página.";

// Mesma origem que o Painel: copia o tema dele e acompanha a troca.
const temaDoPainel = () => { try { return parent.document.documentElement.dataset.theme === "light" ? "light" : "dark"; } catch { return "dark"; } };
const vestir = () => { const t = temaDoPainel(); if (document.documentElement.dataset.theme !== t) document.documentElement.dataset.theme = t; }; // só troca se mudou: aberta sozinha, a página observa a si mesma
vestir();
try { new MutationObserver(vestir).observe(parent.document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); } catch { /* fora do Painel */ }

// Usa o atalho do próprio editor para salvar o arquivo.
const atalho = (key) => {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  document.dispatchEvent(new KeyboardEvent("keydown", { key, code: `Key${key.toUpperCase()}`, ctrlKey: !mac, metaKey: mac, bubbles: true, cancelable: true }));
};

// Tela cheia: aumenta a moldura da Lousa dentro do Painel. Onde o navegador não oferece
// tela cheia (iPhone), a moldura cobre a página inteira.
const ATALHO_TELA = `${/Mac|iPhone|iPad/.test(navigator.platform) ? "Option" : "Alt"}+Enter`;
const moldura = window.frameElement ?? document.documentElement;
const emTelaCheia = () => moldura.ownerDocument.fullscreenElement === moldura || moldura.classList.contains("cheia");
const alternarTela = async () => {
  const pagina = moldura.ownerDocument;
  if (pagina.fullscreenElement === moldura) return pagina.exitFullscreen(); // o Painel pode estar em tela cheia sozinho
  if (moldura.classList.contains("cheia")) moldura.classList.remove("cheia");
  else try { await moldura.requestFullscreen(); } catch { moldura.classList.add("cheia"); } // iPhone: a função nem existe
  pagina.dispatchEvent(new Event("fullscreenchange"));
};
addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!e.repeat) alternarTela();
}, true);

const PASTA = "M3 6h6l2 2h10v11H3z";
const Icone = ({ d }) => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const TelaCheia = () => {
  const [cheia, setCheia] = useState(emTelaCheia);
  useEffect(() => {
    const pagina = moldura.ownerDocument, ver = () => setCheia(emTelaCheia());
    pagina.addEventListener("fullscreenchange", ver);
    return () => pagina.removeEventListener("fullscreenchange", ver);
  }, []);
  const nome = cheia ? "Sair da tela cheia" : "Tela cheia";
  return <button type="button" onClick={alternarTela} title={`${nome} (${ATALHO_TELA})`} aria-label={nome}><Icone d={cheia ? "M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5" : "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"} /></button>;
};

const miniatura = async (elements, files) => {
  const vivos = elements.filter((e) => !e.isDeleted);
  if (!vivos.length) return null;
  const foto = vivos.some((e) => e.type === "image" || window.lousaCores.exata(e.backgroundColor)); // marca para a tela escura não inverter a foto nem a cor exata
  const b = await exportScene({ type: "jpeg", data: { elements: vivos, files, appState: { viewBackgroundColor: "#ffffff" } }, config: { maxWidthOrHeight: 480, padding: 16 } });
  return new Promise((ok) => { const l = new FileReader(); l.onload = () => ok(l.result.length < 90000 ? l.result.replace(";", foto ? ";foto=1;" : ";") : null); l.readAsDataURL(b); });
};

function Desenho({ id, inicial, biblioteca, aoErro, aoArquivo }) {
  const api = useRef(null), ultimo = useRef(null), relogio = useRef(0), relogioMini = useRef(0), assinatura = useRef("");
  const apagados = useRef(inicial.apagados ?? {}), arquivos = useRef(inicial.files ?? {});
  const [tema, setTema] = useState(() => document.documentElement.dataset.theme);
  useEffect(() => {
    const olho = new MutationObserver(() => setTema(document.documentElement.dataset.theme));
    olho.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => olho.disconnect();
  }, []);

  const montar = useCallback((d) => {
    const fora = { ...apagados.current }, elements = [];
    for (const e of d.elements) if (e.isDeleted) fora[e.id] = e.version; else { delete fora[e.id]; elements.push(e); }
    apagados.current = Object.fromEntries(Object.entries(fora).slice(-2000));
    const usados = new Set(elements.map((e) => e.fileId).filter(Boolean)), files = {};
    for (const k of usados) { const f = d.files[k] ?? arquivos.current[k]; if (f) files[k] = f; }
    return { elements, appState: filtrar(d.appState), files, apagados: apagados.current };
  }, []);

  // saindo: a página pode acabar antes de o navegador gravar, então deixa uma cópia imediata.
  const salvar = useCallback(async (saindo) => {
    clearTimeout(relogio.current);
    const d = ultimo.current;
    if (!d) return;
    ultimo.current = null;
    try {
      const cena = montar(d);
      if (saindo === true) quadros.guardarEmergencia(id, cena);
      await quadros.salvar(id, cena);
      aoErro("");
    } catch (e) { console.error(e); ultimo.current ??= d; aoErro(ERRO); }
  }, [id, montar, aoErro]);

  const mudou = useCallback((elements, appState, files) => {
    // onChange também dispara com o mouse parado: só grava quando algo mudou.
    const desenho = elements.reduce((s, e) => (s * 31 + e.versionNonce) | 0, elements.length) + ":" + Object.keys(files).length + ":" + [window.lousaApresentacao?.ativa ? window.lousaApresentacao.fundo : appState.viewBackgroundColor, appState.gridModeEnabled, appState.gridSize, appState.gridStep];
    const nova = desenho + JSON.stringify(filtrar(appState)), antes = assinatura.current;
    if (nova === antes) return;
    assinatura.current = nova;
    if (antes === "") return;
    // Fundo e grade contam. Rolar ou ampliar não conta como edição: fica só para a próxima gravação do desenho.
    if (antes.startsWith(desenho)) { if (ultimo.current) ultimo.current = { elements, appState, files }; return; }
    ultimo.current = { elements, appState, files };
    clearTimeout(relogio.current);
    relogio.current = setTimeout(salvar, 300);
    clearTimeout(relogioMini.current);
    relogioMini.current = setTimeout(async () => {
      try { const m = await miniatura(elements, files); await salvar(); if (m !== quadros.ficha(id)?.miniatura) await quadros.salvar(id, undefined, m); } catch (e) { console.warn(e); }
    }, 1500);
  }, [salvar, id]);

  // Desenho que veio de arquivo, ou da Lousa anterior, ainda não tem miniatura.
  useEffect(() => {
    if (!quadros.ficha(id)?.miniatura) miniatura(restaurar(inicial.elements), arquivos.current).then((m) => m && quadros.salvar(id, undefined, m)).catch(console.warn);
  }, [id, inicial]);

  useEffect(() => {
    const sair = () => {
      // Mapa aberto para edição: passa o que está na tela para o quadro antes de guardar.
      if (window.mapaNaLousa.garantir()) mudou(api.current.getSceneElementsIncludingDeleted(), api.current.getAppState(), api.current.getFiles());
      salvar(true);
    };
    window.guardarQuadro = sair;
    const visivel = () => { if (document.hidden) sair(); };
    document.addEventListener("visibilitychange", visivel);
    addEventListener("pagehide", sair); // trocar de seção no Painel também passa por aqui
    const parar = quadros.ouvir((tipo, qual, cena) => {
      if (tipo !== "cena" || qual !== id || !api.current) return;
      const agora = montar({ elements: api.current.getSceneElementsIncludingDeleted(), appState: api.current.getAppState(), files: api.current.getFiles() });
      const junta = quadros.mesclar(agora, cena);
      apagados.current = junta.apagados;
      arquivos.current = { ...arquivos.current, ...cena.files };
      api.current.addFiles(comImagem(cena.files));
      api.current.updateScene({ elements: restaurar(junta.elements), captureUpdate: CaptureUpdateAction.NEVER });
    });
    return () => { if (window.guardarQuadro === sair) window.guardarQuadro = null; window.mapaNaLousa.quadroFechou(); sair(); api.current = null; clearTimeout(relogioMini.current); document.removeEventListener("visibilitychange", visivel); removeEventListener("pagehide", sair); parar(); };
  }, [salvar, montar, mudou, id]);

  const temPosicao = "scrollX" in (inicial.appState ?? {});
  return (
    <Quadro
      onExcalidrawAPI={(a) => {
        window.lousaAPI = a;
        window.mapaNaLousa.quadroAberto();
        api.current = a;
        // Primeira vez neste aparelho: enquadra o desenho inteiro, sem ampliar além de 100%.
        if (!temPosicao && inicial.elements.length) setTimeout(() => api.current?.setViewport({ target: api.current.getSceneElements(), fit: "scale-down", animation: false, offsets: { ui: true } }), 200);
      }}
      initialData={{ elements: restaurar(inicial.elements), appState: inicial.appState, files: Object.fromEntries(comImagem(inicial.files).map((f) => [f.id, f])), libraryItems: biblioteca, scrollToContent: !temPosicao }}
      onLibraryChange={(itens) => quadros.gravarGeral("biblioteca", itens).catch(console.error)}
      onChange={mudou}
      langCode="pt-BR"
      name={quadros.ficha(id)?.nome}
      theme={tema}
      autoFocus={!document.activeElement?.matches(".barra .nome")} // dois cliques numa aba fechada: o quadro abre sem tirar o cursor do nome
      handleKeyboardGlobally
      aiEnabled={false}
      validateEmbeddable={false}
      UIOptions={{ canvasActions: { export: { saveFileToDisk: true }, toggleTheme: false, loadScene: false } }}
    >
      <MainMenu>
        <MainMenu.Item onSelect={aoArquivo} icon={<Icone d={PASTA} />} shortcut={/Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd+O" : "Ctrl+O"}>Abrir arquivo</MainMenu.Item>
        <MainMenu.Item onSelect={() => window.dispatchEvent(new Event("lousa:inserir"))} icon={<Icone d="M12 4v16M4 12h16" />} shortcut="/">Inserir item do Painel</MainMenu.Item>
        <MainMenu.DefaultItems.Export />
        <MainMenu.DefaultItems.SaveAsImage />
        <MainMenu.DefaultItems.SearchMenu />
        <MainMenu.Item onSelect={alternarTela} icon={<Icone d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />} shortcut={ATALHO_TELA}>Tela cheia</MainMenu.Item>
        <MainMenu.DefaultItems.Help />
        <MainMenu.DefaultItems.ClearCanvas />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.ChangeCanvasBackground />
      </MainMenu>
      <WelcomeScreen>
        <WelcomeScreen.Center>
          <WelcomeScreen.Center.Heading>Escolha uma ferramenta e desenhe. Para levar o quadro a outro computador, salve o arquivo.</WelcomeScreen.Center.Heading>
        </WelcomeScreen.Center>
      </WelcomeScreen>
      <Footer />
    </Quadro>
  );
}

const quando = (t) => {
  const d = new Date(t), h = new Date();
  return d.toDateString() === h.toDateString() ? `hoje, ${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}` : d.toLocaleDateString("pt-BR");
};

const ABAS = { todos: "Todos", favoritos: "Favoritos", lixeira: "Lixeira" };
const VAZIO = { todos: "Nenhum quadro ainda.", favoritos: "Toque na estrela de um quadro para vê-lo aqui.", lixeira: "A lixeira está vazia." };
const cabe = { todos: (q) => !q.lixeira, favoritos: (q) => !q.lixeira && !!q.favorito, lixeira: (q) => !!q.lixeira };

function Quadros({ atual, aoAbrir, aoNovo, aoArquivo, aoFechar }) {
  const ref = useRef(null), [aba, setAba] = useState("todos"), [busca, setBusca] = useState(""), [certeza, setCerteza] = useState(null), [falha, setFalha] = useState("");
  useEffect(() => { ref.current.showModal(); }, []);
  const itens = quadros.lista().filter((q) => cabe[aba](q) && q.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const tentar = (f) => async () => { setFalha(""); try { await f(); } catch (e) { console.warn(e); setFalha("Não deu certo agora. Tente de novo."); } };
  return (
    <dialog ref={ref} className="quadros" aria-labelledby="tq" onClose={aoFechar} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} onKeyDown={(e) => e.stopPropagation()}>
      <div className="topo"><h2 id="tq">Meus quadros</h2><button type="button" onClick={() => ref.current.close()}>Fechar</button></div>
      <div className="acoes"><button type="button" className="principal" onClick={aoNovo}>Novo quadro</button><button type="button" onClick={aoArquivo}>Abrir arquivo</button></div>
      <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar quadros" aria-label="Buscar quadros" />
      <div className="abas" role="group" aria-label="Filtro">
        {Object.entries(ABAS).map(([k, nome]) => <button key={k} type="button" aria-pressed={aba === k} onClick={() => setAba(k)}>{nome}</button>)}
      </div>
      {falha && <p className="erro" role="alert">{falha}</p>}
      <ul>
        {itens.map((q) => (
          <li key={q.id} className={q.id === atual ? "atual" : ""}>
            <button type="button" className="abre" disabled={q.lixeira} onClick={() => aoAbrir(q.id)}>
              <span className="mini">{q.miniatura && <img src={q.miniatura} alt="" />}</span>
              <span><b>{q.nome}</b><small>{quando(q.atualizadoEm)}</small></span>
            </button>
            {q.lixeira
              ? <><button type="button" onClick={tentar(() => quadros.paraLixeira(q.id, false))}>Restaurar</button>
                <button type="button" onClick={certeza === q.id ? tentar(() => quadros.apagarDeVez(q.id)) : () => setCerteza(q.id)}>{certeza === q.id ? "Confirmar" : "Apagar de vez"}</button></>
              : <><button type="button" aria-pressed={!!q.favorito} aria-label={`${q.favorito ? "Tirar dos favoritos" : "Favoritar"} ${q.nome}`} onClick={tentar(() => quadros.favoritar(q.id, !q.favorito))}>{q.favorito ? "★" : "☆"}</button>
                <button type="button" aria-label={`Mover ${q.nome} para a lixeira`} onClick={tentar(() => quadros.paraLixeira(q.id, true))}>Lixeira</button></>}
          </li>
        ))}
        {!itens.length && <li className="vazio">{busca ? "Nenhum quadro com esse nome." : VAZIO[aba]}</li>}
      </ul>
    </dialog>
  );
}

// Um quadro por aba, na ordem em que foram criados: editar não muda o lugar. Nada troca sozinho, só com o clique.
// As setas do teclado andam pelas abas sem abrir; Enter ou espaço abre.
function Abas({ atual, aoAbrir, aoNovo, aoErro }) {
  const faixa = useRef(null), toque = useRef({}), saiu = useRef(false), [nomeando, setNomeando] = useState(null); // { id, tecla }
  const itens = quadros.lista().filter(cabe.todos).sort((a, b) => a.criadoEm - b.criadoEm || (a.id < b.id ? -1 : 1));

  // A aba aberta fica sempre à vista. Sem scrollIntoView, que rolaria também a página do Painel.
  const ordem = itens.map((q) => q.id + q.nome).join();
  useEffect(() => {
    const f = faixa.current;
    const mostrar = () => {
      const a = f.querySelector(".atual");
      if (!a) return;
      const fr = f.getBoundingClientRect(), r = a.getBoundingClientRect();
      if (r.left < fr.left) f.scrollLeft += r.left - fr.left; else if (r.right > fr.right) f.scrollLeft += r.right - fr.right;
    };
    const olho = new ResizeObserver(mostrar); // chama já na primeira vez e quando a janela muda de largura
    olho.observe(f);
    // Quem rolou a faixa e voltou ao desenho vê de novo a aba aberta.
    const voltou = (e) => { if (e.type === "pointerdown") saiu.current = true; if (!f.contains(e.target)) mostrar(); };
    addEventListener("pointerdown", voltou, true); addEventListener("focusin", voltou);
    return () => { olho.disconnect(); removeEventListener("pointerdown", voltou, true); removeEventListener("focusin", voltou); };
  }, [atual, ordem, nomeando]);

  // F2 com o foco no desenho, como logo depois de abrir uma aba: muda o nome do quadro aberto. Na faixa, quem responde é a aba em foco.
  useEffect(() => {
    const f2 = (e) => {
      if (e.key !== "F2" || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || window.lousaApresentacao?.ativa || faixa.current.contains(e.target)
        || e.target.closest?.("input,textarea,select,[contenteditable=true]") || document.querySelector("dialog[open],.Modal")) return;
      e.preventDefault(); e.stopImmediatePropagation();
      setNomeando({ id: atual });
    };
    addEventListener("keydown", f2, true);
    return () => removeEventListener("keydown", f2, true);
  }, [atual]);

  const tecla = (e, q) => {
    if (e.key === "F2") { e.preventDefault(); setNomeando({ id: q.id, tecla: true }); return; }
    const abas = [...faixa.current.querySelectorAll("[role=tab]")], i = abas.indexOf(e.currentTarget), n = abas.length;
    const vai = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (vai !== undefined) { e.preventDefault(); abas[vai].focus(); }
  };
  const terminar = (e, q) => {
    // O quadro que acabou de abrir pega o foco sozinho: se a pessoa não clicou nem teclou para sair, o cursor volta ao nome.
    const campo = e.target;
    if (!saiu.current && e.relatedTarget?.closest(".area")) { setTimeout(() => campo.focus()); return; }
    const n = e.target.value.trim(), voltar = nomeando?.tecla;
    if (n && n !== q.nome) quadros.renomear(q.id, n).catch(() => aoErro(ERRO));
    setNomeando(null);
    if (voltar) setTimeout(() => faixa.current?.querySelector(`[data-quadro="${q.id}"]`)?.focus()); // quem renomeou pelo teclado continua na aba
  };
  const parada = itens.some((q) => q.id === atual) ? atual : itens[0]?.id;
  return (
    <div className="abas-quadros">
      <div ref={faixa} className="faixa-abas" role="tablist" aria-label="Quadros" onWheel={(e) => { if (!e.deltaX) faixa.current.scrollLeft += e.deltaY; }}>
        {itens.map((q) => q.id === nomeando?.id
          ? <input key={q.id} className={`nome${q.id === atual ? " atual" : ""}`} aria-label="Nome do quadro" maxLength={120} defaultValue={q.nome} autoComplete="off" autoFocus onFocus={(e) => { saiu.current = false; if (e.target.value === q.nome) e.target.select(); }}
            onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === "Tab") saiu.current = true; if (e.key === "Escape") e.target.value = q.nome; if (e.key === "Enter" || e.key === "Escape") e.target.blur(); }}
            onBlur={(e) => terminar(e, q)} />
          : <button key={q.id} type="button" role="tab" data-quadro={q.id} className={`aba${q.id === atual ? " atual" : ""}`} aria-selected={q.id === atual} aria-controls="quadro-aberto" tabIndex={q.id === parada ? 0 : -1} title={q.nome}
            onPointerDown={(e) => { toque.current = { dedo: e.pointerType !== "mouse", x: e.clientX, y: e.clientY }; }}
            onPointerUp={(e) => { // logo depois de um traço com o dedo, o navegador engole o clique: abre já ao soltar
              const t = toque.current;
              if (!t.dedo || q.id === atual || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) return;
              t.abriu = true; aoAbrir(q.id);
            }}
            onClick={(e) => {
              if (toque.current.abriu && e.detail) return; // o clique do mesmo toque que já abriu a aba
              if (q.id === atual && toque.current.dedo && e.detail) setNomeando({ id: q.id }); // no celular não há dois cliques: tocar na aba aberta muda o nome
              else aoAbrir(q.id);
            }}
            onDoubleClick={() => setNomeando({ id: q.id })}
            onKeyDown={(e) => tecla(e, q)}>{q.nome}</button>)}
      </div>
      <button type="button" title="Novo quadro" aria-label="Novo quadro" onClick={(e) => { if (e.detail < 2) aoNovo(); }}><Icone d="M12 5v14M5 12h14" /></button>
    </div>
  );
}

// Um quadro com defeito não pode levar a página junto: a barra e "Meus quadros" continuam funcionando.
class Protecao extends Component {
  state = { falhou: false };
  static getDerivedStateFromError() { return { falhou: true }; }
  componentDidCatch(e) { console.error(e); }
  render() { return this.state.falhou ? <p className="abrindo" role="alert">Este quadro não pôde ser aberto. Nada foi apagado. Escolha outro em Meus quadros.</p> : this.props.children; }
}

function App() {
  const [aberto, setAberto] = useState(null), [painel, setPainel] = useState(false), [erro, setErro] = useState(""), [, pintar] = useState(0);
  const arq = useRef(null), pedido = useRef(null);
  // A biblioteca é uma só para todos os quadros: relida a cada abertura, para trazer o item recém-guardado.
  const carregar = useCallback(async (id) => {
    window.mapaNaLousa.garantir(); // mapa aberto para edição: entra no quadro que vai fechar
    return { id, cena: await quadros.abrir(id), biblioteca: (await quadros.lerGeral("biblioteca")) ?? [] };
  }, []);

  const abrir = useCallback(async (id) => {
    pedido.current = id;
    try {
      const quadro = await carregar(id);
      if (pedido.current !== id) return; // a pessoa já pediu outro
      window.guardarQuadro?.();
      setAberto(quadro); setPainel(false); setErro("");
      quadros.gravarGeral("atual", id).catch(console.warn);
    } catch (e) { console.warn(e); setErro(ERRO_LER); }
  }, [carregar]);
  const novo = useCallback(async (nome, cena) => {
    try { await abrir(await quadros.criar(nome, cena)); } catch (e) { console.warn(e); setPainel(false); setErro(ERRO); }
  }, [abrir]);

  useEffect(() => {
    const parar = quadros.ouvir((tipo) => { if (tipo === "lista") pintar((n) => n + 1); });
    (async () => {
      const ultimo = await quadros.lerGeral("atual").catch(() => null), vivos = quadros.lista().filter((q) => !q.lixeira);
      const id = vivos.some((q) => q.id === ultimo) ? ultimo : vivos[0]?.id;
      if (id) abrir(id); else novo();
    })();
    return parar;
  }, [abrir, novo]);

  // Ctrl+O abre o arquivo num quadro novo. Sem isto, o navegador abriria a janela dele.
  useEffect(() => {
    const tecla = (e) => {
      if (e.key.toLowerCase() !== "o" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!window.lousaApresentacao?.ativa) arq.current.click();
    };
    addEventListener("keydown", tecla, true);
    return () => removeEventListener("keydown", tecla, true);
  }, []);

  // O quadro aberto foi para a lixeira: abre o seguinte.
  const f = aberto && quadros.ficha(aberto.id), sumiu = aberto && (!f || f.lixeira);
  useEffect(() => {
    if (!sumiu) return;
    const q = quadros.lista().find((x) => !x.lixeira);
    const mostrar = (x) => { window.guardarQuadro?.(); setAberto(x); };
    if (q) carregar(q.id).then(mostrar, console.warn);
    else quadros.criar().then(carregar).then(mostrar).catch(() => setErro(ERRO));
  }, [sumiu, carregar]);

  const receber = async (e) => {
    const a = e.target.files[0];
    e.target.value = "";
    if (!a) return;
    try {
      let d;
      if (/^image\//.test(a.type)) d = await loadFromBlob(a, null, null);
      else d = JSON.parse(await a.text());
      if (!Array.isArray(d.elements)) throw new Error("formato");
      // Confere antes de guardar: arquivo com defeito não pode virar quadro.
      const cena = {
        elements: restaurar(d.elements.filter((x) => x && typeof x === "object" && !x.isDeleted)),
        appState: { viewBackgroundColor: typeof d.appState?.viewBackgroundColor === "string" ? d.appState.viewBackgroundColor : "#ffffff" },
        files: Object.fromEntries(comImagem(d.files).map((f) => [f.id, f])),
      };
      await novo(a.name.replace(/(\.\w{2,10})+$/, "") || undefined, cena);
    } catch (x) { console.warn(x); setPainel(false); setErro("Este arquivo não é um desenho da Lousa."); }
  };
  const aoArquivo = () => arq.current.click();

  return (
    <div className="pagina">
      {erro && <p className="faixa erro" role="alert">{erro}</p>}
      <BarraComando />
      <div className="area" id="quadro-aberto" role="tabpanel" aria-label={f?.nome}>{aberto ? <Protecao key={aberto.id}><Desenho id={aberto.id} inicial={aberto.cena} biblioteca={aberto.biblioteca} aoErro={setErro} aoArquivo={aoArquivo} /></Protecao> : <p className="abrindo">Abrindo o quadro</p>}</div>
      {/* Embaixo, como as abas de uma planilha: o alto da tela fica para o quadro, também em tela cheia. */}
      <footer className="barra" onKeyDown={(e) => e.stopPropagation()}>
        <button type="button" className="meus" aria-haspopup="dialog" onClick={() => setPainel(true)}>Meus quadros</button>
        {aberto && <Abas atual={aberto.id} aoAbrir={abrir} aoNovo={() => novo()} aoErro={setErro} />}
        <span className="gap" />
        <button type="button" onClick={aoArquivo} title="Abrir arquivo" aria-label="Abrir arquivo"><Icone d={PASTA} /></button>
        <button type="button" onClick={() => atalho("s")} title="Salvar arquivo" aria-label="Salvar arquivo"><Icone d="M12 4v11m-4-4 4 4 4-4M4 20h16" /></button>
        <TelaCheia />
      </footer>
      {painel && <Quadros atual={aberto?.id} aoAbrir={abrir} aoNovo={() => novo()} aoArquivo={aoArquivo} aoFechar={() => setPainel(false)} />}
      <input ref={arq} type="file" hidden accept=".lousa,.json,.png,.svg" onChange={receber} />
    </div>
  );
}

const raiz = createRoot(document.getElementById("app"));
const comecar = async (tentativas = 3) => {
  try {
    await quadros.iniciar();
    raiz.render(<App />);
  } catch (e) {
    console.error(e);
    if (tentativas > 1) setTimeout(comecar, 300, tentativas - 1);
    else raiz.render(<p className="abrindo" role="alert">{ERRO_LER}</p>);
  }
};
comecar();
