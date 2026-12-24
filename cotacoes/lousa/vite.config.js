import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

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
    // Fontes só da nossa pasta (sem endereço reserva externo) e teclas da Ajuda em português.
    if (id.includes("@excalidraw/excalidraw/dist/prod/") && !id.includes("/locales/")) {
      const novo = codigo
        .replace(/\w+\.push\(new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)\),/g, "")
        .replace(/children:"Generate"/g, `children:"Gerar"`)
        .replace(/\+Arrow Key/g, "+Seta")
        .replace(/`Wheel\+/g, "`Roda+");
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
  plugins: [traduzir, react(), soPortugues],
  build: { outDir: "../public/lousa", emptyOutDir: true, target: "es2022", chunkSizeWarningLimit: 9000, modulePreload: false,
    // O conversor Mermaid vem em dezenas de pedaços: junta em um só, baixado quando usado.
    rollupOptions: { output: { manualChunks: (id) => (/node_modules\/(@excalidraw\/mermaid-to-excalidraw|pele|mermaid|@mermaid-js|d3[-/]|d3-|dagre|khroma|cytoscape|katex|roughjs|langium|@chevrotain|chevrotain|dompurify|marked|dayjs|stylis|lodash-es|vscode-)/.test(id) ? "mermaid" : undefined) } } },
});
