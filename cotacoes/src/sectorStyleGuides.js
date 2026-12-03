export const GUIAS_SETORES = [
  { title: 'Malharia', route: 'topico/textil/2', description: 'Fios, teares e acabamento. Veja o estudo de fabricação de tecidos de malha e peças tricotadas.', keywords: 'indústria têxtil tecido de malha circular retilínea tricô' },
  { title: 'Moda', route: 'guia/moda', description: 'Da coleção à venda da peça pronta: marcas, confecção, atacado e varejo.', keywords: 'vestuário roupas confecção facção loja e-commerce varejo atacado coleção' },
]

export const MODA = {
  headline: 'O lucro de uma coleção depende de quanto se vende a preço cheio e de quanto sobra para remarcação. Crescer em vendas pode consumir caixa se compras e produção forem pagas antes do recebimento.',
  sections: [
    { title: 'Como o negócio funciona', paragraphs: [
      'Planejamento de coleção e grade por cor e tamanho → compra de materiais e peça-piloto → corte, costura e acabamento próprios ou terceirizados → venda no atacado, na loja física ou no digital → reposição, troca ou remarcação.',
      'Delimite a atividade: a malharia fabrica tecido de malha ou tricota a peça; esta ficha olha a marca, a confecção de roupa pronta e a comercialização. Um grupo verticalizado pode atuar em vários elos, mas cada elo tem custos e prazos próprios.',
    ] },
    { title: 'Margem e sazonalidade', paragraphs: [
      'Compare coleções equivalentes e separe itens básicos de sazonais. Cruze calendário de compras, entregas, venda a preço cheio e remarcações. Não suponha que um feriado ou uma estação tenham o mesmo efeito em todas as regiões e canais.',
      'No atacado, veja carteira firme, cancelamentos e prazo por lojista. No varejo, avalie a margem depois de descontos, frete, devoluções e comissões. Integrar estoque de lojas e digital ajuda a localizar uma peça, mas não resolve sobra de coleção nem ruptura de tamanhos.',
    ] },
    { title: 'Indicadores para acompanhar', paragraphs: [
      'Verifique a parcela da coleção vendida sobre as unidades disponibilizadas, o percentual a preço cheio, margem líquida de descontos e devoluções, estoque envelhecido e falta de tamanhos dentro da grade. Segmente por coleção e canal.',
      'Cruze dias de estoque com os prazos de pagamento e recebimento. Acompanhe a dependência de lojistas, fornecedores e facções; valide prazos, qualidade, origem e documentação dos subcontratados.',
    ] },
    { title: 'Crédito PJ: o caixa paga a operação?', paragraphs: [
      'Monte o fluxo por semana e por canal. Separe pedido firme, faturado e previsão. Teste venda mais lenta, descontos maiores e atrasos de pagamento antes de definir o limite sazonal.',
      'Use giro para um descasamento temporário quando houver uma fonte de liquidação demonstrável. Avalie duplicatas de mercadoria entregue ou recebíveis de cartão só quando elegíveis, livres e com custos conferidos. Se o déficit for recorrente, reveja margem, estoque e prazo da dívida antes de ampliar o rotativo.',
    ] },
  ],
  sources: [
    { label: 'IBGE/CONCLA — classificação da confecção e da facção', url: 'https://anda.ibge.gov.br/images/concla/downloads/cnae-subclasses-2-2-notas-explicativas.pdf#page=76', note: 'Referência de atividades; não classifica automaticamente uma empresa.' },
    { label: 'IBGE — Pesquisa Mensal de Comércio', url: 'https://www.ibge.gov.br/estatisticas/economicas/comercio/9227-pesquisa-mensal-de-comercio.html', note: 'Tecidos, vestuário e calçados é um agregado do varejo, não uma série exclusiva de Moda.' },
    { label: 'ABVTEX — fornecedores e subcontratados', url: 'https://www.abvtex.org.br/programa-abvtex-entenda/', note: 'Contexto de rastreabilidade e boas práticas. Não indica aprovação de empresa ou de crédito.' },
  ],
}
