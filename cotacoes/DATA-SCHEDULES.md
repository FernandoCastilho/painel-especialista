# Agendamentos de dados — escopo e evidências

Base: produção PR148, 7dd0155. PR149/UI não foi alterada. Sem dispatch, merge ou deploy nesta revisão.

## DI / B3
O workflow pages.yml já possui agenda horária: 17 3-23 * * 1-5 e 17 0-2 * * 2-6. Em UTC-3 isso cobre segunda a sexta, 00:17–23:17 Brasília. Não foi criado outro cron DI. Cron GitHub Actions é best effort: atraso, supressão por fila e concorrência não equivalem a atualização pontual garantida.

A PRE é curva de DI x pré baseada em preços de ajuste e publicação diária, não feed DI intradiário. Fonte oficial: https://www.b3.com.br/pt_br/market-data-e-indices/servicos-de-dados/market-data/consultas/mercado-de-derivativos/precos-referenciais/taxas-referenciais-bm-fbovespa/ ; manual https://www.b3.com.br/data/files/F3/42/AE/8C/1942B9105B12E5A9AC094EA8/Manual%20de%20Curvas_V21.pdf . Consulta horária procura nova referência diária, sem mudar sourceDate/checkedAt do dado retido ou fórmulas252/fatores. Não foi comprovado horário fixo de publicação do arquivo diário.

Calendário usado: Ofício041/2026-VNC,30/06/2026, Anexo1, QuadroA e seção1.1, incluindo24/12e31/12. https://www.b3.com.br/data/files/20/57/01/AA/06A1F910ADC36BE9AC094EA8/OC%20041-2026-VNC%20ERRATA%20-%20CALENDARIO%20DE%20FERIADOS%20EM%202026_PT.pdf . 09/07 funciona normalmente; feriados EUA e suspensões CSD2 não são feriados de DI listado. Quarta de Cinzas é dia com sessão especial, não fechamento integral. O filtro é por dia, não certifica mercado aberto a cada hora. A B3 pode retificar o calendário. Ano não verificado, como 2028, impede novas consultas B3 e preserva dado com pendência: exige atualização documental, sem gerar feriados por inferência.

