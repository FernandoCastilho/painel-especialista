# Design system do Painel do Especialista

[Catálogo visual](docs/design-system/index.html) · [Componentes e exemplos](docs/design-system/componentes.md) · [Paleta em JSON](docs/design-system/cores.json)

![Exemplos de aplicação do design system do Painel](docs/design-system/previa.png)

O GitHub mostra o código do catálogo. Para interagir, abra `docs/design-system/index.html` no navegador a partir de uma cópia do repositório. Mantenha a pasta `cotacoes` no lugar para que o catálogo leia a paleta real.

## Cores por função

**D9 (decisão de Fernando, 21/12/2026): preto e âmbar no tema escuro do Painel inteiro**, calculadoras incluídas — uma paleta só, sem exceção por aba. **Tema claro (decisão de Fernando, 24/12/2026): fundo azul-marinho bem claro, cartão branco e texto azul-marinho, com o âmbar seguindo como destaque e aviso; o escuro não mudou e segue sendo o padrão.** A fonte das cores é [Paleta.css](cotacoes/src/Paleta.css). Cada variável representa uma função visual. Use o nome da variável no componente para que ele acompanhe o tema. O tema inicial é escuro. [systemTheme.js](cotacoes/src/systemTheme.js) também oferece claro e automático.

| Uso no Painel inteiro | Variável | Escuro | Claro |
| --- | --- | --- | --- |
| Fundo da página | `--p-bg` | `#050505` | `#EEF1F4` |
| Cartão | `--p-card` | `#18181C` | `#FFFFFF` |
| Campo de entrada | `--p-field` | `#0D0B09` | `#FFFFFF` |
| Cabeçalho do quadro | `--p-surface-2` | `#222228` | `#E4EAF0` |
| Divisória | `--p-line` | `#3A352A` | `#D8E0E7` |
| Borda do campo | `--p-line-strong` | `#857A62` | `#52687A` |
| Texto principal | `--p-fg` | `#ECE9E2` | `#1B2F3F` |
| Texto de apoio | `--p-mut` | `#9A9486` | `#52687A` |
| Superfície de destaque | `--p-strong` | `#222228` | `#21394A` |
| Texto sobre destaque | `--p-on-strong` | `#ECE9E2` | `#FFFFFF` |
| Cabeçalho de destaque | `--p-result-head` | `#222228` | `#21394A` |
| Ação principal | `--p-orange` | `#FFB000` | `#FFB000` |
| Texto da ação principal | `--p-on-orange` | `#000000` | `#000000` |
| Links e destaque de valores | `--p-accent` | `#FFB000` | `#865500` |
| Foco do teclado | `--p-focus` | `#FFC240` | `#865500` |
| Texto de aviso (dado antigo, atenção) | `--p-warn-text` | `#FFB000` | `#865500` |

**Tons do escuro (decisão de Fernando, 26/12/2026):** a página segue preta (`#050505`) e o cartão subiu de `#121215` para `#18181C`, com os cabeçalhos em `#222228`. O motivo é separar os quadros pelo tom de fundo, sem contorno, na tela Mercado. Os tons valem para todas as telas escuras que usam `--p-*`. O texto de apoio e o vermelho de queda seguem acima de 4,5 para 1. O Capital de Giro e a Lousa têm documento próprio e mantêm as cores deles.

No escuro, o que está escolhido usa três variáveis. O filtro escolhido fica claro, `--p-sel` (`#ECE9E2`) com texto `--p-on-sel` (`#14110A`). A linha escolhida da tabela de câmbio usa `--p-row-sel` (`#26262C`), um tom acima do cartão, com filete âmbar à esquerda. Não clareie `--p-row-sel`: ele está perto do limite, e em `#28282E` o vermelho de queda já fica abaixo de 4,5 para 1. Abas e menu continuam em âmbar.

No tema claro, o âmbar vivo `#FFB000` é superfície (ação principal, faixas e bordas de aviso) sempre com texto preto; texto, links, foco e aviso escritos usam o âmbar escuro `#865500`, com contraste de 6,34 para 1 sobre branco. Não volte o texto de aviso claro para `#FFB000` (1,83 para 1).

