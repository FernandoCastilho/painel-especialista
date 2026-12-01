# Cor com sentido (30/11/2026)

Pedido de Fernando, a partir da análise de design do Painel: verde para bom e vermelho para ruim.

## Regra
- Verde e vermelho só onde a alta tem sentido claro para quem lê.
  - Alta é piora: inadimplência, inflação (IPCA, grupos e contribuição), dívida pública, desemprego.
  - Alta é melhora: emprego formal (CAGED), payroll, PMI e confiança do consumidor.
- Sem sentido claro, sem cor: juros (CDI, Selic, tabela de juros), projeções comparadas com o Focus, commodities e frete. A seta e o sinal continuam mostrando a direção.
- Nível não é variação: o IPCA do mês (0,14%) e o acumulado ficam sem cor.
- Zero continua em cinza.

## Onde
`meaningTone` e `meaningColor` em `cotacoes/src/variationTone.js`. Aplicado em Inadimplência, Inflação (IPCA, o que pesa, gráfico por grupo), Fiscal, Atividade, Commodities, frete, gráficos de juros, tabela de juros e Projeções.

## O que muda em relação ao combinado antes
Em 13/11 a regra era "a cor mostra direção, não qualidade" (docs/bancos.md). Bancos e as cotações do Mercado continuam assim: ficaram fora desta entrega.
