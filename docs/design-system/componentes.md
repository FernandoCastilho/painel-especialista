# Componentes do Painel do Especialista

[Design do projeto](../../DESIGN.md) · [Catálogo visual](index.html)

Para criar uma tela, comece pela peça que já resolve a mesma tarefa. Para alterar o Capital de Giro, identifique primeiro se a mudança pertence ao Painel ou ao simulador.

## Onde alterar

| Quero alterar | Arquivo de referência | O que ele controla |
| --- | --- | --- |
| Tema das telas, menus e janelas | [systemTheme.js](../../cotacoes/src/systemTheme.js) e [Paleta.css](../../cotacoes/src/Paleta.css) | A preferência de tema e as cores por função |
| Categoria ou atalho de uma calculadora | [calculatorGroups.js](../../cotacoes/src/calculatorGroups.js) e [Calculadora.jsx](../../cotacoes/src/Calculadora.jsx) | Nome, grupo, busca e abertura pelo endereço |
| Página de cálculo em React | [ContaGarantida.jsx](../../cotacoes/src/ContaGarantida.jsx) e [CalculatorLayout.css](../../cotacoes/src/CalculatorLayout.css) | Cabeçalho, botão de voltar, títulos e largura útil |
| Dados, encargos e resultados dentro do Giro | [index.html](../../cotacoes/giro/dist/index.html) e [cartoes27.css](../../cotacoes/giro/dist/cartoes27.css) | Ordem, conteúdo e disposição dos cartões |
| Giro dentro do Painel | [CapitalDeGiro.jsx](../../cotacoes/src/CapitalDeGiro.jsx) e [GiroIntegrado.css](../../cotacoes/src/GiroIntegrado.css) | Altura livre entre os menus, tema, busca e apresentação |

### Uma paleta para o Painel inteiro

D9 (21/12/2026): preto e âmbar em todas as telas, calculadoras incluídas, sem exceção por aba. O tema geral fica em `html[data-theme]` e as cores por função em [Paleta.css](../../cotacoes/src/Paleta.css). No claro, texto, links e foco usam o âmbar escuro `#865500`; o âmbar vivo `#FFB000` é superfície com texto preto.

Use `setThemePreference` para a escolha entre claro, escuro e automático. Use `setThemeOverride` em uma exibição temporária, como a apresentação, e libere a substituição ao sair. A preferência do usuário permanece guardada.

### Capital de Giro

O simulador abre em um documento local isolado (`iframe`). As variáveis `--p-*` do Painel ficam no documento externo. Dentro do Giro, use as variáveis `--cg-*` de [giro23.css](../../cotacoes/giro/dist/giro23.css) e confira as redefinições posteriores em [cartoes27.css](../../cotacoes/giro/dist/cartoes27.css) e [interacao28.css](../../cotacoes/giro/dist/interacao28.css).

Ao mudar uma cor compartilhada, confira o mesmo papel nos dois documentos. O fundo do cartão usa `--p-card` no Painel e `--cg-panel` no Giro. Na calculadora de Giro, o resultado (`#results27`) é preto e âmbar no escuro (`--cg-hero`); no claro, o fundo é branco e a parcela aparece em âmbar escuro (`--cg-link` `#865500`).

## Formulários e resultados em React

| Peça | Como usar |
| --- | --- |
| [CalcBack](../../cotacoes/src/CalcBack.jsx) | Passe `onBack` para voltar ao catálogo. Sem essa ação, a seta fica oculta. |
| [MoneyInput](../../cotacoes/src/MoneyInput.jsx) | Recebe o valor como texto. Seleciona o conteúdo ao ganhar foco e aplica o formato brasileiro ao sair. O prefixo padrão é R$. |
| [PracaContratoBusca](../../cotacoes/src/PracaContratoBusca.jsx) | Passe `id`, `value` e `onChange`. A pessoa digita para filtrar, navega com as setas, confirma com Enter e fecha com Esc. A seleção devolve o identificador da praça. |
| [CalculatorHelp](../../cotacoes/src/CalculatorHelp.jsx) | Coloque a explicação em uma ajuda com título. Ao fechar com Esc, o foco volta ao botão. |
| [ExpandablePanel](../../cotacoes/src/ExpandablePanel.jsx) | Use `title` como nome e `heading` para o título numerado. A ampliação abre o conteúdo uma única vez, em diálogo. |
| [Roteiro.jsx](../../cotacoes/src/Roteiro.jsx) | Use `step` para numerar o título. `Resultado` agrupa a saída, `Respostas` reúne os indicadores e `ComposicaoDoCusto` detalha os valores. |

### Exemplo de campo monetário

Exemplo para uma tela em `cotacoes/src/`. O [validador](../../cotacoes/src/moneyInput.js) preserva o texto inválido para correção. Cada campo recebe um identificador próprio.

```jsx
import { useId } from 'react'
import MoneyInput from './MoneyInput.jsx'
import { parseMoneyInput } from './moneyInput.js'

export function ValorSolicitado({ valor, onChange }) {
  const id = useId()
  const leitura = parseMoneyInput(valor)
  return (
    <div className="cx-field">
      <label htmlFor={id}>Valor solicitado (R$)</label>
      <MoneyInput
        id={id}
        value={valor}
        onChange={onChange}
        aria-invalid={!leitura.ok}
        aria-describedby={leitura.ok ? undefined : id + '-erro'}
      />
      {!leitura.ok && <p className="cx-error" id={id + '-erro'}>{leitura.error}</p>}
    </div>
  )
}
```

