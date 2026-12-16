# Painel do Especialista — design

Autoridade visual registrada para revisões (Impeccable e Diretor de Arte). A fonte
executável é `cotacoes/src/Paleta.css` (paleta única de variáveis); este arquivo
diz as regras que o código deve seguir.

## Cores por tela (Fernando, 16/12/2026)

A tela de Mercado (`main.app[data-tab="resumo"]`) conserva a aparência anterior
nos dois temas, inclusive o menu e a faixa de cotações. Ao navegar para as
outras telas, o Painel usa as cores de Capital de Giro. A troca ocorre na raiz
do documento para alcançar também os diálogos abertos fora da área principal.

| Uso | Escuro | Claro |
| --- | --- | --- |
| Fundo | `#050505` | `#EFF3F8` |
| Cartão | `#171A21` | `#FFFFFF` |
| Campo | `#0D0F14` | `#FFFFFF` |
| Cabeçalho de quadro | `#20242C` | `#E7EEF7` |
| Resultado | `#10254A` | `#062C57` |
| Texto e apoio | `#F6F7FA` e `#BCC4D2` | `#091B37` e `#485E78` |
| Ação principal | `#FF6200` | `#FF7400` |
| Links | `#FF9452` | `#124F9D` |
| Foco | `#FF9452` | `#1469C7` |

As cores das séries e dos indicadores financeiros preservam o significado
dos dados. Slides e folhas de impressão mantêm fundo claro e tinta escura.

## Contraste e fadiga visual (7 ajustes)

1. No claro, reserve o laranja para destaques, bordas, ícones e fundos com
   texto escuro. Use azul nos links.
2. Texto comum e de apoio com contraste mínimo de 4,5:1 sobre o fundo de uso.
3. Amarelo/dourado só como fundo de aviso com texto escuro (no escuro, texto
   claro sobre fundo âmbar escuro).
4. Estado sempre cor + ícone ou texto (nunca só cor).
5. Use as variáveis `--p-*` em Paleta.css e os apelidos `--bw-*` ou `--cx-*`.
   Justifique cores adicionais em um comentário.
6. Contorno de foco visível de 2 a 3 px em todo controle. A marcação de coluna
   pelo mouse tem equivalente de teclado.
7. Números tabulares na grade e no cronograma.

## Componentes das calculadoras

- Em Capital de Giro, os três cartões são Dados da operação, Encargos e custos e
  Resultado da simulação. A comparação de prazos abre expandida. Abaixo dela
  ficam as parcelas e a comparação de cenários por custo crescente.
- Nas demais calculadoras, cartões numerados (1 Definição/Demanda, 2 Encargos, 3 Cenários, 4 Resultado),
  campos de 44 px, alvo de toque mínimo de 44×44 sem sobrepor o vizinho.
- Grade: coluna de rótulos fixa à esquerda, sinal de rolagem horizontal no
  celular, botão de adicionar cenário sempre visível, campos empilhando.
- Uma ação principal por tela, em laranja com texto escuro.
- Aviso: borda completa e fundo suave, nunca barra lateral em caixa arredondada
  (side-tab).
- "Recalcula ao alterar" é status discreto, sem cara de botão.
- Conferência final obrigatória no tamanho real de uso (notebook 1366 e celular
  390, claro e escuro) antes de declarar pronto: texto cortado, sobreposição,
  desalinhamento e contraste item a item.
