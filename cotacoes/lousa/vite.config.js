import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Trechos do motor trocados na montagem. Se um deles não for achado, a montagem para.
const AJUSTES = [
  [/\w+\.push\(new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)\),/g, ""], // sem endereço externo de reserva das fontes
  [/children:"Generate"/g, 'children:"Gerar"'],
  [/\+Arrow Key/g, "+Seta"],
  [/`Wheel\+/g, "`Roda+"],
  // A paleta de comandos não é usada: na Ajuda, dá lugar à tela cheia; o aviso do Ctrl+P sai.
  [/(,\w+\(\w+,\{)label:\w+\("commandPalette\.title"\),shortcuts:\w+\?\[[^\]]*\]:\[[^\]]*\]\}\)/g, '$1label:"Tela cheia",shortcuts:[/Mac/.test(navigator.platform)?"Option+Enter":"Alt+Enter"]})'],
  [/this\.setToast\(\{message:\w+\("commandPalette\.shortcutHint",\{shortcut:\w+\("commandPalette"\)\}\)\}\),/g, ""],
  // Ajuda: sai o topo, que só tem links para sites de fora, e entra o botão Fechar. É ele que recebe o teclado e faz o Esc funcionar.
  [/className:"HelpDialog",children:\[\w+\(\w+,\{\}\),/g, 'className:"HelpDialog",showCloseButton:!0,children:['],
  [/\.replace\(\/\\b\[a-z\]\\b\/,/g, ".replace(/^[a-z]$/,"], // senão vira "Barra de espaçO"
  // Nome dos botões para leitor de tela.
  [/"data-testid":"main-menu-trigger"/g, '"data-testid":"main-menu-trigger","aria-label":"Menu da Lousa"'],
  [/(\.TabTrigger,\{tab:\w+),(children:\w+\}\),\w+\(\w+)(?=\.TabTrigger)/g, '$1,"aria-label":"Buscar no desenho",$2'],
  [/(\.TabTrigger,\{tab:\w+),(children:\w+\}\),\w+\(\w+\.Out)/g, '$1,"aria-label":"Biblioteca",$2'],
];

// Completa em português os textos que o editor ainda não traduziu.
const traduzir = {
  name: "traduzir",
  enforce: "pre",
  transform(codigo, id) {
    // Data no rodapé da nota adesiva: os meses vêm fixos em inglês.
    if (id.includes("@excalidraw/element/dist/")) {
      const meses = /"Jan",\s*"Feb",\s*"Mar",\s*"Apr",\s*"May",\s*"Jun",\s*"Jul",\s*"Aug",\s*"Sep",\s*"Oct",\s*"Nov",\s*"Dec"/;
      if (meses.test(codigo)) return { code: codigo.replace(meses, "jan fev mar abr mai jun jul ago set out nov dez".split(" ").map((m) => `"${m}"`).join(",")), map: null };
      return;
    }
    if (id.includes("@excalidraw/excalidraw/dist/prod/") && !id.includes("/locales/")) {
      const novo = AJUSTES.reduce((c, a) => c.replace(a[0], (...m) => { a.usado = true; return a[1].replace("$1", m[1]).replace("$2", m[2]); }), codigo);
      if (novo !== codigo) return { code: novo, map: null };
    }
    if (!/locales\/pt-BR-[^/]+\.js$/.test(id)) return;
    const extra = readFileSync("src/traducoes.json", "utf8");
    const exporta = codigo.match(/export\s*\{([\s\S]*)\};?\s*$/)[1];
    const pares = exporta.split(",").map((x) => x.trim().split(" as "));
    const base = pares.find(([, n]) => n === "default")[0];
    const nomes = pares.map(([, n]) => n).filter((n) => n !== "default");
    const novo = `const __j=(a,b)=>{for(const k in b)a[k]=typeof b[k]==="object"?__j({...a[k]},b[k]):b[k];return a};
const __t=__j({...${base}},${extra});
${nomes.map((n) => `const __${n}=__t.${n};`).join("")}
export{__t as default,${nomes.map((n) => `__${n} as ${n}`).join(",")}};`;
    return { code: codigo.replace(/export\s*\{[\s\S]*\};?\s*$/, novo), map: null };
  },
  buildEnd(erro) {
    const perdidos = AJUSTES.filter((a) => !a.usado).map((a) => a[0]);
    if (!erro && perdidos.length) this.error(`O motor mudou e estes ajustes não acharam o trecho: ${perdidos.join(" | ")}`);
  },
};
// Marca própria (pedido de Fernando, 24/12/2026): o nome do motor não aparece na tela, nos arquivos
// salvos nem no pacote. A troca é igual em todo o código, então as peças continuam se achando.
// Só licencas.txt guarda o nome, porque a licença exige manter o aviso dos autores.
// Os endereços do site do motor viram "lousa.invalid", que por norma nunca abre: sem isso, a troca
// apontaria para sites de desconhecidos.
const marca = (t) => t
  .replace(/https?:\/\/(?:[\w-]+\.)*excalidraw\.com[^"'`\s)]*|https?:\/\/(?:github|x|twitter|youtube)\.com\/@?excalidraw[^"'`\s)]*|https:\/\/discord\.gg\/\w+/g, "https://lousa.invalid/")
  .replace(/(?:[\w-]+\.)*excalidraw\.com|[\w-]*excalidraw-room-persistence[\w.-]*/g, "lousa.invalid")
  .replaceAll("Excalifont", "Manuscrita").replaceAll("excalifont", "manuscrita").replaceAll("excalidraw", "lousa").replaceAll("Excalidraw", "Lousa").replaceAll("EXCALIDRAW", "LOUSA");
const marcaPropria = {
  name: "marca-propria",
  enforce: "post",
  renderChunk: (codigo) => ({ code: marca(codigo), map: null }),
  generateBundle(_, pacote) {
    for (const a of Object.values(pacote)) if (a.fileName.endsWith(".css")) a.source = marca(String(a.source));
  },
};

// Só o português é usado: os outros idiomas não entram no pacote.
const soPortugues = {
  name: "so-portugues",
  generateBundle(_, pacote) {
    for (const [arq, p] of Object.entries(pacote))
      if (p.type === "chunk" && /\/locales\/(?!pt-BR|en-)[^/]+\.js$/.test(p.facadeModuleId ?? "")) delete pacote[arq];
  },
};
export default defineConfig({
  base: "./",
  plugins: [traduzir, react(), soPortugues, marcaPropria],
  build: { outDir: "../public/lousa", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 9000, modulePreload: false,
    // O conversor Mermaid vem em dezenas de pedaços: junta em um só, baixado quando usado.
    rollupOptions: { output: { manualChunks: (id) => (/node_modules\/(@excalidraw\/mermaid-to-excalidraw|pele|mermaid|@mermaid-js|d3[-/]|d3-|dagre|khroma|cytoscape|katex|roughjs|langium|@chevrotain|chevrotain|dompurify|marked|dayjs|stylis|lodash-es|vscode-)/.test(id) ? "mermaid" : undefined) } } },
});
