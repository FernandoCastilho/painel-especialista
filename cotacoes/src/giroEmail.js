import { taxaExibida } from './taxaExibicao.js'
import { html as escapar, montarEml, nomeDeArquivo } from './emlOutlook.js'
import { SYSTEMS } from './emprestimo.js'

// E-mail da cotação do Capital de Giro (formato profissional, 11/12/2026): abre um rascunho no Outlook com
// assunto e corpo em texto. Saudação, abertura com a recomendação do cenário escolhido, resumo da operação,
// grade de cenários (cenários em colunas, itens em linhas, como na simulação) e, no fim, o cronograma de
// parcelas do cenário escolhido. Só apresentação: todos os números vêm prontos da conta (giroConta).
// Tamanho (22/11/2026): com o cronograma inteiro, o endereço do rascunho passava de 4 mil caracteres e o login da Microsoft
// recusava ("AADSTS90015: Requested query string is too long"). Acima de LIMITE_LINK, o rascunho leva o resumo das parcelas
// e o cronograma completo vai para a área de transferência, para colar no e-mail.
const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const num = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const dmy = iso => iso.split('-').reverse().join('/')
const months = m => `${m} ${m === 1 ? 'mês' : 'meses' }`
const rateText = (rate, unit) => `${taxaExibida(rate)} ${unit === 'aa' ? 'a.a.' : 'a.m.'}`
const systemLabel = id => SYSTEMS.find(system => system.id === id)?.label ?? id
// 1ª parcela da grade: no Bullet, o pagamento único (última linha); nos demais, a 1ª parcela.
const firstInstallment = r => r.system === 'bullet' ? r.rows.at(-1).payment : r.installment

// Grade de cenários em texto (13/12/2026: só o corpo do e-mail usa este texto; o botão "Copiar tabela" da tela foi removido): cenários em colunas, itens em linhas.
// itens: [{ cenario, result, numero }] só com os cenários calculados; numero é o número do cenário na grade (1, 2, 3...).
// O marcador "menor CET" saiu junto com o selo da tela em 13/12/2026 — o CET compara ofertas do mesmo prazo,
// e a grade mistura prazos. Só resta o "recomendado" do cenário escolhido.
export function giroGradeTexto(itens, escolhido) {
  const col = fn => itens.map(fn).join(' | ')
  const linhas = [
    `Prazo: ${col(item => months(Number(item.cenario.term)))}`,
    `Carência: ${col(item => item.cenario.system === 'bullet' ? 'Não se aplica' : months(Number(item.cenario.grace)))}`,
    `Taxa: ${col(item => rateText(parseFloat(String(item.cenario.rate).replace(',', '.')), item.cenario.unit))}`,
    `Amortização: ${col(item => systemLabel(item.cenario.system))}`,
    `1ª parcela: ${col(item => brl(firstInstallment(item.result)))}`,
    `IOF: ${col(item => brl(item.result.iof))}`,
    `Líquido liberado: ${col(item => brl(item.result.net))}`,
    `Total: ${col(item => brl(item.result.total))}`,
    `CET a.a.: ${col(item => `${taxaExibida(item.result.cet * 100, { cet: true })} a.a.`)}`,
  ]
  const marcadores = itens.map(item => {
    const marcas = []
    return marcas.length ? `Cenário ${item.numero}: ${marcas.join(' e ')}` : null
  }).filter(Boolean)
  if (marcadores.length) linhas.push(`(${marcadores.join('. ')}.)`)
  return linhas
}

