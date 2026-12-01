import { useLayoutEffect, useRef, useState } from 'react'
import { reduceMotion } from './motion.js'
import { countPlan } from './rollNumber.js'

const COUNT_MS = 700

// Número de destaque que conta do zero até o valor na primeira vez que aparece (0,7 s, sem repetir).
// Só conta se já estiver na tela ao surgir; abaixo da dobra, ou com "reduzir movimento", aparece pronto.
// Mudanças depois disso (filtro, nova coleta) entram direto. O texto da página é sempre o valor final: os números da
// contagem só aparecem desenhados por cima (::after no CSS), então leitor de tela, cópia e testes leem o valor certo.
export default function CountUp({ value }) {
  const ref = useRef(null)
  const done = useRef(false)
  const [shown, setShown] = useState(null)
  useLayoutEffect(() => {
    if (done.current) return undefined
    const plan = countPlan(value)
    if (!plan) return undefined // ainda sem número (carregando): espera o valor chegar
    done.current = true
    const box = ref.current?.getBoundingClientRect()
    const visible = box && box.width > 0 && box.bottom > 0 && box.top < window.innerHeight
    if (!visible || reduceMotion() || typeof requestAnimationFrame !== 'function') return undefined
    let frame, start
    setShown(plan.at(0))
    const stop = () => { cancelAnimationFrame(frame); clearTimeout(guard); frame = null; setShown(null) }
    const step = (now) => {
      start ??= now
      const p = Math.min(1, (now - start) / COUNT_MS)
      if (p >= 1) return stop()
      setShown(plan.at(1 - (1 - p) ** 3))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    // se a aba estiver em segundo plano e os quadros pararem, o valor final entra mesmo assim
    const guard = setTimeout(stop, COUNT_MS + 300)
    // interrompida no meio (valor mudou ou a tela remontou): na próxima vez pode contar de novo
    return () => { if (frame != null) done.current = false; stop() }
  }, [value])
  return <span ref={ref} className="conta" data-conta={shown ?? undefined}>{value}</span>
}
