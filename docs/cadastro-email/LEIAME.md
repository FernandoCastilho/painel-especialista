# Tela de entrada por e-mail

**O que faz:** registra quem acessa, sem você precisar aprovar ninguém. Quem abre o painel digita o e-mail, recebe um código de 6 números e entra com o código certo. Só e-mails dos domínios institucionais autorizados (propriedade `DOMINIOS_AUTORIZADOS` do script, lista separada por vírgula, comparação exata; fora do repositório) e um único endereço pessoal exato (`EMAIL_PESSOAL_AUTORIZADO`) recebem código ou mantêm sessão. Se as duas propriedades estiverem vazias, ninguém entra. A sessão vale 30 dias corridos desde o código, no mesmo navegador, e uma vez por dia pede só um toque em "Continuar como <e-mail>". Ao confirmar, o e-mail entra sozinho na aba `Liberados` (com a data). Cada acesso vira uma linha na aba `Acessos` (data e hora, e-mail, tipo de entrada), sempre, inclusive o administrador com a chave do aparelho e cada abertura com sessão lembrada, inclusive pelo "Continuar como" (pedidos de 22/12 e 30/12/2026). Tipos: `entrada com código` (equipe confirmou o código), `entrada direta` (endereço pessoal do administrador com a chave secreta do aparelho; só o e-mail cai no código), `sessão lembrada` (abertura dentro dos 30 dias) e `solicitacao` (pedido de código, tentativa — não é acesso). Abertura sem rede registra quando a conferência passar. Linhas antigas `cadastro`/`visita` são o mesmo que `entrada com código`/`sessão lembrada` no histórico.

**Custo:** zero. Usa o Google (planilha + envio de e-mail pela sua conta Gmail).

## As abas da planilha
- `Liberados`: preenchida sozinha. Cada e-mail que confirmou o código aparece uma vez, com a data do primeiro cadastro.
- `Acessos`: o histórico completo, uma linha por acesso (data e hora, e-mail, tipo de entrada).
- `Bloqueados`: para barrar alguém, escreva o e-mail na coluna A (a linha 1 é o título). A pessoa deixa de receber código e é barrada na próxima vez que abrir o painel. Para desbloquear, apague a linha. Apagar alguém de `Liberados` não barra: a pessoa volta a aparecer quando confirmar de novo.
- Não há entrada sem código (19/12/2026): a antiga aba `Entrada direta` não é mais lida pelo script e pode ser apagada da planilha. Quem estava nela passa a receber o código como todo mundo.
- As abas que faltarem são criadas na primeira vez.

## O que ligar (uma vez, uns 5 minutos)
1. Crie uma planilha nova no Google Drive (nome sugerido: "Acessos do Painel").
2. Na planilha: **Extensões > Apps Script**. Apague o que estiver lá e cole o conteúdo de `cadastro.gs` (esta pasta). Salve.
3. **Implantar > Nova implantação > Tipo: App da Web.** Executar como: **Eu**. Quem tem acesso: **Qualquer pessoa**. Implantar e autorizar (o Google pede permissão para planilha e envio de e-mail).
4. Copie o endereço que termina em `/exec`.
5. Cole esse endereço em `cotacoes/src/acessoConfig.js` (`ACESSO_URL`) e publique. Enquanto estiver vazio, a tela fica desligada e o painel abre direto.

## Restrição de domínios (instalar com segurança)
Antes de instalar esta versão do `cadastro.gs` no Apps Script, em **Configurações do projeto > Propriedades do script**, preencha `EMAIL_PESSOAL_AUTORIZADO` com o endereço pessoal exato e `DOMINIOS_AUTORIZADOS` com os domínios, separados por vírgula e sem `@`. Sem as duas, ninguém entra. Depois de instalar a nova versão na implantação existente, teste pedir/confirmar/validar com um e-mail institucional, um de domínio estranho (tem que recusar) e o pessoal autorizado. O painel publicado só passa a usar a regra nova depois dessa republicação manual.

