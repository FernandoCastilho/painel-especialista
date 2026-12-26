# Painel do Especialista

As orientações de `CLAUDE.md` valem também para quem desenvolve via Hermes, Codex ou outro ambiente. As permissões da sessão e do GitHub continuam valendo.

## Caminho de publicação

1. Antes de mexer, veja as propostas abertas no GitHub e a tabela do Painel na nota `Fila entre plataformas` (Obsidian). Se a tela estiver livre, registre sua linha. Se outra plataforma estiver nela, não comece: espere ou pergunte a Fernando quem vai primeiro. Sem acesso à nota, abra a proposta em rascunho logo no começo: ela serve de registro.
2. Abra o ramo a partir da `main` atual, com o nome da plataforma na frente: `claude/`, `chatgpt/`, `codex/`, `muse/`, `hermes/` ou `fernando/`. Outro nome reprova nos testes. Entregue por pull request; o GitHub recusa envio à `main` sem o teste `pode-juntar` aprovado.
3. Rode lint, testes e build em `cotacoes/`. Aguarde os checks da revisão candidata no GitHub e a auditoria independente antes de publicar. Se a revisão mudar, reconfira a aprovação e os checks. Se a `main` andou, atualize o ramo e espere os testes de novo; em conflito no `novidadesRecentes.js`, ficam os itens dos dois lados.
4. Integre só com autorização válida. O GitHub Actions conduz a publicação e a conferência no site. Não trate o merge como entrega: confirme a execução e que a versão certa está no ar. Depois, tire sua linha da tabela.
5. Não use coleta agendada, reexecução de versão antiga ou novo pacote para contornar um bloqueio, nem desligue a trava da `main`: isso só com o Sim de Fernando. Veja [Publicação e calendário de coleta](docs/publicacao-e-calendario.md).

Ao entregar mudanças que a equipe vê no aplicativo, registre-as sob a data da entrega em `cotacoes/src/novidadesRecentes.js`. Inclua as correções em `items`. O `resumo` opcional abastece o aviso de entrada.

## Grafo do código (Graphify enxuta)

Existe um mapa consultável do código deste repositório, gerado pela skill `graphify-codigo-local` (versão enxuta de Fernando, pacote `graphifyy==0.9.133` fixado). Ele serve para se orientar — quem chama quem, onde um componente é usado — antes de reler arquivos um a um.

1. Se a skill `graphify-codigo-local` estiver instalada no seu ambiente, consulte o grafo antes de varrer o repositório para entender estrutura ou impacto. Termo conhecido continua sendo busca simples primeiro, que costuma sair mais barata.
2. O grafo orienta, não decide: antes de editar, leia o código real. Confira a data e o commit do grafo; se o ramo principal avançou desde a geração, regenere antes de confiar.
3. Gere e guarde o grafo sempre fora do repositório, numa pasta da máquina onde você está rodando. Nunca grave `graphify-out/` nem `graph.json` dentro do projeto, nunca versione o grafo e nunca o envie para fora. Em ambiente de nuvem, não presuma acesso a pastas do Mac de Fernando (como `/tmp` dele): use a pasta temporária do seu próprio ambiente.
4. Só código entra no grafo: documentos, dados, planilhas e segredos ficam fora. Proibido usar hooks, watch, serviço hospedado ou qualquer `graphify install`. A skill oficial do Graphify foi reprovada em exame de segurança; só a versão enxuta vale.
5. Se a skill não estiver instalada no seu ambiente, siga com a busca normal e avise no relato. Não instale nada por conta própria: instalação em plataforma e troca de versão do pacote exigem exame e o Sim de Fernando.
