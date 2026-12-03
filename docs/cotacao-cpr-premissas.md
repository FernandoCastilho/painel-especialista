# Prévia de CPR Financeira para revisão

Rascunho para testar a interface no navegador. Sem fórmula ativa, captação real, exportação, integração ao produto do banco ou publicação. Não usar como cotação.

## Entradas

- CPR financeira em reais; pré ou pós DI. CPR física, barter, câmbio e preço de commodity ficam fora.
- Emitente, valor de emissão, datas e amortizações. Base de cálculo após amortizações (emissão ou saldo) e convenções de dias e arredondamento dependem do contrato.
- Funding opcional: custo manual ou tabela própria, vigência e duas direções (taxa → spread comercial ou spread comercial → taxa). Spread contratual sobre o DI é distinto. Não importar tabela real, nem aplicar automaticamente a interpolação do CDC a CPR.
- Na cotação de CPR Financeira do Itaú simulada nesta prévia, apresentar IOF como isento, conforme definido por Fernando e divulgado pelo [Itaú BBA](https://www.itau.com.br/itaubba-pt/o-que-fazemos/recursos-direcionados). Isso não é regra geral para outras CPRs ou estruturas de adiantamento. Custo efetivo estimado por fluxo não é necessariamente CET ou CETCR.

## Referências e casos preparatórios (sem validação formal)

- [Lei 8.929/1994, texto compilado](https://legis.senado.gov.br/norma/550805/publicacao/34619594) e [Resolução CMN 4.870](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=4870&tipo=RESOLU%C3%87%C3%83O+CMN).
- [Caderno B3, pp. 34–38](https://www.b3.com.br/data/files/F4/45/6E/66/E80FA9105B12E5A9AC094EA8/Caderno%20de%20Formulas%20-%20Titulos%20do%20Agronegocio.pdf#page=34). Casos esperados a revisar: R$ 500 mil pré a 12% a.a., 126/252 exponencial, sem custos → R$ 529.150,26. DI anualizado hipotético de 15% por dois dias úteis, 110% da taxa DI diária antes de somar 1 e spread 2% a.a. na base 252, principal R$ 500 mil → R$ 689,10 de juros, conferir precisão e arredondamentos. Amortização de 20% sobre R$ 500 mil de emissão ou R$ 350 mil de saldo sem atualização → R$ 100 mil ou R$ 70 mil conforme base pactuada.
- Funding hipotético 12% a.a. mais spread composto de 4% a.a. → 16,48% a.a. quando ambos estão na mesma base. Entrada de R$ 495 mil, saída de R$ 560 mil após 365 dias, sem outros fluxos → 13,13% a.a. e 1,03% a.m. equivalentes. Ambos são exemplos, não regra de produto.
- [Decreto do IOF](https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2007/decreto/d6306compilado.htm), [RFB SC 322 SRRF/9ª RF/Disit (2008)](https://normas.receita.fazenda.gov.br/sijut2consulta/anexoOutros.action?idArquivoBinario=39276#page=6), [CMN 4.881](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=4881&tipo=Resolu%C3%A7%C3%A3o+CMN) e [MCR](https://www3.bcb.gov.br/mcr/completo#page=28). Validar enquadramento e referência sintética com convenções confirmadas antes de implementar/aprovar qualquer fórmula.