No Giro, o cartão de resultado é preto e âmbar no escuro; no claro, o cabeçalho e a faixa de resumo são azul-marinho, com a parcela em âmbar escuro sobre branco. O simulador tem seu próprio documento e usa os nomes `--cg-*`, com os mesmos papéis. No restante do Painel, use `--p-*` ou os equivalentes `--cx-*` e `--bw-*`. Registre no código o motivo de qualquer cor adicional.

No tema claro, o quadro de Mercado tem regras locais em `main.app[data-tab="resumo"]` com os mesmos tons do tema claro e âmbar da paleta única. O cabeçalho e a faixa de cotações têm fundo branco. Use estas variáveis dentro do quadro.

| Uso no quadro de Mercado | Variável local | Claro |
| --- | --- | --- |
| Fundo | `--bg` | `#EEF1F4` |
| Texto | `--fg` | `#1B2F3F` |
| Texto de apoio | `--mut` | `#52687A` |
| Destaque | `--accent` | `#865500` |
| Alta | `--up` | `#1E6B3A` |
| Baixa | `--down` | `#B42318` |

Nos cartões de moedas e índices do Mercado, a barra de mínima e máxima é cinza (`--mut`), e o âmbar fica para o aviso de dado pendente. A linha do cartão parte do fechamento anterior usado na variação e termina no valor mostrado; sem esse fechamento, sem as barras do pregão (Ibovespa) ou com variação zero, ela fica cinza (28/12/2026).

Preserve as cores das séries de gráfico e o sentido de alta e baixa: elas distinguem dados, não são a identidade da tela. Identifique cada estado também por sinal, texto ou ícone. Reserve o âmbar de aviso para uma superfície suave com texto escuro no tema claro e texto claro sobre fundo escuro no outro tema. Slides de apresentação e impressão mantêm a paleta clara própria, para legibilidade fora da tela.

## Tipografia e medidas

| Elemento | Aplicação |
| --- | --- |
| Textos, campos e botões | Inter, pela variável `--fonte-texto`. |
| Títulos grandes e valores em destaque | Inter, pela variável `--fonte-titulo`. |
| Cotações de Mercado | JetBrains Mono Variable em `--mono`. Alinhe valores à direita e use `tabular-nums` nas tabelas e nos cronogramas. |
| Números nas calculadoras | Escreva `R$ 250.000,00`, `1,50% a.m.`, `21,76% a.a.` e `18/01/2027`. Preserve duas casas decimais nas taxas. Se a moeda valer para toda a coluna, declare a unidade no cabeçalho. |
| Área de cálculo | Centralize a área de trabalho até 1.366 px. A faixa de mercado e a navegação ocupam a largura da tela. |
| Cartões do Giro | Borda de 1 px, cantos de 12 px e campos com cantos de 6 px. Com largura de pelo menos 1.000 px e altura de até 800 px, os cantos dos campos passam para 5 px. A distância entre cartões acompanha a largura disponível. |

O Painel, o Giro e o catálogo compartilham [tipografia.css](cotacoes/giro/dist/tipografia.css). As fontes Inter precisam estar instaladas no aparelho e acessíveis ao navegador. O projeto não distribui esses arquivos. Na ausência da família Inter, o navegador usa Arial ou a fonte do sistema.

