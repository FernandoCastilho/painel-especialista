# Notícias institucionais: trava comum do gov.br em 16/11/2026 (autorizado em 30/12/2026)

Situação: **Fernando autorizou publicar em 30/12/2026 às 15h04, horário de Brasília (`reviewedAt: 2026-12-30T18:04:35.000Z`), mas nada foi aplicado ainda**. Faltam juntar este código e, depois, aplicar a liberação.

## O que aconteceu
- 16/11/2026, 02:07 a 02:09 UTC: a rodada leu o `robots.txt` do gov.br e coletou MDIC, ANP, ANM, CVM e ANS sem problema.
- 03:14:19 UTC: a rodada seguinte (`github-43795113816-1`) começou pelo MDIC e pediu o mesmo `robots.txt`.
- 03:14:24 UTC: a leitura terminou sem resultado confirmado (`operation_outcome_uncertain`). O coletor suspendeu o MDIC e travou o endereço comum `https://www.gov.br/robots.txt`.
- Todas as fontes usam esse endereço. Desde então a rodada termina em `suspended`, sem acessar nada, e o estado parou na revisão 7687.

## O que a trava protege
O `robots.txt` é o arquivo em que o site diz o que um robô pode ler. Sem essa resposta, o coletor não sabe se tem permissão, então para tudo em vez de presumir que pode. A regra continua igual depois desta mudança.

## O que indica que é seguro soltar
1. **Não foi recusa.** Resposta 401, 403 ou 429, redirecionamento, desafio de acesso ou proibição no `robots.txt` têm código próprio. O código gravado é o de resultado incerto: falha de conexão, tempo esgotado ou erro do servidor. Qual dos três não ficou registrado; o tempo de 15 segundos não foi atingido (passaram-se menos de 5).
2. **O site inteiro não está travado.** Uma recusa teria travado também `https://www.gov.br`, que segue livre.
3. **O mesmo arquivo foi lido cerca de uma hora antes,** e as quatro fontes tiveram coleta confirmada.
4. **A primeira ação depois de soltar é ler o `robots.txt` de novo,** uma vez. Se falhar, trava outra vez, com outro instante, e esta concessão não serve mais. Se recusar, trava o site inteiro.

O que **não** está provado: que o gov.br responde hoje ao coletor. Só a primeira rodada mostra.

## O que muda
- `source-release.mjs`: a concessão revisada passa a aceitar também a trava comum do `robots.txt`, presa ao código e ao instante exatos. A trava do site inteiro, recusa, desafio, robots e licença continuam sem caminho de liberação.
- A concessão traz a lista de quem volta: ANP, ANM, CVM e ANS. Se o estado mostrar uma fonte a mais ou a menos, o plano recusa.
- Nenhuma fonte é alterada. MDIC, MAPA, ANTT, ANA, Aneel, Susep, IPEN, MTur e Anvisa seguem com o próprio bloqueio. **Anatel e MEC (desafio de acesso) e IBGE (licença com 403) ficam de fora.**
- `runner.mjs`: a marca "Coleta suspensa" que ficou no arquivo público some só depois de uma coleta confirmada, posterior à revisão. Sem isso, as quatro voltariam a coletar e a tela continuaria dizendo que estão suspensas.

## Como aplicar, depois do Sim
1. Juntar o código. Isso não solta nada.
2. Rodar `Liberar fontes de notícias revisadas` no modo plano (padrão, só leitura) e conferir a trava e as quatro fontes.
3. Com um Sim próprio, rodar com `apply`. É uma gravação só, com releitura.
4. A próxima coleta normal busca as quatro fontes.

Depois de aplicado, o registro fica no histórico do journal e o código da concessão não pode mais ser retirado, porque o histórico é relido inteiro com ele.

## Limites conhecidos
- **O conserto pode durar pouco.** Entre 09/11 e 16/11, sete das onze fontes pararam uma a uma, cada uma por uma falha única, porque nenhuma falha é tentada de novo. Índice lido com links de notícia e zero manchetes do tema é coleta vazia verificada (`no_verified_articles:listing_no_topic_candidates`), sem suspender; zero links continua `parser_requires_review`. Falha só de parser suspende a fonte e a rodada segue para a próxima; recusa, desafio, robots, redirecionamento, licença, resultado incerto e orçamento param a rodada.
- **ANTT e MAPA:** a liberação autorizada em 10/11 só rodou no modo plano; nunca foi aplicada. As duas continuam suspensas, e o comando usa só a concessão válida mais recente da lista (agora a da CVM e da ANS). Voltar com elas pede uma revisão própria.
- **IBGE:** há uma API oficial de notícias (`https://servicodados.ibge.gov.br/api/docs/noticias?versao=3`). Usá-la seria uma fonte nova, com licença e adaptador próprios.

## CVM e ANS em 30/12/2026 (autorizado às 18h27)
- Coleta das 16h29 de Brasília: só a lista foi pedida, nenhum artigo; zero candidatas do tema suspendeu a CVM como `parser_requires_review` em `2026-12-30T19:29:15.476Z`.
- ANS às 17h23 de Brasília (journal revisões 7748-7749): só a lista foi pedida; suspensa como `parser_requires_review` em `2026-12-30T20:23:27.647Z`.
- Fernando autorizou publicar em 30/12/2026 às 18h27, horário de Brasília. A concessão exata dos dois bloqueios está em `source-release.mjs` com `reviewedAt: 2026-12-30T21:27:50.000Z`, a hora desse Sim. Juntar o código não libera nada: a liberação continua exigindo o comando próprio, e o tema da CVM não foi ampliado.
