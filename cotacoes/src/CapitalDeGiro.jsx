import { useEffect, useRef } from 'react'
import { readTheme, setThemePreference } from './systemTheme.js'
import template from '../giro/dist/index.html?raw'
import fontes from '../giro/dist/fontes.txt?url'
import './GiroIntegrado.css'

// Os recursos são fontes locais da mesma revisão do painel. Só são carregados
// ao abrir o Giro. O documento isolado preserva as folhas de estilo do Mercado.
const recursos = import.meta.glob('../giro/dist/*.{js,css}', { eager: true, query: '?raw', import: 'default' })
function recurso(nome) {
  const texto = recursos[`../giro/dist/${nome}`]
  if (!texto) throw new Error(`Recurso do Capital de Giro ausente: ${nome}`)
  return texto
}

// Só texto estático incluído pelo compilador, nunca valores de simulações.
const pagina = template
  .replace(/<link [^>]*href="([\w-]+\.css)"[^>]*>/g, (_, nome) => `<style>${recurso(nome)}</style>`)
  .replace(/<script src="([\w-]+\.js)"><\/script>/g, (_, nome) => `<script>${recurso(nome)}</script>`)
  .replace('href="fontes.txt"', () => `href="${fontes}"`)

export default function CapitalDeGiro({ onBack }) {
  const frame = useRef(null)
  const voltar = useRef(onBack)
  useEffect(() => { voltar.current = onBack }, [onBack])

  useEffect(() => {
    const el = frame.current
    const raiz = document.documentElement
    const ajustarTema = () => el.contentWindow?.applyGiroTheme?.(raiz.dataset.theme || readTheme())
    const tema = new MutationObserver(ajustarTema)
    tema.observe(raiz, { attributes: true, attributeFilter: ['data-theme'] })
    // A barra superior muda de altura com a largura e com os avisos do painel.
    const ajustarAltura = () => {
      const topo = Math.max(0, Math.ceil(el.getBoundingClientRect().top + window.scrollY))
      el.style.setProperty('--giro-topo', topo + 'px')
    }
    const tamanho = new ResizeObserver(ajustarAltura)
    tamanho.observe(document.body)
    for (const barra of document.querySelectorAll('body > #root > :not(main)')) tamanho.observe(barra)
    window.addEventListener('resize', ajustarAltura)
    ajustarAltura()
    return () => {
      tema.disconnect()
      tamanho.disconnect()
      window.removeEventListener('resize', ajustarAltura)
    }
  }, [])

  function conectar({ currentTarget }) {
    const app = currentTarget.contentWindow
    if (!app?.applyGiroTheme) return
    app.applyGiroTheme(document.documentElement.dataset.theme || readTheme())
    app.giroToggleTheme = () => setThemePreference(app.document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
    const back = app.document.getElementById('voltarPainel')
    back.hidden = !voltar.current
    back.onclick = () => voltar.current?.()
  }

  return <section className="giro-screen giro-integrado" aria-label="Capital de Giro">
    <iframe title="Capital de Giro" ref={frame} className="giro-simulador" srcDoc={pagina} onLoad={conectar} />
  </section>
}
