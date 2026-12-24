import { useEffect, useRef } from 'react'
import './Lousa.css'

// Lousa Especialista: página própria (fonte em cotacoes/lousa, montada em public/lousa) encaixada aqui,
// como o Capital de Giro. Ela lê o tema do Painel sozinha e guarda o desenho só no navegador da pessoa.
export default function Lousa() {
  const frame = useRef(null)
  useEffect(() => {
    // A Lousa ocupa o que sobra entre a barra de cima e o menu fixo do celular.
    const barras = [...document.querySelectorAll('.panel-header .nav-top, .panel-header .nav-top .tabs')]
    const ajustar = () => {
      const topo = Math.max(0, Math.ceil(frame.current.getBoundingClientRect().top + window.scrollY))
      const rodape = Math.max(0, ...barras.map(barra => {
        const caixa = barra.getBoundingClientRect()
        return caixa.height && getComputedStyle(barra).position === 'fixed' && caixa.bottom >= innerHeight - 1 ? Math.ceil(innerHeight - caixa.top) : 0
      }))
      frame.current.style.setProperty('--lousa-topo', topo + 'px')
      frame.current.style.setProperty('--lousa-rodape', rodape + 'px')
    }
    const tamanho = new ResizeObserver(ajustar)
    tamanho.observe(document.body)
    for (const barra of barras) tamanho.observe(barra)
    window.addEventListener('resize', ajustar)
    ajustar()
    return () => { tamanho.disconnect(); window.removeEventListener('resize', ajustar) }
  }, [])
  useEffect(() => {
    // Mesmo atalho de dentro da Lousa, para quando o foco está no Painel.
    const tecla = e => {
      if (e.key !== 'Enter' || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return
      e.preventDefault()
      frame.current.contentWindow.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', altKey: true }))
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])
  return <iframe ref={frame} className="lousa" title="Lousa Especialista" src="./lousa/index.html" allow="clipboard-read; clipboard-write; fullscreen" />
}
