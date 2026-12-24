import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Excalidraw as Quadro, MainMenu, WelcomeScreen, Footer, restoreElements } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import "./estilo.css";
import { ler, gravar, guardarEmergencia, comEmergencia, avisarJanelas, ouvirJanelas } from "./armazenamento";

window.EXCALIDRAW_ASSET_PATH = new URL("./", document.baseURI).href; // fontes só da nossa pasta

// Só o que vale guardar da tela: posição, grade e estilo escolhido. O tema é o do Painel.
const PREFERENCIAS = /^(currentItem|scroll[XY]$|zoom$|viewBackgroundColor$|grid|objectsSnapMode|zenMode)/;
const filtrar = (estado) => Object.fromEntries(Object.entries(estado).filter(([k]) => PREFERENCIAS.test(k)));

const carregar = async () => {
  const d = comEmergencia(await ler("desenho"));
  return d ? { ...d, elements: restoreElements(d.elements, null, { repairBindings: true }) } : null;
};

const ERRO = "Não foi possível guardar neste navegador. Salve o arquivo.";
const ERRO_LER = "Não foi possível abrir o desenho guardado. Recarregue a página. Até lá, só o arquivo salva.";

// Mesma origem que o Painel: copia o tema dele e acompanha a troca.
const temaDoPainel = () => {
  try { return parent.document.documentElement.dataset.theme === "light" ? "light" : "dark"; } catch { return "dark"; }
};

// Os botões usam os atalhos do próprio editor. Assim valem a pergunta antes de
// substituir o desenho e o "salvar por cima" do arquivo já aberto.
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
const Arquivo = () => (
  <div className="arquivo">
    <TelaCheia />
    <button type="button" onClick={() => atalho("o")} title="Abrir arquivo salvo"><Icone d="M3 6h6l2 2h10v11H3z" /><span>Abrir</span></button>
    <button type="button" className="principal" onClick={() => atalho("s")} title="Salvar arquivo para reabrir depois"><Icone d="M12 4v11m-4-4 4 4 4-4M4 20h16" /><span>Salvar arquivo</span></button>
  </div>
);

function App({ inicial, biblioteca, falhouLer }) {
  const api = useRef(null);
  const ultimo = useRef(null);
  const relogio = useRef(0);
  const gravadoEm = useRef(inicial?.gravadoEm ?? 0);
  const assinatura = useRef("");
  const [erro, setErro] = useState(falhouLer ? ERRO_LER : "");
  const [tema, setTema] = useState(temaDoPainel);

  useEffect(() => {
    document.documentElement.dataset.theme = tema;
  }, [tema]);
  useEffect(() => {
    try {
      const olho = new MutationObserver(() => setTema(temaDoPainel()));
      olho.observe(parent.document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => olho.disconnect();
    } catch { return undefined; }
  }, []);

  // saindo: a página pode acabar antes de o navegador gravar, então deixa uma cópia imediata.
  const salvar = useCallback(async (saindo) => {
    clearTimeout(relogio.current);
    const d = ultimo.current;
    if (!d) return;
    ultimo.current = null;
    const em = Date.now();
    try {
      const elements = d.elements.filter((e) => !e.isDeleted);
      const usados = new Set(elements.map((e) => e.fileId).filter(Boolean));
      const files = Object.fromEntries(Object.entries(d.files).filter(([id]) => usados.has(id)));
      if (saindo) guardarEmergencia({ elements, appState: filtrar(d.appState), gravadoEm: em });
      await gravar("desenho", { elements, appState: filtrar(d.appState), files, gravadoEm: em });
      gravadoEm.current = em;
      guardarEmergencia(null);
      avisarJanelas();
      setErro("");
    } catch (e) {
      console.error(e);
      ultimo.current ??= d;
      setErro(ERRO);
    }
  }, []);

  const mudou = useCallback((elements, appState, files) => {
    if (falhouLer) return; // o desenho antigo continua guardado: não grava por cima dele
    // onChange também dispara com o mouse parado: só grava quando algo mudou.
    const nova = elements.reduce((s, e) => (s * 31 + e.versionNonce) | 0, elements.length) + JSON.stringify(filtrar(appState)) + Object.keys(files).length;
    if (nova === assinatura.current) return;
    const primeira = assinatura.current === "";
    assinatura.current = nova;
    if (primeira) return;
    ultimo.current = { elements, appState, files };
    clearTimeout(relogio.current);
    relogio.current = setTimeout(salvar, 300);
  }, [salvar, falhouLer]);

  useEffect(() => {
    // Ao sair da aba, grava na hora. Ao voltar, ou quando outra janela grava, pega o desenho mais novo.
    const sair = () => salvar(true);
    const visibilidade = async () => {
      if (document.hidden) return sair();
      if (falhouLer || ultimo.current || !api.current) return;
      try {
        const d = await carregar();
        if (d && d.gravadoEm > gravadoEm.current) {
          gravadoEm.current = d.gravadoEm;
          api.current.addFiles(Object.values(d.files ?? {}));
          api.current.updateScene({ elements: d.elements });
        }
      } catch (e) { console.warn(e); }
    };
    document.addEventListener("visibilitychange", visibilidade);
    addEventListener("pagehide", sair); // trocar de seção no Painel também passa por aqui
    const parar = ouvirJanelas(visibilidade);
    return () => { document.removeEventListener("visibilitychange", visibilidade); removeEventListener("pagehide", sair); parar(); };
  }, [salvar, falhouLer]);

  return (
    <div className="pagina">
    <Quadro
      onExcalidrawAPI={(a) => { api.current = a; }}
      initialData={{ ...inicial, libraryItems: biblioteca, scrollToContent: false }}
      onLibraryChange={(itens) => { if (!falhouLer) gravar("biblioteca", itens).catch(console.error); }}
      onChange={mudou}
      langCode="pt-BR"
      name={`lousa-${new Date().toLocaleDateString("sv")}`}
      theme={tema}
      autoFocus
      handleKeyboardGlobally
      aiEnabled={false}
      validateEmbeddable={false}
      UIOptions={{ canvasActions: { export: { saveFileToDisk: true }, toggleTheme: false } }}
      renderTopRightUI={() => <Arquivo />}
    >
      <MainMenu>
        <MainMenu.DefaultItems.LoadScene />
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
          <WelcomeScreen.Center.Logo><span className="logo">Lousa Especialista</span></WelcomeScreen.Center.Logo>
          <WelcomeScreen.Center.Heading>
            Salve o arquivo para reabrir depois.
          </WelcomeScreen.Center.Heading>
          <WelcomeScreen.Center.Menu>
            <WelcomeScreen.Center.MenuItemLoadScene />
            <WelcomeScreen.Center.MenuItemHelp />
          </WelcomeScreen.Center.Menu>
        </WelcomeScreen.Center>
      </WelcomeScreen>
      <Footer>{erro && <span className="erro" role="alert">{erro}</span>}</Footer>
    </Quadro>
    {/* No celular o editor não mostra o rodapé: a falha aparece nesta faixa. */}
    {erro && <p className="faixa erro" role="alert">{erro}</p>}
    </div>
  );
}

const raiz = createRoot(document.getElementById("app"));
const comecar = async (tentativas = 3) => {
  try {
    const [inicial, biblioteca] = [await carregar(), await ler("biblioteca")];
    raiz.render(<App inicial={inicial} biblioteca={biblioteca ?? []} />);
  } catch (e) {
    console.error(e);
    if (tentativas > 1) setTimeout(comecar, 300, tentativas - 1);
    else raiz.render(<App inicial={null} biblioteca={[]} falhouLer />);
  }
};
comecar();
