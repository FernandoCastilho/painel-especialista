// Gerado de educacao.js por scripts/build-search-index.mjs.
export const APRENDER_RESUMOS = [
  {
    "id": "gross-up",
    "nome": "Gross-up",
    "frase": "Gross-up é aumentar o pagamento bruto para preservar um valor líquido combinado após uma retenção.",
    "analogia": "É como colocar mais água antes de um filtro que retém uma fração, para obter a quantidade desejada depois dele.",
    "lacunas": [
      "A alíquota de 20% do exemplo é hipotética. Não é taxa padrão de FINIMP, empréstimo externo ou qualquer produto.",
      "Não basta somar 20% ao líquido: no modelo proporcional, o adicional também sofre retenção.",
      "Gross-up não é spread nem CET. Confira o fluxo completo, câmbio, datas, tarifas, IOF e demais encargos aplicáveis.",
      "No Brasil, o art. 786 do RIR/2018 trata do reajustamento quando a fonte assume o imposto do beneficiário, com exceções. O art. 761, § 1º, afasta esse reajustamento nos juros remetidos pela compra de bens a prazo, hipótese em que o remetente é contribuinte. Não generalize para todo financiamento de importação.",
      "A SC Cosit 82/2019 trata de royalties e crédito fictício no tratado Brasil–Espanha: nesse crédito não se aumenta a base por gross-up. Não é uma regra universal para empréstimos.",
      "Na comparação de investimentos, a expressão também pode indicar uma taxa bruta equivalente à líquida. Isso não significa que o emissor pagará um adicional."
    ]
  },
  {
    "id": "juros-forcados",
    "nome": "Controle forçado de juros: história dos países",
    "frase": "Segurar a taxa pode aliviar o crédito hoje, mas o resultado depende da inflação, do câmbio, das contas públicas e de como a política termina.",
    "analogia": "É como controlar a velocidade de uma esteira. Reduzi-la pode ser adequado se a produção parou, mas insistir no mesmo ajuste depois que a fábrica muda cria filas em outros pontos. É preciso olhar o sistema inteiro, não só o botão.",
    "lacunas": [
      "Juro baixo não é automaticamente artificial. Com inflação e demanda fracas, pode ser coerente com o objetivo de estabilizar a economia.",
      "Taxa básica não é toda a curva: o juro longo e o spread de crédito podem subir mesmo quando o banco central corta o curto.",
      "Juro real esperado usa inflação esperada para o mesmo prazo. Descontar a inflação já ocorrida mede o resultado passado, não a atratividade futura completa.",
      "Teto de empréstimo é outro instrumento: se ficar abaixo do custo e do risco, pode reduzir a oferta ou mudar a seleção dos clientes. Os casos abaixo não são todos exemplos desse tabelamento.",
      "Não atribua toda inflação, recessão ou desvalorização a uma única decisão. Guerra, oferta, contas públicas, produtividade, expectativas e desenho institucional também importam."
    ]
  },
  {
    "id": "marcacao-a-mercado",
    "nome": "Marcação a mercado (MtM)",
    "frase": "É estimar quanto uma posição vale hoje pelas condições de mercado, não apenas pela taxa contratada.",
    "analogia": "É como separar o valor combinado de uma venda futura do preço que alguém pagaria por esse direito hoje.",
    "lacunas": [
      "Preço estimado não é oferta firme: liquidez, risco de crédito, spreads e custos podem mudar o valor efetivo de saída.",
      "Uma queda no extrato não é, sozinha, um desembolso. Nos futuros há ajustes diários pagos ou recebidos; outros contratos podem ter regras diferentes. Marcação, ajuste e margem não são sinônimos.",
      "Manter um título até o vencimento não apaga risco de crédito. O fluxo contratado depende do cumprimento pelo emissor; impostos e custos também afetam o resultado líquido.",
      "Não aplique o preço teórico de um título à quitação de qualquer empréstimo: a liquidação antecipada segue contrato e normas aplicáveis. Break funding é outro conceito.",
      "Perguntas de visita: qual é o horizonte do caixa? Há ativos longos financiando compromissos curtos? Quem valida as marcações? Qual cenário exigiria caixa para ajustes ou garantias?"
    ]
  },
  {
    "id": "diferencial-de-juros",
    "nome": "Diferencial de juros",
    "frase": "É a diferença entre a taxa de juros de duas moedas (ou países), por exemplo o juro em reais menos o juro em dólares.",
    "analogia": "É como dois bancos na mesma rua pagando taxas diferentes: o que paga mais atrai o dinheiro, mas, se para depositar você precisa trocar de moeda e ela cai, a vantagem pode sumir.",
    "lacunas": [
      "Não é lucro garantido: o ganho só se mantém se a moeda da aplicação se desvalorizar menos do que o diferencial.",
      "Diferencial nominal não é diferencial real: se a inflação dos dois países é diferente, o juro real entre eles também é.",
      "Pela paridade descoberta de juros, o câmbio deveria se mover para compensar o diferencial; na prática isso falha no curto prazo (em geral, menos de um ano), e é aí que o carry trade encontra espaço (e também o risco)."
    ]
  },
  {
    "id": "cupom-cambial",
    "nome": "Cupom cambial",
    "frase": "É o juro em dólar que o mercado brasileiro está embutindo, calculado a partir do juro em reais e do dólar futuro.",
    "analogia": "É como trocar de moeda e já travar o preço da volta: o ganho que resta, em dólar, depois de combinada a volta, é o cupom.",
    "lacunas": [
      "Não é a variação do dólar. É um juro, expresso ao ano.",
      "Não é o juro dos EUA. A diferença entre o cupom cambial e o juro americano de mesmo prazo reflete o prêmio de risco de operar em dólar no Brasil.",
      "O mercado costuma cotar o cupom em taxa linear, base 360 dias corridos (convenção da B3 para o DI x dólar). O exemplo ao lado usa taxa composta anual só para simplificar."
    ]
  },
  {
    "id": "sofr",
    "nome": "SOFR",
    "frase": "É a taxa de juros de um dia para empréstimos em dólar com garantia de títulos do Tesouro americano.",
    "analogia": "É o “preço do dinheiro por uma noite” no mercado americano, com penhor.",
    "lacunas": [
      "Não é a taxa do Fed. O Fed define uma faixa-alvo; a SOFR é o que o mercado de fato pratica, e fica perto dela, mas não igual.",
      "É de um dia. Para prazos longos usam-se médias compostas (30, 90, 180 dias) ou taxas a termo; o app mostra as médias.",
      "Substituiu a LIBOR em dólar como referência de contratos."
    ]
  },
  {
    "id": "euribor",
    "nome": "Euribor",
    "frase": "É o juro de referência em euros para empréstimos entre bancos europeus, em prazos de uma semana a 12 meses.",
    "analogia": "É a “tabela de preço” do dinheiro em euros entre bancos; os contratos se penduram nela.",
    "lacunas": [
      "Não é a taxa do Banco Central Europeu (BCE). O BCE fixa a taxa de depósito; a Euribor reage a ela e às expectativas sobre ela.",
      "É uma referência não garantida a prazo, com componente de risco bancário. Não equivale à SOFR, garantida e overnight, nem à €STR, referência overnight não garantida em euros.",
      "Não existe uma Euribor só: há uma por prazo (1 semana, 1, 3, 6 e 12 meses).",
      "Administrada pelo EMMI. Desde 2019 usa uma metodologia “híbrida”, que prioriza transações reais em vez de só cotações informadas."
    ]
  },
  {
    "id": "custo-de-funding",
    "nome": "Custo de funding",
    "frase": "É quanto custa, em média, para uma instituição conseguir o dinheiro que depois empresta.",
    "analogia": "É o preço da farinha do banco: quem capta mais barato consegue emprestar mais barato, ou lucrar mais.",
    "lacunas": [
      "Não é uma taxa só. É uma média das fontes, ponderada pelo valor de cada uma.",
      "Muda com o risco da instituição e do país (ver CDS), com o prazo e com a moeda da captação.",
      "“Funding spread” é o custo acima de um benchmark, por exemplo CDI + 1,5% ao ano ou SOFR + 2%."
    ]
  },
  {
    "id": "fee-de-estruturacao",
    "nome": "Fee de estruturação",
    "frase": "É a remuneração pelo trabalho de organizar uma operação financeira, conforme os serviços e as condições definidos no contrato.",
    "analogia": "É como pagar pelo projeto e pela organização de uma obra: essa remuneração é diferente do custo de usar dinheiro emprestado durante a execução.",
    "lacunas": [
      "Não é uma taxa anual de juros. O spread é um componente da taxa de juros; o fee remunera serviços de estruturação. Não some automaticamente um percentual flat à taxa anual.",
      "Confira a base de cálculo, os serviços incluídos, quem recebe, vencimento, tributos e regras de desistência ou insucesso no contrato. Outras comissões, como colocação, podem ser cobradas separadamente.",
      "Uma condição documentada em determinada emissão não constitui tabela universal nem tabela atual da instituição. A existência e a forma da cobrança precisam ser verificadas em cada proposta."
    ]
  },
  {
    "id": "cet",
    "nome": "CET (Custo Efetivo Total)",
    "frase": "É a taxa anual que reúne o custo do crédito, considerando quanto entra no caixa e quanto sai, nas datas de cada pagamento.",
    "analogia": "É como comparar duas viagens pelo valor completo: a passagem anunciada não revela sozinha o gasto com bagagem e taxas. No crédito, o momento de cada pagamento também entra na comparação.",
    "lacunas": [
      "Considere juros, tarifas, tributos, seguros e outras despesas aplicáveis ligadas à operação, inclusive serviços de terceiros de responsabilidade do tomador. Confira o demonstrativo e o contrato.",
      "Uma cobrança descontada na liberação reduz o líquido recebido; uma cobrança posterior entra na data em que será paga. Não desconte o mesmo IOF ou a mesma tarifa duas vezes.",
      "O CET usa dias corridos e base fixa de 365 dias, inclusive quando o intervalo passa por ano bissexto. A apresentação é percentual ao ano, com duas casas decimais; não arredonde as etapas antes de concluir."
    ]
  },
  {
    "id": "fgi-peac",
    "nome": "FGI e FGI PEAC (garantia para o crédito)",
    "frase": "É um fundo do BNDES que cobre parte da perda do banco quando uma empresa de menor porte não paga um empréstimo e não tem garantia suficiente.",
    "analogia": "É como um fiador profissional: o banco aceita emprestar porque, se houver calote, parte da perda é coberta pelo fundo. Quem deve continua sendo a empresa.",
    "lacunas": [
      "O fundo garante só uma parte da operação, não toda. No Tradicional, a cobertura vai de 10% a 80%, com até R$ 20 milhões por cliente em cada agente. No PEAC, é sempre de 80%, com até R$ 10 milhões, prazo de 12 a 84 meses e carência de até 24 meses.",
      "O desconto na comissão do PEAC segue o ano em que o dinheiro é liberado, não o da assinatura: 40% em 2026, 20% em 2027 e nenhum de 2028 em diante. Contrato assinado em dezembro e liberado em janeiro paga a comissão de janeiro.",
      "O PEAC nasceu em 2020 como medida temporária, voltou em 2022 e segue sem data para acabar. Mesmo assim, cada banco tem um limite próprio e pode não operar o programa: pergunte ao agente financeiro.",
      "A garantia do FGI não substitui a análise de crédito do banco nem garante a aprovação. O banco ainda decide se concede o crédito e em que condições."
    ]
  },
  {
    "id": "liquidacao-antecipada",
    "nome": "Liquidação antecipada (na curva, a mercado e break funding)",
    "frase": "É pagar um contrato antes do vencimento; o valor a pagar muda conforme o contrato seja liquidado na curva ou a mercado, e pode vir com a cobrança de break funding.",
    "analogia": "É como cancelar um aluguel antes do fim: o saldo contábil é o que falta pagar (na curva); o valor de mercado é o quanto o dono perde ou ganha se alugar de novo pelos preços de hoje; o break funding é a multa para cobrir o buraco que ele fica.",
    "lacunas": [
      "Na curva não é “sem custo”: é o valor contábil. Quem liquida na curva um contrato que rende menos que o mercado paga pouco; quem liquida um que rende mais deixa o credor no prejuízo, e é aí que entra a cobrança de quebra.",
      "A mercado e break funding atacam o mesmo problema (a diferença entre a taxa do contrato e a taxa de hoje) por caminhos diferentes. Em geral, o contrato prevê um ou outro, ou fixa uma regra própria; somar os dois pelo mesmo efeito seria cobrar em dobro.",
      "Break funding mede a perda do credor com a captação (taxa de funding contra taxa de reaplicação), não a perda com o contrato (taxa do contrato contra taxa de mercado). Por isso nunca é negativo: se ele reaplica acima do funding, não há o que cobrar.",
      "Os termos e a fórmula exata dependem do contrato e da instituição (em operações do BNDES, das condições da linha); a conta abaixo é o esqueleto, não a cláusula."
    ]
  },
  {
    "id": "cds",
    "nome": "CDS (Credit Default Swap)",
    "frase": "É um seguro contra calote de uma empresa ou de um país; o preço do seguro mede o risco percebido.",
    "analogia": "É o preço do seguro de carro: carro em bairro perigoso paga mais. País ou empresa mais arriscados pagam mais.",
    "lacunas": [
      "Não é um título nem um juro; é um derivativo. Quem compra paga um prêmio periódico e recebe indenização se houver evento de crédito (calote ou reestruturação).",
      "O número cotado (ex.: 200) é o prêmio em pontos-base ao ano sobre o valor protegido, não um rendimento.",
      "Não é igual ao EMBI, que mede a diferença de rendimento de títulos soberanos em dólar contra os Treasuries. São parentes, mas medidas diferentes."
    ]
  },
  {
    "id": "br-gaap",
    "nome": "BR GAAP (práticas contábeis adotadas no Brasil)",
    "frase": "São as regras contábeis brasileiras. Para as empresas, valem a Lei das S.A. e os pronunciamentos do CPC. Para os bancos, valem as normas do Banco Central.",
    "analogia": "É a mesma partida jogada com regulamentos diferentes. Conforme a regra, o placar muda sem que a partida mude.",
    "lacunas": [
      "\"BRGAAP\" num relatório de banco quer dizer regras do Banco Central, e não o CPC puro.",
      "O lucro recorrente gerencial segue critérios do próprio banco. Para comparar bancos, use a mesma base nos dois e veja a conciliação.",
      "Mudança de norma quebra a série histórica. Nas empresas, isso aconteceu em 2019, com a regra de arrendamentos. Nos bancos, em 2025, com a regra de perda esperada.",
      "Na análise de um cliente PJ, confira no parecer do auditor qual regra foi usada e se há ressalva. Um balancete sem auditoria não tem o mesmo peso."
    ]
  },
  {
    "id": "debenture",
    "nome": "Debênture",
    "frase": "É um título de dívida que uma empresa emite para pegar dinheiro emprestado direto de investidores, em vez de pegar no banco.",
    "analogia": "É uma vaquinha formal: a empresa pede um pouco a muita gente, assina o que promete pagar e alguém independente (o agente fiduciário) confere se ela cumpre.",
    "lacunas": [
      "Não é ação: o debenturista é credor, não sócio. Se a empresa quebrar, os credores recebem antes dos acionistas (existe a debênture conversível em ações, mas é um caso à parte).",
      "Renda fixa não é risco zero: o risco é o de crédito da empresa emissora, e a debênture não tem a garantia do FGC. Quanto maior o risco, maior o spread que o mercado exige.",
      "Na remuneração pós-fixada o spread compõe com o CDI: 14% de CDI com 2% de spread dão cerca de 16,3% ao ano, não 16%.",
      "Debêntures incentivadas (de infraestrutura) têm benefício fiscal para a pessoa física; a regra tributária muda por lei, então confira a vigente.",
      "O mercado secundário costuma ter menos liquidez que o de ações ou de títulos públicos: vender antes do vencimento pode custar um desconto."
    ]
  },
  {
    "id": "nota-comercial",
    "nome": "Nota comercial",
    "frase": "É um título de dívida escritural que a empresa emite para captar recursos; prazo e remuneração são definidos na emissão.",
    "analogia": "É uma promessa de pagamento registrada eletronicamente: a empresa recebe recursos e combina valor, vencimento e remuneração com os investidores.",
    "lacunas": [
      "Um prazo menor não elimina o risco de crédito do emissor; nota comercial não tem garantia do FGC.",
      "Quando a emissão financia uma necessidade mais longa que seu vencimento, há risco de refinanciamento se o mercado fechar.",
      "Nota comercial e debênture são instrumentos distintos de dívida. Compare as condições da emissão, as garantias, a oferta e os custos; não apenas a duração.",
      "Quem pode emitir, prazos e forma de oferta vêm da lei e da regulamentação da CVM, e já mudaram: confira a norma vigente antes de decidir."
    ]
  },
  {
    "id": "tvm",
    "nome": "TVM (Títulos e Valores Mobiliários)",
    "frase": "São papéis que podem ser vendidos a outro investidor, como títulos públicos, debêntures, notas comerciais, CRI, CRA e cotas de fundos. No balanço do banco, ficam separados das operações de crédito.",
    "analogia": "O crédito é um acordo assinado só entre duas partes. O TVM é um papel padronizado que pode trocar de dono, como um ingresso numerado que se revende.",
    "lacunas": [
      "\"Valor mobiliário\", no sentido da CVM, é mais estreito que TVM no balanço. A Lei 6.385 deixa de fora título público e títulos emitidos por banco, como o CDB. Mesmo assim, no balanço do banco, o título público entra em TVM.",
      "DTVM é uma instituição, a distribuidora de títulos e valores mobiliários, e não o título.",
      "O mesmo título pode ter valores diferentes no balanço conforme a categoria. Na curva, não mostra a oscilação de preço; a valor justo, mostra.",
      "Inadimplência \"incluindo TVM\" não é só empréstimo. Para comparar bancos, use a mesma base nos dois."
    ]
  },
  {
    "id": "fidc",
    "nome": "FIDC (Fundo de Investimento em Direitos Creditórios)",
    "frase": "O FIDC compra direitos de receber de clientes, como duplicatas, com recursos dos cotistas. A empresa recebe antes do vencimento e o fundo passa a ter direito à cobrança.",
    "analogia": "Imagine três colchões: a perda atravessa primeiro o de baixo, depois o do meio e, se ainda sobrar perda, chega ao de cima.",
    "lacunas": [
      "Deságio menor não garante custo menor. Compare propostas com o mesmo prazo e caixa líquido, incluindo custos fixos e variáveis, tributos aplicáveis e o custo de manter capital em cotas subordinadas, quando houver.",
      "A cedente pode ou não deter cotas subordinadas. Coobrigação, recompra e outras garantias podem manter risco com a empresa. A baixa contábil dos recebíveis não é automática: analise a transferência de riscos e benefícios e, quando aplicável, o controle, conforme o CPC 48.",
      "Antes de comparar, confira concentração por sacado, atraso e perdas históricas, prazo médio, documentação do lastro e previsibilidade do volume de cessões.",
      "A cota sênior pode perder dinheiro e cotas do FIDC não têm cobertura do FGC. Resgate, amortização e prioridades seguem a regulamentação e o regulamento."
    ]
  },
  {
    "id": "cri",
    "nome": "CRI (Certificado de Recebíveis Imobiliários)",
    "frase": "É um título que transforma valores a receber do setor imobiliário (aluguéis, parcelas de imóveis, dívidas de incorporadoras) em investimento vendido a investidores.",
    "analogia": "É como comprar o direito de receber os aluguéis de um prédio: você não é dono do prédio, mas recebe o que os inquilinos pagam, e quem organiza a cobrança guarda esse dinheiro num cofre separado do dele.",
    "lacunas": [
      "O risco é de quem paga o lastro (a incorporadora, a empresa ou os mutuários) e das garantias, não da securitizadora. Não há FGC: se o devedor não pagar e as garantias não cobrirem, o investidor perde.",
      "CRI “corporativo” depende de uma só empresa (risco concentrado); CRI “pulverizado” depende de muitos compradores de imóveis (risco diluído, mas com inadimplência e pré-pagamentos).",
      "Para pessoa física, a Lei 15.588/2026 cobra IR de 5% sobre o rendimento do CRI que não foi emitido e integralizado até 31/12/2026, com efeitos desde 01/01/2027. O título emitido e integralizado até essa data segue isento, inclusive se revendido depois. Empresas seguem regime próprio.",
      "Ao comparar com CDB, confira o prazo. O IR é de 17,5% em 365 dias e de 15% em 730 dias (Lei 11.033/2004, art. 1º).",
      "Desde 2024, regras do Conselho Monetário Nacional limitam o lastro: dívida de empresa sem ligação real com o setor imobiliário não serve mais de lastro de CRI.",
      "A liquidez antes do vencimento é baixa e o preço oscila com a taxa de mercado: um CRI IPCA + 7% vale menos se o mercado passar a exigir IPCA + 8% para o mesmo risco."
    ]
  },
  {
    "id": "cra",
    "nome": "CRA (Certificado de Recebíveis do Agronegócio)",
    "frase": "É o irmão do CRI para o agronegócio: transforma valores a receber de produtores, cooperativas, tradings e indústrias do agro em investimento vendido a investidores.",
    "analogia": "É comprar hoje uma parte da conta que a safra vai pagar amanhã: se a colheita e os preços vierem bons, a conta se paga; se não vierem, entram as garantias.",
    "lacunas": [
      "O risco é do agro que está no lastro: clima, quebra de safra, preço das commodities e câmbio afetam a capacidade de pagar. Não há FGC.",
      "Muitas receitas do agro são em dólar (soja, milho, café cotados lá fora): câmbio e preço internacional pesam no risco, mesmo com o CRA pago em reais.",
      "Para pessoa física, vale a mesma regra do CRI: IR de 5% pela Lei 15.588/2026 se o CRA não foi emitido e integralizado até 31/12/2026, com efeitos desde 01/01/2027; emitido e integralizado até essa data, segue isento, inclusive na revenda. Empresas seguem regime próprio.",
      "Ao comparar com CDB, use a alíquota do prazo. Em 365 dias, o IR do CDB é de 17,5% (Lei 11.033/2004, art. 1º).",
      "Desde 2024 o lastro precisa ter ligação real com o agronegócio; dívida de empresa de fora do setor não serve mais.",
      "Pode haver séries sênior e subordinada, como num FIDC: a subordinada absorve as primeiras perdas."
    ]
  },
  {
    "id": "facil",
    "nome": "Regime FÁCIL (CVM)",
    "frase": "É o regime da CVM que simplifica, para companhias de menor porte, o registro e as ofertas de ações e títulos de dívida no mercado de capitais.",
    "analogia": "É uma porta lateral, mais estreita, para entrar no mesmo prédio do mercado de capitais: menos burocracia na entrada, mas as regras do prédio continuam valendo.",
    "lacunas": [
      "Não é subsídio nem garantia: o investidor continua assumindo o risco de crédito ou de negócio da empresa, e com menos informação padronizada que numa companhia grande.",
      "Passar de R$ 500 milhões de receita não tira a empresa do regime na hora: há um prazo de transição (um ano após a notificação) para evitar entra-e-sai por oscilação de receita.",
      "Limites de valor por oferta, público que pode investir em cada modalidade e datas de vigência estão nas Resoluções CVM 231 e 232 e em ajustes posteriores; as fontes divergem em detalhes, então confira o texto vigente na CVM.",
      "Facilitar a emissão não barateia o dinheiro por si só: o custo final continua sendo o CDI (ou IPCA) mais o spread que os investidores exigirem pelo risco da empresa."
    ]
  },
  {
    "id": "drawback",
    "nome": "Drawback",
    "frase": "É o regime aduaneiro que suspende ou isenta os tributos sobre insumos comprados para fabricar produtos que serão exportados.",
    "analogia": "É uma conta de passagem: o insumo entra sem pagar pedágio porque vai sair do país dentro do produto; se não sair, o pedágio é cobrado com juros e multa.",
    "lacunas": [
      "Não é isenção incondicional: se a exportação não acontecer no prazo, os tributos suspensos são devidos com acréscimos legais.",
      "O ganho principal é de caixa: a empresa deixa de adiantar tributos que só recuperaria depois, o que reduz o capital de giro preso e a necessidade de funding.",
      "Prazos: na suspensão, o ato concessório vale em regra 1 ano, prorrogável uma vez por igual período (bens de longo ciclo de fabricação podem ter prazo maior). Regras e prazos mudam por portaria da Secex; confira a vigente.",
      "Com a reforma tributária, a LC 214/2025 prevê a suspensão de IBS e CBS no drawback suspensão; a aplicação às outras modalidades segue regras próprias da transição.",
      "O ICMS segue regras dos estados (convênios do Confaz) e pode não acompanhar a suspensão federal."
    ]
  },
  {
    "id": "acc",
    "nome": "ACC (Adiantamento sobre Contrato de Câmbio)",
    "frase": "É o banco pagando hoje, em reais, os dólares que o exportador só vai receber depois do embarque; a dívida se quita com a entrega desses dólares ao banco.",
    "analogia": "É como vender a safra antes da colheita: o banco já comprou os dólares que a exportação vai gerar e adiantou o dinheiro. Quando a exportação paga, os dólares seguem direto para o banco e a conta fecha sozinha. Se a exportação falha, o exportador tem de pagar por fora, e esse desvio sai mais caro.",
    "lacunas": [
      "ACC não é um empréstimo comum em reais: a dívida nasce em moeda estrangeira, presa a um contrato de câmbio, e o pagamento esperado são as divisas da própria exportação. Pagar em reais é a exceção e tende a custar mais.",
      "ACC e ACE são parecidos, mas em momentos diferentes: o ACC antecipa antes do embarque (pré-embarque); o ACE (Adiantamento sobre Cambiais Entregues) antecipa depois do embarque, com os documentos da exportação já entregues ao banco.",
      "O juro do ACC, chamado de deságio, é cobrado em moeda estrangeira. Por isso costuma ser comparado ao custo do dinheiro em dólar (cupom cambial e referências externas como a SOFR), e não ao CDI.",
      "Cancelamento e baixa não são a mesma coisa. O cancelamento depende de acordo entre empresa e banco, e o contrato costuma prever o acerto pela taxa do dia: se o dólar subiu, a empresa paga a diferença; se caiu, a diferença pode ser a favor dela. A baixa é só um registro contábil, feito na taxa do contrato, e não extingue a dívida (Resolução BCB 277/2022, art. 41).",
      "Antes do embarque, cancelar ou baixar o ACC gera, além dos custos do banco, um encargo financeiro de até 100% do valor adiantado, recolhido pelo banco ao Banco Central e cobrado do exportador (Resolução CMN 5.056/2022). A conta usa a remuneração da LFT, a variação do câmbio e a SOFR do período, por isso o exemplo abaixo não a calcula. Fica dispensado com mercadoria já embarcada ou serviço já prestado, e em cancelamentos de até US$ 10 mil que, somados, não passem de 10% do contrato.",
      "Para o crédito: pela Lei 11.101/2005 (art. 49, § 4º, e art. 86, II), o valor adiantado em ACC fica fora da recuperação judicial e pode ser pedido em restituição na falência, desde que o adiantamento esteja registrado no contrato e o prazo total, com prorrogações, respeite as normas do Banco Central. O tratamento dos juros e encargos é discutido nos tribunais; confirme com o jurídico.",
      "Prazo: o câmbio de exportação pode ter liquidação futura em até 1.500 dias da contratação; se a liquidação vier depois do embarque, o intervalo entre embarque e liquidação também é de até 1.500 dias (Resolução BCB 277/2022, art. 38). O prazo de cada ACC é o do contrato; a norma pode mudar, então confira a versão vigente."
    ]
  },
  {
    "id": "lei-de-maquila",
    "nome": "Lei de Maquila no Paraguai",
    "frase": "É o regime paraguaio para produzir bens ou prestar serviços destinados ao exterior, sob contrato com empresa estrangeira e programa aprovado.",
    "analogia": "É como contratar uma oficina em outro país para uma etapa da produção: o contrato e o programa definem o serviço, os insumos e as entregas. O incentivo daquela oficina não elimina os custos e as regras da chegada ao destino.",
    "lacunas": [
      "Maquila não garante origem Mercosul nem importação sem tributos no Brasil. É preciso conferir a NCM, o requisito específico de origem e a prova válida. Não existe uma regra universal de “40% local = tarifa zero”; o setor automotivo tem regras próprias.",
      "Mesmo quando existe preferência tarifária, os demais tributos e controles da importação brasileira não desaparecem automaticamente. O regime paraguaio e o tratamento no país de destino são análises separadas.",
      "Na maquiladora pura, a venda no mercado paraguaio pode alcançar até 10% do volume exportado no último ano, observados os procedimentos, a nacionalização e os tributos internos. Não é venda local livre tributada a 1%. Serviços exportados precisam ser aproveitados no exterior.",
      "A admissão temporária suspende tributos dos bens autorizados, mas exige controle e cumprimento de prazo. Para insumos e matérias-primas, são 12 meses, prorrogáveis por até outros 12 com justificativa e aprovação. Não são 24 meses automáticos.",
      "A Lei 1.064/1997 é o marco anterior. O art. 42 da Lei 7.547/2025 manteve a aplicação integral da lei anterior por 12 meses de transição, contados da vigência da nova lei; encerrado o prazo, os programas vigentes são incorporados de pleno direito ao novo regime, sem ato adicional. Em 05/11/2026, esse prazo já havia transcorrido. São preservados os direitos indicados no art. 42, como benefícios concedidos, admissões temporárias e seus prazos, investimentos, garantias, registros e saldos, além da vigência indefinida dos programas anteriores abrangidos. Confira os atos e direitos específicos de cada programa.",
      "O cadastro e o programa passam pelo VUE/SIMEX e exigem documentos da empresa, contrato e informações operacionais. Se a aprovação usar carta de intenção, a lei atual exige o contrato em até 180 dias contados da resolução que aprova o programa, sob pena de caducidade da aprovação. A página resumida do MIC ainda contém trecho antigo de 120 dias: prevalece a lei aplicável.",
      "Continuam relevantes as obrigações aduaneiras, trabalhistas, previdenciárias e ambientais. Falhas de inventário, desvios de insumos ou descumprimento do programa podem gerar multas, suspensão ou cancelamento. Em operações relacionadas ao Brasil, verifique também preços de transferência quando aplicáveis."
    ]
  },
  {
    "id": "fascismo",
    "nome": "Fascismo",
    "frase": "Fascismo é uma ideologia autoritária de extrema direita que coloca uma nação idealizada acima dos direitos individuais e rejeita o pluralismo democrático.",
    "analogia": "É como transformar uma praça de debates em um palanque onde só uma voz pode falar e quem discorda é tratado como inimigo. A analogia ajuda a entender a exclusão, mas não substitui a análise histórica.",
    "lacunas": [
      "Nem toda ditadura é fascista. Autoritarismo é uma categoria mais ampla; é preciso examinar ideologia, organização, mobilização e práticas, não um sinal isolado.",
      "Nacionalismo, intervenção econômica ou um líder popular, isoladamente, não bastam para essa classificação. “Fascista” não deve ser usado apenas como xingamento.",
      "O nazismo é uma manifestação de fascismo com especificidades, sobretudo a centralidade do racismo e do antissemitismo genocida. Isso não torna idênticas as experiências alemã e italiana."
    ]
  },
  {
    "id": "ambidestria-organizacional",
    "nome": "Ambidestria organizacional",
    "frase": "É cuidar bem do negócio que sustenta a empresa hoje e, ao mesmo tempo, desenvolver caminhos para o futuro.",
    "analogia": "É manter a loja funcionando enquanto se testa um novo canal de vendas, sem confundir o caixa da operação com o orçamento do teste.",
    "lacunas": [
      "Não significa dividir recursos obrigatoriamente em partes iguais, nem lançar novidades sem disciplina.",
      "Uma iniciativa experimental não deve ser tratada como receita garantida. O desenho organizacional depende do contexto."
    ]
  },
  {
    "id": "imposto-seletivo",
    "nome": "Imposto do Pecado (Imposto Seletivo no Brasil)",
    "frase": "O Imposto Seletivo busca desestimular bens e serviços prejudiciais à saúde ou ao meio ambiente.",
    "analogia": "É um sinal de preço para atividades com custos para a saúde ou o ambiente: o tributo tenta mudar incentivos, sem garantir sozinho que o consumo caia.",
    "lacunas": [
      "Não existe uma alíquota única de “imposto do pecado”. O cálculo pode usar percentual, valor por unidade ou uma combinação, conforme o produto e a norma.",
      "O IS tem regras próprias e não funciona como os créditos de IBS e CBS. Em regra, incide uma única vez e não gera créditos para compensar o próprio IS de etapas anteriores.",
      "Não some o novo IS ao IPI antigo como se ambos permanecessem integralmente iguais. Para 2027, o governo propõe preservar a carga na transição, com conversões entre bases diferentes e redução do IPI; confira a norma vigente.",
      "Aumento de um imposto sobre um produto não equivale à mesma alta do IPCA. O efeito agregado depende do repasse, do peso do item e da reação de consumidores e empresas."
    ]
  },
  {
    "id": "inflacao",
    "nome": "Inflação (IPCA)",
    "frase": "É o aumento generalizado e contínuo dos preços: o mesmo dinheiro compra menos com o tempo.",
    "analogia": "É o troco que encolhe: com os mesmos R$ 100 você compra hoje um pouco menos do que comprava no ano passado.",
    "lacunas": [
      "Inflação é a variação dos preços, não o nível: inflação em queda não significa que os preços baixaram, só que sobem mais devagar. Preço só cai com deflação (inflação negativa).",
      "O acumulado em 12 meses é composto, não a soma dos meses: doze meses de 0,4% dão cerca de 4,9%, não 4,8%.",
      "Há mais de um índice: IPCA (oficial, usado na meta), INPC (famílias de menor renda) e IGP-M (FGV, usado em muitos reajustes de aluguel). Medem cestas diferentes e podem divergir.",
      "Juro nominal não é juro real: o que sobra para quem aplica é o juro descontada a inflação."
    ]
  },
  {
    "id": "focus",
    "nome": "Boletim Focus",
    "frase": "É a pesquisa semanal do Banco Central com o que o mercado espera para Selic, inflação, PIB e câmbio: a bússola das expectativas.",
    "analogia": "É a previsão do tempo do mercado: ninguém garante que vai chover, mas quando cem meteorologistas apontam chuva, você leva o guarda-chuva (e o banco precifica o guarda-chuva).",
    "lacunas": [
      "Mediana não é consenso nem garantia: metade das casas projeta acima e metade abaixo. O intervalo entre mínimo e máximo diz quanta discordância há.",
      "É expectativa de fim de período (dezembro de cada ano), não a média do ano: a Selic de dezembro de 2026 pode ser bem diferente da média de 2026. No câmbio, o Focus traz a média do mês de dezembro.",
      "O Focus mede o que o mercado pensa, e o mercado erra: compare a projeção com o que a curva DI já precifica e com o que o Copom escreve no comunicado.",
      "Revisões semanais pequenas são ruído; o que importa é a direção ao longo de várias semanas (por isso o painel mostra o histórico de 52 semanas)."
    ]
  },
  {
    "id": "commodities-e-cambio",
    "nome": "Commodities e câmbio",
    "frase": "As commodities são cotadas em dólar no mundo todo; quem produz ou compra em reais sente o preço pelo dólar multiplicado pelo câmbio.",
    "analogia": "É como vender algo em moeda estrangeira numa viagem: o preço da etiqueta não mudou, mas o troco em reais depende da cotação do dia.",
    "lacunas": [
      "O preço em reais mistura duas variáveis: a commodity em dólar e o câmbio. Uma pode subir enquanto a outra anula o efeito; olhe as duas antes de concluir.",
      "A referência internacional não é o preço que o produtor recebe: há prêmio de porto, frete, impostos e diferença de qualidade e de região.",
      "Fertilizantes e combustíveis são insumos importados: dólar alto encarece o custo do agro ao mesmo tempo em que valoriza a receita."
    ]
  },
  {
    "id": "ic-br",
    "nome": "IC-Br (índice de commodities)",
    "frase": "É o índice do Banco Central que resume, em reais, o preço das commodities que mais pesam na economia brasileira.",
    "analogia": "É um termômetro de commodities relevantes para os preços no Brasil: não informa o preço de cada produto, mas a evolução de uma cesta em reais.",
    "lacunas": [
      "O IC-Br é um número-índice: o nível em si (por exemplo, 460) só tem sentido em comparação com meses anteriores. Olhe a variação.",
      "Ele é medido em reais; por isso reflete o câmbio. Para isolar o efeito do mundo, compare com as mesmas commodities em dólar.",
      "É mensal e divulgado com defasagem, ao contrário dos preços diários de petróleo e gás. Serve para tendência, não para acompanhar o dia."
    ]
  },
  {
    "id": "combustiveis",
    "nome": "Combustíveis: do petróleo à bomba",
    "frase": "O preço na bomba parte do petróleo e dos derivados em dólar, passa pelo câmbio e ainda soma impostos, etanol, margens e frete.",
    "analogia": "É como o preço de uma refeição: o ingrediente (derivado em dólar) é só uma parte da conta. O restante é cozinha, impostos e serviço.",
    "lacunas": [
      "Converter o derivado de Nova York para reais por litro dá um piso de comparação, não o custo da refinaria brasileira: não inclui frete, impostos nem margens.",
      "A gasolina vendida no posto tem mistura de etanol anidro. Uma parte do preço depende do etanol e do açúcar, não do petróleo.",
      "O preço ao consumidor é uma média semanal de postos pesquisados pela ANP, com defasagem; já os derivados em Nova York são cotações diárias."
    ]
  },
  {
    "id": "escala-6x1",
    "nome": "Escala 6x1 e transição da jornada",
    "frase": "A escala 6x1 distribui o trabalho em seis dias e o descanso em um; a EC 141/2026 prevê sua substituição com transição.",
    "analogia": "É reorganizar os turnos de uma loja: o horário da loja e o horário de cada empregado são coisas diferentes.",
    "lacunas": [
      "A emenda já foi promulgada; não é apenas uma proposta. Sua transição não autoriza antecipar a aplicação de todas as regras.",
      "Acordo ou convenção coletiva pode disciplinar compensações; há regras próprias para regimes diferenciados. A folga não precisa ser sempre sábado e domingo.",
      "Os arts. 8º e 9º trazem condições específicas para empregados com diploma superior e alta remuneração e para contratos públicos com mão de obra. Confira o enquadramento antes de alterar contratos.",
      "Jornadas já fixadas em até 40 horas não têm redução proporcional automática. Lei complementar poderá criar medidas transitórias para MEI, micro e pequenas empresas, condicionadas à manutenção do emprego; essa previsão não suspende os prazos da emenda."
    ]
  },
  {
    "id": "substituicao-tributaria",
    "nome": "Substituição tributária do ICMS",
    "frase": "Na ST para frente, um contribuinte recolhe antecipadamente o ICMS das próximas etapas da cadeia; sair da ST não é ficar isento.",
    "analogia": "É como concentrar a cobrança de etapas futuras em um ponto da cadeia. Quando essa cobrança antecipada é retirada, a obrigação não desaparece: muda a forma de apurar e recolher.",
    "lacunas": [
      "ST não é um imposto novo nem isenção nas revendas. Também não se confunde com split payment de IBS/CBS.",
      "NCM isolada ou CNAE do negócio não basta: confira descrição da mercadoria, código, lista vigente e operação, inclusive destino.",
      "A base presumida da ST não é necessariamente o preço efetivo ao consumidor. Diferenças podem ter tratamento próprio de complemento ou ressarcimento.",
      "Crédito de estoque não é depósito bancário. No RPA, a transição da CAT 28/2020 usa 12 parcelas; no Simples, há dedução própria no PGDAS-D. Documentos e requisitos legais são indispensáveis."
    ]
  },
  {
    "id": "reforma-tributaria",
    "nome": "Reforma Tributária do consumo",
    "frase": "A reforma reorganiza os tributos sobre o consumo, com CBS federal e IBS de estados e municípios, em uma transição até 2033.",
    "analogia": "É trocar o sistema de cobrança com a empresa funcionando: por um tempo, regras antigas e novas convivem.",
    "lacunas": [
      "As alíquotas de teste de 2026 não são a carga final de todos os setores. Existem reduções, exceções e regimes específicos.",
      "Crédito tributário não é dinheiro livre em conta: depende dos requisitos legais, do documento fiscal e das regras de apropriação.",
      "A reforma do consumo não se confunde com a tributação de dividendos. Consulte cada legislação e não projete uma alíquota única para toda empresa."
    ]
  },
  {
    "id": "split-payment",
    "nome": "Split Payment",
    "frase": "É a separação de IBS e CBS no pagamento: a parcela do tributo vai ao Fisco e o restante segue para a empresa.",
    "analogia": "É um pagamento com dois destinos: uma parte vai para a empresa e outra quita o tributo correspondente.",
    "lacunas": [
      "O split payment não é um imposto novo: é uma forma de recolher IBS e CBS.",
      "A implantação depende de atos e cronogramas oficiais. Os procedimentos padrão e simplificado têm regras distintas.",
      "Vendas parceladas, créditos e valores já quitados afetam o cálculo. Antecipar recebíveis não elimina a obrigação de separar o tributo."
    ]
  },
  {
    "id": "dividendos",
    "nome": "Dividendos e distribuição de lucros",
    "frase": "Dividendos são lucros distribuídos aos sócios; a distribuição reduz o caixa da empresa e pode gerar imposto para quem recebe.",
    "analogia": "É dividir o resultado de uma loja entre os donos, preservando antes o dinheiro necessário para manter a loja funcionando.",
    "lacunas": [
      "Não confunda dividendos com pró-labore, salário ou juros sobre capital próprio: são pagamentos com regras diferentes.",
      "A regra mensal acima trata de pessoa física residente no Brasil. Pagamentos ao exterior e a outros beneficiários exigem análise própria.",
      "Há regra de transição para resultados até 2025, com aprovação da distribuição até 31/12/2025 e demais requisitos legais. O ano do lucro, sozinho, não garante a exceção.",
      "A tributação anual de altas rendas alcança rendimentos acima de R$ 600 mil no ano, observadas exclusões e ajustes legais; retenção não é necessariamente imposto definitivo."
    ]
  }
]