## Limites e cuidados
- **Envio:** conta Gmail comum envia até ~100 códigos por dia. Passou disso, a tela avisa para tentar no dia seguinte. Como só e-mails autorizados pedem código, a cota fica protegida de pedidos de fora; para barrar alguém de dentro, use a aba `Bloqueados`.
- **Proteções:** no máximo 5 códigos por hora por e-mail; o código vale 10 minutos e erra-se no máximo 5 vezes.
- **Abertura:** a sessão lembrada só abre o painel depois que o servidor confirma. Sem rede ou com o script fora do ar, o painel permanece fechado. Dentro dos 30 dias, reabrir não pede código de novo.
- **Não é cofre.** O painel é um site público. A tela barra quem usa normalmente, mas quem sabe mexer no navegador consegue contornar. Serve para saber quem acessa, não para guardar segredo. Nunca ponha dado de cliente no painel.
- **Privacidade (LGPD):** e-mail é dado pessoal. A tela traz o aviso de uso. A planilha fica só na sua conta; não ponha a lista no git.
- Se mudar o código do script, é preciso **Implantar > Gerenciar implantações > editar > Nova versão**, mantendo o mesmo endereço.


## Contagem de solicitações de entrada (11/11/2026)

Cada submissão válida de e-mail (inclusive reenvio deliberado) grava `solicitacao`
em Acessos antes do OTP. Novos e cadastrados usam a mesma regra.
Não comprova identidade nem entrada concluída. Inválidos e bloqueados não contam.
Cota, limite horário e falha de envio podem resultar em tentativa sem sucesso.
O envio do código e as regras anteriores de autenticação são preservados.

No relatório de solicitações, contar somente `solicitacao`; acessos são `entrada com código` + `entrada direta` + `sessão lembrada` (histórico antigo: `cadastro` + `visita`).
Não é possível reconstruir essa métrica retroativamente. Abrir/recarregar/navegar
com sessão lembrada não produz solicitação. Não forçamos novo login.

O navegador bloqueia submissões simultâneas e envia um ID por solicitação.
O servidor serializa e deduplica esse ID por até 10 minutos. Cache Apps Script
pode expirar antecipadamente, portanto não é garantia absoluta contra repetição.
Clientes anteriores sem ID continuam compatíveis sem essa deduplicação.

O deploy frontend não atualiza Apps Script. Atualizar código preservando ID_PLANILHA,
remetente e demais configurações existentes; salvar e atualizar a implantação
EXISTENTE para nova versão, mantendo URL, executor e permissões. Não criar endpoint.

## Sessão lembrada e bloqueio (19/11/2026)

A ação `validar` confere e-mail, assinatura e a aba Bloqueados sem enviar código
nem criar linha de acesso. A tela aguarda essa resposta a cada abertura completa,
mesmo que a visita do dia já tenha sido registrada. Sem rede, não libera conteúdo;
exibe tentativa novamente e preserva a sessão para recuperar a conexão.

Implantar primeiro a nova versão do Apps Script **na implantação existente**,
preservando URL, segredo, ID da planilha, executor e permissões. Depois publicar
frontend pelo CI habitual. O CI do GitHub não publica o Apps Script.
Não é necessário criar aba, nova implantação ou novo acesso.

A sessão que já está aberta não é expulsa imediatamente: a conferência ocorre
na próxima abertura/recarregamento. Continua sendo filtro de uso normal em site
público, não controle de segurança para dados confidenciais.

A conferência da sessão lembrada espera no máximo 15 segundos por tentativa, incluindo a leitura da resposta. Em indisponibilidade, timeout ou erro interno, o painel permanece fechado, preserva a sessão e oferece Tentar novamente. Somente recusa explícita (revogado: true, por bloqueio ou token inválido) remove a sessão. Não há repetição automática nem expulsão de uma tela já aberta: a conferência acontece na próxima abertura/recarregamento.

