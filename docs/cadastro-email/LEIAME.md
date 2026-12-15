# Tela de entrada por e-mail

**O que faz:** registra quem acessa, sem você precisar aprovar ninguém. Quem abre o painel digita o e-mail, recebe um código de 6 números e entra com o código certo. Só e-mails dos domínios institucionais autorizados (`itau-unibanco.com.br` e `itaubba.com`, comparação exata) e um único endereço pessoal exato recebem código ou mantêm sessão. Ao confirmar, o e-mail entra sozinho na aba `Liberados` (com a data). Cada entrada vira uma linha na aba `Acessos` (data e hora, e-mail, tipo). Quem já confirmou entra direto nas próximas vezes; a visita do dia também é anotada.

**Custo:** zero. Usa o Google (planilha + envio de e-mail pela sua conta Gmail).

## As abas da planilha
- `Liberados`: preenchida sozinha. Cada e-mail que confirmou o código aparece uma vez, com a data do primeiro cadastro.
- `Acessos`: o histórico completo (cadastros e visitas).
- `Bloqueados`: para barrar alguém, escreva o e-mail na coluna A (a linha 1 é o título). A pessoa deixa de receber código e é barrada na próxima vez que abrir o painel. Para desbloquear, apague a linha. Apagar alguém de `Liberados` não barra: a pessoa volta a aparecer quando confirmar de novo.
- `Entrada direta`: quem estiver aqui (um e-mail por linha na coluna A) entra sem código: digita o e-mail e o painel abre. A entrada continua registrada em `Acessos`. Atenção: qualquer pessoa que digitar um desses e-mails entra, então use só para quem você confia e lembre que não há conferência de identidade. `Bloqueados` vale mais que esta aba.
- As abas que faltarem são criadas na primeira vez.

## O que ligar (uma vez, uns 5 minutos)
1. Crie uma planilha nova no Google Drive (nome sugerido: "Acessos do Painel").
2. Na planilha: **Extensões > Apps Script**. Apague o que estiver lá e cole o conteúdo de `cadastro.gs` (esta pasta). Salve.
3. **Implantar > Nova implantação > Tipo: App da Web.** Executar como: **Eu**. Quem tem acesso: **Qualquer pessoa**. Implantar e autorizar (o Google pede permissão para planilha e envio de e-mail).
4. Copie o endereço que termina em `/exec`.
5. Cole esse endereço em `cotacoes/src/acessoConfig.js` (`ACESSO_URL`) e publique. Enquanto estiver vazio, a tela fica desligada e o painel abre direto.

## Restrição de domínios (instalar com segurança)
Antes de instalar esta versão do `cadastro.gs` no Apps Script, em **Configurações do projeto > Propriedades do script**, crie a propriedade `EMAIL_PESSOAL_AUTORIZADO` com o endereço pessoal exato do administrador. Sem isso, o endereço pessoal fica barrado como qualquer e-mail de fora. Depois de instalar a nova versão na implantação existente, teste pedir/confirmar/validar com um e-mail institucional, um de domínio estranho (tem que recusar) e o pessoal autorizado.

## Limites e cuidados
- **Envio:** conta Gmail comum envia até ~100 códigos por dia. Passou disso, a tela avisa para tentar no dia seguinte. Como só e-mails autorizados pedem código, a cota fica protegida de pedidos de fora; para barrar alguém de dentro, use a aba `Bloqueados`.
- **Proteções:** no máximo 5 códigos por hora por e-mail; o código vale 10 minutos e erra-se no máximo 5 vezes.
- **Não é cofre.** O painel é um site público. A tela barra quem usa normalmente, mas quem sabe mexer no navegador consegue contornar. Serve para saber quem acessa, não para guardar segredo. Nunca ponha dado de cliente no painel.
- **Privacidade (LGPD):** e-mail é dado pessoal. A tela traz o aviso de uso. A planilha fica só na sua conta; não ponha a lista no git.
- Se mudar o código do script, é preciso **Implantar > Gerenciar implantações > editar > Nova versão**, mantendo o mesmo endereço.


## Contagem de solicitações de entrada (11/11/2026)

Cada submissão válida de e-mail (inclusive reenvio deliberado) grava `solicitacao`
em Acessos antes do OTP. Novos, cadastrados e Entrada direta usam a mesma regra.
Não comprova identidade nem entrada concluída. Inválidos e bloqueados não contam.
Cota, limite horário e falha de envio podem resultar em tentativa sem sucesso.
O envio do código e as regras anteriores de autenticação são preservados.

No relatório, contar somente `solicitacao`; não somar cadastro/entrada direta/visita.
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
Separar as solicitações dos cadastros confirmados, entradas diretas e visitas.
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
