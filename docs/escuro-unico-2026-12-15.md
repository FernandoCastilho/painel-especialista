# Escuro único (15/12/2026)

Pedido de Fernando: aprovou a prévia do Diretor de Arte. As cores da tela de Mercado (preto e âmbar) passam a ser o tema escuro do Painel inteiro. O claro não muda.

## O que mudou
- `cotacoes/src/Paleta.css`: o bloco do escuro (`--p-*`) recebe as cores do Mercado: fundo #050505, cartão #121215, destaque #1b1b20, borda de campo #857a62, cinza de apoio #9a9486, âmbar #ffb000 para marca e seleção. O "tom forte" deixa de ser azul-marinho e vira superfície de destaque; o laranja do escuro vira âmbar com letra preta.
- A exceção do escuro presa à aba Mercado saiu (agora é o padrão). A do claro continua.
- Foco do teclado no escuro: azul claro #7fa8f0 (`--p-focus`); no claro segue o Electric #2563EB.
- Capital de Giro: as cores escritas à mão na tela ganham equivalente no escuro (botão principal, cabeçalho da grade, faixa-resumo, coluna escolhida, IOF).
- BNDES: o campo "Buscar série ou código" deixa de aparecer cinza claro no escuro.
- Mercado: "Sem dado" (sem cotação) passa a cinza; "Dado antigo" e pendências continuam em âmbar.
- Teste `olhar-final-1215` trocado para a regra nova (a antiga travava o Mercado como exceção).

## Fica para depois
- Ícone padrão nos avisos de todas as telas (hoje cada tela tem o seu).
- Organizar as cores escritas à mão nas demais calculadoras e os tamanhos de letra.
- O `DESIGN.md` do PR #832 descreve a paleta antiga do escuro e precisa ser atualizado quando os dois forem juntados.
