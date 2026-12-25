// Ata do Copom mais recente, conferida na fonte oficial do Banco Central.
// Para atualizar a cada ata nova: trocar este objeto inteiro (reunião, datas, decisão,
// projeções e leitura), conferindo número a número na ata e no comunicado oficiais.
// Nunca estimar dado futuro: o que a ata não trouxer fica fora.
export const ATA_COPOM = {
  reuniao: 283,
  reuniaoDatas: '8 e 9 de dezembro de 2026',
  divulgadaEm: '15/12/2026',
  selic: 13.75,
  decisao: 'Selic mantida em 13,75% a.a.',
  detalheDecisao: 'Manutenção por unanimidade · segunda manutenção seguida',
  proximaReuniao: '26 e 27 de janeiro de 2027',
  projecoes: [
    { rotulo: 'IPCA projetado · 2026', valor: '5,5%' },
    { rotulo: 'IPCA projetado · 2027', valor: '5,1%' },
    { rotulo: 'IPCA · horizonte 2028', valor: '3,6%' },
    { rotulo: 'Premissa de câmbio', valor: 'R$ 5,70' },
  ],
  leitura: [
    { titulo: 'Inflação', texto: 'Projeções acima da meta no horizonte relevante, com expectativas ainda desancoradas.' },
    { titulo: 'Atividade', texto: 'Economia desacelerando, sem folga que autorize afrouxar a política monetária.' },
    { titulo: 'Sinalização', texto: 'Sem sinal de corte: o Comitê manteve o tom cauteloso e condicionou os próximos passos aos dados.' },
  ],
  analise: [
    { titulo: 'O que mudou', texto: 'A decisão repetiu a manutenção anterior, mas a ata reforçou o desconforto com a inflação projetada e com as expectativas desancoradas. A premissa de câmbio subiu para R$ 5,70.' },
    { titulo: 'Leitura para crédito', texto: 'Juro alto por mais tempo mantém o custo do capital de giro elevado e pede cautela em prazo e indexador: operações pós-fixadas seguem caras enquanto a Selic não cair.' },
    { titulo: 'Riscos', texto: 'Se a inflação ou as expectativas piorarem, a manutenção pode se estender; se a atividade cair mais rápido, abre espaço para corte. A próxima reunião é em 26 e 27 de janeiro de 2027.' },
  ],
  fonte: 'Banco Central do Brasil · Ata da 283ª reunião do Copom, divulgada em 15/12/2026',
}
