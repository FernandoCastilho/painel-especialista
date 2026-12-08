# Tabelas públicas consultadas na CPR

- NCM: [Receita Federal / Classif](https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json), 10.516 códigos; referência da origem: vigente em 03/12/2026 (Resolução Gecex nº 926/2026).
- CNAE: [IBGE / CNAE v2 API](https://servicodados.ibge.gov.br/api/v2/cnae/subclasses), versão 2.3, 1.332 subclasses. Referência oficial: [CONCLA / Pesquisa CNAE](https://cnae.ibge.gov.br/).
- Dados obtidos em 03/12/2026. As cópias são carregadas do próprio Painel ao digitar no campo correspondente; não há dependência de CORS, envio do texto digitado às fontes externas ou atualização automática na tela.

Para atualizar as tabelas, baixe os dois JSONs das fontes oficiais, verifique versão e cobertura, execute `node scripts/gerar-classificacoes-cpr.mjs <classif.json> <ibge.json> AAAA-MM-DD` a partir de `cotacoes/` e rode `node --test test/cpr-classificacoes.test.mjs`. Se o IBGE publicar uma versão nova, atualize a versão e a contagem esperada antes de gerar. O gerador rejeita códigos repetidos ou em formato inválido.

O conteúdo identifica produtos e atividades de fontes públicas. Não inclui a lista de elegibilidade de qualquer banco e não determina enquadramento, tributação ou aprovação de CPR.
