# Verificações

## Conceito diário

`node --test test/conceito-diario.test.mjs` verifica conteúdo real, ciclo diário e persistência separada. `node scripts/smoke-conceito-diario.cjs` testa o build na origem `SMOKE_BASE_URL` (padrão 8768): o conceito não abre sozinho (entrada, retorno no mesmo dia, virada de São Paulo com navegador em outro fuso); abre pelo botão "Conceito do dia" da faixa Aprender no Mercado, com ponto enquanto o de hoje não foi aberto; navegação para o conceito completo, foco, teclado, Escape e Recado, em 390 e 1280 px com reduced motion. Desde 10/11/2026 o aviso de entrada só aparece na primeira visita ou quando o texto dele muda (`node --test test/aviso-inicial.test.mjs`; no navegador, `scripts/smoke-outros.cjs`), e o Panorama do dia só abre pelo botão do Mercado (`scripts/smoke-market-popup.cjs`); detalhes em `docs/panorama-horario.md`. Capturas em `CONCEITO_QA_OUTPUT` (padrão `conceito-qa`). Sem armazenamento persistente, a deduplicação vale apenas para a sessão montada; outro navegador ou perfil possui histórico próprio.

- `npm ci`, `npm test`, `npm run build` executam a suíte de lógica e o build.
- Os testes unitários não certificam fórmulas financeiras nem substituem revisão das convenções e das fontes.

## Smoke de navegador (opcional)

O arquivo `scripts/smoke-ui.cjs` exige Playwright instalado no executor e Chromium disponível. Os cinco roteiros abaixo rodam no CI (job `smoke` de `cotacoes-ci.yml`, com Chromium do Playwright 1.63.0); o de petróleo (`smoke-oil-eia`) fica de fora porque depende do arquivo `public/oil.json`, gerado só no deploy.

1. Execute o build com a base de dados apontando para a própria origem (`VITE_DATA_BASE=http://127.0.0.1:8768 npm run build`; sem isso o histórico central não carrega e Mês/Ano ficam em "—") e sirva `dist` em `http://127.0.0.1:8768` (por exemplo, `python -m http.server 8768 --bind 127.0.0.1 --directory dist`).
2. Execute `node scripts/smoke-ui.cjs` no mesmo executor. `SMOKE_BASE_URL` permite mudar a origem e `CHROMIUM_PATH` selecionar um executável já instalado.

