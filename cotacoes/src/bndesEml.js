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
const opcao = (item, i, varias) => varias ? `Opção ${String.fromCharCode(65 + i)} · ${sigla(item.custo)}` : sigla(item.custo)
const cetAnual = item => typeof item.cet === 'number' ? item.cet : item.cet?.anual ?? null
const custoTexto = item => `${rotuloCusto(item.custo)} ${taxa(item.custoFinanceiro)}`

// Cores do painel: azul-marinho, laranja e cinzas neutros. Estilos em linha, que é o que o Outlook respeita.
const AZUL = '#0b2e63', LARANJA = '#ff6200', TINTA = '#10284c', CINZA = '#5b6b82', LINHA = '#d5dfec', FUNDO = '#f4f7fb', VERDE = '#e3f3e8'
const fonte = 'font-family:Segoe UI,Arial,Helvetica,sans-serif;'
const celula = (conteudo, { th = false, dir = false, forte = false, fundo = '' } = {}) =>
  `<${th ? 'th' : 'td'} style="${fonte}padding:7px 10px;border-bottom:1px solid ${LINHA};text-align:${dir ? 'right' : 'left'};font-size:13px;color:${th ? CINZA : TINTA};${forte ? 'font-weight:700;' : 'font-weight:400;'}${fundo ? `background:${fundo};` : ''}">${conteudo}</${th ? 'th' : 'td'}>`
const titulo = texto => `<h3 style="${fonte}margin:24px 0 8px;font-size:15px;color:${AZUL};border-left:4px solid ${LARANJA};padding-left:8px;">${html(texto)}</h3>`
const tabela = (cabecalho, linhas) => `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">${cabecalho ? `<tr>${cabecalho}</tr>` : ''}${linhas.join('')}</table>`

// Grade de cenários em texto (mesmo texto do botão "Copiar tabela" da tela): cenários em colunas, itens em linhas.
// itens: [{ numero, prazo, carencia, custo, custoFinanceiro, taxa, primeiraParcela, total, cet, fgi }] só com os
// cenários calculados; numero é o número do cenário na grade (1, 2, 3...).
export function finameGradeTexto(itens, escolhido, melhor) {
  const col = fn => itens.map(fn).join(' | ')
  const comEcg = itens.some(item => item.fgi?.ecg > 0)
  const linhas = [
    `Prazo: ${col(item => meses(item.prazo))}`,
    `Carência: ${col(item => meses(item.carencia))}`,
    `Custo financeiro: ${col(item => custoTexto(item))}`,
    `Taxa final a.a.: ${col(item => taxa(item.taxa))}`,
    `1ª parcela: ${col(item => brl(item.primeiraParcela))}`,
    ...(comEcg ? [`ECG à vista: ${col(item => item.fgi?.ecg > 0 ? brl(item.fgi.ecg) : '—')}`] : []),
    `Total: ${col(item => brl(item.total))}`,
    `CET estimado a.a.: ${col(item => taxa(cetAnual(item)))}`,
  ]
  const marcadores = itens.map(item => {
    const marcas = []
    if (melhor === item.numero - 1) marcas.push('menor CET')
    if (escolhido === item.numero - 1) marcas.push('recomendado')
    return marcas.length ? `Cenário ${item.numero}: ${marcas.join(' e ')}` : null
  }).filter(Boolean)
  if (marcadores.length) linhas.push(`(${marcadores.join('. ')}.)`)
  return linhas
}

