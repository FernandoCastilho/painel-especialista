import { useEffect, useId, useRef, useState } from 'react'
import { displayDateBr, maskDateBr, parseDateBr } from './dateBr.js'

// Campo de data dd/mm/aaaa, no mesmo padrão do Capital de Giro. O valor entregue e recebido continua ISO.
export default function DateBR({
  id, value = '', onChange, min, max, required, readOnly, disabled, name,
  'aria-label': ariaLabel, 'aria-describedby': describedBy, 'aria-invalid': invalid,
  className, title,
}) {
  const autoId = useId()
  const fieldId = id || autoId
  const native = useRef(null)
  const [inner, setInner] = useState(value)
  const atual = onChange || readOnly ? value : inner
  const [text, setText] = useState(() => displayDateBr(atual))
  const [focused, setFocused] = useState(false)
  const emitir = (iso) => { if (onChange) onChange(iso); else setInner(iso) }

  useEffect(() => {
    if (!focused) setText(displayDateBr(atual))
  }, [atual, focused])

  const commit = (nextText) => {
    const iso = parseDateBr(nextText)
    if (!nextText.trim()) {
      emitir('')
      return
    }
    if (iso) emitir(iso)
  }

  const openPicker = () => {
    const el = native.current
    if (!el || readOnly || disabled) return
    try { el.showPicker() } catch { el.focus(); el.click() }
  }

  return (
    <span className={`date-br${className ? ' ' + className : ''}`}>
      <input
        id={fieldId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/aaaa"
        maxLength={10}
        value={focused ? text : (displayDateBr(atual) || text)}
        required={required}
        readOnly={readOnly}
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        onFocus={() => { setFocused(true); setText(displayDateBr(atual) || text) }}
        onChange={(event) => {
          const raw = event.target.value
          const iso = parseDateBr(raw)
          if (iso && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
            setText(displayDateBr(iso))
            emitir(iso)
            return
          }
          const next = event.nativeEvent?.inputType === 'insertText' && /^\d[\d/]*$/.test(raw) ? maskDateBr(raw) : raw
          setText(next)
          commit(next)
        }}
        onBlur={() => {
          setFocused(false)
          const iso = parseDateBr(text)
          if (iso) {
            setText(displayDateBr(iso))
            if (iso !== atual) emitir(iso)
          } else if (!text.trim()) {
            setText('')
            if (atual) emitir('')
          } else {
            setText(displayDateBr(atual))
          }
        }}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
      {!readOnly && (
        <button type="button" className="date-br-pick" tabIndex={-1} disabled={disabled} aria-label="Abrir calendário" title="Abrir calendário" onClick={openPicker}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M3 10h18M7 3v4m10-4v4" /></svg>
        </button>
      )}
      <input
        ref={native}
        className="date-br-native"
        type="date"
        name={name}
        tabIndex={-1}
        aria-hidden="true"
        min={min}
        max={max}
        value={/^\d{4}-\d{2}-\d{2}$/.test(atual) ? atual : ''}
        onChange={(event) => {
          const iso = event.target.value
          setText(displayDateBr(iso))
          emitir(iso)
        }}
      />
    </span>
  )
}