O Painel inclui JetBrains Mono Variable em [Fonts.css](cotacoes/src/Fonts.css). No catálogo aberto diretamente no navegador, a amostra de cotações depende das fontes locais. Veja como conferir a fonte exibida no [guia de componentes](docs/design-system/componentes.md#tipografia-e-tamanhos).

## Como montar uma simulação

No **Capital de Giro**, os três quadros ficam lado a lado, como no BNDES, com o Painel em 1.200 px ou mais (pedido de Fernando em 28/12/2026). Encargos e a composição do custo começam abertos. Na tela média, o resultado fica à direita dos dados. No celular, a faixa do alto substitui o quadro Resultado. Mantenha a ordem de leitura mesmo quando os cartões forem empilhados.

No **BNDES** (Finame Materiais, Veículos e BK, Brasil Soberano e BNDES Giro), a tela segue o Capital de Giro nas mesmas cores, escura e clara ([FinameTelaGiro.css](cotacoes/src/FinameTelaGiro.css) e [BndesQuadro.jsx](cotacoes/src/BndesQuadro.jsx)). O cabeçalho traz o nome em texto, as abas sublinhadas e os ícones de e-mail e WhatsApp, cada um com dois envios ([BndesEnvios.jsx](cotacoes/src/BndesEnvios.jsx)). Os quadros têm ícone no título, sem número: Dados da operação, Encargos e custos (rótulo à esquerda, campo à direita) e Resultado da simulação, do cenário aberto; depois, Comparação de cenários, Parcelas e Regras e fontes. Os três primeiros ficam lado a lado, com a mesma altura inicial, a partir de 1.200 px, em duas colunas de 761 a 1.199 px e empilhados no celular, onde a faixa com 1ª parcela, total e CET fica presa no alto. A comparação vai de ponta a ponta, com uma coluna por cenário e valores sem "R$"; com dois ou mais cenários, o visto verde marca o menor total pago e o menor CET, em todos os empatados. Fechado, o quadro mostra o resumo ou "Revise os dados". O CSS do BNDES repete as medidas do Giro sem importar arquivo dele. Desenho aprovado por Fernando em 28/12/2026.

1. **Dados da operação** reúne o valor, o prazo, a carência, a taxa e as condições do contrato.
2. **Encargos e custos** separa o IOF da tarifa, do fee e das demais despesas. Mostre o que é pago à vista e o que é financiado.
3. **Resultado da simulação** destaca a parcela e informa o total pago, o CET anual, o líquido e a composição do custo.

Logo abaixo, abra **Comparação de prazos** por padrão. Mostre a taxa depois do prazo. Ao selecionar outra linha, compare parcela e juros com a entrada original. O quadro **Parcelas** acompanha a seleção. Em **Cenários lado a lado**, mantenha a ordem de criação e a identificação de cada cenário; não reordene por custo. Um visto verde marca o menor custo total, o menor total pago e o menor CET, sem dizer que uma opção é melhor (27/12/2026).

Nas demais calculadoras, mantenha a sequência numerada de definição ou demanda, encargos, cenários e resultado quando esses blocos se aplicarem. Reserve uma ação principal por tela. Em tabelas largas, fixe os rótulos à esquerda, sinalize a rolagem interna e mantenha a ação de adicionar cenário acessível.

## Estados e acessibilidade

- Diferencie a prévia ao passar o mouse, o foco e a seleção confirmada. A seleção permanece quando o ponteiro sai. Permita a mesma ação pelo teclado e por toque.
- Mantenha o texto comum e o de apoio com contraste mínimo de 4,5 para 1. Use contorno de foco visível de 2 a 3 px. No tema claro, links e foco usam o âmbar escuro `#865500` e a ação principal é âmbar vivo com texto preto.
- Nas calculadoras, use campos de 44 px e alvos de toque de pelo menos 44 × 44 px sem invadir controles vizinhos. Empilhe os campos quando faltar espaço.
- Mostre o erro junto ao campo e preserve o valor para correção. Use borda completa e fundo suave em avisos. Evite a barra lateral em caixas arredondadas. No Giro, os seis quadros têm a mesma cor: fundo normal fechados; abertos, título destacado com a barra âmbar que já existe ali. O aviso “Recalcula ao alterar” saiu da tela (27/12/2026).
- Nas transições do Giro, o destaque responde em 140 ms e a abertura do indicador leva até 180 ms. Respeite a preferência de movimento reduzido. Preserve o fundo claro na impressão e no modo de slides do Painel.

## Revisão de uma tela

| Faça o teste | Confira o resultado |
| --- | --- |
| Abra em 1.366 × 768 e 390 × 844 nos dois temas | Nenhum valor, rótulo, botão ou indicador de foco fica cortado. Os números estão alinhados. |
| Gire o celular para 844 × 390 | A última seção abre por toque acima do menu inferior. |
| Alterne entre Mercado e uma calculadora e volte | Menu, cotações e diálogos mantêm o preto e âmbar, sem troca de paleta por aba. |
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
