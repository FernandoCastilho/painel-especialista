# CPR Financeira

## Como ler a tela atual

A tela estima o custo da CPR Financeira em reais com as despesas e as datas informadas. As taxas anual e mensal equivalente vêm do fluxo do valor líquido recebido e das parcelas. Use a cotação oficial para conferir CET ou CETCR, quando aplicável. A simulação deixa o IOF fora do fluxo. O enquadramento depende do emitente e da estrutura, com incidência prevista para o art. 2º, II, da Lei 8.929/1994, conforme o § 2º. [Tela](../cotacoes/src/CprCotacao.jsx) · [Lei da CPR](https://legis.senado.gov.br/norma/550805/publicacao/34619594)

## Escopo da prévia original

A prévia inicial documentada abaixo usou exemplos sintéticos para validação do motor. A tela atual também oferece CDI de cenário por período, spread em base 360 e amortizações iguais.

## Entradas

- CPR financeira em reais; pré ou pós DI. CPR física, barter, câmbio e preço de commodity ficam fora.
- Emitente, valor de emissão, datas e amortizações. Base de cálculo após amortizações (emissão ou saldo) e convenções de dias e arredondamento dependem do contrato.
- Funding opcional: custo manual ou tabela própria, vigência e duas direções (taxa → spread comercial ou spread comercial → taxa). Spread contratual sobre o DI é distinto. Não importar tabela real, nem aplicar automaticamente a interpolação do CDC a CPR.
- IOF fora do fluxo da simulação. O tratamento fiscal da operação deve ser conferido conforme a identificação do emitente e as condições do contrato.

## Referências e casos preparatórios (sem validação formal)

- [Lei 8.929/1994, texto compilado](https://legis.senado.gov.br/norma/550805/publicacao/34619594) e [Resolução CMN 4.870](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=4870&tipo=RESOLU%C3%87%C3%83O+CMN).
- [Caderno B3, pp. 34–38](https://www.b3.com.br/data/files/F4/45/6E/66/E80FA9105B12E5A9AC094EA8/Caderno%20de%20Formulas%20-%20Titulos%20do%20Agronegocio.pdf#page=34). Casos esperados a revisar: R$ 500 mil pré a 12% a.a., 126/252 exponencial, sem custos → R$ 529.150,26. DI anualizado hipotético de 15% por dois dias úteis, 110% da taxa DI diária antes de somar 1 e spread 2% a.a. na base 252, principal R$ 500 mil → R$ 689,10 de juros, conferir precisão e arredondamentos. Amortização de 20% sobre R$ 500 mil de emissão ou R$ 350 mil de saldo sem atualização → R$ 100 mil ou R$ 70 mil conforme base pactuada.
- Funding hipotético 12% a.a. mais spread composto de 4% a.a. → 16,48% a.a. quando ambos estão na mesma base. Entrada de R$ 495 mil, saída de R$ 560 mil após 365 dias, sem outros fluxos → 13,13% a.a. e 1,03% a.m. equivalentes. Ambos são exemplos, não regra de produto.
- [Decreto do IOF](https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2007/decreto/d6306compilado.htm), [RFB SC 322 SRRF/9ª RF/Disit (2008)](https://normas.receita.fazenda.gov.br/sijut2consulta/anexoOutros.action?idArquivoBinario=39276#page=6), [CMN 4.881](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=4881&tipo=Resolu%C3%A7%C3%A3o+CMN) e [MCR](https://www3.bcb.gov.br/mcr/completo#page=28). Validar enquadramento e referência sintética com convenções confirmadas antes de implementar/aprovar qualquer fórmula.


## Regras do motor didático autorizado

- Pré: juros sobre o saldo imediatamente antes da amortização em cada evento, taxa efetiva anual composta e base selecionada (252 com úteis informados, 360/365 dias corridos entre datas ISO UTC). Pós: cenário manual com DI constante e base 252 informada por intervalo, sem fixação de calendário pelo sistema.
- Em ambos, juros são pagos no evento, não capitalizados. Amortização em centavos, metade para cima, sobre emissão ou saldo remanescente conforme escolha. Pré arredonda juros ao centavo por evento; DI aplica a sequência de precisão B3 do caso Q=1: taxa diária 8 casas arredondadas, fator/produtório 16 truncadas, DI agregado 8 arredondadas, spread e composto 9 arredondadas, juros unitários 8 truncadas e centavos finais truncados. Q=1 permite truncar diretamente em centavos com o mesmo resultado. Saldo excedido ou residual impede gerar o resultado, sem ajustar parcela.
- Vencimentos estritamente crescentes, úteis inteiros entre 1 e o total de corridos e até 756 por intervalo; percentual DI até 200% com duas casas e taxas anuais contratuais da simulação entre 0% e 100%. Despesas inferiores ao valor emitido são descontadas na liberação. Custo estimado sem IOF: fluxo de caixa descontado em ACT/365, exibido ao ano e equivalente ao mês, sem rotular como CET ou CETCR.
- Funding efetivo anual manual ou tabela própria no formato dias corridos;taxa. Exige prazo total exato, data de vigência igual ou posterior à emissão e linhas sem duplicidade. Sem interpolar ou extrapolar. A falha bloqueia só funding. Fatores de funding e spread comercial são compostos na mesma base efetiva anual. O funding não muda os fluxos nem injeta taxas automaticamente.
- Validação de precedência: as convenções são da simulação, aprovadas para implementação em rascunho; a cotação do banco continua pendente de comparação. Testes sintéticos e revisão independente do código não autorizam integração nem deploy.

- Limites técnicos da prévia: valor monetário até R$ 1 trilhão; se necessário comparar meio centavo exatamente e o expoente reduzido for grande demais, informar limitação sem estimar o arredondamento. Funding: custo de 0% a 100% a.a., spread de −99,99999999% a 200% e taxa de −99,99999999% a 500%, com rejeição quando o par não pertence ao domínio reversível; precisão exibida de até oito casas decimais.
