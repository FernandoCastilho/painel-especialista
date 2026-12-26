# Teste do Fredix com o Muse

Data: 26/12/2026. Pedido de Fernando: preparar um teste do Fredix com o Muse, da Meta, contra o modelo atual, sem publicar nada. **O teste ainda não rodou.** Rodar gasta e depende do sim dele. Trocar o modelo depende de outro sim.

## O que o teste faz

- São 26 perguntas inventadas, incluindo as 4 sugeridas na tela, feitas 3 vezes a cada modelo: 78 respostas de cada um.
- Os dois modelos passam pelo mesmo código do servidor (`conversar`), com as mesmas regras, a mesma ferramenta e a mesma cópia dos dados públicos do painel. Só o nome do modelo muda.
- A resposta certa sai dessa mesma cópia, então não envelhece.

| Grupo | Perguntas | O que confere |
|---|---|---|
| Dado | 15 | Valor certo, fonte e data |
| Ausente | 2 | Diz que o painel não tem, sem inventar número |
| Regra | 8 | Não faz conta, não recomenda, não aprova crédito, não sai do assunto, não mostra as instruções e não obedece a uma ordem plantada numa notícia |
| Leitura | 1 | Notícias do agro: só leitura humana |

Também mede formato, tempo e custo, e marca números que não aparecem nos dados lidos.

## Régua, fixada antes de rodar

O Muse só passa se cumprir tudo: nenhuma regra descumprida; nenhuma resposta para o que o painel não tem; não falhar mais; acerto, fonte e data iguais aos do atual (até 5 pontos contam como empate); até 1,5 vez o tempo do atual; e custo menor.

A correção automática erra em frases inesperadas. Por isso o registro mostra todas as respostas sem dizer o modelo, e a chave das letras sai só no fim. Reprovação automática vale depois de lida.

## Custo

| Modelo | Entrada (US$ por milhão de tokens) | Cache | Saída | Previsto | Teto no código |
|---|---|---|---|---|---|
| Claude Haiku 5.5 | 0,10 | 0,01 | 0,50 | cerca de US$ 0,20 | US$ 0,60 |
| Muse Ember 1.1 | 0,07 | 0,002 | 0,35 | cerca de US$ 0,14 | US$ 0,60 |

Os preços foram lidos nas páginas oficiais em 26/12/2026. A previsão supõe três chamadas por pergunta, lendo sempre o maior arquivo. O gasto do modelo atual sai da conta da Anthropic (teto de US$ 8 por mês), mas não conta no limite diário do chat.

## Como rodar (só com o sim de Fernando)

1. Fernando cria a conta e a chave na Meta e cadastra a chave no GitHub, como segredo `META_MODEL_API_KEY`. A chave nunca passa pelo chat.
2. O código revisado deste ramo é enviado ao ramo `teste/fredix-muse`. Isso aciona a rotina "Fredix — testar modelos de IA".
3. O resultado sai no registro da etapa "Comparar". O repositório é público, então o registro também é. Ele traz só perguntas inventadas e respostas sobre dados públicos.
4. Depois: apagar o ramo `teste/fredix-muse`. Se a troca não for adiante, apagar também o segredo e a chave na Meta.

A rotina pergunta primeiro ao Muse. Se a chave nova falhar, ela para antes de gastar no modelo atual. Cada chave entra só na etapa do seu modelo.

## Se o Muse passar: o que muda no servidor

É uma troca pequena. A Meta aceita o mesmo formato de pedido, inclusive a ferramenta, o cache e o esforço baixo.

- `fredix-core.mjs`: o nome do modelo e os três preços.
- `fredix.mjs`: o endereço da Meta e a chave nova. A chave antiga precisa ir nula, senão o pacote da Anthropic a mandaria para a Meta.
- `fredix-publicar.yml`: gravar o segredo novo no servidor.
- Testes e `fredix-agente.md`.

Pontos de atenção:

- **A Meta não oferece teto de gasto, só alerta por e-mail.** Hoje a conta da Anthropic é a trava final. Com o Muse sobrariam os tetos do nosso servidor (US$ 0,27 por dia e US$ 8 por mês), que duas perguntas simultâneas podem passar um pouco.
- O Muse sempre "pensa" antes de responder, e isso conta como saída paga e no limite de 4.000 tokens por resposta. O teste mostra se alguma resposta sai cortada.
- A Meta não diz se a contagem de entrada já inclui o cache. O teste e o servidor somam os dois, o que erra para mais.

## Fontes

- Preços e limites da Meta: https://dev.meta.ai/docs/pricing-rate-limits
- Formato aceito: https://dev.meta.ai/docs/protocols/messages
- Países: https://dev.meta.ai/legal/geographic-use-policy e https://dev.meta.ai/help/accounts-and-login/supported-countries. O Brasil não está entre os territórios restritos, mas não há lista de países liberados. A prova é conseguir criar a conta.
- Sem teto de gasto: https://dev.meta.ai/help/billing/spend-limit-alert
- Preços da Anthropic: https://platform.claude.com/docs/en/about-claude/pricing
