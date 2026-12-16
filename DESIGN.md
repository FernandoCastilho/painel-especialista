# Painel do Especialista — design

Autoridade visual registrada para revisões (Impeccable e Diretor de Arte). A fonte
executável é `cotacoes/src/Paleta.css` (paleta única de variáveis); este arquivo
diz as regras que o código deve seguir.

## Paleta (Fernando, 14/12/2026)

Navy `#002B8F`, Royal `#0D47C9`, Electric `#2563EB`, Bright Orange `#FF5A00`,
Soft Orange `#FF7A1A`, Off White `#F4F4F4`, Dark Gray `#1E1E1E`. Escuro é o
padrão; claro é opção. Esta paleta vale no claro.

## Escuro único (Fernando, 15/12/2026)

No escuro, o Painel inteiro usa o preto e âmbar da tela de Mercado: fundo
`#050505`, cartão `#121215`, destaque `#1b1b20`, borda de campo `#857a62`, cinza
de apoio `#9a9486`, âmbar `#ffb000` só para marca e seleção (letra preta sobre
âmbar). Capital de Giro mantém o próprio preto e âmbar (`#E8A33D`), feito a partir
da imagem do Fernando no mesmo dia.

## Contraste e fadiga visual (7 ajustes)

1. Laranja nunca como texto pequeno no claro; é destaque, borda, ícone ou fundo
   com texto escuro/branco conforme o fundo.
2. Cinza de apoio legível: no claro, nunca mais claro que `#505A70`.
3. Amarelo/dourado só como fundo de aviso com texto escuro (no escuro, texto
   claro sobre fundo âmbar escuro).
4. Estado sempre cor + ícone ou texto (nunca só cor).
5. Paleta única de variáveis (`--p-*` em Paleta.css, apelidos `--bw-*`/`--cx-*`);
   cor solta nova só com justificativa no comentário.
6. Foco visível padronizado: contorno de 2–3 px, Electric Blue no claro e azul claro
   `#7fa8f0` no escuro, em
   todo controle; hover de coluna tem equivalente de teclado (foco marca a coluna).
7. Números tabulares na grade e no cronograma.

## Componentes das calculadoras

- Cartões numerados (1 Definição/Demanda, 2 Encargos, 3 Cenários, 4 Resultado),
  campos de 44 px, alvo de toque mínimo de 44×44 sem sobrepor o vizinho.
- Grade: coluna de rótulos fixa à esquerda, sinal de rolagem horizontal no
  celular, botão de adicionar cenário sempre visível, campos empilhando.
- Um único botão primário por tela (laranja no claro, âmbar no escuro); os demais são secundários.
- Aviso: borda completa e fundo suave, nunca barra lateral em caixa arredondada
  (side-tab).
- "Recalcula ao alterar" é status discreto, sem cara de botão.
- Conferência final obrigatória no tamanho real de uso (notebook 1366 e celular
  390, claro e escuro) antes de declarar pronto: texto cortado, sobreposição,
  desalinhamento e contraste item a item.
