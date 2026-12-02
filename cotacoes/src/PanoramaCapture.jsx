import { useRef, useState } from 'react'

async function capturePanorama(element) {
  const { domToBlob } = await import('modern-screenshot')
  await document.fonts?.ready
  const bounds = element.getBoundingClientRect()
  const width = Math.ceil(bounds.width)
  const height = Math.ceil(bounds.height)
  // Limita o tamanho do PNG em navegadores móveis, mantendo o quadro inteiro.
  const scale = Math.min(2, 4096 / Math.max(width, height))
  const blob = await domToBlob(element, {
    width, height, scale,
    filter: node => !(node instanceof Element && node.classList.contains('mp-export-panel')),
    features: { copyScrollbar: false, restoreScrollPosition: false },
    onCloneEachNode: node => {
      if (node instanceof HTMLElement && node.classList.contains('mp-ribbon')) node.style.position = 'static'
      if (node instanceof HTMLElement && node.classList.contains('mp-ribbon-actions')) node.style.opacity = '0'
    },
  })
  if (!blob?.size) throw new Error('PNG vazio')
  return blob
}

async function copyPng(image) {
  if (!navigator.clipboard?.write || typeof ClipboardItem !== 'function') return false
  try {
    // O Safari exige iniciar a escrita no clique. O PNG pode chegar pela promessa.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })])
    return true
  } catch {
    return false
  }
}

export default function PanoramaCapture({ content, slot }) {
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)
  const [message, setMessage] = useState('')
  const trigger = useRef(null)
  const canShare = file && navigator.canShare?.({ files: [file] })

  async function capture() {
    if (busy || !content.current) return
    setBusy(true)
    setFile(null)
    setMessage('Preparando a imagem…')
    try {
      const image = capturePanorama(content.current)
      const [blob, copied] = await Promise.all([image, copyPng(image)])
      const edition = slot.hour == null ? '' : '-' + String(slot.hour).padStart(2, '0') + 'h00'
      setFile(new File([blob], 'panorama-do-dia-' + slot.day + edition + '.png', { type: 'image/png' }))
      setMessage(copied ? 'Imagem copiada.' : 'Imagem pronta para compartilhar ou baixar.')
    } catch {
      setMessage('Não foi possível gerar a imagem. Toque na câmera para tentar de novo.')
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    try {
      await navigator.share({ files: [file], title: 'Panorama do dia' })
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('O compartilhamento falhou. Você ainda pode baixar o PNG.')
    }
  }

  function download() {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }

  function dismiss() {
    setMessage('')
    trigger.current?.focus({ preventScroll: true })
  }

  return <>
    <button ref={trigger} type="button" aria-disabled={busy || undefined} aria-expanded={!!message}
      aria-label="Copiar imagem do Panorama do dia" title="Copiar imagem do Panorama do dia" onClick={capture}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h4v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
    </button>
    <span className="sr-only" role="status">{message}</span>
    {message && <div className="mp-export-panel" role="group" aria-label="Imagem do Panorama">
      <p aria-hidden="true">{message}</p>
      {file && <div className="mp-export-options">
        {canShare && <button type="button" onClick={share}>Compartilhar imagem</button>}
        <button type="button" onClick={download}>Baixar PNG</button>
      </div>}
      {!busy && <button type="button" className="mp-export-dismiss" aria-label="Fechar opções da imagem" onClick={dismiss}>×</button>}
    </div>}
  </>
}
