import { useEffect, useRef, useState } from 'react'
import { readTheme, setThemePreference } from './systemTheme.js'
import './GiroIntegrado.css'

// A calculadora é uma página estática da mesma revisão do painel, no mesmo
// padrão da Lousa: o iframe pede `./giro/index.html` e o navegador busca
// CSS e JS à parte. Tema, voltar, busca e apresentação continuam no mesmo
// documento, porque a página sai da mesma origem.
function urlGiro(apresentacao) {
  const prefixo = String(import.meta.env?.BASE_URL || './').replace(/\/?$/, '/')
  return `${prefixo}giro/index.html${apresentacao ? '?slide=1' : ''}`
}

// O slide usa os números exibidos pelo próprio simulador. Não há uma segunda
// fórmula de cálculo nem formatação adicional dos valores.
function ResultadoSlide({ dados }) {
  if (!dados) return null
  return <div className="calc-result-shell giro-resumo-slide">
    <div className="giro-slide-destaque">
      <div><span>{dados.payLabel}</span><strong>{dados.payment}</strong><small>{dados.paymentNote27}</small></div>
      <div><span>Total pago</span><strong>{dados.totalPaid27}</strong><small>{dados.totalPaidNote27}</small></div>
    </div>
    <dl>{[
      ['Valor líquido', dados.net], ['CET anual', dados.annualCet27],
      ['Juros totais', dados.costInterest27], ['IOF', dados.costTax27],
      ['Demais custos', dados.costOther27], ['Custo total', dados.cost],
    ].map(([label, valor]) => <div key={label}><dt>{label}</dt><dd>{valor}</dd></div>)}</dl>
  </div>
}

export default function CapitalDeGiro({ onBack, apresentacao = false }) {
  const [dados, setDados] = useState(null)
  const observador = useRef(null)
  const frame = useRef(null)
  const voltar = useRef(onBack)
  useEffect(() => { voltar.current = onBack }, [onBack])

  useEffect(() => {
    const el = frame.current
    const raiz = document.documentElement
    const ajustarTema = () => {
      const tema = raiz.dataset.theme || readTheme()
      try { el.contentDocument?.documentElement?.setAttribute('data-theme', tema) } catch { /* iframe ainda não carregou */ }
      el.contentWindow?.applyGiroTheme?.(tema)
    }
    const tema = new MutationObserver(ajustarTema)
    tema.observe(raiz, { attributes: true, attributeFilter: ['data-theme'] })
    if (apresentacao) return () => {
      tema.disconnect()
      observador.current?.disconnect()
    }
    // A barra superior muda de altura com a largura e com os avisos do painel.
    // No celular as abas são fixas. No tablet é a barra que contém as abas.
    const barras = [...document.querySelectorAll('.panel-header .nav-top, .panel-header .nav-top .tabs')]
    const ajustarAltura = () => {
      if (el.hasAttribute('data-apresentando')) return
      const topo = Math.max(0, Math.ceil(el.getBoundingClientRect().top + window.scrollY))
      const rodape = Math.max(0, ...barras.map(barra => {
        const caixa = barra.getBoundingClientRect()
        if (!caixa.height || getComputedStyle(barra).position !== 'fixed' || caixa.bottom < innerHeight - 1) return 0
        return Math.ceil(innerHeight - caixa.top)
      }))
      el.style.setProperty('--giro-topo', topo + 'px')
      el.style.setProperty('--giro-rodape', rodape + 'px')
    }
    const tamanho = new ResizeObserver(ajustarAltura)
    tamanho.observe(document.body)
    for (const barra of barras) tamanho.observe(barra)
    for (const barra of document.querySelectorAll('body > #root > :not(main)')) tamanho.observe(barra)
    window.addEventListener('resize', ajustarAltura)
    ajustarAltura()
    return () => {
      tema.disconnect()
      observador.current?.disconnect()
      tamanho.disconnect()
      window.removeEventListener('resize', ajustarAltura)
    }
  }, [apresentacao])

  function conectar({ currentTarget }) {
    const app = currentTarget.contentWindow
    if (!app?.applyGiroTheme) return
    const temaAtual = document.documentElement.dataset.theme || readTheme()
    try { app.document.documentElement.setAttribute('data-theme', temaAtual) } catch { /* documento isolado */ }
    app.applyGiroTheme(temaAtual)
    app.giroToggleTheme = () => setThemePreference(app.document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
    const back = app.document.getElementById('voltarPainel')
    if (apresentacao) {
      const doc = app.document
      const copiar = () => {
        if (!doc.getElementById('totalsLive').textContent) return setDados(null)
        const ids = ['payLabel', 'payment', 'paymentNote27', 'totalPaid27', 'totalPaidNote27', 'net',
          'annualCet27', 'costInterest27', 'costTax27', 'costOther27', 'cost']
        setDados(Object.fromEntries(ids.map(id => [id, doc.getElementById(id).textContent])))
      }
      observador.current?.disconnect()
      observador.current = new MutationObserver(copiar)
      observador.current.observe(doc.getElementById('terms'), { childList: true, characterData: true, subtree: true })
      // Enquanto se digita, o slide permanece no modo Dados mesmo que se torne válido.
      doc.addEventListener('input', () => currentTarget.dispatchEvent(new Event('input', { bubbles: true })))
      copiar()
      return
    }
    // Eventos de teclado não atravessam o documento da calculadora. Repassar
    // somente a busca do Painel e respeitar os diálogos da operação.
    app.document.addEventListener('keydown', e => {
      if (!e.ctrlKey || !e.shiftKey || e.key.toLowerCase() !== 'f' || e.defaultPrevented ||
          e.altKey || e.metaKey || e.isComposing || e.repeat || app.document.querySelector('dialog:modal')) return
      const busca = new KeyboardEvent('keydown', { key: e.key, shiftKey: true, ctrlKey: true, bubbles: true, cancelable: true })
      if (!currentTarget.dispatchEvent(busca)) e.preventDefault()
    })
    // Ao apresentar, a faixa de cotações não pode cobrir o PDF nem o botão de sair.
    const painel = app.document.getElementById('presentGiro')
    observador.current?.disconnect()
    observador.current = new MutationObserver(() => {
      currentTarget.toggleAttribute('data-apresentando', painel.open)
    })
    observador.current.observe(painel, { attributes: true, attributeFilter: ['open'] })
    back.hidden = !voltar.current
    back.onclick = () => voltar.current?.()
  }

  return <section className="giro-screen giro-integrado" aria-label="Capital de Giro">
    <iframe title="Capital de Giro" ref={frame} className="giro-simulador" src={urlGiro(apresentacao)} onLoad={conectar} />
    {apresentacao && <ResultadoSlide dados={dados} />}
  </section>
}
