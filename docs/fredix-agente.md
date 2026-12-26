# Fredix, o agente do painel

Data: 24/11/2026. Pedido de Fernando: transformar o mascote Fredix (coruja) em um agente de pesquisa que conversa com o usuário dentro do painel.

## Combinado aprovado

- O chat fica no botão "💬 Pergunte" da coruja. Até 26/12/2026 ficava aberto a qualquer visitante; agora só responde a quem entrou no painel. Ver "Só para quem entrou no painel".
- Fredix responde **só com os dados que o painel publica** e cita a fonte e a data. Ele não pesquisa na internet.
- Ele não faz contas de taxa, CET, IOF, parcelas ou projeções: indica a calculadora do painel.
- Ele recusa CPF, CNPJ, telefone e e-mail. A checagem acontece no navegador e outra vez no servidor.
- Nenhuma conversa fica gravada. O servidor guarda só contagens de uso e gasto.
- O teto é de R$ 50 por mês. Ver "Limites".

## Como funciona

```
Navegador (painel)  →  Servidor Fredix (Cloudflare Workers)  →  IA (Anthropic, modelo claude-haiku-5-5)
                              ↓ lê só arquivos da lista
                       site do painel (GitHub Pages) e cotações (ramo data)
```

- O **painel** está em `cotacoes/src/FredixChat.jsx`, `fredix.js` e `fredixSeguranca.js`. O endereço do servidor e a chave pública do anti-robô ficam em `cotacoes/src/fredixConfig.json`. Enquanto o endereço estiver vazio, o botão "Pergunte" nem aparece.
- O **servidor** está em `cotacoes/worker/`:
  - `fredix.mjs` cuida de origem permitida, entrada no painel, anti-robô, limites e chamada à IA.
  - `fredix-core.mjs` traz as regras, o laço do agente, a leitura dos dados e as contagens.
  - `wrangler.toml` guarda a configuração da Cloudflare.
- O **agente** usa uma única ferramenta, `ler_dados_do_painel`, que só aceita os arquivos de `ARQUIVOS`. As séries longas vêm resumidas, com os primeiros e os últimos pontos. Cada pergunta tem no máximo 4 rodadas, com uma consulta por rodada. Se o gasto de uma pergunta passar de US$ 0,03, ele encerra e responde.

## Só para quem entrou no painel (26/12/2026)

O painel manda, junto com a pergunta, o e-mail e a chave de entrada que já ficam guardados no navegador. O servidor pergunta ao script da tela de entrada (ação `validar`, a mesma que o painel usa ao abrir) se essa entrada vale. É assim de propósito:

- O segredo que assina as entradas continua só no script do Google. Não há cópia dele na Cloudflare nem no GitHub.
- Quem está na aba `Bloqueados` perde o Fredix na hora.
- A consulta não cria linha na planilha de acessos. O e-mail não é gravado pelo servidor, não aparece nos registros dele e não vai para a IA.

| Situação | O que acontece |
|---|---|
| Entrou no painel nas últimas 24 horas | Usa o Fredix normalmente, sem entrar de novo |
| Não entrou, entrada vencida ou e-mail bloqueado | Vê "Para usar o Fredix, recarregue o Painel e, se a tela de entrada aparecer, entre com seu e-mail. Copie antes a sua pergunta: ela se apaga ao recarregar." e o botão Recarregar o Painel. A pergunta não vai para a IA e não gasta |
| Página aberta desde antes da mudança | Vê o mesmo aviso, sem o botão. Ao recarregar, volta a funcionar |
| Script do Google fora do ar ou sem resposta em 10 segundos | O Fredix não responde e pede para tentar em instantes |

Navegador que não deixa o site guardar dados: a pessoa entra no painel, mas o chat pede para recarregar sempre. Ela precisa liberar o armazenamento do site.

**Ainda não testado (só dá para saber publicando).** Se o servidor na Cloudflare alcança o script do Google, e quanto tempo isso soma. Cada pergunta passa a esperar uma consulta ao script, de até 10 segundos. Se não alcançar, o chat não responde a ninguém enquanto estiver em `exigir`. Por isso a ordem abaixo testa a ligação com o chat ainda aberto.

**Ordem de publicação.** O site e o servidor são publicados separados. Fazer os quatro passos na mesma sessão:

1. Juntar ao ramo principal e conferir o site no ar. Ele passa a mandar a entrada; o servidor antigo ignora esse dado e o chat segue funcionando.
2. Rodar a rotina "Fredix — publicar servidor" com `liberar`. O servidor novo entra com o chat ainda aberto, e a rotina mostra "script da entrada confere: true".
3. Só se deu `true`, rodar de novo com `exigir`. A rotina confere que uma pergunta sem entrada é recusada. Se deu `false`, a rotina termina verde com um aviso: não rodar com `exigir`, deixar como está e retirar o item das Novidades.
4. Uma pergunta no site, por quem está dentro. Este passo é obrigatório: é o único que prova que uma entrada válida é aceita. Se falhar, rodar com `liberar`.

**Voltar atrás.** Rodar a mesma rotina com `liberar`. Ela confere que o chat reabriu, com o anti-robô e os limites de sempre. Cuidados:

- Se o GitHub estiver com fila, mudar `EXIGIR_ENTRADA` para `nao` direto no painel da Cloudflare, nas variáveis do servidor `fredix`.
- Antes de voltar o site a uma versão anterior a esta (`pages-rollback.yml`), rodar com `liberar`. O site antigo não manda a entrada, e recarregar não resolveria.
- Se o chat ficar aberto por mais tempo, retirar o item das Novidades de 26/12/2026.

## Limites (em `wrangler.toml`, ajustáveis sem mexer no código)

| Limite | Valor | Efeito |
|---|---|---|
| Teto mensal no servidor | US$ 8 (cerca de R$ 47 com o dólar a R$ 5,93) | O Fredix pausa até o mês virar |
| Teto diário | US$ 0,27 | Pausa até o dia seguinte, para o mês não acabar num dia |
| Perguntas por dia (todos) | 300 | Proteção extra |
| Por visitante | 10 por hora e 30 por dia | Contra abuso |
| Teto na conta da Anthropic | US$ 8 por mês (Fernando define no console) | Trava final, fora do nosso código |

O gasto é estimado pelo preço do modelo, de US$ 0,10 por milhão de tokens de entrada e US$ 0,50 por milhão de saída, arredondando para cima.

Antes de chamar a IA, o servidor **reserva** o pior caso de uma pergunta (US$ 0,05) e soma a pergunta nas contagens. Depois, troca a reserva pelo gasto real. Por isso, pergunta que falha ou visitante que fecha a página também contam. Se a reserva não puder ser gravada, a IA não é chamada.

Ressalva: duas perguntas ao mesmo tempo podem passar um pouco do teto, porque o caderno de contagens da Cloudflare não trava a gravação. A trava da conta da Anthropic cobre essa folga.

O visitante é identificado por um resumo criptográfico do IP, misturado com um valor secreto sorteado a cada publicação (`SAL_VISITANTE`) e com a data. Esse resumo muda todo dia. O IP não é gravado.

## Publicação (cada passo depende do Sim de Fernando)

1. Fernando cria, na Cloudflare, o caderno KV `fredix-limites` e o anti-robô (Turnstile). Na Anthropic, cria a conta, coloca o teto e cria a chave. No GitHub, cadastra os segredos `CLOUDFLARE_API_TOKEN`, `ANTHROPIC_API_KEY` e `TURNSTILE_SECRET_KEY`.
2. Em `cotacoes/worker/wrangler.toml`, `account_id` e o `id` do KV já estão preenchidos. Esses dados não são segredo.
3. Rodar à mão a rotina **"Fredix — publicar servidor"** (`.github/workflows/fredix-publicar.yml`). Ela confere o código, publica o servidor e grava as chaves nele.
4. Em `cotacoes/src/fredixConfig.json`, colocar o endereço do servidor (`https://fredix.<conta>.workers.dev`). A Site Key do anti-robô já está lá. Depois, juntar ao ramo principal, o que coloca o botão no ar.
5. Testar no site com 3 perguntas e conferir o gasto no console da Anthropic.

Para desligar: apagar o endereço em `fredixConfig.json`, ou reduzir `TETO_MENSAL_USD` para um valor mínimo e publicar de novo.

## Conferências

- `cotacoes/test/fredix.test.mjs` cobre:
  - dado sensível;
  - formato da conversa;
  - limites por visitante, por dia e por mês, inclusive a virada;
  - leitura e filtro dos dados;
  - laço do agente, recusa da IA e fim do laço;
  - servidor: origem, anti-robô, configuração faltando, limite estourado, 11ª pergunta na hora e nada de conversa gravada;
  - entrada no painel, com o script de verdade em peças simuladas: válida, ausente, vencida, adulterada, de outra pessoa, bloqueada, script fora do ar e opção de emergência.
- `cotacoes/test/fredix-ui.test.mjs` cobre a janela: envio, bloqueio de CPF, falha que preserva a pergunta, clique duplo, servidor não configurado e recusa por falta de entrada.
- Ainda não foi testado com a IA de verdade, porque depende da chave. A primeira pergunta real fica para o passo 5.

## Auditoria independente (24/11/2026)

Primeiro parecer: **requer correção** (nota 76,0). As correções feitas:
- **A1 (alto):** o uso e o gasto só eram contados quando a resposta dava certo. Agora a pergunta é reservada antes de chamar a IA e acertada depois.
- **A2 (médio):** uma resposta anterior forjada podia levar dado de cliente. Agora o filtro e o teto de tamanho valem para todas as mensagens.
- **A3 (médio):** Fernando confirmou o teto de US$ 8 por mês no espaço "Fredix" da Anthropic.
- **A4 (baixo):** o agente agora faz uma consulta por rodada.
- **A5 (baixo):** este documento foi atualizado.
- **A6 (baixo):** o sal do visitante passou a ser sorteado na publicação.
- **A7 (baixo, opcional):** a conferência do domínio devolvido pelo anti-robô ficou de fora. A chave secreta já está presa aos domínios cadastrados no Turnstile.