A rotina devolve `{ ok: true, value }` para um valor válido. Use o número na conta e o texto formatado na tela. Para `250000`, o campo mostra `250.000,00` ao perder o foco.

## Leitura e interação

- **Ações.** Reserve o âmbar vivo, com texto preto, para a ação principal. Para uma ação secundária, use `.cx-action` em um botão com texto. O [estilo compartilhado](../../cotacoes/src/CalcUnificado.css) define o contorno, a altura de toque e o comportamento ao passar o mouse. Use `disabled` quando a ação estiver indisponível.
- **Números.** Nas calculadoras, use duas casas decimais e indique o período da taxa. [format.js](../../cotacoes/src/format.js) fornece `nf` para números, `cetPct` para CET já expresso em percentual e `dmy` para datas. Acrescente a unidade no rótulo ou no valor. Use algarismos de largura fixa nas colunas.
- **Tabelas.** Identifique cabeçalhos com `scope="col"` ou `scope="row"`. Em telas estreitas, mantenha os rótulos visíveis e a rolagem dentro do quadro. Veja [CalculatorStandard.css](../../cotacoes/src/CalculatorStandard.css) e a [grade do Finame](../../cotacoes/src/FinameCenarios.css).
- **Foco e seleção.** O contorno indica onde está o teclado. O destaque temporário acompanha o mouse ou o foco. A escolha confirmada permanece visível quando o ponteiro sai. Use `aria-pressed` em botões de alternância e o estado marcado de um botão de opção para prazos.
- **Avisos.** Associe a mensagem ao campo com `aria-describedby`. Para atualizações automáticas, anuncie apenas o resumo em `role="status"`. No Giro, `#totalsLive` informa total pago e valor líquido.
- **Movimento.** Respeite a preferência por redução de movimento. [Movimento.css](../../cotacoes/src/Movimento.css) e [interacao28.css](../../cotacoes/giro/dist/interacao28.css) condicionam as transições à preferência do dispositivo.

## Jornada do Giro

1. **Simular.** Mostre Dados da operação, Encargos e custos e Resultado da simulação, nessa ordem. O resultado reúne parcela, total pago, CET anual, valor líquido e composição do custo.
2. **Comparar prazos.** A [tabela](../../cotacoes/giro/dist/prazos23.js) começa aberta. A seleção exibe o efeito na parcela e nos juros totais, preservando o prazo digitado.
3. **Editar parcelas.** O [editor](../../cotacoes/giro/dist/editor.js) abre na própria célula por toque, teclado ou clique duplo. Enter confirma e Esc cancela. A mudança de vencimento pode atingir só a parcela atual ou incluir as seguintes.
4. **Comparar cenários.** A [comparação](../../cotacoes/giro/dist/scenarios.js) mantém as colunas na ordem em que foram criadas, sem reordenar por custo. Os nomes dos cenários permanecem ligados às respectivas simulações. O [destaque das colunas](../../cotacoes/giro/dist/selecao28.js) funciona com ponteiro e teclado.

## Tipografia e tamanhos

Use as variáveis de [tipografia.css](../../cotacoes/giro/dist/tipografia.css) no Painel e no documento do Giro. Aplique `--fonte-texto` (Inter) a textos, campos e controles. Reserve `--fonte-titulo` (Inter) para títulos grandes e valores em destaque. Nas cotações de Mercado, mantenha `--mono` com JetBrains Mono Variable, incluída no aplicativo por [Fonts.css](../../cotacoes/src/Fonts.css).

O navegador só usa as fontes Inter quando tem acesso à instalação local. Sem elas, procura Arial e depois uma fonte do sistema. Para verificar qual fonte apareceu de fato no Chrome, inspecione o elemento e consulte **Computed → Rendered Fonts**. Repita a verificação dentro do Giro, inclusive nos campos e no valor da parcela.

| Área | Comportamento da tela |
| --- | --- |
| Calculadora padrão | Área central até 1.366 px. O título `.cx-title` varia de 1,5 a 1,75 rem e passa a 1,375 rem até 699 px. |
| Cartões do Giro | A partir de 1.000 px, três colunas. De 761 a 999 px, duas colunas e resultado abaixo. Até 760 px, uma coluna. Essas medidas se referem à largura interna do simulador. |
| Campos do Giro | [integracao.css](../../cotacoes/giro/dist/integracao.css) define `--ctrl` em 44 px em qualquer largura. |
| Botões do Giro | Pelo menos 44 px de altura, inclusive os títulos dos quadros. No notebook, só as linhas da tabela de prazos ficam mais baixas, para a comparação caber na tela. |

## Apresentação e impressão

No [modo Apresentar do Painel](../../cotacoes/src/ApresentarCalculadora.jsx), o slide alterna entre **Dados** e **Resultado**. O Giro reutiliza os valores exibidos pela calculadora. Alterações no slide ficam separadas da visita.

Para compartilhar ou imprimir, o [Giro](../../cotacoes/giro/dist/present.js) oferece **PDF resumido** e **PDF com parcelas**. Preserve o fundo claro das páginas, o texto escuro e a identificação das unidades. O [rascunho de e-mail](../../cotacoes/giro/dist/envio.js) usa os cenários da apresentação.