// d: { itens: [{ cenario, result, numero }], escolhido, base: { value, start, pracaLabel, periodLabel,
//   guarantee, charges: [{ label, value, timing, note }] }, cliente: { nome, empresa, email }, simuladoEm }
export function giroEmailText({ itens, escolhido, base, cliente, simuladoEm }) {
  const validos = itens.filter(item => item.result)
  const escolhidoItem = validos.find(item => item.numero - 1 === escolhido) ?? validos[0]
  const r = escolhidoItem.result
  const nome = cliente?.nome?.trim() || '[Nome do cliente]'
  const empresa = cliente?.empresa?.trim() || '[empresa]'
  const n = validos.length
  const encargos = base.charges.filter(c => c.value > 0)
  const operacao = [
    `**Valor:** ${brl(base.value)}`,
    `**Liberação:** ${dmy(base.start)}`,
    `**Praça:** ${base.pracaLabel}`,
    `**Periodicidade:** ${base.periodLabel}`,
    `**Garantia:** ${base.guarantee}`,
    `**IOF:** PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias)`,
  ].join(' | ')
  const cronograma = [
    `PARCELAS — CENÁRIO ${escolhidoItem.numero}${r.rows.some(row => row.fixed) ? ' (com ajustes)' : ''}`,
    '----------------------------------------',
    'Nº | Vencimento | Amortização | Juros | Pagamento | Saldo (R$)',
    ...r.rows.map(row => [`${row.number}${row.juros ? ' (só juros)' : ''}${row.fixed ? ' (ajustada)' : ''}`, dmy(row.date),
      num(row.amortization), num(row.jurosPagos ?? row.interest), num(row.payment), num(row.balance)].join(' | ')),
    `Total das parcelas: ${brl(r.paid)}`,
  ]
  // Resumo das parcelas, para quando o cronograma não cabe no endereço do rascunho.
  const soJuros = r.rows.filter(row => row.juros), pagas = r.rows.filter(row => !row.juros)
  const ultima = pagas.at(-1)
  const resumoParcelas = [
    `PARCELAS — CENÁRIO ${escolhidoItem.numero}${r.rows.some(row => row.fixed) ? ' (com ajustes)' : ''}`,
    '----------------------------------------',
    ...(soJuros.length ? [`${soJuros.length} ${soJuros.length === 1 ? 'pagamento' : 'pagamentos'} só de juros na carência, de ${dmy(soJuros[0].date)} a ${dmy(soJuros.at(-1).date)}`] : []),
    ...(pagas.length === 1 ? [`1 parcela, em ${dmy(ultima.date)}: ${brl(ultima.payment)}`] : [
      `${pagas.length} parcelas, de ${dmy(pagas[0].date)} a ${dmy(ultima.date)}`,
      `1ª parcela: ${brl(pagas[0].payment)} · última: ${brl(ultima.payment)}`]),
    `Total das parcelas: ${brl(r.paid)}`,
    'Cronograma completo: cole aqui (Ctrl+V); se nada colar, copie de "Ver parcelas" na calculadora.',
  ]
  const montar = parcelas => [
    `Prezado(a) Sr(a). ${nome},`,
    `Segue a cotação de capital de giro para ${empresa}, com ${n === 1 ? 'um cenário' : `${n} cenários`} para você comparar prazo, carência, taxa e custo total.`,
    ['OPERAÇÃO', operacao, ...(encargos.length
      ? [`Encargos: ${encargos.map(c => `${c.label} ${brl(c.value)}${c.note ? ` (${c.note})` : ''} · ${c.timing}`).join(' · ')}`] : [])].join('\r\n'),
    ['CENÁRIOS', ...giroGradeTexto(validos, escolhido)].join('\r\n'),
    'O CET inclui juros, IOF e encargos. Na carência, os juros são somados ao saldo. '
      + `Valores simulados em ${dmy(simuladoEm)}, sujeitos a análise de crédito e às condições do contrato.`,
    'Fico à disposição para ajustar qualquer cenário, prazo, taxa ou carência, e para tirar qualquer dúvida. É só responder este e-mail.',
    ['Atenciosamente,', 'Fernando Toledo de Castilho', 'Gerente Comercial Regional, Itaú Empresas', '[telefone - e-mail]'].join('\r\n'),
    'Esta simulação não é uma proposta de crédito. As condições finais constam do contrato.',
    parcelas.join('\r\n'),
  ].join('\r\n\r\n')
  return { subject: `Cotação de Capital de Giro - ${brl(base.value)}`, body: montar(cronograma), bodyCurto: montar(resumoParcelas),
    cronograma: cronograma.join('\r\n') }
}

