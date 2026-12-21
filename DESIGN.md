# Design system do Painel do Especialista

[Catálogo visual](docs/design-system/index.html) · [Componentes e exemplos](docs/design-system/componentes.md) · [Paleta em JSON](docs/design-system/cores.json)

O Painel atende a dois momentos. Em **Mercado**, a equipe acompanha muitas cotações ao mesmo tempo. Nas **calculadoras**, o especialista precisa explicar uma decisão ao cliente. Dê destaque à parcela e mantenha visíveis o custo, o total pago e o valor líquido.

![Exemplos de aplicação do design system do Painel](docs/design-system/previa.png)

O GitHub mostra o código do catálogo. Para interagir, abra `docs/design-system/index.html` no navegador a partir de uma cópia do repositório. Mantenha a pasta `cotacoes` no lugar para que o catálogo leia a paleta real.

## Cores por função

A fonte das cores é [Paleta.css](cotacoes/src/Paleta.css). Cada variável representa uma função visual. Use o nome da variável no componente para que ele acompanhe o tema. O tema inicial é escuro. [systemTheme.js](cotacoes/src/systemTheme.js) também oferece claro e automático.

| Uso no Painel fora de Mercado | Variável | Escuro | Claro |
| --- | --- | --- | --- |
| Fundo da página | `--p-bg` | `#050505` | `#EFF3F8` |
| Cartão | `--p-card` | `#171A21` | `#FFFFFF` |
| Campo de entrada | `--p-field` | `#0D0F14` | `#FFFFFF` |
| Cabeçalho do quadro | `--p-surface-2` | `#20242C` | `#E7EEF7` |
| Divisória | `--p-line` | `#434955` | `#C3D0DF` |
| Borda do campo | `--p-line-strong` | `#606979` | `#7186A0` |
| Texto principal | `--p-fg` | `#F6F7FA` | `#091B37` |
| Texto de apoio | `--p-mut` | `#BCC4D2` | `#485E78` |
| Superfície de destaque | `--p-strong` | `#10254A` | `#062C57` |
| Texto sobre destaque | `--p-on-strong` | `#FFFFFF` | `#FFFFFF` |
| Cabeçalho de destaque | `--p-result-head` | `#17325F` | `#052956` |
| Ação principal | `--p-orange` | `#FF6200` | `#FF7400` |
| Texto da ação principal | `--p-on-orange` | `#090B10` | `#091B37` |
| Links e destaque de valores | `--p-accent` | `#FF9452` | `#124F9D` |
| Foco do teclado | `--p-focus` | `#FF9452` | `#1469C7` |
| Texto de aviso (dado antigo, atenção) | `--p-warn-text` | `#FFC240` | `#865500` |

No Giro, o cartão de resultado é azul-marinho no escuro. No claro, ele é branco e a parcela aparece em azul. A [folha do resultado](cotacoes/giro/dist/interacao28.css) aplica essa diferença. O simulador tem seu próprio documento e usa os nomes `--cg-*`. No restante do Painel, use `--p-*` ou os equivalentes `--cx-*` e `--bw-*`. Registre no código o motivo de qualquer cor adicional.

### Exceção de Mercado

A presença de `main.app[data-tab="resumo"]` preserva a paleta original do Mercado na página inteira, inclusive no menu, nas janelas e na faixa de cotações. Ao trocar de aba, a regra na raiz do documento acompanha a navegação. Ao voltar, restaure também as cores dos elementos fora de `main`.

| Mercado na raiz do documento | Escuro | Claro |
| --- | --- | --- |
| Fundo e cartão | `#050505` e `#121215` | `#F4F4F4` e `#FFFFFF` |
| Texto e apoio | `#ECE9E2` e `#9A9486` | `#1E1E1E` e `#505A70` |
| Destaque | `#FFB000` | `#0D47C9` |

No tema claro, o quadro de Mercado tem regras locais em `main.app[data-tab="resumo"]`. O cabeçalho e a faixa de cotações têm fundo branco. Use estas variáveis dentro do quadro.

| Uso no quadro de Mercado | Variável local | Claro |
| --- | --- | --- |
| Fundo | `--bg` | `#F3F3F1` |
| Texto | `--fg` | `#1C1C1E` |
| Texto de apoio | `--mut` | `#5C5B57` |
| Destaque | `--accent` | `#865500` |
| Alta | `--up` | `#087A43` |
| Baixa | `--down` | `#BB252B` |

Preserve as cores das séries e o sentido de alta e baixa. Identifique cada estado também por sinal, texto ou ícone. Reserve o âmbar de aviso para uma superfície suave com texto escuro no tema claro e texto claro sobre fundo escuro no outro tema.

## Tipografia e medidas

