# Trava do painel ("Fredix está fora do ar")

## O que é

Um interruptor que fecha o painel para todo mundo e mostra a tela
"Fredix está fora do ar" no lugar do conteúdo. A trava é uma chave num
arquivo JSON lido quando o painel abre; não é uma barreira de segurança —
o controle real de acesso continua sendo o portão por e-mail.

## Como funciona

- `cotacoes/public/manutencao.json` guarda o estado:
  `{"travado": true|false, "mensagem": "Fredix está fora do ar", "atualizadoEm": "..."}`.
- `cotacoes/src/main.jsx` lê esse arquivo antes de montar o App. Se `travado`
  for `true`, mostra só a tela de trava (`cotacoes/src/TelaTrava.jsx`) e não
  monta o App — nenhuma busca de dados acontece.
- O painel é um SPA com um só ponto de entrada, então a trava vale para todos
  os links diretos (inclusive a calculadora) e para a TV.
- Abas já abertas re-verificam a cada 5 minutos e ao voltar o foco: se o
  painel for travado com a aba aberta, ela trava sozinha; se for destravado,
  ela recarrega e abre.
- Se a leitura do arquivo falhar (sem rede, por exemplo), o painel abre
  normalmente (fail open) e registra um aviso no console.
- A coleta agendada continua rodando por trás: quando destravar, os dados já
  estão atualizados.
- Os arquivos brutos de dados (JSONs) continuam acessíveis pelo endereço
  direto — a trava fecha a exibição do painel, não os arquivos.

## Como travar e destravar

1. **Botão no GitHub (recomendado):** repositório → aba Actions →
   workflow "Travar painel" → Run workflow → escolher `travar` ou `destravar`.
   O site atualiza em cerca de 15 minutos: o push dispara o deploy, que roda
   a suíte de testes antes de publicar. Esta trava fecha o painel; a que protege o
   código é outra: veja "Trava da main" em `publicacao-e-calendario.md`.
2. **Pedindo ao Nexo:** "trava o painel" / "destrava o painel".

## Quem fica de fora

Todo mundo, inclusive o Fernando: não há código secreto nem bypass — o
repositório é público, então nada fixo no código seria segredo. Para voltar
a entrar, é preciso destravar pelo botão ou pelo Nexo.

## Arquivos

- `cotacoes/public/manutencao.json` — estado da trava.
- `cotacoes/src/travaPainel.js` — leitura do estado (fail open).
- `cotacoes/src/TelaTrava.jsx` — tela de trava.
- `cotacoes/src/main.jsx` — verificação no boot.
- `cotacoes/test/trava-painel.test.mjs` — testes.
- `.github/workflows/travar-painel.yml` — botão travar/destravar (criado pelo
  site do GitHub; a API do GitHub App não grava em `.github/workflows/`).