O smoke intercepta dados financeiros com fixtures sintéticas, bloqueia chamadas externas, e verifica abas, carregamento tardio, teclado em gráficos, modal/Escape, Voltar/Avançar e link direto do calendário (#cenarios/calendario). Ele não confere cotações reais nem resultados financeiros. Somente um resultado completo de sucesso conta como teste executado.

Roteiros disponíveis: `smoke-ui`, `smoke-market-table`, `smoke-market-workspace`, `smoke-market-followup` e `smoke-ux`. Os cinco passam contra a interface atual (terminal). Os roteiros usam o canal `msedge` do Playwright por padrão; `SMOKE_CHANNEL=chromium` usa o Chromium do Playwright (é o que o CI faz).


## Proteção das cotações atuais

A coleta e o navegador compartilham `src/quoteSafety.js`. Antes de aceitar um preço, verificam campos numéricos obrigatórios, máxima/mínima, compra/venda, horário futuro e faixas amplas de segurança: USD/BRL 2–12, EUR/BRL 2–14, JPY/BRL 0,01–0,10 e CNH/BRL 0,30–2,50. USD/CNH é validado como a ponta do cruzamento, não como uma taxa em reais. Essas faixas são barreiras de integridade; não certificam a exatidão de um preço dentro delas.

Uma atualização rejeitada mantém apenas a última referência que também passe nas verificações, com horário original e aviso. Sem referência anterior válida, o par fica indisponível. Outras moedas continuam atualizando. O cruzamento CNH é preservado separadamente: uma ponta rejeitada não pode ser misturada com uma ponta nova. Valores retidos não acrescentam pontos ao intraday. Fontes, fórmula do CNH, defasagem entre as pontas e histórico diário não são alterados por esta proteção.

Execute `node --test test/quote-safety.test.mjs` para reproduzir os cenários de 5,40 → 54, falhas repetidas, primeira coleta, recuperação, rejeição da ponta USD/CNH, migração de arquivo antigo e campos inválidos. Os testes usam dados sintéticos e não consultam cotações reais.


## Estado da coleta e horário das referências

`dataHealth.js` separa a tentativa de leitura no navegador (`checkedAt`), a última leitura com dados válidos (`lastSuccessAt`), a geração do arquivo e o horário original das cotações. O cabeçalho e Configurações usam a mesma avaliação do câmbio. Ler um arquivo novo não torna recente uma cotação antiga. Retenção e falhas parciais prevalecem sobre a geração recente do arquivo. Os detalhes de Configurações mostram as datas; uma consulta direta não é rotulada como arquivo gerado.

Nas coletas de dias úteis, o relógio de atraso exclui sábado e domingo de Brasília, mantendo o atraso já existente e retomando a contagem na segunda. Os limites e os agendamentos não mudam. Não são presumidos feriados ou calendários de publicação específicos de cada país. A idade factual das cotações continua usando o limite existente de dez minutos, inclusive no fim de semana, sem declarar mercado aberto ou fechado.

Para indicadores periódicos ou taxas em vigor (por exemplo, Selic e IPCA), o estado da coleta considera os metadados do arquivo e suas falhas, sem inferir atraso apenas porque a última observação é antiga. “Sem alerta” significa ausência de falha informada e arquivo dentro do prazo; a referência permanece indicada no painel correspondente.

Regressão: `node --test test/data-health.test.mjs test/terminal.test.mjs`; testes de leitura em `test/health-refresh.test.mjs`. O smoke `smoke-data-health.cjs` confere os estados e as datas no build, com dados sintéticos.

## Alertas de câmbio e permissão

`node --test test/alerta-variacao.test.mjs test/alerta-notificacao.test.mjs test/quote-freshness.test.mjs` verifica, sem navegador ou rede, o cálculo e o componente React com APIs de notificação simuladas. Cobre convite mesmo sem alerta, clique explícito, escolha adiada, bloqueio, liberação externa ao retornar ao app, ausência de suporte, falha e nova tentativa, envio pendente, cliques repetidos, dispensa concorrente, deduplicação por moeda/sentido/dia e migração do estado antigo. Não abre prompts nem envia notificações reais. Regressões de envelhecimento verificam revalidação na autorização tardia, no retry e após aguardar o service worker: a cotação pode passar de 9m59s para 10m01s ou mudar de dia em Brasília sem gerar envio ou consumo da deduplicação. Uma atualização mais recente substitui o texto pendente; reversão, dispensa e desmontagem bloqueiam o despacho ainda não iniciado.

O limiar permanece estritamente maior que ±0,30%, agora contra o fechamento anterior da fonte e usando o mesmo percentual do Δ dia da tabela. A base é `bid - varBid`, validada contra `pctChange` com tolerância de 0,005 ponto percentual para arredondamento. Sem campos coerentes, não há alerta. Não depende do intraday; mantém o início às 9h de Brasília. Usa a base da própria fonte após feriados e fins de semana, sem inventar data/hora para esse fechamento. Dados com mais de dez minutos, retidos ou de reserva não disparam alertas atuais. O navegador lê os dados enquanto o app está visível; não existe push de servidor para segundo plano/app fechado e movimentos revertidos durante a ausência não são reconstruídos.

`notificado` do formato anterior não comprovava envio e não bloqueia uma nova tentativa. `sistemaEnviadoEm` só é gravado após a API do navegador aceitar o envio; isso não comprova exibição pelo sistema operacional nem leitura. Dispensas existentes são mantidas. A primeira abertura após esta correção pode reenviar uma vez um alerta antigo ainda ativo e não dispensado. Sem armazenamento, a deduplicação vale só para a montagem atual; outras abas/perfis não possuem garantia de exclusão mútua.

O roteiro `scripts/smoke-alerta.cjs` preserva a verificação de dispensa separada do convite de permissão. Em 07/11/2026, a tentativa local parou no lançamento do Chromium por restrição de sockets do executor, antes de abrir uma página. O CI precisa executar o smoke e produzir capturas do candidato final; não há aprovação visual local nem teste de entrega real em dispositivos.

## Conta Garantida

`node --test test/conta-garantida*.test.mjs` verifica utilização única e lançamentos por data, amortização, reutilização, dias reais e úteis, feriados informados, meses, IOF sobre saldos e acréscimos, referências e bloqueios tributários, erros e fluxo React sem navegador. Juros e IOF são pagos à parte, nunca capitalizados; o motor rejeita encargos incorporados. O caso R$ 100 mil, dez dias, 3% a.m. proporcional/30 e IOF padrão resulta em R$ 1.000 de juros + R$ 462 de IOF.

Os testes de interface cobrem troca de modos, repetição de edição/adição/remoção, resultado inválido sem dados antigos, Simples, feriados, paginação, labels/IDs e rota de busca. São testes React em memória, não smoke visual. Não foi usado servidor/socket/preview/fixture Python nem feita publicação. Convenções e limites: `../docs/conta-garantida.md`.

## Aparência manual e automática

`node --test test/system-theme.test.mjs test/theme-control.test.mjs` cobre escolha Claro/Escuro/Automático, persistência, prioridade sobre o sistema, retorno ao automático, sincronia entre abas, armazenamento bloqueado, limpeza de listeners, primeiro paint, foco, Escape e dispensa do seletor. Sem armazenamento disponível, a escolha vale apenas na visita atual.

No preview de desenvolvimento, `test/fixtures/theme-responsive.html` renderiza o app real em um iframe com larguras selecionáveis de 320, 390, 768, 1024 e 1440 px. É um ensaio de layout, não emulação de toque ou dispositivo. Verifique o botão em Mercado e nas demais seções, troca de tema com entrada de calculadora preservada, reabertura/reload, opção Automático, teclado e ausência de corte no menu e nas abas. O arquivo não faz parte do build publicado.

## Cartões e navegação setorial

`node --test test/central-history.test.mjs test/central-ui.test.mjs test/sector-folders-ci.test.mjs` confere os cartões, as imagens locais dos onze setores e 68 subsetores, o limite de 6 MiB dos atlas, o contexto independente de cada entrada do histórico e o verificador de evidências. Origem e ordem das fotos: `public/sector-images/README.md`. Os testes do verificador usam arquivos sintéticos e não certificam navegação real.

No CI, `FOLDERS_QA_OUTPUT="$RUNNER_TEMP/qa-universal/folders" node scripts/smoke-sector-folders.cjs` testa 320/390/768/1440 px nos temas claro/escuro. Cobre pasta, estudo, seletor, busca sem acentos, estado vazio, limpeza, caminho, Voltar/Avançar, recarga do estudo e da busca restaurada, foco, transbordamento, redução de movimento, insumos e rota inválida. As chamadas para outras origens são bloqueadas; não há publicação ou alteração de fontes.

O mesmo ensaio verifica carregamento e dimensões das imagens. Em 1440 px escuro, percorre e captura os 68 subsetores; em 390 px, captura também TIC nos dois temas. A busca mantém a lista compacta, sem fotografias.

`node scripts/verify-sector-folders.cjs "$RUNNER_TEMP/qa-universal/folders"` exige oito resultados completos, ausência de erros de página e 24 capturas não vazias. Ausência de relatório, combinação duplicada, recarga não comprovada ou captura ausente bloqueia o job. Os smokes de estudos e navegação continuam ativos. A matriz existente de 40 cenários de calculadoras e dois cabeçalhos Setores320 não foi substituída. O CI e a revisão independente das capturas do candidato integrado precisam concluir antes da publicação; testes unitários e build locais não substituem esses gates.

## Intraday: amostras, não barras garantidas

`node --test test/intraday-presentation.test.mjs test/quote-freshness.test.mjs test/refresh.test.mjs` verifica uma amostra sem percentual inventado, duas amostras com variação desde a primeira, zero verdadeiro, ausência de dados, horário original separado da geração do arquivo, envelhecimento e recuperação. O aviso de amostra antiga aplica-se apenas ao dia atual em Brasília; consultar uma data histórica não significa atraso do preço atual.

`node scripts/smoke-intraday-state.cjs` usa fixtures sintéticas e `SMOKE_BASE_URL` para verificar detalhe e comparador em 390/1280 px, navegador em Tokyo/UTC, avisos, horários, retenção após erro, recuperação e Escape. `INTRADAY_QA_OUTPUT` seleciona a pasta de capturas. O lançamento local de Chromium em 09/11/2026 foi bloqueado por `socket() failed: Operation not permitted`, antes de abrir página, inclusive na tentativa com elevação. Isso não equivale a smoke aprovado; exigir CI e revisão das capturas antes de publicar.

## Cobertura, gerados conferidos e triagem de smokes (onda 2, 15/12/2026)

- **Cobertura (S9):** `npm run coverage` roda a suíte com o `c8` (texto no terminal, HTML em `coverage/`, ignorado pelo git). Sem limite mínimo nesta fase: primeiro medir, depois decidir o piso. Publicar o relatório como artefato do CI exige passo novo no workflow (Mac/página do GitHub).
- **Testes de UI de verdade (S9):** `test/helpers/renderJsx.mjs` monta um `.jsx` real (esbuild + `vm` + `hookRenderer`) para os testes lerem a tela, não o código-fonte. Primeira conversão: `test/acc-aprender.test.mjs` substitui o regex que lia `Aprender.jsx` como texto; a prova do vermelho (apagar `{c.fluxo && <LearnFlow f={c.fluxo} />}` e ver o teste falhar) foi feita em 15/12/2026. Próxima conversão da fila: `nav-order.test.mjs`, mapeando as dependências do `Nav.jsx` antes.
- **Gerados conferidos (S12):** `npm test` começa com `npm run check:generated` — `--check` dos quatro geradores (M&A, estudos setoriais, conhecimento setorial, busca) mais o manifesto/índice de M&A (S10). Como o CI roda `npm test` antes do build, divergência entre fonte e gerado quebra o CI em vez de ser escondida pelo `prebuild` que regenera tudo. Se o `--check` falhar, rode o gerador indicado na mensagem e commite o resultado junto.
- **Triagem de smokes (S9):** dos 91 `scripts/smoke*.cjs`, 15 não aparecem nominalmente nos workflows. Nove são ajudantes chamados por smokes que rodam no CI (`alongamento`, `aprender-disclosures`, `bndes-executivo` e `bndes-executivo-check` via workspace, `calculator-matrix`, `cpr-classificacoes`, `cpr-preview`, `discount-iof` via published, `theme-seed`, `launch`). Cinco são manuais com motivo registrado em `test/smoke-triagem.test.mjs`: `oil-eia` depende de `public/oil.json` (só no deploy); `giro-praca`, `inadimplencia`, `operacao-di` e `rpn-dock` aguardam entrada no workflow do CI (passo no Mac — antes, trocar o canal `msedge` fixo do `inadimplencia` por `smoke-launch`). O teste de triagem quebra se nascer smoke sem destino.
- **Peso do repo (S13):** `table-qa/`, `popup-qa/`, `conceito-qa/`, `__pycache__/` e `*.pyc` entraram no `.gitignore`; tirar as cópias já versionadas (48 arquivos) exige `git rm -r --cached` num clone com push (Mac), porque a integração do GitHub não apaga em lote. `docs/bndes-executivo-qa/` continua versionado: dois documentos de entrega citam a pasta. Git LFS só daqui para frente, sem reescrever histórico, e só junto com `lfs: true` nos checkouts dos workflows — ligar a regra no `.gitattributes` antes disso faria o CI publicar ponteiro LFS como se fosse imagem.
