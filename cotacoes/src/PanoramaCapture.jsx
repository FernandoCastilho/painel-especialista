import { useRef, useState } from 'react'
import { renderPanoramaCard } from './panoramaCard.js'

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

export default function PanoramaCapture({ content, slot, items }) {
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState(null)
  const [message, setMessage] = useState('')
  const trigger = useRef(null)
  const [compact, setCompact] = useState(false)
  const canShare = file && navigator.canShare?.({ files: [file] })

  async function capture(asCard, event) {
    if (busy || !content.current) return
    trigger.current = event.currentTarget
    setCompact(asCard)
    setBusy(true)
    setFile(null)
    setMessage('Preparando a imagem…')
    try {
      const image = asCard ? renderPanoramaCard(items, slot) : capturePanorama(content.current)
      const [blob, copied] = await Promise.all([image, copyPng(image)])
      const edition = slot.hour == null ? '' : '-' + String(slot.hour).padStart(2, '0') + 'h00'
      setFile(new File([blob], 'panorama-do-dia-' + (asCard ? 'cartao-' : '') + slot.day + edition + '.png', { type: 'image/png' }))
      setMessage(asCard ? (copied ? 'Cartão copiado.' : 'Cartão pronto para compartilhar ou baixar.') : (copied ? 'Imagem copiada.' : 'Imagem pronta para compartilhar ou baixar.'))
    } catch {
      setMessage('Não foi possível gerar a imagem. Toque no botão para tentar de novo.')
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
    <button type="button" aria-disabled={busy || undefined} aria-expanded={!!message && compact}
      aria-label="Compartilhar cartão do Panorama para WhatsApp" title="Compartilhar cartão do Panorama para WhatsApp" onClick={event => capture(true, event)}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3.5 20.5 4.8 16.4A8.5 8.5 0 1 1 8 19.3Z" /><path d="M9 8.6c0 3.3 3 6.4 6.4 6.4l1.1-1.4-2-1-1 .9a5 5 0 0 1-2.9-2.9l.9-1-1-2Z" /></svg>
    </button>
    <button type="button" aria-disabled={busy || undefined} aria-expanded={!!message && !compact}
      aria-label="Copiar imagem do Panorama do dia" title="Copiar imagem do Panorama do dia" onClick={event => capture(false, event)}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h4v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
    </button>
    <span className="sr-only" role="status">{message}</span>
    {message && <div className="mp-export-panel" role="group" aria-label={compact ? "Cartão do Panorama" : "Imagem do Panorama"}>
      <p aria-hidden="true">{message}</p>
      {file && <div className="mp-export-options">
        {canShare && <button type="button" onClick={share}>{compact ? 'Compartilhar cartão' : 'Compartilhar imagem'}</button>}
        <button type="button" onClick={download}>Baixar PNG</button>
      </div>}
      {!busy && <button type="button" className="mp-export-dismiss" aria-label="Fechar opções da imagem" onClick={dismiss}>×</button>}
    </div>}
  </>
}
