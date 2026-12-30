import { useEffect, useId, useRef, useState } from 'react'
import { displayDateBr, maskDateBr, parseDateBr } from './dateBr.js'

// Campo de data dd/mm/aaaa, no mesmo padrão do Capital de Giro. O valor entregue e recebido continua ISO.
export default function DateBR({
  id, value = '', onChange, min, max, required, readOnly, disabled, name, opcional,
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
  // Item 55: data que não existe (31/02/2027) ou incompleta não some em silêncio.
  // O texto digitado fica no campo, com aviso, e a data anterior não volta sozinha.
  const [erro, setErro] = useState(false)
  // Campo opcional que começa em branco não tem data anterior: o aviso diz que
  // a conta segue como se o campo estivesse em branco (parecer de 30/12/2026).
  const [erroSemAnterior, setErroSemAnterior] = useState(false)
  // Limpar que deixa o campo vazio muda o valor para o mesmo '' que a conta já
  // usa: sem sinal no valor, o sinal é a tela redesenhar por fora depois que o
  // aviso assentou ao sair do campo. Aí texto inválido e aviso saem juntos.
  const [erroAssentado, setErroAssentado] = useState(false)
  const prontoParaLimpar = useRef(false)
  useEffect(() => { if (erroAssentado) prontoParaLimpar.current = true }, [erroAssentado])
  // Valor que a tela deve ter enquanto o aviso está de pé: em campo opcional, a
  // data anterior; nos demais, sem data (o resultado anterior saiu). Se o valor
  // mudar por fora (Limpar volta ao padrão, linha removida traz a próxima), o
  // campo acompanha o valor novo e o aviso some — nunca fica preso mostrando
  // 31/02 enquanto a conta usa outra data (parecer de 29/12/2026, ajuste 2).
  const esperadoComErro = useRef(null)
  const emitir = (iso) => { if (onChange) onChange(iso); else setInner(iso) }
  const marcarErro = () => {
    esperadoComErro.current = opcional ? atual : ''
    setErroSemAnterior(Boolean(opcional && !atual))
    setErro(true)
    if (!opcional && atual) emitir('')
  }

  // Mudou por fora enquanto o aviso estava de pé: acompanha já nesta
  // renderização, sem piscar o texto inválido depois do Limpar.
  if (erro && (atual !== esperadoComErro.current
    || (!focused && erroAssentado && prontoParaLimpar.current && atual === esperadoComErro.current))) {
    esperadoComErro.current = null
    prontoParaLimpar.current = false
    setErro(false)
    setErroAssentado(false)
    setText(displayDateBr(atual))
  }

  useEffect(() => {
    if (!focused && !erro) setText(displayDateBr(atual))
  }, [atual, focused, erro])

  const commit = (nextText) => {
    const iso = parseDateBr(nextText)
    if (!nextText.trim()) {
      setErro(false)
      setErroAssentado(false)
      emitir('')
      return
    }
    if (iso) {
      setErro(false)
      setErroAssentado(false)
      emitir(iso)
      return
    }
    // Data completa que não existe: avisa já e tira o resultado da data anterior,
    // para ele não ficar como se fosse da data digitada. Em campo opcional, a
    // data anterior fica e o aviso no campo diz que o digitado não valeu —
    // nunca vira "sem data" calculando em silêncio.
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(nextText.trim())) marcarErro()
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
        value={focused || erro ? text : (displayDateBr(atual) || text)}
        required={required}
        readOnly={readOnly}
        disabled={disabled}
        title={title}
        aria-label={ariaLabel}
        aria-describedby={[describedBy, erro && `${fieldId}-data-erro`].filter(Boolean).join(' ') || undefined}
        aria-invalid={erro ? true : invalid}
        onFocus={() => { setFocused(true); if (!erro) setText(displayDateBr(atual) || text) }}
        onChange={(event) => {
          const raw = event.target.value
          const iso = parseDateBr(raw)
          if (iso && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
            setErro(false)
            setErroAssentado(false)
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
            setErro(false)
            setErroAssentado(false)
            setText(displayDateBr(iso))
            if (iso !== atual) emitir(iso)
          } else if (!text.trim()) {
            setErro(false)
            setErroAssentado(false)
            setText('')
            if (atual) emitir('')
          } else {
            // Inválida ou incompleta ao sair (ou Enter): texto fica, aviso aparece
            // e a data anterior não volta sozinha.
            marcarErro()
            setErroAssentado(true)
          }
        }}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
      {!readOnly && (
        <button type="button" className="date-br-pick" tabIndex={-1} disabled={disabled} aria-label="Abrir calendário" title="Abrir calendário" onClick={openPicker}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M3 10h18M7 3v4m10-4v4" /></svg>
        </button>
      )}
      {erro && <span className="date-br-erro" id={`${fieldId}-data-erro`} role="alert">Data inválida. Confira dia, mês e ano.{opcional ? (erroSemAnterior ? ' A conta segue como se o campo estivesse em branco.' : ' A conta segue com a data anterior.') : ''}</span>}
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
          setErro(false)
          setErroAssentado(false)
          setText(displayDateBr(iso))
          emitir(iso)
        }}
      />
    </span>
  )
}
