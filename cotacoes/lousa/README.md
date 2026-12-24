# Lousa Especialista

Quadro de desenho do Painel (menu Mais). Pedido de Fernando em 23/12/2026: tudo local, sem compartilhamento, com arquivo para salvar e reabrir.

- **Marca própria (24/12/2026):** o nome do motor de desenho não aparece na tela, nos arquivos salvos nem no pacote montado. `vite.config.js` faz a troca. Ele só continua onde é obrigatório: no endereço do pacote em `package.json` e nos avisos de `public/licencas.txt`, exigidos pela licença. Não apague esses avisos.
- **Motor:** versão fixada em `package.json`. É um pré-lançamento oficial: a estável não tem nota adesiva, balde nem minimapa.
- **Montar:** nesta pasta, `npm ci && npm run build`. O resultado vai para `cotacoes/public/lousa` e entra no git, porque a publicação do Painel não monta esta pasta.
- **Onde guarda:** IndexedDB do navegador, banco `lousa-especialista`. Nada vai para servidor.
- **Arquivo:** `lousa-AAAA-MM-DD.lousa` (texto JSON, com as imagens dentro). PNG e SVG também reabrem para edição quando exportados com "Incorporar cena". Não abre em outros programas de desenho.
- **Tema:** a Lousa lê o `data-theme` do Painel. As cores ficam em `src/estilo.css` e repetem `cotacoes/src/Paleta.css`.
- **Licenças:** a fonte Liberation Sans foi retirada porque a versão que vinha no pacote é a 1.05, anterior à licença aberta OFL.
- **Ao trocar a versão do motor:** `vite.config.js` troca textos dentro do pacote (marca, tradução, meses e endereço externo de fontes). Confira esses pontos e rode `node scripts/smoke-lousa.cjs`.
