# Árvore de Crédito — tela (etapa 1, 18/11/2026)

Rota: `#calculadora/arvore-credito` (atalhos do terminal: `ARVORE`, `ARVOREDECREDITO`). **Fora do menu Calculadoras e da busca** (decisão de Fernando, 18/11/2026, como a tela Apresentar): abre só pelo endereço ou pelo atalho, para teste.

## O que faz

1. **Quem é o cliente:** CNPJ com consulta pública opcional (BrasilAPI), ou preenchimento manual de UF, município, CNAE, tipo societário, regime tributário e faturamento anual. O porte no BNDES sai do faturamento anual ou, se vazio, dos últimos meses da tabela.
2. **O que ele precisa:** necessidade (oito folhas confirmadas por Fernando e quatro propostas a revisar), finalidade, valor, prazo, se exporta ou importa, notas elegíveis ao Finame Materiais, notas validadas para a CPR, máquina credenciada (só na máquina nacional) e garantias disponíveis.
3. **Faturamento e endividamento (opcional):** a mesma tabela colada da calculadora Faturamento. Mostra total e média dos últimos 12 meses, meses fracos (abaixo de 80% da média) e fortes (acima de 120%), dívida e pedido em meses de faturamento e, se informada, a parte da dívida que vence em 12 meses.
4. **Possibilidades:** até três, na ordem combinada para a necessidade. As demais que servem ficam em "Outras opções, só para você"; as que não servem aparecem em "Saíram da folha", com o motivo. Cada possibilidade traz o que cobre, o que fica de fora, impostos, se a parcela é ajustável, cuidados do perfil, a base com fonte e data, e atalho para a calculadora do Painel.
5. **Visão para o cliente:** só as três possibilidades, sem outras opções, motivos de exclusão nem atalhos. Não há dado do banco na tela.

## Regras usadas

- Ordem das folhas, regra do giro no gap de caixa (só acima de 12 meses), parcela ajustável (4131, capital de giro, CPR e nota comercial), CPR fora para microempresa com motivo neutro na tela ("confirme se a instituição opera CPR com esse porte"), após parecer do Auditor de 18/11/2026 e giro do BNDES com aviso nos dividendos: decisões e relatos de Fernando, em `arvore-decisao-credito.md`, seção 10.
- Enquadramento e impostos: pesquisa de 18/11/2026, em `arvore-credito-regras-produtos.md`.
- Código: `cotacoes/src/arvoreCredito.js` (regras, folhas, leitura da tabela, CNPJ) e `cotacoes/src/ArvoreCredito.jsx` (tela).

**Sem conta financeira.** A tela não calcula taxa, CET, IOF nem projeção; só filtra, ordena, explica e soma os números colados. Nenhuma regra de cálculo das outras calculadoras foi alterada.

## Sigilo

**Consulta de CNPJ desligada na publicação** (decisão de Fernando, 18/11/2026, após parecer do Auditor): a tela pede os dados à mão e nenhum dado sai dela. O código da consulta continua pronto (`CONSULTA_CNPJ_ATIVA` em `arvoreCredito.js`) para ser ligado depois de confirmada a política do banco sobre consulta em serviço externo. Enquanto isso, a tela tem um botão que abre em outra aba o [Comprovante de Inscrição e de Situação Cadastral da Receita Federal](https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp): o especialista digita o CNPJ lá e copia os dados; o CNPJ vai só para a Receita (decisão de Fernando, 18/11/2026). Endereço confirmado por busca; a página não abriu neste ambiente. Quando ligada, valem os pontos abaixo.


- O CNPJ só sai da tela quando o especialista clica em consultar, e só para a BrasilAPI. CNPJ com dígito errado não é enviado.
- O CNPJ não entra no endereço da página nem fica guardado. Nada da tela é salvo.
- O serviço público fica sabendo qual CNPJ foi consultado. Confirmar a política do banco antes de publicar.

## Conferências

- `node --test test/arvore-credito.test.mjs`: 13 testes da tela (ordem das oito folhas, limite de três, motivos de exclusão, regime tributário, CPR e porte, exportação, debênture só S.A., aviso do giro BNDES, fundos regionais, tabela de faturamento, CNPJ, consulta com falhas, tela).
- `scripts/smoke-arvore-credito.cjs`: navegador em 390 e 1440 px, temas claro e escuro, CNPJ com resposta **simulada**, sem rolagem lateral, visão do cliente. Incluído no CI.
- `npm test` (todos os testes do Painel), `npm run build` e `npm run lint` (0 erros; avisos antigos em outros arquivos). Números atualizados em cada PR.

## Não conferido

