import { nf, nbr5891 } from './format.js'

export const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const num = v => nf(v, 2) // na comparação e nas parcelas, sem repetir o R$ em cada valor
export const pct = (v, d = 2) => `${nf(nbr5891(v, d), d)}%` // NBR 5891 (Res. CMN 4.881, art. 4º, par. único)
export const notaDoCusto = (valor, resultado) => { const custo = resultado.total - resultado.liberado; return custo > 0 ? `${pct(100 * valor / custo)} do custo` : null }
export const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')
export const data = (d) => d.toLocaleDateString('pt-BR')

// Calculadoras › BNDES Finame Materiais: condições do produto (prazo, carência, custo financeiro, taxas), resultado e fluxo
// parcela a parcela. O custo financeiro vem do painel: TFC ou TFB da faixa de prazo (aba BNDES). TLP exigível tem projeção própria.
// As explicações ficam no "?" ao lado de cada rótulo; na tela só os valores.
// Valores que já vêm preenchidos (pedido do Fernando, 18/11/2026): operação de R$ 1.000.000,00, 48 meses de prazo e 3 de carência.
// Visual do Capital de Giro (Fernando, 28/12/2026): Dados da operação, Encargos e custos e Resultado; depois a comparação de cenários,
// o fluxo, as parcelas e as regras, em quadros que abrem e fecham. Os três primeiros são do cenário aberto; a comparação edita todos.
// Os envios (e-mail e WhatsApp) ficam em dois ícones no cabeçalho da central, preenchidos daqui.
// Só ordem, nomes e apresentação: os números são os mesmos que a conta já devolvia. Tela limpa (21/11/2026): explicações no "?".
// Textos das linhas Finame BK e Brasil Soberano (26/11/2026); Materiais e Veículos mantêm os textos de antes.
export const TEXTO_LINHA = {
  'bk-maquinas': {
    valor: 'Valor das máquinas',
    dicaValor: 'Máquinas, equipamentos, sistemas industriais, componentes e bens de informática e automação nacionais, credenciados no CFI do BNDES.',
    limites: 'até 100% dos itens. A página do produto (lida em 26/11/2026) não traz teto por operação nem por cliente; confirme com o agente.',
    prazo: 'até 120 meses, com até 24 de carência (12 com TFB). Juros exigíveis na carência; depois, SAC mensal com juros junto do principal.',
    taxa: 'custo financeiro + taxa do BNDES (0,75% a.a. para investimento no Norte ou Nordeste; 0,95% a.a. nas demais regiões, para qualquer porte) + spread da instituição financeira, negociado. Para máquinas e equipamentos o BNDES aceita TFB, TFBD, TLP, Taxa LCD, Taxa Pré FAT ou Taxa Pré FAT MPME; esta linha oferece TFB, Pré 5, Pré 3 (só MPME), TLP e Taxa LCD, sem a TFBD, que não é operado nesta instituição. A TFC, pedida na sugestão de 23/11/2026, não é aceita pelo BNDES para máquinas. TFB com a taxa do painel; Pré 5 e Pré 3 com a taxa da proposta do agente (o painel ainda não coleta a Pré FAT); TLP e Taxa LCD com a taxa do painel mais o índice projetado pelo Focus (editável). Página do produto BNDES Finame BK Aquisição e Comercialização, lida em 26/11/2026.',
    porte: '0,75% a.a. para investimento no Norte ou Nordeste e 0,95% a.a. nas demais regiões, para qualquer porte (página do produto em 26/11/2026). O porte também define se a Pré 3 vale. Editável.',
  },
  'brasil-soberano-bk': {
    valor: 'Valor dos bens',
    dicaValor: 'Bens de capital novos, nacionais e credenciados no CFI do BNDES, comprados a partir de 24/03/2026.',
    quemPede: 'empresas de todos os portes enquadradas no Plano Brasil Soberano; operação indireta, por agente financeiro credenciado, que confere o enquadramento.',
    limites: 'até 100% dos itens e até R$ 50 milhões por cliente final, todos os portes. Acima do teto, a calculadora só avisa.',
    prazo: 'até 60 meses, com até 12 de carência, sem capitalização de juros: na carência os juros são pagos a cada trimestre ou semestre; depois, SAC mensal com juros junto do principal. Prazo e carência vêm da página da modalidade lida pelo buscador em 26/11/2026 (a página não abriu nesta rede); confirme com o agente.',
    taxa: 'custo fixo de 8% a.a. (3% a.a. para empresas de minerais críticos, AIT) + taxa do BNDES de 1,5% a.a. + taxa do agente prefixada, com teto de 5% a.a. (Resolução CMN nº 5.336/2026). Taxa final de 9,6% a 15,1% a.a. nos demais setores. Perguntas e Respostas do Plano Brasil Soberano Competitividade, lidas em 26/11/2026.',
    porte: 'Taxa do BNDES de 1,5% a.a. para todos os portes (Perguntas e Respostas do programa, lidas em 26/11/2026).',
    agente: '; neste programa ela é prefixada e tem teto de 5% a.a. (Resolução CMN nº 5.336/2026)',
  },
  'bndes-giro': {
    valor: 'Valor do crédito',
    dicaValor: 'Capital de giro isolado com recursos do BNDES, sem vinculação a projeto de investimento nem a nota fiscal de bem.',
    quemPede: 'empresas com receita de até R$ 300 milhões por ano, por agente financeiro credenciado, que confere porte, limite e enquadramento vigentes na proposta; operação indireta.',
    limites: 'até 100% do valor solicitado nesta simulação. Limite por operação e por cliente não é presumido aqui: confirme na proposta do agente antes de cotar.',
    prazo: 'até 60 meses, com até 24 de carência (12 com TFB). Juros exigíveis na carência; depois, SAC mensal com juros junto do principal.',
    taxa: 'custo financeiro (TFB, TLP exigível ou Selic + LCD) + taxa do BNDES (1,35% a.a., ou 0,95% a.a. no Norte e Nordeste) + spread da instituição financeira, negociado. TFB com a taxa do painel; TLP e Taxa LCD com a taxa do painel mais o índice projetado pelo Focus (editável). Sem TFC, Pré FAT, TFBD nem custo fixo do Brasil Soberano nesta linha.',
    porte: '1,35% a.a., ou 0,95% a.a. para MPME no Norte e Nordeste (página do BNDES Crédito Pequenas e Médias Empresas, lida em 26/12/2026). A linha atende empresas com receita de até R$ 300 milhões por ano. Editável: vale a taxa da proposta do agente.',
  },
}
// Pré 5 e Pré 3 não têm cotação no painel: a taxa digitada não se perde ao mudar prazo ou porte.
export const SEM_COTACAO = new Set(['pre5', 'pre3'])
export const CUSTOS_INLINE = ['tfc', 'tfb', 'pre5', 'pre3', 'cf']