// Folga para o login da Microsoft, que reenvia o endereço inteiro dentro do próprio endereço quando a pessoa não está conectada.
export const LIMITE_LINK = 2000
const linkOutlook = (subject, body, to) => `https://outlook.office.com/mail/deeplink/compose?${to ? `to=${encodeURIComponent(to)}&` : ''}subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

// { href, copiar, subject }: `copiar` é o texto do cronograma completo quando ele não coube no rascunho (senão, null).
// Trava de 2.000 caracteres (15/12/2026): nenhum endereço sai acima do limite. Se nem o corpo curto
// couber (muitos cenários, nomes longos), o rascunho leva só o essencial — assunto, operação e o total
// de cada cenário — e o cronograma completo continua no copiar/.eml. Sem recomendação nem "escolher".
export function giroEmailLink(data) {
  const { subject, body, bodyCurto, cronograma } = giroEmailText(data)
  const to = data.cliente?.email?.trim() || null
  const completo = linkOutlook(subject, body, to)
  if (completo.length <= LIMITE_LINK) return { href: completo, copiar: null, subject }
  const curto = linkOutlook(subject, bodyCurto, to)
  if (curto.length <= LIMITE_LINK) return { href: curto, copiar: cronograma, subject }
  const validos = data.itens.filter(item => item.result)
  const essencial = [
    `Cotação de Capital de Giro: ${brl(data.base.value)}, liberação em ${dmy(data.base.start)}.`,
    ...validos.map(item => `Cenário ${item.numero}: ${months(Number(item.cenario.term))}, total ${brl(item.result.total)}, líquido liberado ${brl(item.result.net)}, CET ${taxaExibida(item.result.cet * 100, { cet: true })} a.a.`),
    'Grade completa e cronograma: cole aqui (Ctrl+V) ou use o arquivo .eml da calculadora.',
    'Esta simulação não é uma proposta de crédito. As condições finais constam do contrato.',
  ].join('\r\n')
  const minimo = linkOutlook(subject, essencial, to)
  if (minimo.length <= LIMITE_LINK) return { href: minimo, copiar: cronograma, subject }
  // Nem o essencial coube (ex.: e-mail do cliente muito longo): sem link, só copiar/.eml.
  return { href: null, copiar: cronograma, subject }
}

// E-mail do giro em arquivo .eml, mesmo perfil do e-mail do BNDES (19/12/2026):
// cabeçalho azul-marinho com faixa laranja, tabelas com estilos em linha,
// condições, assinatura e cronograma, mais a versão em texto simples.
// Cenários na ordem de criação, sem recomendação nem cenário destacado.
const AZUL = '#0b2e63', LARANJA = '#ff6200', TINTA = '#10284c', CINZA = '#5b6b82', LINHA = '#d5dfec', FUNDO = '#f4f7fb'
const fonte = 'font-family:Segoe UI,Arial,Helvetica,sans-serif;'
const celula = (conteudo, { th = false, dir = false, forte = false, fundo = '' } = {}) =>
  `<${th ? 'th' : 'td'} style="${fonte}padding:7px 10px;border-bottom:1px solid ${LINHA};text-align:${dir ? 'right' : 'left'};font-size:13px;color:${th ? CINZA : TINTA};${forte ? 'font-weight:700;' : 'font-weight:400;'}${fundo ? `background:${fundo};` : ''}">${conteudo}</${th ? 'th' : 'td'}>`
const tituloHtml = texto => `<h3 style="${fonte}margin:24px 0 8px;font-size:15px;color:${AZUL};border-left:4px solid ${LARANJA};padding-left:8px;">${escapar(texto)}</h3>`
const tabela = (cabecalho, linhas) => `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">${cabecalho ? `<tr>${cabecalho}</tr>` : ''}${linhas.join('')}</table>`