- **Consulta real ao CNPJ:** o endereço foi liberado na rede da sessão, mas a ferramenta de segurança da sessão bloqueou a chamada de teste. Os nomes dos campos seguem o formato documentado da BrasilAPI; o campo de regime (Lucro Real ou Presumido) pode não vir. Testar com um CNPJ público antes de usar.
- **Uso direto do navegador:** não foi possível confirmar se a BrasilAPI aceita chamada direta do navegador do usuário (CORS) nem o limite de consultas.
- Lista de CNAEs que habilitam a CPR: leitura da lei, a conferir na tabela do IBGE.
- As quatro folhas propostas (alongar dívida, obra, garantia ao fornecedor, garantia de contrato) não foram revisadas por Fernando.

## Próximas etapas

- **Etapa 2:** números a partir da taxa digitada, com parcela ajustada aos meses fortes e fracos. Conta nova, com revisão independente.
- **Etapa 3:** imposto do NDF no Lucro Presumido em número, depois de validação de tributarista e autorização de Fernando.
- Revisão periódica das regras embutidas (data de conferência visível na tela).

## Atualização de 21/11/2026 (perguntas do dia)

Publicação adiada em 21/11/2026 a pedido de Fernando; entra junto com a atualização de 01/12/2026, abaixo.

Três decisões de Fernando aplicadas na tela:
- **Triagem da 4131 em todas as necessidades.** A 4131 só entra na folha com os três pontos confirmados (sem aperto relevante de caixa, alavancagem compatível, capacidade de pagamento demonstrada), em qualquer necessidade, não só no alongamento. O cartão passa a se chamar "Empréstimo externo (4131) com proteção cambial" e avisa que a proteção pode ser parcial, testando a parte exposta.
- **Propostas seguem o Obsidian.** As necessidades em proposta passam a ser N02/N18, N09, N10 e N11 a N20 da nota "Árvore de decisão de crédito PJ". Sai a proposta "Obra, ampliação ou planta nova" (substituída por N11).
- **Ciclo de caixa opcional.** Prazos médios de recebimento, estoque e pagamento a fornecedor mostram o ciclo em dias; com custo das vendas e compras por mês, a tela estima a necessidade permanente de capital de giro pela mesma conta da calculadora Conta Garantida (`estimateNcg`). Sem regra nova.

Conferências: testes da árvore (19), `npm test`, `npm run lint`, `npm run build` e teste de tela em celular e computador, claro e escuro.

## Atualização de 01/12/2026 (perguntas do dia de 23/11 a 01/12)

**Ainda não publicada.** Fernando pediu em 01/12/2026 para aplicar e preparar a publicação; publicar depende do Simplificador, do parecer do Auditor, do CI verde e da autorização dele.

Quinze decisões aplicadas (detalhe e origem em `arvore-decisao-credito.md`, "Perguntas do dia"):
- **Conta Garantida, três perguntas** onde ela está na folha (gap de caixa, N13 e N15). Volta a usar poucos dias depois de zerar → capital de giro parcelado primeiro, Conta Garantida e desconto em "outras opções", aviso do IOF das reutilizações (e a regra "giro só acima de 12 meses" do gap de caixa deixa de valer). Uso só no pico sazonal → Conta Garantida fica, com aviso de reforço sazonal. Sazonal e sem caixa se o comprador atrasar → capital de giro com carência primeiro, Conta Garantida em "outras opções". A pergunta do atraso só aparece no uso sazonal.
- **Capital de giro:** o cartão lembra o fluxo de caixa projetado antes de definir carência e primeira parcela.
- **N09:** carta de crédito; FINIMP só se faltar prazo. **N10:** fiança; capital de giro só se faltar caixa.
- **N11:** BNDES Automático, Finame (máquina credenciada) e 4131; capital de giro e nota comercial só em "outras opções".
- **N12** saiu da tela. **N13:** Conta Garantida, depois capital de giro, com aviso de fonte de pagamento independente. **N14:** CPR e capital de giro, com aviso de crédito rural. **N16:** desconto seletivo e capital de giro, com aviso. **N17:** mesma ordem da importação de matéria-prima.
- **N15:** ciclo de caixa até 90 dias → Conta Garantida, desconto, giro; acima de 90 → giro primeiro. Sem os prazos, ordem do ciclo curto e aviso para informá-los.
- **N19:** pergunta o sentido. Recebe em moeda estrangeira → ACC/ACE, 4131 (com triagem), giro. Recebe em reais → só capital de giro, sem 4131. Sem resposta → capital de giro e aviso para escolher.
- **N20:** novo cartão "Fiança ou garantia internacional (SBLC)", sem carta de crédito.
- Das situações do Obsidian, seguem como proposta o alongamento (N02/N18) e a N19 (a decisão de 26/11 pede revisão da tela por Fernando).
- Orientações ao especialista (lembrete do fluxo projetado no capital de giro, proteção parcial da 4131 e avisos de cada necessidade) aparecem só na preparação, não na visão do cliente.

