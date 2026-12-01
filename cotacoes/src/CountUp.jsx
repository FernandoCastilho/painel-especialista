import { useLayoutEffect, useRef, useState } from 'react'
import { reduceMotion } from './motion.js'
import { countPlan } from './rollNumber.js'

const COUNT_MS = 700

// Número de destaque que conta do zero até o valor na primeira vez que aparece (0,7 s, sem repetir).
// Só conta se já estiver na tela ao surgir; abaixo da dobra, ou com "reduzir movimento", aparece pronto.
// Mudanças depois disso (filtro, nova coleta) entram direto. O leitor de tela recebe sempre o valor final.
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
    const step = (now) => {
      start ??= now
      const p = Math.min(1, (now - start) / COUNT_MS)
      if (p >= 1) { frame = null; setShown(null); return }
      setShown(plan.at(1 - (1 - p) ** 3))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    // interrompida no meio (valor mudou ou a tela remontou): na próxima vez pode contar de novo
    return () => { if (frame != null) { cancelAnimationFrame(frame); done.current = false } setShown(null) }
  }, [value])
  return <span ref={ref} className="conta">{shown == null ? value : <><span aria-hidden="true">{shown}</span><span className="sr-only">{value}</span></>}</span>
}
