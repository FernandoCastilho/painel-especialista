// E-mail executivo do BNDES Finame em arquivo do Outlook (.eml), pedido do Fernando em 23/11/2026.
// Formato profissional (11/12/2026, mesmo formato do e-mail do Capital de Giro): saudação, abertura com a
// recomendação do cenário escolhido, resumo da operação, grade de cenários (cenários em colunas, itens em
// linhas, como na simulação) e, no fim, o cronograma do cenário escolhido. Só apresentação: todos os números
// vêm prontos do cálculo da tela (cada cenário já calculado). O arquivo .eml não tem limite de tamanho, ao
// contrário do endereço de rascunho do Outlook na web — por isso o cronograma do cenário escolhido vai
// completo no arquivo, sem o resumo + colar do deeplink.
import { html, montarEml, nomeDeArquivo } from './emlOutlook.js'

const brl = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const taxa = v => Number.isFinite(v) ? `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% a.a.` : '—'
const dmy = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : (iso || '—')
const meses = n => `${n} ${n === 1 ? 'mês' : 'meses'}`
const SIGLAS = { pre5: 'Pré 5', pre3: 'Pré 3', cf: 'Custo fixo' }
const sigla = custo => SIGLAS[custo] ?? String(custo || '').toUpperCase()
const rotuloCusto = custo => custo === 'cf' ? 'Brasil Soberano' : sigla(custo)
const cetAnual = item => typeof item.cet === 'number' ? item.cet : item.cet?.anual ?? null
const liquidoTexto = item => Number.isFinite(item.liquido) ? brl(item.liquido) : '—'
// Juros da tela: com custo pós-fixado, a linha soma a correção do saldo e muda de nome.
const jurosRotulo = itens => itens.some(item => item.correcao) ? 'Juros e correção' : 'Juros totais'
const jurosTexto = item => Number.isFinite(item.juros) ? brl(item.juros + (item.correcao || 0)) : '—'
// Diferença do total para o cenário 1, igual à linha da tela. Sem o cenário 1 no e-mail, ou com um cenário só, não há linha.
const diferencaPara = itens => {
  const base = itens.length > 1 ? itens.find(item => item.numero === 1) : null
  if (!base) return null
  return item => {
    if (item === base) return 'base'
    const diferenca = Math.round((item.total - base.total) * 100) / 100
    return diferenca === 0 ? brl(0) : `${diferenca < 0 ? '−' : '+'} ${brl(Math.abs(diferenca))}`
  }
}
const custoTexto = item => `${rotuloCusto(item.custo)} ${taxa(item.custoFinanceiro)}`

// Cores do painel: azul-marinho, laranja e cinzas neutros. Estilos em linha, que é o que o Outlook respeita.
const AZUL = '#0b2e63', LARANJA = '#ff6200', TINTA = '#10284c', CINZA = '#5b6b82', LINHA = '#d5dfec', FUNDO = '#f4f7fb'
const fonte = 'font-family:Segoe UI,Arial,Helvetica,sans-serif;'
const celula = (conteudo, { th = false, dir = false, forte = false, fundo = '' } = {}) =>
  `<${th ? 'th' : 'td'} style="${fonte}padding:7px 10px;border-bottom:1px solid ${LINHA};text-align:${dir ? 'right' : 'left'};font-size:13px;color:${th ? CINZA : TINTA};${forte ? 'font-weight:700;' : 'font-weight:400;'}${fundo ? `background:${fundo};` : ''}">${conteudo}</${th ? 'th' : 'td'}>`
const titulo = texto => `<h3 style="${fonte}margin:24px 0 8px;font-size:15px;color:${AZUL};border-left:4px solid ${LARANJA};padding-left:8px;">${html(texto)}</h3>`
const tabela = (cabecalho, linhas) => `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">${cabecalho ? `<tr>${cabecalho}</tr>` : ''}${linhas.join('')}</table>`

const rotuloEcg = itens => itens.some(item => item.fgi?.tipo === 'peac') ? 'ECG à vista (FGI PEAC)' : 'ECG à vista'