// itens: os cenários calculados da tela (1 ou mais), cada um com o cronograma em `parcelas`.
// base: { valorMateriais, participacao, praca, porte } — resumo da operação. cliente: { nome, empresa, email }.
export function bndesEmlConteudo({ itens, linha = 'Finame Materiais Industrializados', emitidoEm = new Date(), cliente, escolhido = 0, melhor = null, base = {} }) {
  const lista = itens.map((item, i) => ({ ...item, numero: item.numero ?? i + 1 }))
  const varias = lista.length > 1
  const a = lista[0]
  const escolhidoItem = lista.find(item => item.numero - 1 === escolhido) ?? a
  const nome = cliente?.nome?.trim() || '[Nome do cliente]'
  const empresa = cliente?.empresa?.trim() || '[empresa]'
  const n = lista.length
  const assunto = `Cotação BNDES Finame - ${brl(base.valorMateriais ?? a.valor)}`
  const valorMateriais = base.valorMateriais ?? a.valor
  const periodicidade = String(escolhidoItem.periodicidade || '').toLowerCase()

  const cab = rotulo => celula(html(rotulo), { th: true }) + lista.map(item => {
    const marcas = []
    if (melhor === item.numero - 1) marcas.push('Menor CET')
    if (escolhido === item.numero - 1) marcas.push('Recomendado')
    const tituloCelula = `Cenário ${item.numero}${marcas.length ? ` · ${marcas.join(' · ')}` : ''}`
    return celula(html(tituloCelula), { th: true, dir: true, fundo: melhor === item.numero - 1 ? VERDE : '' })
  }).join('')
  const linhaDe = (rotulo, valor, opts = {}) => `<tr>${celula(html(rotulo))}${lista.map(item => celula(html(valor(item)), { dir: true, fundo: melhor === item.numero - 1 ? VERDE : '', ...opts })).join('')}</tr>`

  const operacao = tabela('', [
    linhaDe('Linha', () => linha),
    linhaDe('Valor dos materiais', () => brl(valorMateriais)),
    linhaDe('Valor financiado', item => brl(item.valor)),
    linhaDe('TAC (à vista, na liberação)', item => brl(item.tac)),
    ...(base.participacao != null ? [linhaDe('BNDES financia', () => `${String(base.participacao).replace('.', ',')}%`)] : []),
    ...(base.praca ? [linhaDe('Praça', () => base.praca)] : []),
    ...(base.porte ? [linhaDe('Porte', () => base.porte)] : []),
    linhaDe('Liberação', item => item.liberacao || '—'),
    ...(lista.some(item => item.formalizacao) ? [linhaDe('Formalização', item => item.formalizacao || '—')] : []),
  ])
  const grade = tabela(cab(''), [
    linhaDe('Prazo', item => meses(item.prazo)),
    linhaDe('Carência', item => meses(item.carencia)),
    linhaDe('Custo financeiro', item => custoTexto(item)),
    linhaDe('Taxa final a.a.', item => taxa(item.taxa), { forte: true }),
    linhaDe('1ª parcela', item => brl(item.primeiraParcela)),
    ...(lista.some(item => item.fgi?.ecg > 0) ? [linhaDe('ECG à vista', item => item.fgi?.ecg > 0 ? brl(item.fgi.ecg) : '—')] : []),
    linhaDe('Total', item => brl(item.total), { forte: true }),
    linhaDe('CET estimado a.a.', item => taxa(cetAnual(item)), { forte: true }),
  ])
  const condicoes = [
    'O CET estimado inclui juros e TAC.',
    'IOF zero — operações com recursos FINAME são isentas (Decreto 6.306/2007, art. 8º, IX).',
    `Juros da carência pagos na periodicidade escolhida${periodicidade ? ` (${periodicidade})` : ''}.`,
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
  const abertura = `Segue a cotação BNDES Finame para ${empresa}, com ${n === 1 ? 'um cenário' : `${n} cenários`} para você comparar prazo, carência, custo e custo total. O cenário ${escolhidoItem.numero} é o que eu recomendo, conforme conversamos.`
  const corpoHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#ffffff;"><tr><td align="center" style="padding:16px;">
<table role="presentation" cellpadding="0" cellspacing="0" width="680" style="max-width:680px;width:100%;border-collapse:collapse;">
<tr><td style="${fonte}background:${AZUL};padding:18px 20px;color:#ffffff;"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#c9d6ee;">Simulação de financiamento</div><div style="font-size:20px;font-weight:700;margin-top:4px;">BNDES Finame · ${html(linha)}</div><div style="font-size:12px;color:#c9d6ee;margin-top:4px;">Emitida em ${html(emitido)}</div></td></tr>
<tr><td style="height:4px;background:${LARANJA};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="${fonte}padding:18px 4px 0;color:${TINTA};font-size:14px;line-height:1.5;">
<p style="margin:0 0 14px;">Prezado(a) Sr(a). ${html(nome)},</p>
<p style="margin:0 0 16px;">${html(abertura)}</p>
${titulo('Operação')}${operacao}
${titulo('Cenários')}${grade}
${titulo('Condições')}<ul style="${fonte}margin:0;padding-left:18px;font-size:13px;color:${TINTA};line-height:1.6;">${condicoes.map(c => `<li>${html(c)}</li>`).join('')}</ul>
<p style="margin:22px 0 0;">Fico à disposição para ajustar qualquer cenário, prazo, carência ou custo, e para tirar qualquer dúvida. É só responder este e-mail.</p>
<p style="margin:16px 0 0;">Atenciosamente,<br>Fernando Toledo de Castilho<br>Gerente Comercial Regional, Itaú Empresas<br>[telefone - e-mail]</p>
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
    `Valor dos materiais: ${brl(valorMateriais)}`,
    `Valor financiado: ${brl(a.valor)}`,
    `TAC (à vista, na liberação): ${brl(a.tac)}`,
    ...(base.participacao != null ? [`BNDES financia: ${String(base.participacao).replace('.', ',')}%`] : []),
    ...(base.praca ? [`Praça: ${base.praca}`] : []),
    ...(base.porte ? [`Porte: ${base.porte}`] : []),
    `Liberação: ${a.liberacao || '—'}`,
    ...(a.formalizacao ? [`Formalização: ${a.formalizacao}`] : []),
    '',
    'CENÁRIOS',
    ...finameGradeTexto(lista, escolhido, melhor),
    '',
    'CONDIÇÕES',
    ...condicoes,
    '',
    'Fico à disposição para ajustar qualquer cenário, prazo, carência ou custo, e para tirar qualquer dúvida. É só responder este e-mail.',
    '',
    'Atenciosamente,',
    'Fernando Toledo de Castilho',
    'Gerente Comercial Regional, Itaú Empresas',
    '[telefone - e-mail]',
    '',
    'Esta simulação não é uma proposta de crédito.',
    '',
    `Cronograma (Cenário ${escolhidoItem.numero} · ${sigla(escolhidoItem.custo)}):`,
    ...pagasEscolhido.map((p, k) => `${k + 1} | ${dmy(p.vencimento)} | ${brl(p.parcela)}`),
    '',
    'Estimativas sujeitas à confirmação das condições contratuais; a proposta do agente financeiro prevalece.',
  ].join('\r\n')

  return { assunto, html: corpoHtml, texto, nome: nomeDeArquivo(`Cotação BNDES Finame - ${brl(valorMateriais)} - ${emitido.replace(/\//g, '-')}`) }
}

export const bndesEml = dados => { const c = bndesEmlConteudo(dados); return { nome: c.nome, conteudo: montarEml(c) } }
