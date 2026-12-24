# Lousa Especialista

Quadro de desenho do Painel (menu Mais). Pedido de Fernando em 23/12/2026: tudo local, sem compartilhamento, com arquivo para salvar e reabrir.

- **Motor:** `@excalidraw/excalidraw` 0.18.0-6917251 (MIT), versão fixada. É um pré-lançamento oficial: a estável 0.18.1 não tem nota adesiva, balde nem minimapa.
- **Montar:** nesta pasta, `npm ci && npm run build`. O resultado vai para `cotacoes/public/lousa` e entra no git, porque a publicação do Painel não monta esta pasta.
- **Onde guarda:** IndexedDB do navegador, banco `lousa-especialista`. Nada vai para servidor.
- **Arquivo:** `lousa-AAAA-MM-DD.excalidraw` (texto JSON, com as imagens dentro). PNG e SVG também reabrem para edição quando exportados com "Incorporar cena".
- **Tema:** a Lousa lê o `data-theme` do Painel. As cores ficam em `src/estilo.css` e repetem `cotacoes/src/Paleta.css`.
- **Licenças:** `public/licencas.txt`, com link no menu da Lousa. A fonte Liberation Sans foi retirada do pacote porque a versão que vinha nele é a 1.05, anterior à licença aberta OFL.
- **Ao trocar a versão do motor:** `vite.config.js` troca textos dentro do pacote (tradução, meses e endereço externo de fontes). Confira esses pontos e rode `node scripts/smoke-lousa.cjs`.