// Grade de cenários em texto (corpo do e-mail em texto simples): cenários em colunas, itens em linhas.
// itens: [{ numero, prazo, carencia, custo, custoFinanceiro, taxa, primeiraParcela, total, cet, fgi }] só com os
// cenários calculados; numero é o número do cenário na grade (1, 2, 3...).
export function finameGradeTexto(itens, escolhido) {
  const col = fn => itens.map(fn).join(' | ')
  const comEcg = itens.some(item => item.fgi?.ecg > 0)
  const diferenca = diferencaPara(itens)
  const linhas = [
    `Prazo: ${col(item => meses(item.prazo))}`,
    `Carência: ${col(item => meses(item.carencia))}`,
    `Custo financeiro: ${col(item => custoTexto(item))}`,
    `Taxa final a.a.: ${col(item => taxa(item.taxa))}`,
    `1ª parcela: ${col(item => brl(item.primeiraParcela))}`,
    ...(comEcg ? [`${rotuloEcg(itens)}: ${col(item => item.fgi?.ecg > 0 ? brl(item.fgi.ecg) : '—')}`] : []),
    `Líquido liberado: ${col(liquidoTexto)}`,
    `${jurosRotulo(itens)}: ${col(jurosTexto)}`,
    `Total: ${col(item => brl(item.total))}`,
    ...(diferenca ? [`Diferença para o cenário 1: ${col(diferenca)}`] : []),
    `CET estimado a.a.: ${col(item => taxa(cetAnual(item)))}`,
  ]
  // Sem marcador "menor CET" (14/12/2026): só o escolhido aparece como recomendado, como no Capital de Giro.
  const marcadores = []
  if (marcadores.length) linhas.push(`(${marcadores.join('. ')}.)`)
  return linhas
}

