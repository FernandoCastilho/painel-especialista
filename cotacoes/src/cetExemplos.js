// Exemplos numéricos do CET, um para cada conta que as telas fazem. Todos com um pagamento só, para caber de cabeça.
// Os números não são digitados de memória: test/cet-exemplos.test.mjs refaz cada um com o motor da própria tela.
// linhas: [rótulo, valor, total?]; conta: como o que sai vira taxa sobre o que entra.
export const CET_EXEMPLOS = {
  parcelado: {
    cena: 'R$ 100.000,00 por 365 dias, a 1,50% ao mês, com tarifa de R$ 500,00.',
    linhas: [['Valor contratado', 'R$ 100.000,00'], ['IOF', '− R$ 3.373,00'], ['Tarifa', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.127,00', true], ['Sai em 365 dias, com juros', 'R$ 119.858,87', true]],
    conta: '119.858,87 ÷ 96.127,00 = 1,2469, ou seja, 24,69% a mais em um ano.',
    cet: '24,69% ao ano',
    nota: 'Só com os juros seriam 19,86% ao ano. O resto é IOF e tarifa.',
  },
  desconto: {
    cena: 'Título de R$ 100.000,00 antecipado em 30 dias, a 2,00% ao mês, com TAC de R$ 500,00.',
    linhas: [['Valor do título', 'R$ 100.000,00'], ['Juros', '− R$ 2.000,00'], ['IOF', '− R$ 613,48'], ['TAC', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.886,52', true], ['O banco recebe em 30 dias', 'R$ 100.000,00', true]],
    conta: '100.000,00 ÷ 96.886,52 = 1,032135, ou 3,21% em 30 dias. Repetido pelos 365 dias do ano (1,032135 elevado a 365/30), dá o CET.',
    cet: '46,94% ao ano',
  },
  garantida: {
    cena: 'Limite de R$ 100.000,00 usado por 30 dias, a 2,00% ao mês.',
    linhas: [['Limite', 'R$ 100.000,00'], ['IOF adicional', '− R$ 380,00'], ['Entra no caixa', 'R$ 99.620,00', true], ['Juros de 30 dias', 'R$ 2.000,00'], ['IOF diário', 'R$ 246,00'], ['Sai em 30 dias, com o limite', 'R$ 102.246,00', true]],
    conta: '102.246,00 ÷ 99.620,00 = 1,02636, ou 2,64% em 30 dias. Repetido pelos 365 dias do ano (1,02636 elevado a 365/30), dá o CET.',
    cet: '37,24% ao ano',
  },
  cdc: {
    cena: 'Bem financiado em R$ 100.000,00, a 1,50% ao mês, uma parcela em 90 dias. Tarifa e IOF entram na dívida.',
    linhas: [['Vai para o bem', 'R$ 100.000,00', true], ['Tarifa financiada', '+ R$ 500,00'], ['IOF financiado', '+ R$ 1.136,30'], ['Dívida total', 'R$ 101.636,30'], ['Sai em 90 dias, com juros', 'R$ 106.278,88', true]],
    conta: '106.278,88 ÷ 100.000,00 = 1,062789, ou 6,28% em 90 dias. Repetido pelos 365 dias do ano (1,062789 elevado a 365/90), dá o CET.',
    cet: '28,01% ao ano',
  },
  cambioFuturo: {
    cena: 'US$ 100.000,00 mais US$ 6.000,00 de juros, com câmbio futuro travado em R$ 5,80 para 365 dias.',
    linhas: [['Entra no caixa, já sem custos', 'R$ 540.000,00', true], ['Sai em 365 dias: US$ 106.000,00 × 5,80', 'R$ 614.800,00', true]],
    conta: '614.800,00 ÷ 540.000,00 = 1,1385, ou seja, 13,85% a mais em um ano.',
    cet: '13,85% ao ano',
  },
  emprestimo4131: {
    cena: 'US$ 100.000,00 a R$ 5,50, juros de 6,00% ao ano, um pagamento em 360 dias travado a R$ 5,80 no NDF.',
    linhas: [['Principal em reais', 'R$ 550.000,00'], ['Tarifa de 0,50%', '− R$ 2.750,00'], ['IOF-câmbio de 3,50%', '− R$ 19.250,00'], ['Entra no caixa', 'R$ 528.000,00', true], ['Sai em 360 dias: US$ 106.000,00 × 5,80', 'R$ 614.800,00', true]],
    conta: '614.800,00 ÷ 528.000,00 = 1,1644, ou seja, 16,44% a mais em 360 dias.',
    cet: '16,44% ao ano (exp/360)',
    nota: 'Em ano de 365 dias, a mesma conta dá 16,69% ao ano.',
  },
  finame: {
    cena: 'R$ 100.000,00 com TFB de 11,00%, BNDES de 1,25% e agente de 3,00% ao ano, TAC de R$ 500,00, IOF zero e um pagamento em 59 dias.',
    linhas: [['Valor liberado', 'R$ 100.000,00'], ['TAC', '− R$ 500,00'], ['Entra no caixa', 'R$ 99.500,00', true], ['Sai em 59 dias, com juros', 'R$ 102.393,72', true]],
    conta: '102.393,72 ÷ 99.500,00 = 1,029083, ou 2,91% em 59 dias. Repetido pelos 365 dias do ano (1,029083 elevado a 365/59), dá o CET.',
    cet: '19,41% ao ano',
  },
  tlp: {
    cena: 'R$ 100.000,00 por um ano, com J de 7,00%, BNDES de 1,25% e agente de 3,00%, tarifa de R$ 500,00.',
    linhas: [['Valor liberado', 'R$ 100.000,00'], ['IOF', '− R$ 3.373,00'], ['Tarifa', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.127,00', true], ['Sai em 365 dias, sem o IPCA', 'R$ 111.587,63', true]],
    conta: '111.587,63 ÷ 96.127,00 = 1,1608, ou seja, 16,08% a mais em um ano.',
    cet: '16,08% ao ano',
    nota: 'O IPCA fica fora do CET pela regra do Banco Central. No pagamento de verdade, ele entra.',
  },
  lcd: {
    cena: 'R$ 100.000,00 por um ano, com 5,00% ao ano somando LD1 e remunerações, e tarifa de R$ 500,00.',
    linhas: [['Valor liberado', 'R$ 100.000,00'], ['IOF', '− R$ 3.373,00'], ['Tarifa', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.127,00', true], ['Sai em 365 dias, sem a Selic', 'R$ 105.000,00', true]],
    conta: '105.000,00 ÷ 96.127,00 = 1,0923, ou seja, 9,23% a mais em um ano.',
    cet: '9,23% ao ano',
    nota: 'A Selic fica fora do CET pela regra do Banco Central. No pagamento de verdade, ela entra.',
  },
  tfb: {
    cena: 'o próprio caso desta tela, com 34 pagamentos em datas diferentes.',
    linhas: [['Entra no caixa', 'R$ 2.905.817,27', true], ['Sai em 34 pagamentos', 'R$ 3.845.170,58', true]],
    conta: 'Com um pagamento só, bastaria dividir um valor pelo outro. Com 34 datas, cada pagamento volta a valor de hoje. A taxa que faz a soma dar exatamente o que entrou é o CET.',
    cet: '20,16% ao ano',
  },
  hp: {
    cena: 'R$ 100.000,00 líquidos, R$ 1.000,00 de outros custos na liberação e R$ 115.000,00 para pagar em 365 dias.',
    linhas: [['Valor líquido liberado', 'R$ 100.000,00'], ['Outros custos', '− R$ 1.000,00'], ['Fica no caixa', 'R$ 99.000,00', true], ['Sai em 365 dias', 'R$ 115.000,00', true]],
    conta: '115.000,00 ÷ 99.000,00 = 1,1616, ou seja, 16,16% a mais em um ano.',
    cet: '16,16% ao ano',
  },
  cpr: {
    cena: 'CPR de R$ 100.000,00 a 18,00% ao ano, com despesas de R$ 500,00 e um pagamento em 365 dias.',
    linhas: [['Valor da CPR', 'R$ 100.000,00'], ['Despesas', '− R$ 500,00'], ['Entra no caixa', 'R$ 99.500,00', true], ['Sai em 365 dias, com juros', 'R$ 118.000,00', true]],
    conta: '118.000,00 ÷ 99.500,00 = 1,1859, ou seja, 18,59% a mais em um ano.',
    cet: '18,59% ao ano',
    resultado: 'Custo efetivo',
    nota: 'O IOF fica fora desta conta. Por isso ela é uma estimativa, e não o CET oficial.',
  },
}