export function giroEmailHtml(data) {
  const { itens, escolhido, base, cliente, simuladoEm } = data
  const validos = itens.filter(item => item.result)
  const itemCron = validos.find(item => item.numero - 1 === escolhido) ?? validos[0]
  const r = itemCron.result
  const nome = cliente?.nome?.trim() || '[Nome do cliente]'
  const empresa = cliente?.empresa?.trim() || '[empresa]'
  const n = validos.length
  const encargos = base.charges.filter(c => c.value > 0)
  const operacao = tabela('', [
    ['Valor', brl(base.value)], ['Liberação', dmy(base.start)], ['Praça', base.pracaLabel],
    ['Periodicidade', base.periodLabel], ['Garantia', base.guarantee],
    ['IOF', 'PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias)'],
    ...encargos.map(c => [c.label, `${brl(c.value)}${c.note ? ` (${c.note})` : ''} · ${c.timing}`]),
  ].map(([rotulo, valor]) => `<tr>${celula(escapar(rotulo))}${celula(escapar(valor), { dir: true })}</tr>`))
  const gradeLinhas = giroGradeTexto(validos, escolhido)
    .map(linha => linha.split(': ').length > 1 ? [linha.slice(0, linha.indexOf(': ')), linha.slice(linha.indexOf(': ') + 2).split(' | ')] : null)
    .filter(Boolean)
  const cab = celula('', { th: true }) + validos.map(item => celula(`Cenário ${item.numero}`, { th: true, dir: true })).join('')
  const grade = tabela(cab, gradeLinhas.map(([rotulo, valores]) =>
    `<tr>${celula(escapar(rotulo))}${valores.map(v => celula(escapar(v), { dir: true, forte: rotulo === 'Total' })).join('')}</tr>`))
  const condicoes = [
    'O CET inclui juros, IOF e encargos. Na carência, os juros são somados ao saldo.',
    'IOF PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias).',
    `Valores simulados em ${dmy(simuladoEm)}, sujeitos a análise de crédito e às condições do contrato.`,
  ]
  const cabCron = ['Nº', 'Vencimento', 'Amortização', 'Juros', 'Pagamento', 'Saldo']
    .map((rotulo, i) => celula(rotulo, { th: true, dir: i > 1 })).join('')
  const linhasCron = r.rows.map((row, i) => {
    const fundo = i % 2 ? FUNDO : ''
    return `<tr>${celula(`${row.number}${row.juros ? ' (só juros)' : ''}${row.fixed ? ' (ajustada)' : ''}`, { fundo })}${celula(dmy(row.date), { fundo })}` +
      [row.amortization, row.jurosPagos ?? row.interest, row.payment, row.balance]
        .map((v, j) => celula(num(v), { dir: true, forte: j === 2, fundo })).join('') + '</tr>'
  })
  const totalCron = `<tr>${celula('Total das parcelas', { forte: true })}${celula('')}${celula('')}${celula('')}${celula(num(r.paid), { dir: true, forte: true })}${celula('')}</tr>`
  const abertura = `Segue a cotação de capital de giro para ${empresa}, com ${n === 1 ? 'um cenário' : `${n} cenários`} para você comparar prazo, carência, taxa e custo total.`
  return `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#ffffff;"><tr><td align="center" style="padding:16px;">
<table role="presentation" cellpadding="0" cellspacing="0" width="680" style="max-width:680px;width:100%;border-collapse:collapse;">
<tr><td style="${fonte}background:${AZUL};padding:18px 20px;color:#ffffff;"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#c9d6ee;">Simulação de financiamento</div><div style="font-size:20px;font-weight:700;margin-top:4px;">Capital de Giro</div><div style="font-size:12px;color:#c9d6ee;margin-top:4px;">Emitida em ${escapar(dmy(simuladoEm))}</div></td></tr>
<tr><td style="height:4px;background:${LARANJA};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="${fonte}padding:18px 4px 0;color:${TINTA};font-size:14px;line-height:1.5;">
<p style="margin:0 0 14px;">Prezado(a) Sr(a). ${escapar(nome)},</p>
<p style="margin:0 0 16px;">${escapar(abertura)}</p>
${tituloHtml('Operação')}${operacao}
${tituloHtml('Cenários')}${grade}
${tituloHtml('Condições')}<ul style="${fonte}margin:0;padding-left:18px;font-size:13px;color:${TINTA};line-height:1.6;">${condicoes.map(c => `<li>${escapar(c)}</li>`).join('')}</ul>
<p style="margin:22px 0 0;">Fico à disposição para ajustar qualquer cenário, prazo, taxa ou carência, e para tirar qualquer dúvida. É só responder este e-mail.</p>
<p style="margin:16px 0 0;">Atenciosamente,<br>Fernando Toledo de Castilho<br>Gerente Comercial Regional, Itaú Empresas<br>[telefone - e-mail]</p>
<p style="${fonte}margin:22px 0 0;font-size:11px;color:${CINZA};line-height:1.5;">Esta simulação não é uma proposta de crédito. As condições finais constam do contrato.</p>
${tituloHtml(`Parcelas · Cenário ${itemCron.numero}`)}${tabela(cabCron, [...linhasCron, totalCron])}
</td></tr></table></td></tr></table></body></html>`
}

export function giroEml(data) {
  const { subject, body } = giroEmailText(data)
  return { nome: nomeDeArquivo(subject), conteudo: montarEml({ assunto: subject, texto: body, html: giroEmailHtml(data) }) }
}
