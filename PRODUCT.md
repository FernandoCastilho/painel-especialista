# Painel do Especialista — produto

Ferramenta interna de trabalho de Fernando (Itaú Empresas, estruturação de crédito)
para cotar operações com o cliente na frente, presencial ou remoto: cotações de
mercado, curvas e calculadoras de crédito (Capital de Giro, BNDES Finame e linhas
BNDES, 4131 e demais modalidades).

## Quem usa e como

- Um especialista, em notebook (1366 px) e celular (390 px), temas escuro (padrão)
  e claro. Recalcula ao alterar: sem botão Simular.
- A grade de cenários compara prazos/custos lado a lado. Nenhuma coluna é marcada
  como melhor ou recomendada: total em reais tem hierarquia maior que o CET, porque
  prazo maior pode baixar o CET custando mais no total. Ordenar por custo total só
  muda a ordem das colunas.
- Saída para o cliente: e-mail .eml completo, rascunho curto, WhatsApp e copiar
  tabela/cronograma — sempre depois dos campos do cliente, sem cópia silenciosa.
- Valores lembrados entre visitas neste navegador (definição, encargos e grade
  coerentes); Limpar volta ao padrão com confirmação.
- Trabalho nunca some em silêncio: remover cenário ou taxa manual oferece Desfazer.

## Regras que a interface não quebra

- IOF de clientes PJ acima de R$ 30 milhões/ano: regra geral (0,38% + 0,0082% ao
  dia, teto de 365 dias), sem campo de perfil tributário. Finame com recursos
  elegíveis: alíquota zero declarada como premissa, uma vez, nos encargos.
- Sem "escolher/escolhido", sem selo de menor CET, sem recomendação em tela,
  e-mail ou texto copiado. A coluna aberta é "Detalhes", marcador neutro.
- Percentuais com duas casas; números tabulares em grade e cronograma.
- Erro junto ao campo, com aria-invalid/aria-describedby; leitor de tela ouve só
  total e valor líquido liberado, fora dos campos.
