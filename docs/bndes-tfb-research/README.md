> Estado atual, revisado em 06/11/2026: perfil de conferência `0.2.2-research`, integrado em `cotacoes/src/bndesCreditoPequenasEmpresas.js` e na tela de conferência histórica `#calculadora/bndes-credito-tfb`. A tela não é calculadora contratual genérica. Por instrução de Fernando, o CET do cabeçalho foi desconsiderado no cenário ativo. O resultado usa as 34 parcelas, suas datas, IOF e tarifa. As evidências preservadas ficam em `cotacoes/test/fixtures/bndes-tfb`; não são configurações padrão nem cotações atuais.

# BNDES Crédito Pequenas Empresas: conferência das três páginas

**Todos os 34 pagamentos foram reconciliados em centavos. CET do fluxo informado: 20,16% a.a., validado matematicamente sem usar uma taxa de referência. Isso não certifica o contrato.**

## Origem corrigida

As imagens e os cenários foram montados pelo próprio Fernando para testar com base em cálculos oficiais. Não são propostas ou simulações emitidas pela instituição. Logotipos e rótulos presentes no material não comprovam autoria bancária. Esta revisão corrige a atribuição anterior e substitui a versão 0.2 para uso posterior.

## Resultado

- 34 datas e 204 campos conferidos: número, data, saldo inicial, juros, amortização e prestação.
- Soma dos juros das linhas: **R$ 842.970,58**.
- Soma das prestações das linhas: **R$ 3.842.970,58**.
- Total impresso de prestações: **R$ 3.845.170,58**, exatamente R$ 2.200,00 acima da soma.
- IOF: **R$ 94.182,73**, retido na liberação.
- Líquido recebido: **R$ 2.905.817,27**.
- Primeira saída, com tarifa: **R$ 154.720,44**.
- Última prestação: **R$ 92.206,31**, em 16/11/2029.

A diferença entre o rodapé e a soma das linhas é exatamente a tarifa informada. Isso é compatível com sua inclusão no total, mas o documento não esclarece expressamente a composição dessa rubrica. Somar mais R$ 2.200,00 ao total impresso duplicaria o encargo nesta reconciliação.

## O que mudou em relação ao trecho inicial

As primeiras 13 linhas não permitiam distinguir duas políticas de arredondamento. As linhas finais mostram que a amortização é compatível com **saldo dividido pelas amortizações restantes, arredondado a cada pagamento**, em vez de parcela constante com todo o residual concentrado no final.

Assim, as linhas 29, 31 e 33 amortizam R$ 90.909,10; a última amortiza R$ 90.909,09. A política foi adicionada explicitamente ao perfil de pesquisa. Não foi generalizada para outros contratos.

O cronograma também exige o deslocamento observado de 15/06/2028 para 16/06/2028. A lista de dias não úteis continua sendo uma lista explícita suficiente para os vencimentos fotografados, não um calendário bancário completo certificado.

## CET calculado pelas parcelas e pelos encargos

Com o líquido inicial, as 34 datas impressas, IOF retido e tarifa no primeiro pagamento, o retorno anual do fluxo em ACT/365 é:

**20,1568899289% a.a., que arredonda para 20,16%.**

O cenário ativo define `reportedCet = null`. Os 20,01% do cabeçalho e os 1,51% mensais originais ficam apenas na transcrição histórica; não são entradas, metas, critérios de aceitação nem pendências do novo cálculo. Não é necessário obter a fórmula que gerou esses valores para calcular o CET do fluxo conhecido.

Esse resultado foi confirmado por bisseção, Newton diretamente das 34 linhas e cálculo independente Decimal com 70 dígitos. O motor preenche `cet.calculatedAnnualRateDecimal` quando todos os eventos esperados estão cobertos, com `dayCount = actual-365-fixed`, `status = calculated-no-reference` e `reportedAnnualRateDecimal = null`. Os testes também verificam que uma referência opcional não altera parcelas, fluxo ou CET apurado.

