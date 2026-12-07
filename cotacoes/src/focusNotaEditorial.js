// Leitura editorial, com data própria. Não é atualizada quando a série do Focus muda.
export const FOCUS_NOTA = {
  referencia: '2026-11-27',
  data: '03/12/2026',
  titulo: 'Atividade perde força, mas a inflação limita o espaço para cortar juros',
  pontos: [
    {
      titulo: 'Inflação · o alívio recente ainda não ancorou 2027',
      fato: 'O IPCA de outubro foi de 0,14% no mês e 4,63% em 12 meses. O IPCA-15 de novembro recuou de 0,32% para 0,22% no mês, mas a taxa em 12 meses foi de 4,62% para 4,64%. O Focus elevou o IPCA de 2027 para 5,19%, 0,69 p.p. acima do teto de 4,50%.',
      leitura: 'Um mês mais benigno não confirma desinflação sustentada. O IPCA-15 é uma prévia com coleta distinta, e a projeção do Focus não mede descumprimento da meta contínua.',
      fontes: [
        ['IBGE · IPCA de outubro', 'https://ftp.ibge.gov.br/Precos_Indices_de_Precos_ao_Consumidor/INPC/Fasciculo_Indicadores_IBGE/ipca-inpc_202610caderno.pdf'],
        ['IBGE · IPCA-15 de novembro', 'https://ftp.ibge.gov.br/Precos_Indices_de_Precos_ao_Consumidor/IPCA_15/Fasciculo_Indicadores_IBGE/ipca-15_202611Fasciculo.pdf'],
        ['BCB · Meta de inflação', 'https://www.bcb.gov.br/controleinflacao/metainflacao'],
      ],
    },
    {
      titulo: 'Juros e atividade · desaceleração não implica corte imediato',
      fato: 'O PIB recuou 0,4% no 3º trimestre ante o anterior, com ajuste sazonal. O IBGE divulgou o dado em 02/12, depois deste Focus. O Copom manteve a Selic em 13,75% a.a. em 04/11; o mercado vê 13,00% a.a. no fim de 2027, contra 10,50% a.a. no início da janela.',
      leitura: 'O PIB reforça o sinal de atividade mais fraca, mas não explica a revisão anterior do Focus. A diferença de 0,75 p.p. entre a Selic vigente e a mediana de fim de 2027 não informa quando nem em quantas etapas haveria cortes.',
      fontes: [
        ['IBGE · PIB do 3º trimestre', 'https://www.ibge.gov.br/estatisticas/economicas/contas-nacionais/9300-contas-nacionais-trimestrais.html?edicao=20920'],
        ['BCB · Ata do Copom', 'https://www.bcb.gov.br/publicacoes/atascopom/04112026'],
      ],
    },
    {
      titulo: 'Crédito PJ · custo alto e qualidade da carteira',
      fato: 'Em outubro, no crédito livre às empresas, o saldo caiu 0,7% no mês e cresceu 0,5% em 12 meses. A taxa média subiu 0,7 p.p. no mês, para 25,1% a.a. A inadimplência chegou a 4,2%, 0,5 p.p. acima de outubro de 2025.',
      leitura: 'A taxa média do sistema não é cotação da empresa. Cruzada com a alta da inadimplência e o crescimento modesto do saldo, ela reforça a necessidade de testar caixa e margem antes de assumir que uma Selic menor aliviará a operação.',
      fontes: [['BCB · Estatísticas monetárias e de crédito de outubro', 'https://www.bcb.gov.br/content/estatisticas/hist_estatisticasmonetariascredito/202611_Texto_de_estatisticas_monetarias_e_de_credito.pdf']],
    },
    {
      titulo: 'Fiscal e câmbio · mediana estável não é risco estável',
      fato: 'Em outubro, a dívida líquida do setor público foi de 69,7% do PIB e subiu 4,5 p.p. no ano. Para o fim de 2027, o Focus projeta 74,60% do PIB. A projeção do dólar para dezembro de 2027 voltou a R$ 5,50, mas oscilou entre R$ 5,15 e R$ 5,51 na janela.',
      leitura: 'A faixa cambial é a variação histórica da mediana, não um limite para a cotação nem um intervalo de confiança. O fiscal é um risco a acompanhar para juros longos e câmbio, não prova de causalidade para a variação da semana.',
      fontes: [['BCB · Estatísticas fiscais de outubro', 'https://www.bcb.gov.br/content/estatisticas/hist_estatisticasfiscais/202611_Texto_de_estatisticas_fiscais.pdf']],
    },
  ],
  aplicacao: 'Para crédito PJ, compare o caixa e a capacidade de pagamento com juros estáveis por mais tempo e receita abaixo do plano. Para câmbio, dimensione a exposição líquida por moeda e vencimento; não use R$ 5,50 como preço de execução nem como limite de perda.',
  observar: 'Próximos sinais: IPCA cheio e pressão de serviços, comunicação do Copom, revisões do PIB e trajetória da dívida. Queda persistente das expectativas de inflação mudaria a leitura mais do que uma única prévia benigna.',
}
