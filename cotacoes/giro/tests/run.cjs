// Testes locais com dados fictícios e sem dependências externas.
const {execFileSync} = require('node:child_process');
const path = require('node:path');
for (const name of ['painel','orcamento22','financeiro','calendario','pracas','edicao','visita','memoria','comparacao','taxa','regras','exportacao','alternancia23','apresentacao23','cenarios23','prazos23','datas23','operacao27','totais27','selecao28','envio','ciclo-financeiro','mensagem','historico','duracao','cet']) {
  execFileSync(process.execPath,[path.join(__dirname,name+'.cjs')],{stdio:'inherit'});
}