Escolhas do Claude ao aplicar (sem regra financeira nova): os efeitos das perguntas da Conta Garantida se somam (uso recorrente e falta de caixa no atraso podem valer juntos; o reforço sazonal só vale sozinho); a ordem do ciclo curto quando os prazos não são informados; na N19 sem sentido escolhido, só o capital de giro; ACC/ACE continua exigindo marcar "Exporta".

Conferências: testes da árvore (27), `npm test`, `npm run lint` (0 erros), `npm run build` e teste de tela em celular e computador, claro e escuro, incluindo as perguntas da Conta Garantida, a N19 e a ausência de orientações internas na visão do cliente. Simplificador e revisão de excesso aplicados. Auditor (01/12/2026): primeiro parecer pediu correção (orientações internas na visão do cliente, N19 marcada como confirmada, efeito combinado das perguntas da Conta Garantida); corrigido e reenviado para novo parecer.

## Atualização de 07/12/2026 (gap de caixa curto, N03)

Decisões de Fernando de 07/12/2026, a partir das respostas de 03 a 05/12 registradas no Obsidian. Publicadas: PR #784 juntado em 09/12/2026; o site só atualizou em 10/12/2026, depois da correção da rotina de publicação (PR #785: a coleta da CVM rodava também na publicação de código e a conferência barrava o site desde 08/12). Teste de tela no site publicado: ok.

- Gap de caixa ganha a pergunta "O déficit é curto (dias) e tem entrada certa para cobrir?". Com "sim", a Conta Garantida vai para o primeiro lugar e a preparação mostra dois lembretes: negociar prazo com o fornecedor antes, e usar primeiro o limite livre e, se faltar, pedir aumento, que depende de aprovação (sem financiar duas vezes o mesmo déficit).
- Com "sim", aparecem mais duas perguntas: se a sobra se liquida inteira em até 5 dias corridos e se a entrada costuma atrasar. Com 5 dias e sem atraso, entra o Limite da Conta (cheque especial PJ). O cartão lembra de conferir se o cliente tem o benefício ativo e dias disponíveis (é lembrete, não condição da tela), e avisa de IOF desde o primeiro dia, dias somados no ciclo e juros sobre todo o período se passar da franquia. Com atraso, ele sai com o motivo: preferir prazo que absorva o atraso.
- O Limite da Conta só aparece na preparação: a franquia de dias é condição do banco e não vai para a visão do cliente. A visão do cliente pula o Limite da Conta e continua mostrando até três opções; quando a lista do cliente difere da preparação, a preparação mostra a linha "Na visão do cliente: …". O botão da visão do cliente só fica ativo se sobrar ao menos uma opção.
- Escolhas do Claude: com prazo acima de 12 meses ou com respostas da Conta Garantida que mostram necessidade permanente (uso recorrente, ou sazonal sem caixa se o comprador atrasar), o Limite da Conta sai ("não é ponte") e os dois lembretes somem. A página pública do Itaú recusou a leitura automática: a fonte aparece como "não conferido" e o cartão mostra, só na preparação, "Regra: prática relatada por Fernando em 04 e 05/12/2026". A parcela do Limite da Conta aparece como "Sem parcela: liquida com a entrada". A pergunta do atraso da Conta Garantida passou a usar o mesmo mecanismo de pergunta condicional, sem mudar o comportamento.
- Revisões (09/12/2026): simplificador de código da sessão (o Simplificador da central não está instalado aqui) e revisão de excesso (ponytail). O simplificador deixou a ordem do gap de caixa escrita uma vez só e a regra do Limite da Conta mais legível, sem mudar o resultado; a revisão de excesso trouxe os dois ajustes da visão do cliente. Auditor, 1º parecer: 81,4, insuficiente para validar (Limite da Conta em destaque com respostas contraditórias, origem da regra não exibida, diferença sem aviso entre preparação e cliente, texto da parcela, notas desatualizadas, CI ainda rodando). Todos os achados foram corrigidos; novo parecer pedido.
- Conferido após as correções: 3.014 testes do Painel (com os da Árvore), lint e build sem erro, teste de tela em celular e computador (temas claro e escuro), incluindo a nova ordem e a ausência do Limite da Conta na visão do cliente. PR #784 em rascunho para o CI.
