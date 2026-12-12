# Cenários > Comércio exterior (12/12/2026)

Nova sub-aba logo depois de Commodities (`#cenarios/comercio-exterior`), aprovada por Fernando em 12/12/2026.

## O que a tela mostra

- Produto escolhido pelo código SH4 ou pelo nome (campo digitável que filtra a lista).
- Frete da importação por porto ou aduana de entrada (URF) e por país de origem: frete em US$/kg (frete ÷ peso líquido), frete % do FOB (frete ÷ FOB), frete total, peso e FOB.
- Exportação do mesmo produto por porto ou aduana de saída e por país de destino: FOB e peso. A fonte pública não traz frete na exportação (o Comex Stat só publica frete, seguro e CIF na importação).
- Filtros digitáveis de porto/aduana e de país. Fonte, período e data de atualização em cada quadro. Ausente aparece como "—", nunca zero.

## Dados

- Fonte: [Comex Stat (MDIC)](https://comexstat.mdic.gov.br/pt/geral), [API](https://api-comexstat.mdic.gov.br/docs). `GET /general/dates/updated` e `POST /general` (sem filtro de produto; `details` heading + urf ou country; métricas FOB, kg e, só na importação, frete).
- Recorte: ano corrente até o último mês publicado; os 300 SH4 de maior FOB importado mais os 100 de maior FOB exportado; em cada produto e fluxo, os 10 maiores portos/aduanas e os 10 maiores países pelo FOB. Tamanho estimado no pior caso (400 produtos): cerca de 0,5 MB.
- Conferência: a soma do detalhamento por porto e por país tem de bater com o total do produto (mesma regra da celulose); diferença é tratada como resposta parcial e a base anterior é preservada.

## Coleta e publicação

- `.github/workflows/comex.yml`: dias 8 e 15 de cada mês, 08h17 de Brasília, e disparo manual. Sem mês novo, só confere a data e mantém a base.
- Publica `comex.json` na branch `comex-data` (mesmo padrão do `swap-data`); a tela lê pelo endereço da coleta central (`VITE_DATA_BASE`, trocando `/data` por `/comex-data`).
- Em falha: a última base continua publicada, marcada como não confirmada; sem base anterior, nada é publicado e a rodada falha.

## Não conferido

- A coleta real não foi executada: o ambiente de desenvolvimento não alcança a API do Comex Stat. Os nomes dos campos `urf` e `country` nas linhas da resposta seguem o padrão do campo `heading` já conferido na celulose, mas não foram vistos numa resposta real. Se divergirem, a primeira rodada falha sem publicar nada e o ajuste é no `parseComexRows`.
- Lint, build, testes de tela e CI rodam no GitHub.