Para 2027: [Ofício B3 057/2026-VNC](https://www.b3.com.br/data/files/30/44/54/98/ECAE1A108E6A2C1AAC094EA8/OC%20057-2026-VNC%20CALENDARIO%20DE%20FERIADOS%20EM%202027%20E%20FUNCIONAMENTO%20DA%20B3%20EM%2010022027%20QUARTAFEIRA%20DE%20CINZAS_PT.pdf), Anexo 1 (Quadros A/B) e Anexo 2 (seção 1.1). Em 10/02, PRE e DOL só tentam consulta da referência a partir das 13h de Brasília; Treasury e câmbio à vista não herdam esse horário. 25/01 e 09/07 têm pregão normal. Em 24 e 31/12 não há listados, mas Balcão sem contraparte central encerra às 13h e sua etapa de alocação às 13h30. Não usar a lista de pregão para inferir liquidação ou dias úteis contratuais. Nos dias úteis sem listados, cada disparo do câmbio segue coletando os pares, inclusive globais, uma vez (sem laço de 5 min).

Deduplicação por data/hora America/Sao_Paulo e último checkedAt concluído; falha sem consulta concluída pode ser tentada na próxima execução. Feriados/fim de semana preservam referência anterior e avisos anteriores. Brasil e cupom mantêm o coletor/paginação/validação existentes. Treasuries continuam separados.

Leitura real27/10/2026 00:56:10UTC: GetDate PRE retornou20datas; mais recente26/10. GetList 00:56:56UTC: page1/3,283registros totais, primeirovértice1DU taxa13,65%, último da página294DU taxa14,82%. Apenas leitura diagnóstica; não substitui validação das três páginas nem comprova cadência horária em produção. Endpoint existente referenceRatesProxy/Search. Nenhum acesso/chave adicional foi solicitado.

## Cenários / Focus
Regra preparada em 30/12/2026 (item 41, parte B; sem ligar até as rotinas entrarem): Focus segunda e terça às 09:00 America/Sao_Paulo, vigia de 30 em 30 minutos até 13:30, bases a partir das 9h05 na segunda e na terça; projeções dos bancos conferidas nas fontes oficiais a cada 30 dias (recomendação registrada; decisão entre 22 e 23/01/2027 pendente), próxima revisão até 22/01/2027. O texto histórico abaixo registra desenhos anteriores.
Única agenda nova:30 12 * * 1 = segunda09:30 America/Sao_Paulo. Reutiliza o workflow Pages e seu grupo de concorrência, com cancel-in-progress:false para aguardar a publicação ativa em vez de cancelá-la; esta ramificação pula os oito coletores usuais e executa refresh-scenarios.mjs. A coleta horária macro deixa de consultar Focus; preserva o Focus publicado sem marcar falha apenas por ter sido uma consulta programadamente pulada. Push/manual explícitos mantêm a coleta existente. Sem cron/automação de chat ou nova infraestrutura.

O refresh semanal recupera macro,curves,news,feriados,oil,commodities,freight,policy-rates publicados. Se algum não puder ser preservado, aborta publicação semanal inteira. Isso evita reverter dados correntes para snapshots do Git. Só Focus é alterado. generatedAt geral e datas das outras séries não são avançados; focusCheckedAt é consulta real separada da data da pesquisa Data. Quatro indicadores completos/mesma data/números finitos são exigidos; resposta incompleta/falha preserva todo Focus anterior e registra pendência. Mesmos valores/datas não viram uma nova publicação. Nenhuma data de divulgação é calculada como se comprovada.

BCB: https://www.bcb.gov.br/controleinflacao/relatoriofocus informa divulgação semanal entre08:25–08:30. Endpoint público Olinda ExpectativasMercadoAnuais, mesmos indicadores/baseCalculo0 usados atualmente. Segunda feriado ainda tenta consultar: o calendário B3 não determina publicação BCB. Ausência de nova publicação mantém data anterior, sem deslocar automaticamente para terça. Execução e conclusão exatamente09:30 não são garantidas. Para SLA estrito seria necessário scheduler/hosting externo com monitoramento; não foi criado/contratado.

## Projeções bancárias manuais — NÃO automatizadas
Arquivo cenarios.json: Instituição A25/09/2026, Bradesco18/09/2026, Santander25/09/2026, BB16/10/2026, BTG19/10/2026. São datas existentes, não nova verificação do conteúdo nesta revisão. URLs e valores permaneceram íntegros. Instituição/Bradesco apontam páginas de projeções; Santander eBTG PDFs datados; BB PDF emURL estável. Não há parser implementado para verificar novos números de cada banco. O job semanal não renomeia datas nem revisa reviewedAt desses bancos.

Proposta concreta para etapa bancária: registrar URL oficial, hash do conteúdo, ETag/Last-Modified quando fornecidos, checkedAt e candidato novo em arquivo de auditoria. Mudança de hash indica revisão pendente, não projeção nova; para páginas de índice, descobrir linksPDF pelo domínio oficial e comparar identidade. Parser/fixture específico por banco/indicador/ano/unidade, verificando data impressa, antes de qualquer substituição. Até essa verificação manter valores e datas anteriores. Não requer compra/chave conhecida; requer implementar e validar os cinco formatos oficiais e suas condições de reprodução. Não prometer atualização automática integral só por consultar Focus.

## Verificação / limites
Testes cobrem horários SãoPaulo, viradaUTC, feriados nacionais/B3,09/07eferiadoEUA não fechados,2027failclosed, hora repetida, cron único, preservação do Focus/checagem/estado, erros503/vazio/incompleto/datas divergentes/NaN, resposta determinística. Build executado. Workflow não foi despachado; primeira execução em produção e cobertura de um pregão ainda não comprovadas. PR em draft; aprovação/publicação separadas.

Leitura real Focus27/10/2026 00:59:52UTC: quatro indicadores(Selic,IPCA,PIB,Câmbio),Data23/10/2026,anos2026–2030. Sem escrita/publicação. Validação final local:215testes ebuild; inclui120horários úteis semanais distintos no cronUTC e manutenção da execução ativa na concorrência. Credenciais/permissões do workflow permanecem iguais.

## Validação automática dos dados publicados

`scripts/validate-data.mjs` roda a cada deploy (após a coleta, sem falhar o deploy) sobre `quotes.json`, `history.json` e `intraday.json` da branch `data` e a PTAX recém-coletada. Regras em `scripts/validate-lib.mjs`:

- **quotes:** quatro pares presentes; campos positivos; compra ≤ venda; cotação dentro de máxima/mínima; `varBid` coerente com `pctChange`; CNH cruzado plausível e com as duas pontas a até 1 h entre si; EUR/USD implícito entre 0,8 e 1,6; coleta com menos de 6 h.
- **PTAX:** USD, EUR e JPY ao vivo a até 3% da PTAX publicada.
- **history/intraday:** mínimo de pontos, último ponto recente, valores plausíveis por moeda, ordem cronológica e saltos (12% entre diários; 6% entre amostras a até 30 min; 12% após pausas maiores).

Qualquer achado abre (ou comenta) a issue "Dados da página de cotações com problema de validação" e avisa o Teams, se configurado; ao normalizar, a issue é fechada.

Revisão de 10/11/2026: o limite de 6 h acima continua valendo na validação de hora em hora, mas a cotação parada no pregão agora gera aviso próprio em cerca de 30 minutos (vigia das cotações). O envio ao Teams registra aviso quando não chega, há um teste manual de alerta e um lembrete do fim do calendário da B3. Detalhes em `docs/publicacao-e-calendario.md`.

## Balanço histórico dos bancos (CVM)
Arquivo `bancos-cvm.json`. Coletado no mesmo fluxo do Pages que `bancos.json`, mas em passo separado e tolerante a falha. A CVM divulga a DFP até 90 dias após o fim do ano e a ITR até 45 dias após cada trimestre; o coletor só lê o ano anterior e o corrente. DFP do ano corrente não é pedida (só existe no ano seguinte). Falha total preserva a base anterior com `stale: true`.

Regras próprias em `src/bancosCvm.js`: a receita do BTG vem da subconta "Resultado líquido com instrumentos financeiros" (a conta 3.01 muda de conteúdo entre balanços) e `CVM_CORRECTIONS` troca os lucros do Santander no 2T2023 e no 2T2026, entregues com erro. Cada correção só vale para o valor exato conferido na fonte. O coletor parte do arquivo do git e lê só dois anos: regrave o arquivo no git depois de cada balanço anual e, ao trocar a conta de um indicador, recolha tudo com `CVM_FULL=1`.

## Câmbio: só no horário do mercado brasileiro (19/11/2026)

Horário conferido: dólar futuro (DOL/WDO) negocia das 9h às 18h desde 13/04/2026 ([CE 013/2026 B3](https://b3.com.br/data/files/53/E0/08/C0/16F4D9101073F4D9AC094EA8/CE%20013-2026-VNC%20ALTERA%C3%87%C3%83O%20HOR%C3%81RIO%20DE%20NEGOCIA%C3%87%C3%83O%20-%20FUTUROS_PT.pdf)); o à vista interbancário vai até cerca de 17h. A janela da coleta continua 9h05 às 18h de Brasília.

Regra única em `scripts/data-schedules.mjs` (`fxSessionOpen`): dia de pregão da B3 e 9h05 às 18h. Usada por:
- coleta central (`quotes.yml`): em feriado da B3 cada partida coleta uma vez só, sem o laço de 5 min;
- vigia (`quotes-watch.mjs`): não religa a coleta em feriado;
- navegador (`useQuotes.js`): a consulta direta automática de 10 em 10 min só roda com o câmbio aberto; fora disso vale a coleta central (leitura do arquivo publicado, sem gastar a cota da fonte). Em feriado, a cotação central vale por até 4 h.
Ano sem calendário B3 conferido (2028 em diante): dia útil segue tratado como aberto, para nunca deixar de coletar.

## Limiares de desatualização por indicador — BNDES (05/12/2026)

O alerta "Dados da página de cotações desatualizados" (`scripts/check-stale.mjs`, limiar
padrão de 6 h) usava um único limiar para todos os indicadores. As fontes do BNDES têm
cadências próprias; com 6 h, todo fim de semana gerava alerta — em 05/12/2026, sábado,
a validação comentou na issue #297 com 44 itens (TLP, TFB, SELIC, TFC) com 10,1 h,
todos taxas que só atualizam em dia útil. Por isso `scripts/stale-lib.mjs` aplica um
limiar por indicador (`STALE_LIMIT_HOURS` e `businessDayLimitHours`).

Regra geral do portal Moedas Contratuais do BNDES: os arquivos são atualizados no site
às 00:00, 11:20, 13:00, 16:00 e 17:00, e a atualização depende da divulgação pela fonte
original, podendo atrasar. No fim do mês, se o último dia for útil, a valorização usa o
PTAX-800 do BCB. Fonte: https://www.bndes.gov.br/SiteBNDES/bndes/bndes_pt/Galerias/Convivencia/Moedas_Contratuais/index.html

| Indicador | Arquivo-fonte | Regra de divulgação (BNDES) | Limiar |
|---|---|---|---|
| US$ (604) | `Moedas/um604.txt` | Dias úteis, nos 5 horários do portal | Dia útil |
| SELIC ACUM. D-2 (143) | `Moedas/um143.txt` | Diária, com defasagem de 2 dias úteis (D-2); existe a D-10 (código 052, 10 dias úteis) | Dia útil |
| TLP-IPCA (236) | `Moedas/um236.txt` | Mensal, componente IPCA da TLP | Dia útil |
| SOBRETAXA LCD (LD1) | `Moedas/umLD1.txt` | Trimestral, até o 1º dia útil de jan/abr/jul/out; fixada na contratação; operações indiretas (LD2 é a direta). Última vigência 01/10/2026, −0,11% a.a.; próxima em jan/2027. Lei 14.937/2024 | 2160 h (90 dias) |
| SOBRETAXA FIXA SELIC (024) | `Moedas/um024.txt` | Segue os horários do portal (regra específica não localizada) | Dia útil |
| TLP (777) | `Moedas/um777.txt` ("TLP - TAXA PRE-FIXADA") | Mensal, parcela prefixada vigente a partir do 1º dia útil do mês, divulgada mensalmente pelo BCB; TLP = IPCA + taxa real (NTN-B 5 anos). Lei 13.483/2017 | 840 h (35 dias) |
| TFB 36/60/84/120, liberação 30/90 | `apoioFinanceiro/rest/taxas/TFB_{prazo}_{liberacao}.txt` | Diária em dias úteis ("os valores das taxas mudam diariamente, porém com pouca oscilação"); vale a taxa do dia da aprovação/assinatura. Última cotação na página do BNDES: 27/11/2026 (sexta) | Dia útil |
| TFBD (TD1/TD2/TD3) | Moedas Contratuais | Semanal ("os valores da Taxa Fixa são atualizados semanalmente") | 192 h (8 dias) |
| TFC (C01–C26) | `Moedas/umC01.txt` etc. | Taxa Fixa Composta, ex.: TR + LCD (grandes empresas 70% TR + 30% LCD; MPME 80% TR + 20% LCD); valores consultados em `bndes.gov.br/moedas` pelos códigos TFC_* | Dia útil |
| TFBTR (TR1/TR2) | Moedas Contratuais | TFB baseada em TR; TR divulgada diariamente pelo BCB | Dia útil |

**Séries diárias ("Dia útil" na tabela):** o limiar é o tempo desde as 17h do último dia
útil (Brasília) até o momento da verificação, mais 12 h de margem, usando o calendário
B3 conferido (`b3ClosedDay`). Exemplos: sábado 08:15, limiar 27,3 h; segunda 08:00,
75 h; segunda 08:00 após feriado de sexta (20/11/2026), 99 h. Ano sem calendário
conferido (2028 em diante): limiar fixo de 72 h.

**Título da issue:** o passo de alerta em `pages.yml` usa o campo `hours` de `stale.json`
(limiar padrão, 6 h) no título da issue. O título continua "desatualizados há mais de
6 horas" para não quebrar o vínculo com a issue #297, que fecha sozinha quando o
relatório normaliza. O limiar de cada item vai no detalhe do item (`limite X h`) e em
`stale.json` (`limitHours`).

**LD1 desligada:** a coleta automática do LD1 continua deliberadamente desabilitada,
pendente de revisão de segurança e termos (`SOURCE_STATUS` em `scripts/moedas-lib.mjs`),
mesmo com o endpoint validado em 05/11/2026. Como o valor só muda por trimestre, o
limiar de 2160 h mantém a LD1 fora do relatório até a próxima vigência (jan/2027);
idade, motivo e pontos do snapshot oficial continuam preservados e testados.

Fontes: página Moedas Contratuais do BNDES; página Selic – Taxa LCD do BNDES
(https://www.bndes.gov.br/wps/portal/site/home/financiamento/guia/custos-financeiros/selic-taxa-lcd);
página TFB – Taxa Fixa do BNDES; página Taxa Fixa BNDES em Dólar; página Custos
Financeiros do BNDES (https://www.bndes.gov.br/wps/portal/site/home/financiamento/guia/custos-financeiros).

## Saúde da coleta — `saude.json` (S15 fase 1, 15/12/2026)

A cada build, `scripts/saude-coleta.mjs` (chamado pelo `prebuild` do `package.json`, sem passo novo no workflow) gera `public/saude.json`, que o build copia para `dist/saude.json` publicado com o site. Junta num só arquivo o que vivia espalhado: idade de cada dado, último deploy, itens desatualizados, tabela oficial da reforma tributária e uso do Fredix. A tela Configurações › Base de dados (`src/BaseDados.jsx`) mostra o resumo no topo, em "Saúde da coleta"; sem o arquivo, mostra "indisponível" e o resto segue igual.

- **Idade dos dados:** `generatedAt` de `macro`, `curves`, `news`, `indexadores`, `bndes`, `moedas` (de `public/*.json`) e de `quotes.json` (branch `data`, via URL pública).
- **Desatualizados:** itens de `stale.json` (de `check-stale.mjs`, que roda antes do build no `pages.yml`) e o lembrete do calendário B3.
- **Último deploy:** SHA curto, nº da execução e tentativa — do marcador `painel-release.json` quando existe, senão das variáveis do CI (`GITHUB_SHA`/`GITHUB_RUN_ID`/`GITHUB_RUN_ATTEMPT`), porque no `prebuild` o marcador ainda não foi escrito.
- **Reforma tributária:** painel vs. oficial (mesma comparação de `reforma-oficial-versao.yml`); desatualizada aponta para a issue #586.
- **Fredix:** `GET /saude` devolve `ok` + uso do dia/mês (gasto em US$, perguntas, tetos), só agregados — nunca perguntas, respostas ou IPs. O uso só aparece depois de republicar o worker (`fredix-publicar.yml`, manual); até lá, "uso indisponível" é o esperado. A observabilidade do Worker (`wrangler.toml`) também só vale após essa republicação.
- **Nunca derruba o deploy:** o que não conseguir ler vira "desconhecido" e o arquivo sai mesmo assim; falha total só registra no log do build.

Alertas (issues + Teams) continuam como estão. A deduplicação de comentários repetidos nas issues de dados desatualizados e de falha de deploy foi feita em 21/12/2026 (`pages.yml` + `scripts/comentario-unico.cjs`, passo no Mac/página do GitHub). Fase 2: avaliar por volta de 19/12/2026 se os alertas de dados desatualizados ainda precisam comentar a cada mudança.

## Brent, yuan e €STR: causas do atraso e novo alerta (26/12/2026)

- **EIA (Brent, WTI, Henry Hub, diesel e gasolina de Nova York):** desde 18/12/2026, por volta das 18h de Brasília, a página recusa (HTTP 403) consulta automática sem identificação. A coleta passou a se identificar (`EIA_HEADERS`), como já fazia com as outras fontes. Testado no GitHub Actions em 26/12: sem identificação 403, com identificação 200. O FRED não serve de reserva automática: os termos de uso, lidos em 26/12/2026 (fred.stlouisfed.org/legal), proíbem robôs e cópia.
- **Cadência da EIA:** um valor por dia útil, publicado uma vez por semana. "Dado antigo" no Brent só aparece depois da próxima publicação prevista pela própria EIA (`brentAtrasado`).
- **Yuan:** o cruzamento é calculado depois da reserva do Yahoo, com as mesmas pontas publicadas no arquivo. O limite de 1 h entre as pontas não mudou.
- **€STR:** o BCE publica às 8h de Frankfurt, em dia TARGET, a taxa do dia TARGET anterior. Falha de leitura só marca atraso na tela se já deveria existir número mais novo (`estrEsperado`). A espera pelo BCE passou de 30 s para 60 s, com uma nova tentativa (`buscarBce`, também na curva do euro).
- **Alertas:** `check-stale.mjs` passou a olhar `oil.json`, as quatro séries da EIA em `commodities.json` e `estr.json`, com o limiar de dia útil. Também avisa se a EIA passar mais de 2 dias da data marcada sem publicar (o aviso sai quando passa também o limiar de dia útil) e se o BCE responder com série velha. O vigia das cotações passou a avisar yuan e euro/dólar parados 30 min no pregão.
