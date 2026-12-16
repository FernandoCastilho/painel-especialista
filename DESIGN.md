# Painel do Especialista — design

Autoridade visual registrada para revisões (Impeccable e Diretor de Arte). A fonte
executável é `cotacoes/src/Paleta.css` (paleta única de variáveis); este arquivo
diz as regras que o código deve seguir.

## Paleta (Fernando, 14/12/2026)

Navy `#002B8F`, Royal `#0D47C9`, Electric `#2563EB`, Bright Orange `#FF5A00`,
Soft Orange `#FF7A1A`, Off White `#F4F4F4`, Dark Gray `#1E1E1E`. Escuro é o
padrão; claro é opção. Exceção: tela de Mercado volta ao preto e âmbar no escuro
(15/12/2026), sem contaminar as calculadoras.

## Contraste e fadiga visual (7 ajustes)

1. Laranja nunca como texto pequeno no claro; é destaque, borda, ícone ou fundo
   com texto escuro/branco conforme o fundo.
2. Cinza de apoio legível: no claro, nunca mais claro que `#505A70`.
3. Amarelo/dourado só como fundo de aviso com texto escuro (no escuro, texto
   claro sobre fundo âmbar escuro).
4. Estado sempre cor + ícone ou texto (nunca só cor).
5. Paleta única de variáveis (`--p-*` em Paleta.css, apelidos `--bw-*`/`--cx-*`);
   cor solta nova só com justificativa no comentário.
6. Foco visível padronizado: contorno Electric Blue, 2–3 px, nos dois temas, em
   todo controle; hover de coluna tem equivalente de teclado (foco marca a coluna).
7. Números tabulares na grade e no cronograma.

## Componentes das calculadoras

- Cartões numerados (1 Definição/Demanda, 2 Encargos, 3 Cenários, 4 Resultado),
  campos de 44 px, alvo de toque mínimo de 44×44 sem sobrepor o vizinho.
- Grade: coluna de rótulos fixa à esquerda, sinal de rolagem horizontal no
  celular, botão de adicionar cenário sempre visível, campos empilhando.
- Um único botão primário laranja por tela; os demais são secundários.
- Aviso: borda completa e fundo suave, nunca barra lateral em caixa arredondada
  (side-tab).
- "Recalcula ao alterar" é status discreto, sem cara de botão.
- Conferência final obrigatória no tamanho real de uso (notebook 1366 e celular
  390, claro e escuro) antes de declarar pronto: texto cortado, sobreposição,
  desalinhamento e contraste item a item.
