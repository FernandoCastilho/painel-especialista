/* global module */
// Ciclo financeiro (22/12/2026, foto de Fernando): ciclo operacional =
// estoque + recebimento; descasamento = estoque + recebimento - fornecedores,
// exato, sem truncar negativo (fornecedor financia a operação).
// Dois cliques dentro do item editam os dias; Enter confirma, Esc cancela.
(function () {
  'use strict'
  function calcular(estoque, recebimento, fornecedores) {
    var operacional = estoque + recebimento
    return { operacional: operacional, descasamento: operacional - fornecedores }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { calcular: calcular }
  if (typeof document === 'undefined') return
  var raiz = document.getElementById('cicloFinanceiro')
  if (!raiz) return
  var padrao = { estoque: 35, recebimento: 90, fornecedores: 60 }
  var dados = Object.assign({}, padrao)
  try {
    var salvo = JSON.parse(localStorage.getItem('giro.ciclo') || 'null')
    if (salvo) for (var k in padrao) if (Number.isFinite(salvo[k]) && salvo[k] >= 0 && salvo[k] <= 3650) dados[k] = salvo[k]
  } catch { /* sem armazenamento: usa o padrão da foto */ }
  var rotulos = { estoque: 'Estoque', recebimento: 'Recebimento', fornecedores: 'Fornecedores' }
  function fmt(n) { return (Number.isInteger(n) ? String(n) : String(n).replace('.', ',')) + 'd' }
  function desenhar() {
    var r = calcular(dados.estoque, dados.recebimento, dados.fornecedores)
    var escala = Math.max(r.operacional, dados.fornecedores + Math.max(r.descasamento, 0), 1)
    var pct = function (n) { return (Math.max(n, 0) / escala * 100).toFixed(2) + '%' }
    raiz.querySelector('[data-ciclo="estoque"]').style.width = pct(dados.estoque)
    raiz.querySelector('[data-ciclo="recebimento"]').style.width = pct(dados.recebimento)
    raiz.querySelector('[data-ciclo="fornecedores"]').style.width = pct(dados.fornecedores)
    var desc = raiz.querySelector('[data-ciclo="descasamento"]')
    desc.style.width = pct(Math.abs(r.descasamento))
    desc.classList.toggle('folga', r.descasamento < 0)
    for (var k in rotulos) {
      var el = raiz.querySelector('[data-ciclo="' + k + '"] .cicloValor')
      if (el) el.textContent = rotulos[k] + ' ' + fmt(dados[k])
    }
    desc.querySelector('.cicloValor').textContent =
      (r.descasamento < 0 ? 'Folga ≈ ' : 'Descasamento ≈ ') + fmt(Math.abs(r.descasamento))
    raiz.querySelector('#cicloOperacionalDias').textContent = fmt(r.operacional)
    raiz.querySelector('#cicloFinanceiroDias').textContent = fmt(r.descasamento)
    try { localStorage.setItem('giro.ciclo', JSON.stringify(dados)) } catch { /* idem */ }
  }
  function editar(item) {
    var chave = item.dataset.ciclo
    if (!rotulos[chave] || item.querySelector('input')) return
    var rotulo = item.querySelector('.cicloValor')
    var entrada = document.createElement('input')
    entrada.type = 'text'; entrada.inputMode = 'decimal'; entrada.value = String(dados[chave]).replace('.', ',')
    entrada.setAttribute('aria-label', rotulos[chave] + ' em dias')
    rotulo.hidden = true; item.appendChild(entrada); entrada.focus(); entrada.select()
    var fechar = function (confirmar) {
      if (confirmar) {
        var n = Number(entrada.value.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''))
        if (Number.isFinite(n) && n >= 0 && n <= 3650) dados[chave] = n
      }
      entrada.remove(); rotulo.hidden = false; desenhar()
    }
    entrada.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') fechar(true)
      else if (ev.key === 'Escape') fechar(false)
      ev.stopPropagation()
    })
    entrada.addEventListener('blur', function () { if (entrada.isConnected) fechar(true) })
    entrada.addEventListener('dblclick', function (ev) { ev.stopPropagation() })
  }
  raiz.querySelectorAll('[data-ciclo]').forEach(function (item) {
    if (!rotulos[item.dataset.ciclo]) return
    item.title = 'Dois cliques para editar os dias'
    item.addEventListener('dblclick', function () { editar(item) })
    item.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === 'F2') { ev.preventDefault(); editar(item) }
    })
  })
  desenhar()
})()
