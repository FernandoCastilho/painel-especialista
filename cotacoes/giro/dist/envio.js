/* global giroFacts, giroPct, giroFeeLabels, giroMonth, giroCalendarNote, module */
// O e-mail e o PDF recebem a mesma seleção, já ordenada pela apresentação.
// Só o especialista pode abrir o rascunho, sem endereço ou envio automático.
(() => {
  'use strict'
  const num = value => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const brl = value => 'R$ ' + num(value)
  const join = lines => lines.filter(Boolean).join('\r\n')
  const aviso = 'Simulação sujeita à análise de crédito. Prevalecem as condições do contrato.'
  const padrao = item => /^Cenário [1-9][0-9]*$/.test(item.name)
  const vencimento = row => brl(row.payment) + ' em ' + row.date

  function descrever(item, nome) {
    const { s } = item
    const { report: r, duration, full, monthly, combined, variable } = giroFacts(item)
    const taxas = giroPct(item.rate) + ' a.m. · CET estimado de ' + giroPct(s.cet, true) + ' a.a.'
    const rubricas = Object.entries(giroFeeLabels).filter(([k]) => r.fees[k] > 0)
      .map(([k, label]) => label + ' ' + brl(r.fees[k]) + ' (' + r.timing(k).toLowerCase() + ')')
    const primeiro = r.paid.find(row => row.payment > 0) || r.paid[0]
    const resumo = join([
      nome + ' · ' + duration + ' · ' + r.graceDesc,
      r.system + ' · ' + r.frequency + ' · ' + taxas,
      'Liberação em ' + item.date.split('-').reverse().join('/') + ' · Bruto ' + brl(s.gross) + ' · Líquido ' + brl(s.net),
      'Primeiro pagamento de ' + vencimento(primeiro),
      r.firstAmort !== primeiro && (r.bullet ? 'Pagamento final de ' : 'Primeira amortização na parcela de ') + vencimento(r.firstAmort),
      (combined || variable) && 'Maior saída mensal de ' + brl(monthly.total) + ' em ' + giroMonth(monthly.month),
      'Juros totais ' + brl(s.interest) + ' · IOF ' + brl(s.tax.total) + ' (' + r.timing('iof').toLowerCase() + ') · Custos operacionais ' + brl(r.costs),
      rubricas.join(' · '),
      s.capitalizedGrace > 0 && 'Dos juros totais, ' + brl(s.capitalizedGrace) + ' foram incorporados ao saldo.',
      'Custo da operação ' + brl(s.cost) + ' · Soma das parcelas ' + brl(s.total),
      full.length && 'Condições a validar — ' + full.join('. ') + '.',
    ])
    const fluxo = join([
      'Parcelas · ' + nome + ' (R$)',
      'Nº | Vencimento | Principal | Juros pagos | Parcela | Saldo',
      ...r.paid.map((row, i) => [i + 1, row.date, num(row.principal), num(row.jurosPagos ?? row.interest),
        num(row.payment), num(row.balance)].join(' | ')),
    ])
    const essencial = join([
      nome + ' · ' + duration + ' · ' + r.graceDesc,
      taxas,
      'Líquido ' + brl(s.net) + ' · 1º pagamento ' + vencimento(primeiro),
      'Juros ' + brl(s.interest) + ' · IOF ' + brl(s.tax.total) + ' · Outros custos ' + brl(r.costs),
      'Custo total ' + brl(s.cost) + ' · Parcelas somadas ' + brl(s.total),
      full.length && 'Ajustes sujeitos a validação.',
    ])
    return { resumo, fluxo, essencial }
  }

  function rascunho(items, sintese = '') {
    const comparar = items.length > 1
    // Nomes livres podem identificar a empresa. Use só nomes numéricos ou a ordem de exibição.
    const numericos = items.every(padrao)
    const blocos = items.map((item, i) => descrever(item, numericos ? item.name : 'Opção ' + (i + 1)))
    const assunto = comparar ? 'Capital de Giro - Comparação de cenários' : 'Capital de Giro - Simulação'
    const juntar = partes => partes.filter(Boolean).join('\r\n\r\n')
    const resumo = juntar(['Olá,', comparar ? 'Seguem os cenários de capital de giro, por custo crescente.' : 'Segue a simulação de capital de giro.',
      numericos && sintese, ...blocos.map(b => b.resumo), aviso + ' ' + giroCalendarNote(items)])
    const completo = juntar([resumo, ...blocos.map(b => b.fluxo)])
    const link = texto => 'mailto:?subject=' + encodeURIComponent(assunto) + '&body=' + encodeURIComponent(texto)
    const curto = juntar(['Olá,', ...blocos.map(b => b.essencial), aviso])
    const mensagem = link(resumo).length <= 2000 ? resumo : curto
    const href = link(mensagem)
    // Um resumo grande demais deve ser aberto por arquivo, sem cortar cenários.
    return { assunto, mensagem, completo, href: href.length <= 2000 ? href : null }
  }

  function eml({ assunto, completo }) {
    const base64 = texto => btoa(Array.from(new TextEncoder().encode(texto), n => String.fromCharCode(n)).join(''))
    return [
      'X-Unsent: 1', 'MIME-Version: 1.0',
      'Subject: =?UTF-8?B?' + base64(assunto) + '?=',
      'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
      ...base64(completo).match(/.{1,76}/g), '',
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
    const sintese = [...apresentacao.querySelectorAll('.prCallout .execSummary > *')].map(el => el.textContent).join(' ')
    dados = rascunho(ativos, sintese)
    texto.value = dados.completo
    email.hidden = !dados.href
    if (dados.href) email.href = dados.href
    nota.textContent = dados.href
      ? 'O rascunho abre sem destinatário, só com os dados principais. Para incluir as parcelas, copie tudo ou baixe o arquivo.'
      : 'O resumo excede o limite do link. Copie o texto ou baixe o e-mail completo para abrir no Outlook.'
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
