/* global giroFacts, giroGrossName, giroTotalPaid, giroPct, giroFeeLabels, giroMonth, giroCalendarNote, module */
// O e-mail e o PDF recebem a mesma seleção, na ordem de criação dos cenários
// (sem ordenar por custo e sem recomendação, menor CET ou cenário destacado).
// O arquivo .eml segue o perfil do e-mail do BNDES: HTML com cabeçalho,
// tabelas e estilos em linha, mais a versão em texto simples.
// Só o especialista pode abrir o rascunho, sem endereço ou envio automático.
(() => {
  'use strict'
  const num = value => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const brl = value => 'R$ ' + num(value)
  const join = lines => lines.filter(Boolean).join('\r\n')
  const aviso = 'Simulação sujeita à análise de crédito. Prevalecem as condições do contrato.'
  // Os prazos marcados na tabela têm nome próprio da tela, nunca digitado.
  const padrao = item => item.prazo || /^Cenário [1-9][0-9]*$/.test(item.name)
  const aberturaDe = items => items.every(item => item.prazo)
    ? 'Seguem os prazos simulados para capital de giro, para você comparar parcela e custo total.'
    : 'Seguem os cenários de capital de giro, na ordem em que foram criados, para você comparar prazo, carência, taxa e custo total.'
  const vencimento = row => brl(row.payment) + ' em ' + row.date

  function descrever(item, nome) {
    const { s } = item
    const { report: r, duration, full, monthly, combined, variable } = giroFacts(item)
    const taxas = giroPct(item.rate) + ' a.m. · CET estimado de ' + giroPct(s.cet, true) + ' a.a.'
    const rubricas = Object.entries(giroFeeLabels).filter(([k]) => r.fees[k] > 0)
      .map(([k, label]) => label + ' ' + brl(r.fees[k]) + ' (' + r.timing(k).toLowerCase() + ')')
    const primeiro = r.paid.find(row => row.payment > 0) || r.paid[0]
    const resumo = join([
      nome + (duration === nome ? '' : ' · ' + duration) + ' · ' + r.graceDesc,
      r.system + ' · ' + r.frequency + ' · ' + taxas,
      'Liberação em ' + item.date.split('-').reverse().join('/') + ' · ' + giroGrossName(item) + ' ' + brl(s.gross) + ' · Valor líquido ' + brl(s.net),
      'Primeiro pagamento de ' + vencimento(primeiro),
      r.firstAmort !== primeiro && (r.bullet ? 'Pagamento final de ' : 'Primeira amortização na parcela de ') + vencimento(r.firstAmort),
      (combined || variable) && 'Maior saída mensal de ' + brl(monthly.total) + ' em ' + giroMonth(monthly.month),
      'Juros totais ' + brl(s.interest) + ' · IOF ' + brl(s.tax.total) + ' (' + r.timing('iof').toLowerCase() + ') · Custos operacionais ' + brl(r.costs),
      rubricas.join(' · '),
      s.capitalizedGrace > 0 && 'Dos juros totais, ' + brl(s.capitalizedGrace) + ' foram incorporados ao saldo.',
      'Custo total ' + brl(s.cost) + ' · Total pago ' + brl(giroTotalPaid(s)),
      full.length && 'Condições a validar — ' + full.join('. ') + '.',
    ])
    const fluxo = join([
      'Parcelas · ' + nome + ' (R$)',
      'Nº | Vencimento | Principal | Juros pagos | Parcela | Saldo',
      ...r.paid.map((row, i) => [i + 1, row.date, num(row.principal), num(row.jurosPagos ?? row.interest),
        num(row.payment), num(row.balance)].join(' | ')),
    ])
    const essencial = join([
      nome + (duration === nome ? '' : ' · ' + duration) + ' · ' + r.graceDesc,
      taxas,
      'Valor líquido ' + brl(s.net) + ' · 1º pagamento ' + vencimento(primeiro),
      'Juros ' + brl(s.interest) + ' · IOF ' + brl(s.tax.total) + ' · Outros custos ' + brl(r.costs),
      'Custo total ' + brl(s.cost) + ' · Total pago ' + brl(giroTotalPaid(s)),
      full.length && 'Ajustes sujeitos a validação.',
    ])
    const linhas = [
      ['Prazo', duration + ' · ' + r.graceDesc],
      ['Amortização', r.system + ' · ' + r.frequency],
      ['Taxa', taxas],
      ['Liberação', item.date.split('-').reverse().join('/')],
      [giroGrossName(item), brl(s.gross)],
      ['Valor líquido', brl(s.net)],
      ['Primeiro pagamento', vencimento(primeiro)],
      ...(r.firstAmort !== primeiro ? [[r.bullet ? 'Pagamento final' : 'Primeira amortização', vencimento(r.firstAmort)]] : []),
      ...((combined || variable) ? [['Maior saída mensal', brl(monthly.total) + ' em ' + giroMonth(monthly.month)]] : []),
      ['Juros totais', brl(s.interest)],
      ['IOF', brl(s.tax.total) + ' (' + r.timing('iof').toLowerCase() + ')'],
      ['Custos operacionais', brl(r.costs)],
      ...rubricas.map(texto => ['Encargo', texto]),
      ['Custo total', brl(s.cost)],
      ['Total pago', brl(giroTotalPaid(s))],
    ]
    return { resumo, fluxo, essencial, nome, linhas, parcelas: r.paid, totalParcelas: s.total }
  }

  function rascunho(items, sintese = '') {
    const comparar = items.length > 1
    // Nomes livres podem identificar a empresa. Use só nomes numéricos ou a ordem de exibição.
    const numericos = items.every(padrao)
    const blocos = items.map((item, i) => descrever(item, numericos ? item.name : 'Opção ' + (i + 1)))
    const assunto = comparar ? 'Capital de Giro - Comparação de ' + (items.every(item => item.prazo) ? 'prazos' : 'cenários') : 'Capital de Giro - Simulação'
    const juntar = partes => partes.filter(Boolean).join('\r\n\r\n')
    const resumo = juntar(['Olá,', comparar ? aberturaDe(items) : 'Segue a simulação de capital de giro.',
      numericos && sintese, ...blocos.map(b => b.resumo), aviso + ' ' + giroCalendarNote(items)])
    const completo = juntar([resumo, ...blocos.map(b => b.fluxo)])
    const link = texto => 'mailto:?subject=' + encodeURIComponent(assunto) + '&body=' + encodeURIComponent(texto)
    const curto = juntar(['Olá,', ...blocos.map(b => b.essencial), aviso])
    const mensagem = link(resumo).length <= 2000 ? resumo : curto
    const href = link(mensagem)
    // Um resumo grande demais deve ser aberto por arquivo, sem cortar cenários.
    return { assunto, mensagem, completo, html: htmlEmail(blocos, sintese, numericos, items), href: href.length <= 2000 ? href : null }
  }

  // Mesmo perfil visual do e-mail do BNDES (bndesEml.js): azul-marinho,
  // laranja, títulos com barra, tabelas com estilos em linha para o Outlook.
  const AZUL = '#0b2e63', LARANJA = '#ff6200', TINTA = '#10284c', CINZA = '#5b6b82', LINHA = '#d5dfec', FUNDO = '#f4f7fb'
  const fonte = 'font-family:Segoe UI,Arial,Helvetica,sans-serif;'
  const escapar = valor => String(valor ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const celula = (conteudo, { th = false, dir = false, forte = false, fundo = '' } = {}) =>
    `<${th ? 'th' : 'td'} style="${fonte}padding:7px 10px;border-bottom:1px solid ${LINHA};text-align:${dir ? 'right' : 'left'};font-size:13px;color:${th ? CINZA : TINTA};${forte ? 'font-weight:700;' : 'font-weight:400;'}${fundo ? `background:${fundo};` : ''}">${conteudo}</${th ? 'th' : 'td'}>`
  const tituloHtml = texto => `<h3 style="${fonte}margin:24px 0 8px;font-size:15px;color:${AZUL};border-left:4px solid ${LARANJA};padding-left:8px;">${escapar(texto)}</h3>`
  const tabela = (cabecalho, linhas) => `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;">${cabecalho ? `<tr>${cabecalho}</tr>` : ''}${linhas.join('')}</table>`

  function htmlEmail(blocos, sintese, numericos, items) {
    const comparar = blocos.length > 1
    const abertura = comparar
      ? aberturaDe(items)
      : 'Segue a simulação de capital de giro.'
    const rotulos = [...new Set(blocos.flatMap(b => b.linhas.map(([rotulo]) => rotulo)))]
    const cab = celula('', { th: true }) + blocos.map(b => celula(escapar(b.nome), { th: true, dir: true })).join('')
    const grade = tabela(cab, rotulos.map(rotulo => {
      const forte = rotulo === 'Total pago'
      return `<tr>${celula(escapar(rotulo))}${blocos.map(b => {
        const achado = b.linhas.filter(([r]) => r === rotulo).map(([, v]) => v).join(' · ')
        return celula(escapar(achado || '—'), { dir: true, forte })
      }).join('')}</tr>`
    }))
    const condicoes = [
      'O CET estimado inclui juros, IOF e encargos informados.',
      'IOF PJ geral (0,38% + 0,0082% ao dia, teto de 365 dias).',
      aviso + ' ' + giroCalendarNote(items),
    ]
    const cronogramas = blocos.map(b => {
      const cabCron = ['Nº', 'Vencimento', 'Principal', 'Juros pagos', 'Parcela', 'Saldo']
        .map((r, i) => celula(r, { th: true, dir: i > 1 })).join('')
      const linhas = b.parcelas.map((row, i) => {
        const f = i % 2 ? FUNDO : ''
        return `<tr>${celula(String(i + 1), { fundo: f })}${celula(escapar(row.date), { fundo: f })}` +
          [row.principal, row.jurosPagos ?? row.interest, row.payment, row.balance]
            .map((v, j) => celula(num(v), { dir: true, forte: j === 2, fundo: f })).join('') + '</tr>'
      })
      const total = `<tr>${celula('Total', { forte: true })}${celula('')}${celula('')}${celula('')}${celula(num(b.totalParcelas), { dir: true, forte: true })}${celula('')}</tr>`
      return tituloHtml('Parcelas · ' + b.nome + ' (R$)') + tabela(cabCron, [...linhas, total])
    }).join('')
    const emitido = new Date().toLocaleDateString('pt-BR')
    return `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#ffffff;"><tr><td align="center" style="padding:16px;">
<table role="presentation" cellpadding="0" cellspacing="0" width="680" style="max-width:680px;width:100%;border-collapse:collapse;">
<tr><td style="${fonte}background:${AZUL};padding:18px 20px;color:#ffffff;"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#c9d6ee;">Simulação de financiamento</div><div style="font-size:20px;font-weight:700;margin-top:4px;">Capital de Giro</div><div style="font-size:12px;color:#c9d6ee;margin-top:4px;">Emitida em ${escapar(emitido)}</div></td></tr>
<tr><td style="height:4px;background:${LARANJA};font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="${fonte}padding:18px 4px 0;color:${TINTA};font-size:14px;line-height:1.5;">
<p style="margin:0 0 14px;">Olá,</p>
<p style="margin:0 0 16px;">${escapar(abertura)}</p>
${numericos && sintese ? `<p style="margin:0 0 16px;">${escapar(sintese)}</p>` : ''}
${tituloHtml(comparar ? (items.every(item => item.prazo) ? 'Prazos' : 'Cenários') : 'Simulação')}${grade}
${tituloHtml('Condições')}<ul style="${fonte}margin:0;padding-left:18px;font-size:13px;color:${TINTA};line-height:1.6;">${condicoes.map(c => `<li>${escapar(c)}</li>`).join('')}</ul>
<p style="margin:22px 0 0;">Fico à disposição para ajustar qualquer cenário, prazo, carência ou taxa, e para tirar qualquer dúvida. É só responder este e-mail.</p>
<p style="margin:16px 0 0;">Atenciosamente,</p>
<p style="${fonte}margin:22px 0 0;font-size:11px;color:${CINZA};line-height:1.5;">Esta simulação não é uma proposta de crédito.</p>
${cronogramas}
</td></tr></table></td></tr></table></body></html>`
  }

  function eml({ assunto, completo, html }) {
    const base64 = texto => btoa(Array.from(new TextEncoder().encode(texto), n => String.fromCharCode(n)).join(''))
    const bloco = texto => base64(texto).match(/.{1,76}/g)
    if (!html) return [
      'X-Unsent: 1', 'MIME-Version: 1.0',
      'Subject: =?UTF-8?B?' + base64(assunto) + '?=',
      'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
      ...bloco(completo), '',
    ].join('\r\n')
    const fronteira = 'painel-giro-' + Math.random().toString(36).slice(2)
    return [
      'X-Unsent: 1', 'MIME-Version: 1.0',
      'Subject: =?UTF-8?B?' + base64(assunto) + '?=',
      'Content-Type: multipart/alternative; boundary="' + fronteira + '"', '',
      '--' + fronteira,
      'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '',
      ...bloco(completo),
      '--' + fronteira,
      'Content-Type: text/html; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '',
      ...bloco(html),
      '--' + fronteira + '--', '',
    ].join('\r\n')
  }
  if (typeof document === 'undefined') {
    module.exports = { rascunho, eml }
    return
  }

  const apresentacao = document.getElementById('presentGiro')
  const criar = (tag, texto) => {
    const el = document.createElement(tag)
    if (texto) el.textContent = texto
    if (tag === 'button') el.type = 'button'
    return el
  }
  const abrir = criar('button', 'E-mail')
  abrir.className = 'prEmail'
  abrir.setAttribute('aria-haspopup', 'dialog')
  abrir.title = 'Preparar e-mail da apresentação'
  apresentacao.querySelector('.prTheme').before(abrir)
  const modal = criar('dialog')
  modal.id = 'giroRascunho'
  modal.setAttribute('aria-labelledby', 'tituloRascunho')
  const cab = criar('header'), titulo = criar('h2', 'Preparar e-mail'), fechar = criar('button', 'Fechar')
  titulo.id = 'tituloRascunho'
  cab.append(titulo, fechar)
  const nota = criar('p'), texto = criar('textarea'), status = criar('p'), acoes = criar('div')
  texto.readOnly = true
  texto.setAttribute('aria-label', 'E-mail completo, com parcelas')
  status.setAttribute('role', 'status')
  const email = criar('a', 'Abrir rascunho'), copiar = criar('button', 'Copiar tudo'), salvar = criar('button', 'Baixar .eml')
  acoes.append(email, copiar, salvar)
  modal.append(cab, nota, texto, acoes, status)
  apresentacao.append(modal)
  let ativos = [], dados
  apresentacao.addEventListener('giro:apresentar', e => { ativos = e.detail })
  apresentacao.addEventListener('close', () => { modal.close(); ativos = [] })
  fechar.onclick = () => modal.close()
  modal.onclose = () => {
    dados = null
    texto.value = status.textContent = ''
    email.removeAttribute('href')
  }
  abrir.onclick = () => {
    if (!ativos.length) return
    const sintese = [...apresentacao.querySelectorAll('.prCallout .execSummary :is(li, h3, p)')].map(el => el.textContent).join(' ')
    dados = rascunho(ativos, sintese)
    texto.value = dados.completo
    email.hidden = !dados.href
    if (dados.href) email.href = dados.href
    nota.textContent = dados.href
      ? 'O rascunho abre sem destinatário, só com os dados principais. Para incluir as parcelas, copie tudo ou baixe o arquivo. O e-mail sai sem assinatura. Inclua a sua antes de enviar.'
      : 'O resumo excede o limite do link. Copie o texto ou baixe o e-mail completo para abrir no Outlook. O e-mail sai sem assinatura. Inclua a sua antes de enviar.'
    modal.showModal()
  }
  copiar.onclick = async () => {
    const atual = dados
    try {
      await navigator.clipboard.writeText(atual.completo)
      if (atual === dados) status.textContent = 'Texto completo copiado.'
    } catch {
      if (atual !== dados) return
      texto.focus()
      texto.select()
      status.textContent = 'Texto selecionado. Use a opção Copiar do dispositivo.'
    }
  }
  salvar.onclick = () => {
    const link = criar('a')
    link.href = URL.createObjectURL(new Blob([eml(dados)], { type: 'message/rfc822' }))
    link.download = 'capital-de-giro.eml'
    modal.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  }
})()