| Elemento | Aplicação |
| --- | --- |
| Textos, campos e botões | Itaú Text Pro, pela variável `--fonte-texto`. |
| Títulos grandes e valores em destaque | Itaú Display Pro, pela variável `--fonte-titulo`. |
| Cotações de Mercado | JetBrains Mono Variable em `--mono`. Alinhe valores à direita e use `tabular-nums` nas tabelas e nos cronogramas. |
| Números nas calculadoras | Escreva `R$ 250.000,00`, `1,50% a.m.`, `21,76% a.a.` e `18/01/2027`. Preserve duas casas decimais nas taxas. Se a moeda valer para toda a coluna, declare a unidade no cabeçalho. |
| Área de cálculo | Centralize a área de trabalho até 1.366 px. A faixa de mercado e a navegação ocupam a largura da tela. |
| Cartões do Giro | Borda de 1 px, cantos de 12 px e campos com cantos de 6 px. Com largura de pelo menos 1.000 px e altura de até 800 px, os cantos dos campos passam para 5 px. A distância entre cartões acompanha a largura disponível. |

O Painel, o Giro e o catálogo compartilham [tipografia.css](cotacoes/giro/dist/tipografia.css). As fontes Itaú Pro precisam estar instaladas no aparelho e acessíveis ao navegador. O projeto não distribui esses arquivos. Na ausência da família Itaú Pro, o navegador usa Arial ou a fonte do sistema.

O Painel inclui JetBrains Mono Variable em [Fonts.css](cotacoes/src/Fonts.css). No catálogo aberto diretamente no navegador, a amostra de cotações depende das fontes locais. Veja como conferir a fonte exibida no [guia de componentes](docs/design-system/componentes.md#tipografia-e-tamanhos).

## Como montar uma simulação

No **Capital de Giro**, mantenha a ordem de leitura mesmo quando os cartões forem empilhados.

1. **Dados da operação** reúne o valor, o prazo, a carência, a taxa e as condições do contrato.
2. **Encargos e custos** separa o IOF da tarifa, do fee e das demais despesas. Mostre o que é pago à vista e o que é financiado.
3. **Resultado da simulação** destaca a parcela e informa o total pago, o CET anual, o líquido e a composição do custo.

Logo abaixo, abra **Comparação de prazos** por padrão. Mostre a taxa depois do prazo. Ao selecionar outra linha, compare parcela e juros com a entrada original. O quadro **Parcelas** acompanha a seleção. Em **Comparação de cenários**, ordene por custo de operação crescente e preserve a identificação de cada cenário.

Nas demais calculadoras, mantenha a sequência numerada de definição ou demanda, encargos, cenários e resultado quando esses blocos se aplicarem. Reserve uma ação principal por tela. Em tabelas largas, fixe os rótulos à esquerda, sinalize a rolagem interna e mantenha a ação de adicionar cenário acessível.

## Estados e acessibilidade

- Diferencie a prévia ao passar o mouse, o foco e a seleção confirmada. A seleção permanece quando o ponteiro sai. Permita a mesma ação pelo teclado e por toque.
- Mantenha o texto comum e o de apoio com contraste mínimo de 4,5 para 1. Use contorno de foco visível de 2 a 3 px. No tema claro, prefira azul para links e laranja para ações com texto escuro.
- Nas calculadoras, use campos de 44 px e alvos de toque de pelo menos 44 × 44 px sem invadir controles vizinhos. Empilhe os campos quando faltar espaço. Em telas largas, o Giro tem campos compactos próprios.
- Mostre o erro junto ao campo e preserve o valor para correção. Use borda completa e fundo suave em avisos. Evite a barra lateral em caixas arredondadas. Exiba “Recalcula ao alterar” como texto discreto, sem aparência de botão.
- Nas transições do Giro, o destaque responde em 140 ms e a abertura do indicador leva até 180 ms. Respeite a preferência de movimento reduzido. Preserve o fundo claro na impressão e no modo de slides do Painel.

## Revisão de uma tela

| Faça o teste | Confira o resultado |
| --- | --- |
| Abra em 1.366 × 768 e 390 × 844 nos dois temas | Nenhum valor, rótulo, botão ou indicador de foco fica cortado. Os números estão alinhados. |
| Gire o celular para 844 × 390 | A última seção abre por toque acima do menu inferior. |
| Alterne entre Mercado e uma calculadora e volte | Menu, cotações e diálogos recuperam as cores da aba ativa. |
| Percorra a tabela com mouse, teclado e toque | O foco fica visível. Uma prévia preserva o cenário digitado. |
| Abra o slide, edite os dados e retorne à visita | A apresentação mostra a nova simulação e o original da visita permanece intacto. |

## Manutenção

Atualize [Paleta.css](cotacoes/src/Paleta.css) quando a paleta mudar. Confira as equivalências no documento do Giro e revise a tabela acima. O arquivo [cores.json](docs/design-system/cores.json) guarda as variáveis de cor declaradas na raiz, com referências resolvidas para cada tema e tela. O aplicativo continua lendo o CSS.

Na raiz do repositório, gere a cópia JSON e rode os testes de correspondência e contraste com Node.js.

```sh
node docs/design-system/cores.mjs > docs/design-system/cores.json
node --test cotacoes/test/design-system.test.mjs cotacoes/test/paleta-giro.test.mjs
```

Ao alterar a aparência, atualize a prévia com uma captura do catálogo. Consulte as [orientações de entrega](AGENTS.md) para os testes completos do projeto.
