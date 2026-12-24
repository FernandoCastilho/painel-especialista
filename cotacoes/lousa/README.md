# Lousa Especialista

Quadro de desenho do Painel (símbolo ao lado da HP 12C no computador; menu Mais no celular). Pedido de Fernando em 23/12/2026: tudo local, sem compartilhamento, com arquivo para salvar e reabrir.

- **Marca própria (24/12/2026):** o nome do motor de desenho não aparece na tela, nos arquivos salvos nem no pacote montado. `vite.config.js` faz a troca. Ele só continua onde é obrigatório: no endereço do pacote em `package.json` e nos avisos de `public/licencas.txt`, exigidos pela licença. Não apague esses avisos.
- **Motor:** versão fixada em `package.json`. É um pré-lançamento oficial: a estável não tem nota adesiva, balde nem minimapa.
- **Montar:** nesta pasta, `npm ci && npm run build`. O resultado vai para `cotacoes/public/lousa` e entra no git, porque a publicação do Painel não monta esta pasta.
- **Onde guarda:** IndexedDB do navegador, banco `lousa-especialista`. Nada vai para servidor. Ao sair logo depois de um traço, uma cópia imediata (sem imagens) fica no `localStorage` até a gravação seguinte. Se a leitura falhar, a Lousa avisa e não grava por cima.
- **Trava de rede:** a regra em `index.html` impede que um arquivo aberto aqui chame outro site. Não afrouxe.
- **Dívida registrada:** quando a moldura cobre a página, o Esc não sai (o botão sai); em tela cheia, o Esc do navegador pode sair no meio de uma edição de texto; duas janelas desenhando no mesmo instante podem perder um dos traços; imagem colocada e página fechada na mesma hora deixa só o espaço da imagem; o SVG sai com as fontes inteiras (maior), porque a trava de rede impede reduzi-las; a ficha interna da fonte manuscrita guarda o nome original dela; o pacote pesa cerca de 2,9 MB na primeira abertura; o motor é pré-lançamento e o `npm audit` aponta alertas (o crítico é da ferramenta de montagem, que não vai para o usuário).
- **Arquivo:** `lousa-AAAA-MM-DD.lousa` (texto JSON, com as imagens dentro). PNG e SVG também reabrem para edição quando exportados com "Incorporar cena". Não abre em outros programas de desenho.
- **Tela cheia:** botão no topo, menu ou Alt+Enter (Option+Enter no Mac). Sem suporte do navegador (iPhone), a moldura cobre a página. Os avisos fixos de guarda e de dados de cliente saíram da tela a pedido de Fernando (24/12/2026); só aparece mensagem quando a gravação ou a leitura falha.
- **Tema:** a Lousa lê o `data-theme` do Painel. As cores ficam em `src/estilo.css` e repetem `cotacoes/src/Paleta.css`.
- **Licenças:** a fonte Liberation Sans foi retirada porque a versão que vinha no pacote é a 1.05, anterior à licença aberta OFL.
- **Ao trocar a versão do motor:** `vite.config.js` troca textos dentro do pacote (marca, tradução, meses e endereço externo de fontes). A montagem para se um trecho não for achado. Depois rode `node scripts/smoke-lousa.cjs`.