## Migração do envio sem dados de acesso na URL

1. Na implantação existente do Apps Script, guardar temporariamente a propriedade
   `PERMITIR_GET_LEGADO` com valor `true` e instalar a nova versão de `cadastro.gs`.
2. A partir do domínio do painel, testar uma requisição POST sem dados pessoais,
   com formulário URL-encoded e campo `acao=capacidade`. Conferir a resposta
   `{"ok":true,"transporte":"post"}` antes de publicar o novo frontend.
3. Publicar o frontend e testar solicitação, confirmação e visita com uma conta
   autorizada. Conferir as linhas correspondentes em Acessos.
4. Remover `PERMITIR_GET_LEGADO` e confirmar que um GET sem dados é recusado.
   Se for necessário voltar temporariamente ao frontend anterior, reabilitar
   a propriedade antes da reversão.

Para conferir o relatório das 06h, usar o dia anterior em America/Sao_Paulo.
Separar as solicitações dos cadastros confirmados e visitas (entradas diretas só no histórico anterior a 19/12/2026).
O relatório por e-mail fica restrito ao destinatário autorizado.

### Roteiro tela a tela do passo manual (só o dono da conta faz)

1. Abrir a planilha de acessos e ir em **Extensões > Apps Script**.
2. Antes de colar: olhar a linha `var ID_PLANILHA = ...` da versão atual. Se estiver preenchida, guardar o valor para repetir igual na versão nova. Não mexer na propriedade `SEGREDO`.
3. **Configurações do projeto** (engrenagem) > **Propriedades do script** > **Adicionar propriedade**: nome `PERMITIR_GET_LEGADO`, valor `true`. Salvar. Isso mantém o site atual (GET) funcionando durante a troca.
4. Voltar ao editor, selecionar tudo no arquivo do script, apagar e colar o `cadastro.gs` novo inteiro. Conferir o `ID_PLANILHA` do passo 2. Salvar (Ctrl+S).
5. **Implantar > Gerenciar implantações** > lápis (editar) na implantação existente > **Versão: Nova versão** > **Implantar**. Não criar implantação nova: o endereço `/exec` tem que continuar o mesmo, com o mesmo executor e as mesmas permissões.
6. Testar o POST `capacidade` sem dado pessoal: abrir o painel publicado, abrir o console do navegador (F12) e rodar, trocando `<ACESSO_URL>` pelo endereço de `cotacoes/src/acessoConfig.js`:

   ```js
   fetch('<ACESSO_URL>', { method: 'POST', body: new URLSearchParams({ acao: 'capacidade' }) }).then(r => r.text()).then(console.log)
   ```

   Resposta esperada: `{"ok":true,"transporte":"post"}`. Sem essa resposta, não publicar o frontend novo; o site atual continua no ar pelo GET legado.
7. Com a resposta conferida, avisar para publicar o frontend (merge da PR). Depois de publicado, testar o fluxo completo com uma conta autorizada e conferir as linhas em `Acessos`.
8. Por último, voltar em **Configurações do projeto > Propriedades do script** e apagar `PERMITIR_GET_LEGADO`. A partir daí o GET antigo é recusado e só o POST vale.

## Código sempre e sessão de 7 dias (19/12/2026)

Mudanças desta versão do `cadastro.gs`:

- **Sem entrada direta:** pedir o código nunca devolve acesso; só confirmar o código de 6 números enviado ao e-mail libera o painel. A aba `Entrada direta`, se existir, é ignorada e pode ser apagada.
- **Sessão com vencimento:** o token guardado no navegador vale **7 dias** contados da confirmação do código (escolha conservadora: curto o bastante para um aparelho esquecido não ficar aberto por meses, longo o bastante para não pedir código toda semana). Vencido, a próxima abertura pede o código de novo, com o aviso "Sua sessão venceu". O vencimento vai assinado dentro do token; adulterar a data invalida a assinatura. `Bloqueados` continua barrando na hora, sem esperar o vencimento.
- **Tokens antigos** (sem vencimento, de antes desta versão) deixam de valer na instalação: todo mundo entra uma vez com o código e recebe o token novo. Ninguém perde o cadastro em `Liberados`.

