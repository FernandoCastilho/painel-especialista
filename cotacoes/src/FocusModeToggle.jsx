import { useEffect, useState } from 'react'

export default function FocusModeToggle({ className = 'focus-mode-toggle' }) {
  const [telaCheia, setTelaCheia] = useState(() => document.fullscreenElement === document.documentElement)
  const [erroTelaCheia, setErroTelaCheia] = useState(false)
  useEffect(() => {
    const sincronizar = () => setTelaCheia(document.fullscreenElement === document.documentElement)
    document.addEventListener('fullscreenchange', sincronizar)
    return () => document.removeEventListener('fullscreenchange', sincronizar)
  }, [])
  const telaCheiaDisponivel = telaCheia || Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen)
  const alternarTelaCheia = async () => {
    setErroTelaCheia(false)
    try {
      if (document.fullscreenElement === document.documentElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setErroTelaCheia(true)
    }
  }
  const focusLabel = telaCheia ? 'Sair da tela cheia' : 'Ativar tela cheia'
  return (
    <>
      <button type="button" className={className} aria-label={focusLabel} aria-pressed={telaCheia} title={telaCheiaDisponivel ? focusLabel : 'Tela cheia indisponível neste navegador'} disabled={!telaCheiaDisponivel} onClick={alternarTelaCheia}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d={telaCheia ? 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5' : 'M4 9V4h5m11 5V4h-5M4 15v5h5m11-5v5h-5'} />
        </svg>
      </button>
      {erroTelaCheia && <span className="fullscreen-status" role="status">O navegador não permitiu a tela cheia.</span>}
    </>
  )
}