// itens: os cenários calculados da tela (1 ou mais), cada um com o cronograma em `parcelas`.
// base: { valorMateriais, participacao, praca, porte } — resumo da operação. cliente: { nome, empresa, email }.
export function bndesEmlConteudo({ itens, linha = 'Finame Materiais Industrializados', emitidoEm = new Date(), cliente, escolhido = 0, base = {} }) {
  const lista = itens.map((item, i) => ({ ...item, numero: item.numero ?? i + 1 }))
  const a = lista[0]
  const escolhidoItem = lista.find(item => item.numero - 1 === escolhido) ?? a
  const nome = cliente?.nome?.trim() || '[Nome do cliente]'
  const empresa = cliente?.empresa?.trim() || '[empresa]'
  const n = lista.length
  const giro = linha === 'BNDES Giro'
  const rotuloValor = giro ? 'Valor do capital de giro' : 'Valor dos materiais'
  const assunto = `Cotação ${giro ? 'BNDES Giro' : 'BNDES Finame'} - ${brl(base.valorMateriais ?? a.valor)}`
  const valorMateriais = base.valorMateriais ?? a.valor
  const periodicidade = String(escolhidoItem.periodicidade || '').toLowerCase()

  const cab = rotulo => celula(html(rotulo), { th: true }) + lista.map(item => {
    const marcas = []
    const tituloCelula = `Cenário ${item.numero}${marcas.length ? ` · ${marcas.join(' · ')}` : ''}`
    return celula(html(tituloCelula), { th: true, dir: true })
  }).join('')
  const linhaDe = (rotulo, valor, opts = {}) => `<tr>${celula(html(rotulo))}${lista.map(item => celula(html(valor(item)), { dir: true, ...opts })).join('')}</tr>`

  const operacao = tabela('', [
    linhaDe('Linha', () => linha),
    linhaDe(rotuloValor, () => brl(valorMateriais)),
    linhaDe('Valor financiado', item => brl(item.valor)),
    linhaDe('TAC (à vista, na liberação)', item => brl(item.tac)),
    ...(base.participacao != null ? [linhaDe('BNDES financia', () => `${String(base.participacao).replace('.', ',')}%`)] : []),
    ...(base.praca ? [linhaDe('Praça', () => base.praca)] : []),
    ...(base.porte ? [linhaDe('Porte', () => base.porte)] : []),
    linhaDe('Liberação', item => item.liberacao || '—'),
    ...(lista.some(item => item.formalizacao) ? [linhaDe('Formalização', item => item.formalizacao || '—')] : []),
  ])
  const diferenca = diferencaPara(lista)
  const grade = tabela(cab(''), [
    linhaDe('Prazo', item => meses(item.prazo)),
    linhaDe('Carência', item => meses(item.carencia)),
    linhaDe('Custo financeiro', item => custoTexto(item)),
    linhaDe('Taxa final a.a.', item => taxa(item.taxa), { forte: true }),
    linhaDe('1ª parcela', item => brl(item.primeiraParcela)),
    ...(lista.some(item => item.fgi?.ecg > 0) ? [linhaDe(rotuloEcg(lista), item => item.fgi?.ecg > 0 ? brl(item.fgi.ecg) : '—')] : []),
    linhaDe('Líquido liberado', liquidoTexto),
    linhaDe(jurosRotulo(lista), jurosTexto),
    linhaDe('Total', item => brl(item.total), { forte: true }),
    ...(diferenca ? [linhaDe('Diferença para o cenário 1', diferenca)] : []),
    linhaDe('CET estimado a.a.', item => taxa(cetAnual(item))), // Total manda: CET sem destaque, sem selo nem recomendação
  ])
  const condicoes = [
    'O CET estimado inclui juros, TAC e o ECG do FGI quando houver; nos custos pós-fixados, inclui também o índice projetado.',
    giro ? 'IOF PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias), cobrado na liberação e incluído no total e no CET; sem alíquota zero nesta linha.' : 'IOF zero presume recursos FINAME elegíveis (Decreto 6.306/2007, art. 8º, IX); confirme o enquadramento com a instituição na contratação.',
    `Juros da carência pagos na periodicidade${periodicidade ? ` (${periodicidade})` : ''}.`,
    ...(lista.some(item => item.fgi?.tipo === 'peac') ? ['A comissão do FGI PEAC (ECG) vale para o ano da liberação informada: desconto de 40% em 2026, 20% em 2027 e nenhum de 2028 em diante. Se o dinheiro sair em outro ano, o valor muda.'] : []),
    'Valores sujeitos a análise de crédito e às regras do BNDES.',
    'A proposta do agente financeiro prevalece.',
  ]

  // Cronograma: só o cenário escolhido, com o detalhamento completo (mesmo formato de antes, para um cenário só).
  const pagas = item => (item.parcelas || []).filter(p => p.parcela > 0)
  const pagasEscolhido = pagas(escolhidoItem)
  const cabCron = ['Nº', 'Vencimento', 'Juros', 'Amortização', 'Parcela', 'Saldo'].map((r, i) => celula(r, { th: true, dir: i > 1 })).join('')
  const linhasCron = pagasEscolhido.map((p, k) => { const f = k % 2 ? FUNDO : ''; return `<tr>${celula(`${k + 1}${p.carencia ? ' · só juros' : ''}`, { fundo: f })}${celula(dmy(p.vencimento), { fundo: f })}${[p.juros, p.parcela - p.juros, p.parcela, p.saldo].map((v, j) => celula(brl(v), { dir: true, forte: j === 2, fundo: f })).join('')}</tr>` })
  const totalCron = `<tr>${celula('Total', { forte: true })}${celula(`${pagasEscolhido.length} pagamentos`)}${[pagasEscolhido.reduce((t, p) => t + p.juros, 0), pagasEscolhido.reduce((t, p) => t + p.parcela - p.juros, 0), pagasEscolhido.reduce((t, p) => t + p.parcela, 0)].map(v => celula(brl(v), { dir: true, forte: true })).join('')}${celula('')}</tr>`

  const emitido = emitidoEm.toLocaleDateString('pt-BR')
  const abertura = `Segue a cotação ${giro ? 'BNDES Giro' : 'BNDES Finame'} para ${empresa}, com ${n === 1 ? 'um cenário' : `${n} cenários`} para você comparar prazo, carência, custo e custo total.`
  const corpoHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#ffffff;"><tr><td align="center" style="padding:16px;">
<table role="presentation" cellpadding="0" cellspacing="0" width="680" style="max-width:680px;width:100%;border-collapse:collapse;">
<tr><td style="${fonte}background:${AZUL};padding:18px 20px;color:#ffffff;"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#c9d6ee;">Simulação de financiamento</div><div style="font-size:20px;font-weight:700;margin-top:4px;">${giro ? '' : 'BNDES Finame · '}${html(linha)}</div><div style="font-size:12px;color:#c9d6ee;margin-top:4px;">Emitida em ${html(emitido)}</div></td></tr>
<tr><td style="height:4px;background:${LARANJA};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="${fonte}padding:18px 4px 0;color:${TINTA};font-size:14px;line-height:1.5;">
<p style="margin:0 0 14px;">Prezado(a) Sr(a). ${html(nome)},</p>
<p style="margin:0 0 16px;">${html(abertura)}</p>
${titulo('Operação')}${operacao}
${titulo('Cenários')}${grade}
${titulo('Condições')}<ul style="${fonte}margin:0;padding-left:18px;font-size:13px;color:${TINTA};line-height:1.6;">${condicoes.map(c => `<li>${html(c)}</li>`).join('')}</ul>
<p style="margin:22px 0 0;">Fico à disposição para ajustar qualquer cenário, prazo, carência ou custo, e para tirar qualquer dúvida. É só responder este e-mail.</p>
<p style="margin:16px 0 0;">Atenciosamente,<br>Fernando Toledo de Castilho<br>Gerente Comercial Regional<br>[telefone - e-mail]</p>
<p style="${fonte}margin:22px 0 0;font-size:11px;color:${CINZA};line-height:1.5;">Esta simulação não é uma proposta de crédito.</p>
${titulo(`Cronograma de pagamentos · Cenário ${escolhidoItem.numero}`)}${tabela(cabCron, [...linhasCron, totalCron])}
<p style="${fonte}margin:22px 0 0;font-size:11px;color:${CINZA};line-height:1.5;">Estimativa com as regras do produto e os custos financeiros vigentes na data da simulação. O CET é estimado a partir deste fluxo e não substitui o CET do contrato. Estimativas sujeitas à confirmação das condições contratuais; a proposta do agente financeiro prevalece.</p>
</td></tr></table></td></tr></table></body></html>`

  // Versão em texto simples, para quem não vê HTML.
  const texto = [
    `Prezado(a) Sr(a). ${nome},`,
    '',
    abertura,
    '',
    'OPERAÇÃO',
    `Linha: ${linha}`,
    `${rotuloValor}: ${brl(valorMateriais)}`,
    `Valor financiado: ${brl(a.valor)}`,
    `TAC (à vista, na liberação): ${brl(a.tac)}`,
    ...(base.participacao != null ? [`BNDES financia: ${String(base.participacao).replace('.', ',')}%`] : []),
    ...(base.praca ? [`Praça: ${base.praca}`] : []),
    ...(base.porte ? [`Porte: ${base.porte}`] : []),
    `Liberação: ${a.liberacao || '—'}`,
    ...(a.formalizacao ? [`Formalização: ${a.formalizacao}`] : []),
    '',
    'CENÁRIOS',
    ...finameGradeTexto(lista, escolhido),
    '',
    'CONDIÇÕES',
    ...condicoes,
    '',
    'Fico à disposição para ajustar qualquer cenário, prazo, carência ou custo, e para tirar qualquer dúvida. É só responder este e-mail.',
    '',
    'Atenciosamente,',
    'Fernando Toledo de Castilho',
    'Gerente Comercial Regional',
    '[telefone - e-mail]',
    '',
    'Esta simulação não é uma proposta de crédito.',
    '',
    `Cronograma (Cenário ${escolhidoItem.numero} · ${sigla(escolhidoItem.custo)}):`,
    ...pagasEscolhido.map((p, k) => `${k + 1} | ${dmy(p.vencimento)} | ${brl(p.parcela)}`),
    '',
    'Estimativas sujeitas à confirmação das condições contratuais; a proposta do agente financeiro prevalece.',
  ].join('\r\n')

  return { assunto, html: corpoHtml, texto, nome: nomeDeArquivo(`Cotação ${giro ? 'BNDES Giro' : 'BNDES Finame'} - ${brl(valorMateriais)} - ${emitido.replace(/\//g, '-')}`) }
}

export const bndesEml = dados => { const c = bndesEmlConteudo(dados); return { nome: c.nome, conteudo: montarEml(c) } }
