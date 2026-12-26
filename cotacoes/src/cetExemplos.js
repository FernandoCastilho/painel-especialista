// Exemplos numéricos do CET, um para cada conta que as telas fazem. Todos com um pagamento só, para caber de cabeça.
// test/cet-exemplos.test.mjs compara os valores e o CET de cada um com o motor da tela que o usa.
// linhas: [rótulo, valor, total?]; conta: como o que sai vira taxa sobre o que entra; indice: o que fica fora do CET (art. 5º).
export const CET_EXEMPLOS = {
  parcelado: {
    cena: 'R$ 100.000,00 por 365 dias, a 1,50% ao mês, com tarifa de R$ 500,00.',
    linhas: [['Valor contratado', 'R$ 100.000,00'], ['IOF', '− R$ 3.373,00'], ['Tarifa', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.127,00', true], ['Sai em 365 dias, com juros', 'R$ 119.858,87', true]],
    conta: '119.858,87 ÷ 96.127,00 = 1,2469, ou seja, 24,69% a mais em um ano.',
    cet: '24,69% ao ano',
    nota: 'Só com os juros seriam 19,86% ao ano, porque a taxa de 1,50% vale para cada 30 dias e o ano tem 365. O resto é IOF e tarifa.',
    parcelas: true,
  },
  cdi: {
    cena: 'R$ 100.000,00 por 365 dias (252 dias úteis), a CDI + 4,00% ao ano, com tarifa de R$ 500,00. Na conta entram só os 4,00% (o spread), sem o CDI.',
    linhas: [['Valor contratado', 'R$ 100.000,00'], ['IOF', '− R$ 3.373,00'], ['Tarifa', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.127,00', true], ['Sai em 365 dias, sem o CDI', 'R$ 104.000,00', true]],
    conta: '104.000,00 ÷ 96.127,00 = 1,0819, ou seja, 8,19% a mais em um ano.',
    cet: '8,19% ao ano',
    indice: 'O CDI',
    parcelas: true,
  },
  desconto: {
    cena: 'Título de R$ 100.000,00 antecipado em 30 dias, a 2,00% ao mês, com tarifa de abertura (TAC) de R$ 500,00.',
    linhas: [['Valor do título', 'R$ 100.000,00'], ['Juros', '− R$ 2.000,00'], ['IOF', '− R$ 613,48'], ['TAC', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.886,52', true], ['O banco recebe em 30 dias', 'R$ 100.000,00', true]],
    conta: '100.000,00 ÷ 96.886,52 = 1,032135, ou 3,21% em 30 dias. Para levar a um ano: 1,032135 elevado a 365/30 = 1,4694, ou seja, 46,94% a mais.',
    cet: '46,94% ao ano',
    nota: 'O cliente não tira esse dinheiro do caixa: ele deixa de receber o título. Por isso os R$ 100.000,00 contam como saída. O CET do desconto usa sempre 30 dias, pela regra do Banco Central, mesmo que o título vença em outro prazo.',
  },
  garantida: {
    cena: 'Limite de R$ 100.000,00 usado por 30 dias, a 2,00% ao mês.',
    linhas: [['Limite', 'R$ 100.000,00'], ['IOF adicional', '− R$ 380,00'], ['Entra no caixa', 'R$ 99.620,00', true], ['Juros de 30 dias', '+ R$ 2.000,00'], ['IOF diário', '+ R$ 246,00'], ['Sai em 30 dias: limite, juros e IOF', 'R$ 102.246,00', true]],
    conta: '102.246,00 ÷ 99.620,00 = 1,02636, ou 2,64% em 30 dias. Para levar a um ano: 1,02636 elevado a 365/30 = 1,3724, ou seja, 37,24% a mais.',
    cet: '37,24% ao ano',
    nota: 'O CET da conta garantida usa sempre 30 dias sobre o limite contratado, pela regra do Banco Central, mesmo que o uso seja menor ou por outro prazo.',
  },
  cdc: {
    cena: 'Bem financiado em R$ 100.000,00, a 1,50% ao mês, uma parcela em 90 dias. Tarifa e IOF entram na dívida.',
    linhas: [['Vai para o bem', 'R$ 100.000,00', true], ['Tarifa financiada', '+ R$ 500,00'], ['IOF financiado', '+ R$ 1.136,30'], ['Dívida total', 'R$ 101.636,30'], ['Sai em 90 dias, com juros', 'R$ 106.278,88', true]],
    conta: '106.278,88 ÷ 100.000,00 = 1,062789, ou 6,28% em 90 dias. Para levar a um ano: 1,062789 elevado a 365/90 = 1,2801, ou seja, 28,01% a mais.',
    cet: '28,01% ao ano',
    parcelas: true,
  },
  cambioFuturo: {
    cena: 'US$ 100.000,00 que viram R$ 540.000,00 líquidos no caixa, mais US$ 6.000,00 de juros, com o câmbio travado em R$ 5,80 para 365 dias.',
    linhas: [['Entra no caixa, com os custos já descontados', 'R$ 540.000,00', true], ['Sai em 365 dias: US$ 106.000,00 × 5,80', 'R$ 614.800,00', true]],
    conta: '614.800,00 ÷ 540.000,00 = 1,1385, ou seja, 13,85% a mais em um ano.',
    cet: '13,85% ao ano',
    parcelas: true,
  },
  emprestimo4131: {
    cena: 'US$ 100.000,00 a R$ 5,50, juros de 6,00% ao ano e um pagamento em 360 dias, com o dólar travado a R$ 5,80 (NDF).',
    linhas: [['Principal em reais', 'R$ 550.000,00'], ['Tarifa de 0,50%', '− R$ 2.750,00'], ['IOF-câmbio de 3,50%', '− R$ 19.250,00'], ['Entra no caixa', 'R$ 528.000,00', true], ['Sai em 360 dias: US$ 106.000,00 × 5,80', 'R$ 614.800,00', true]],
    conta: '614.800,00 ÷ 528.000,00 = 1,1644, ou seja, 16,44% a mais em 360 dias.',
    cet: '16,44% ao ano de 360 dias',
    nota: 'Em ano de 365 dias, a mesma conta dá 16,69% ao ano.',
    parcelas: true,
  },
  finame: {
    cena: 'R$ 100.000,00 com taxa fixa do BNDES (TFB) de 11,00%, remuneração do BNDES de 1,25% e do agente de 3,00% ao ano, tarifa de abertura (TAC) de R$ 500,00, IOF zero e um pagamento em 59 dias. Uma taxa incide sobre a outra: 1,11 × 1,0125 × 1,03 = 1,1576 ao ano.',
    linhas: [['Valor liberado', 'R$ 100.000,00'], ['TAC', '− R$ 500,00'], ['Entra no caixa', 'R$ 99.500,00', true], ['Sai em 59 dias, com juros', 'R$ 102.393,72', true]],
    conta: '102.393,72 ÷ 99.500,00 = 1,029083, ou 2,91% em 59 dias. Para levar a um ano: 1,029083 elevado a 365/59 = 1,1941, ou seja, 19,41% a mais.',
    cet: '19,41% ao ano',
    parcelas: true,
  },
  tlp: {
    cena: 'R$ 100.000,00 por um ano, com parte fixa da TLP (J) de 7,00%, remuneração do BNDES de 1,25% e do agente de 3,00%, e tarifa de R$ 500,00. Uma taxa incide sobre a outra: 1,07 × 1,0125 × 1,03 = 1,1159.',
    linhas: [['Valor liberado', 'R$ 100.000,00'], ['IOF', '− R$ 3.373,00'], ['Tarifa', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.127,00', true], ['Sai em 365 dias, sem o IPCA', 'R$ 111.587,63', true]],
    conta: '111.587,63 ÷ 96.127,00 = 1,1608, ou seja, 16,08% a mais em um ano.',
    cet: '16,08% ao ano',
    indice: 'O IPCA',
    parcelas: true,
  },
  lcd: {
    cena: 'R$ 100.000,00 por um ano, com 5,00% ao ano na soma da sobretaxa da LCD (LD1) e das remunerações, e tarifa de R$ 500,00.',
    linhas: [['Valor liberado', 'R$ 100.000,00'], ['IOF', '− R$ 3.373,00'], ['Tarifa', '− R$ 500,00'], ['Entra no caixa', 'R$ 96.127,00', true], ['Sai em 365 dias, sem a Selic', 'R$ 105.000,00', true]],
    conta: '105.000,00 ÷ 96.127,00 = 1,0923, ou seja, 9,23% a mais em um ano.',
    cet: '9,23% ao ano',
    indice: 'A Selic',
    parcelas: true,
  },
  tfb: {
    cena: 'o próprio caso desta tela, com 34 pagamentos em datas diferentes.',
    linhas: [['Entra no caixa', 'R$ 2.905.817,27', true], ['Sai em 34 pagamentos', 'R$ 3.845.170,58', true]],
    conta: 'Com um pagamento só, bastaria dividir um valor pelo outro. Com 34 datas, cada pagamento é trazido para o dia da liberação, descontando uma taxa. A taxa que faz a soma dar exatamente o que entrou é o CET.',
    cet: '20,16% ao ano',
  },
  finimp: {
    cena: 'R$ 100.000,00 por 180 dias, com juros simples de 6,00% ao ano (base 360), tarifa única (flat) de 0,50% e tarifa de abertura (TAC) de R$ 200,00, sem IOF.',
    linhas: [['Valor da operação', 'R$ 100.000,00'], ['Flat', '− R$ 500,00'], ['TAC', '− R$ 200,00'], ['Entra no caixa', 'R$ 99.300,00', true], ['Sai em 180 dias, com juros de R$ 3.000,00', 'R$ 103.000,00', true]],
    conta: '103.000,00 ÷ 99.300,00 = 1,037261, ou 3,73% em 180 dias. Para levar a um ano: 1,037261 elevado a 365/180 = 1,0770, ou seja, 7,70% a mais.',
    cet: '7,70% ao ano',
    nota: 'O câmbio é o informado e fica igual até o vencimento. A variação do dólar não entra nesta conta.',
  },
  hp: {
    cena: 'R$ 100.000,00 líquidos, R$ 1.000,00 de outros custos na liberação e R$ 115.000,00 para pagar em 365 dias.',
    linhas: [['Valor líquido liberado', 'R$ 100.000,00'], ['Outros custos', '− R$ 1.000,00'], ['Entra no caixa', 'R$ 99.000,00', true], ['Sai em 365 dias', 'R$ 115.000,00', true]],
    conta: '115.000,00 ÷ 99.000,00 = 1,1616, ou seja, 16,16% a mais em um ano.',
    cet: '16,16% ao ano',
    parcelas: true,
  },
  cpr: {
    cena: 'CPR de R$ 100.000,00 a 18,00% ao ano, com despesas de R$ 500,00 e um pagamento em 365 dias.',
    linhas: [['Valor da CPR', 'R$ 100.000,00'], ['Despesas', '− R$ 500,00'], ['Entra no caixa', 'R$ 99.500,00', true], ['Sai em 365 dias, com juros', 'R$ 118.000,00', true]],
    conta: '118.000,00 ÷ 99.500,00 = 1,1859, ou seja, 18,59% a mais em um ano.',
    cet: '18,59% ao ano',
    resultado: 'Custo efetivo',
    oQueE: 'uma taxa só, que soma aos juros as despesas informadas. Serve para comparar propostas pelo custo, e não só pelos juros. O IOF não entra.',
    nota: 'Sem o IOF, o número é uma estimativa. O CET oficial vem na cotação.',
    parcelas: true,
  },
}

// Exemplo pela conta de cada linha da Necessidade do Cliente: art. 6º na conta garantida e no desconto, câmbio travado no 4131,
// taxas do BNDES compostas (no BNDES Giro, o exemplo com IOF), juros simples no FINIMP, só o spread no pós-fixado em CDI (art. 5º)
// e prazo cheio nas demais.
export function exemploDaLinha({ modality, floating, giro }) {
  if (modality === 'bndes') return floating ? 'tlp' : giro ? 'parcelado' : 'finame'
  if (floating && ['giro-cdi', 'outra'].includes(modality)) return 'cdi'
  return { 'conta-garantida': 'garantida', desconto: 'desconto', 4131: 'cambioFuturo', finimp: 'finimp' }[modality] ?? 'parcelado'
}