A fórmula geral está definida no [art. 4º da Resolução CMN 4.881](https://www.bcb.gov.br/content/estabilidadefinanceira/especialnor/Resolu%C3%A7%C3%A3o4881.pdf): dias corridos e denominador 365, inclusive quando o intervalo passa por ano bissexto. Para apurar o CET dos pagamentos já documentados não é necessário conhecer como o gerador montou cada parcela.

O cálculo matemático do fluxo declarado está concluído. Precisão da taxa, âncora e calendário são assuntos separados da validação do **gerador**. Composição integral dos encargos e enquadramento da operação dizem respeito à certificação **contratual/regulatória**, cujo alcance também depende dos arts. 1º e 9º; o método matemático não confirma esse enquadramento. Essas ressalvas não tornam ausente o CET das parcelas já documentadas. Não faltam linhas do cronograma.

`cet.validated = false`, `cashFlowComplete = false` e `validationStatus = estimate-not-contract-validated` continuam preservados. Em horizonte parcial, o CET permanece nulo; não há extrapolação de parcelas.

O resultado regulatório é apresentado ao ano. Para uma explicação financeira adicional, o equivalente por 1/12 do CET calculado é **1,54200236% a.m.**; por 30/365, é **1,52071924% em 30 dias**. São convenções distintas e devem ser identificadas. Nenhuma reutiliza a taxa mensal original do cabeçalho.

## Testes e uso

Na versão integrada, executar a partir de `cotacoes`:

```powershell
$tfbTests = (Get-ChildItem -LiteralPath 'test' -Filter 'bndes-tfb*.test.mjs').FullName
node --test @tfbTests 'test/bndes-credito-pequenas-empresas.test.mjs'
```

Nesta revisão, **92/92 testes TFB foram aprovados**. As regressões incluem conferência por Newton independente, fórmula fechada de uma cobrança, fluxo sem encargos, ano bissexto, tarifa/IOF uma única vez, referência compatível na precisão exibida, ausência e invariância de referência, preservação das 34 linhas e limite numérico sem teto arbitrário de taxa. O resultado da suíte geral do projeto é registrado na alteração que acompanha esta revisão.

Exemplo, também dentro de `cotacoes`:

```js
import { fullInput } from './test/fixtures/bndes-tfb/full-input.mjs'
import { reconcileCreditoPequenasEmpresas } from './src/bndesCreditoPequenasEmpresas.js'
const result = reconcileCreditoPequenasEmpresas(fullInput())
// result.cet.calculatedAnnualRateDecimal ≈ 0.2015688992893113
// result.cet.reportedAnnualRateDecimal === null
// result.cet.status === 'calculated-no-reference'
```

O fixture é evidência de pesquisa, não configuração padrão nem cotação atual. A taxa de **17,5402% a.a. continua inferida**, embora reproduza todos os 34 juros com uma única precisão. A regra de geração da âncora, a precisão original das células e o enquadramento tributário não foram certificados.

`paymentEventCoverage.allExpectedEventsCovered` identifica os eventos de pagamento cobertos e habilita o cálculo do CET do fluxo declarado. Esse campo não prova a completude contratual dos encargos. Os campos conservadores de contrato permanecem explícitos, sem confundir ausência de certificação com ausência de cálculo.

Consulte também `ADENDO-FATORES-E-ORIGEM.md` para a composição TLP/IPCA e a distinção entre projeção com IPCA e CET.

## Arquivos principais

- `cotacoes/src/bndesCreditoPequenasEmpresas.js`: motor de conferência e CET do fluxo declarado.
- `cotacoes/test/fixtures/bndes-tfb/full-evidence.mjs`: transcrição preservada das 34 linhas.
- `cotacoes/test/fixtures/bndes-tfb/full-input.mjs`: entradas explícitas do exemplo.
- `cotacoes/test/fixtures/bndes-tfb/dated-return.mjs`: solucionador independente de teste.
- `cotacoes/test/bndes-tfb-cet.test.mjs`: regressões do CET calculado.
- `RECONCILIACAO-COMPLETA.json`: resultado do motor e comparação dos totais.
- `AUDITORIA-COMPLETA.md`: histórico e estado da conferência.

O perfil dispõe da tela `#calculadora/bndes-credito-tfb` para conferir exclusivamente o exemplo histórico; não é uma calculadora contratual genérica nem cotação atual. A tela executa o motor validado pelos testes e pelo relatório, preservando alíquotas, datas e os 34 pagamentos desse exemplo. Não transfere essas condições para Finame/TFC. O histórico anterior, inclusive a comparação com 20,01%, foi superado por esta instrução e permanece somente para rastreabilidade em `AUDITORIA-COMPLETA.md` e `ADENDO-FATORES-E-ORIGEM.md`.