**Ordem de instalação (importante):** instale esta versão do Apps Script na implantação existente **antes** de publicar o frontend correspondente, ou logo em seguida. O frontend novo ignora qualquer token vindo do "pedir"; se ele entrar no ar com o script antigo, quem estava na aba `Entrada direta` fica esperando um código que o script antigo não envia, até o script novo ser instalado. Com o script novo primeiro, o frontend antigo continua funcionando (o token é texto opaco para ele) e o login por código não quebra em nenhum momento.

Roteiro: o mesmo do passo manual acima (guardar `ID_PLANILHA`, não mexer em `SEGREDO`, colar o `cadastro.gs` inteiro, **Implantar > Gerenciar implantações > editar > Nova versão**, mesmo endereço `/exec`). Depois, testar: pedir com e-mail autorizado (tem que chegar código, mesmo para quem estava na `Entrada direta`), confirmar, fechar e reabrir o painel (entra direto, sessão válida) e conferir as linhas `solicitacao`/`cadastro` em `Acessos`.

## Sessão de 30 dias e confirmação diária (30/12/2026)

- **30 dias corridos** desde o código, no mesmo navegador, sem renovar a cada abertura. Substitui os prazos anteriores (7 dias em 19/12 e meia-noite em 22/12). Sessões já emitidas valem até vencer. `Bloqueados` e a lista de autorizados continuam conferidos a cada abertura.
- **Uma vez por dia** (dia de Brasília) o site mostra "Continuar como <e-mail>". "Trocar de pessoa" apaga a sessão e pede o e-mail com código. É confirmação de uso, não prova de identidade. Os cartões da Lousa (`?cartao=`) não perguntam nem registram linha.
- **Uma linha por abertura:** o site manda um identificador da abertura; se a resposta demorar e ele tentar de novo, este script não repete a linha (memória de até 6 horas do Google, que pode apagar antes).

**Ordem de instalação:** publicar o site primeiro (aceita sessões do script antigo e do novo) e só depois instalar este script, na implantação existente, com `DOMINIOS_AUTORIZADOS` e `EMAIL_PESSOAL_AUTORIZADO` preenchidas; sem elas ninguém entra. Se o script for trocado antes do site, a sessão de 30 dias é apagada a cada abertura.

## Fim de semana só do administrador (01/01/2027)

- **Janela:** sábado 00h00 a domingo 23h59, horário de Brasília, pelo relógio do servidor. Feriado em dia útil não entra na trava.
- **Quem entra:** só o endereço pessoal exato (`EMAIL_PESSOAL_AUTORIZADO`), com código ou com a chave do aparelho, como nos dias úteis.
- **Equipe:** pedir código, confirmar código e abrir com sessão lembrada são recusados com o aviso de volta na segunda-feira. Nenhum código é enviado e nenhuma linha de acesso é registrada.
- **Sessão preservada:** a sessão de 30 dias da equipe não é apagada nem renovada; na segunda-feira ela volta a valer pelo prazo que restava. Quem estiver com o painel aberto na virada de sexta para sábado sai na conferência seguinte (reabertura ou registro da abertura).
- **Limite:** a trava vale na entrada oficial. Cópia do site fora do endereço oficial continua o desvio já conhecido e registrado; o painel segue sem guardar dado de cliente.
- **Ordem de instalação:** publicar o site e republicar este script na implantação existente, mantendo endereço, propriedades e permissões. Publicar só o site não liga a trava: quem barra é o script. Sem `EMAIL_PESSOAL_AUTORIZADO` preenchida, ninguém entra no fim de semana.
