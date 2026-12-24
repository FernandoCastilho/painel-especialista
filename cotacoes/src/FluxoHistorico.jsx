import { useId, useState } from 'react'
import { useWidth } from './HistoryChart.jsx'
import { marcasRedondas } from './chartEixo.js'
import { nextChartIndex } from './chartNavigation.js'
import { focoPorTeclado, rotuloEixo, saidaDeToque } from './chartToque.js'
import { mesCurto, mesesDoHistorico, sinal } from './fluxoLeitura.js'

const PERIODOS = [[12, '12 meses'], [24, '24 meses'], [60, '5 anos']]
const bi = (v) => `${sinal(v / 1000, 2)} bi`
const reais = (v) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
const ESQ = 46, DIR = 8, BARRAS = [22, 142], LINHA = [184, 262], ALTURA = 286

// Dois quadros com o mesmo eixo de meses: saldo em barras e, abaixo, o dólar no fim de cada mês.
// Escalas separadas de propósito: sobrepor as duas sugeriria uma relação que os dados podem não ter.
export default function FluxoHistorico({ historico }) {
  const meses = mesesDoHistorico(historico)
  const [periodo, setPeriodo] = useState(24)
  const [foco, setFoco] = useState(null)
  const [ref, largura] = useWidth()
  const titulo = useId()
  if (!meses) return null
  // O mês parcial entra além do período escolhido: 24 meses = 24 fechados + o mês em curso.
  const pts = meses.slice(-(periodo + 1)), n = pts.length
  const i = Math.min(foco ?? n - 1, n - 1), p = pts[i]
  const passo = (largura - ESQ - DIR) / n
  const x = (k) => ESQ + passo * (k + 0.5)
  const eixoB = marcasRedondas(Math.min(0, ...pts.map((d) => d.total)) / 1000, Math.max(0, ...pts.map((d) => d.total)) / 1000, { min: 3, max: 6 })
  const eixoL = marcasRedondas(Math.min(...pts.map((d) => d.dolar)), Math.max(...pts.map((d) => d.dolar)), { min: 3, max: 5 })
  const yB = (v) => BARRAS[1] - (v / 1000 - eixoB.lo) / (eixoB.hi - eixoB.lo) * (BARRAS[1] - BARRAS[0])
  const yL = (v) => LINHA[1] - (v - eixoL.lo) / (eixoL.hi - eixoL.lo) * (LINHA[1] - LINHA[0])
  // Rótulo de mês ocupa uns 44 px e o último é puxado para dentro: conta de trás para a frente e o último encosta na borda direita, sem cortar.
  const cada = Math.max(1, Math.ceil(68 / passo))
  const aponta = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    setFoco(Math.min(n - 1, Math.max(0, Math.floor((e.clientX - r.left - ESQ) / passo))))
  }
  return (
    <section className="fluxo-hist" aria-labelledby={titulo}>
      <div className="fluxo-hist-topo">
        <h3 id={titulo}>Saldo mensal e dólar</h3>
        <div className="seg" role="group" aria-label="Período do histórico do fluxo cambial">
          {PERIODOS.map(([v, rotulo]) => <button type="button" key={v} aria-pressed={periodo === v} onClick={() => { setPeriodo(v); setFoco(null) }}>{rotulo}</button>)}
        </div>
      </div>
      <dl className="fluxo-hist-mes" aria-live="polite">
        <div><dt>Saldo {mesCurto(p.m)}{p === meses.at(-1) ? ' · parcial' : ''}</dt><dd className={p.total < 0 ? 'down' : 'up'}>{bi(p.total)}</dd></div>
        <div><dt>Comercial</dt><dd>{bi(p.comercial)}</dd></div>
        <div><dt>Financeiro</dt><dd>{bi(p.financeiro)}</dd></div>
        <div><dt>Dólar</dt><dd>{reais(p.dolar)} <small>{sinal(p.varDolar, 2)}%</small></dd></div>
      </dl>
      <div ref={ref} className="fluxo-hist-plot">
        <svg viewBox={`0 0 ${largura} ${ALTURA}`} width="100%" height={ALTURA} role="img" tabIndex={0}
          aria-label={`Saldo mensal do fluxo cambial e dólar de ${mesCurto(pts[0].m)} a ${mesCurto(p === pts.at(-1) ? p.m : pts.at(-1).m)}. Use as setas para percorrer os meses; os valores estão na tabela abaixo.`}
          onPointerDown={aponta} onPointerMove={aponta} onPointerLeave={(e) => { if (!saidaDeToque(e)) setFoco(null) }}
          onFocus={(e) => { if (focoPorTeclado(e)) setFoco(n - 1) }} onBlur={() => setFoco(null)}
          onKeyDown={(e) => { const k = nextChartIndex(e.key, i, n); if (k !== null) { e.preventDefault(); setFoco(k) } }}>
          <text className="fluxo-hist-rotulo" x="0" y="12">Saldo do mês, US$ bilhões</text>
          {eixoB.ticks.map((t) => <g key={t}><line className={t === 0 ? 'zero' : undefined} x1={ESQ} x2={largura - DIR} y1={yB(t * 1000)} y2={yB(t * 1000)} /><text x={ESQ - 6} y={yB(t * 1000) + 4} textAnchor="end">{rotuloEixo(t, eixoB.casas)}</text></g>)}
          <rect className="fluxo-hist-foco" x={x(i) - passo / 2} width={passo} y={BARRAS[0]} height={LINHA[1] - BARRAS[0]} />
          {pts.map((d, k) => <rect key={d.m} className={`fluxo-hist-barra ${d.total < 0 ? 'saida' : 'entrada'}${d === meses.at(-1) ? ' parcial' : ''}`} x={x(k) - Math.max(1, passo * 0.35)} width={Math.max(2, passo * 0.7)} y={Math.min(yB(d.total), yB(0))} height={Math.max(1, Math.abs(yB(d.total) - yB(0)))} rx={passo > 8 ? 2 : 0} />)}
          <text className="fluxo-hist-rotulo" x="0" y="172">Dólar no fim do mês, PTAX em R$</text>
          {eixoL.ticks.map((t) => <g key={t}><line x1={ESQ} x2={largura - DIR} y1={yL(t)} y2={yL(t)} /><text x={ESQ - 6} y={yL(t) + 4} textAnchor="end">{rotuloEixo(t, Math.max(2, eixoL.casas))}</text></g>)}
          <polyline className="fluxo-hist-linha" points={pts.map((d, k) => `${x(k).toFixed(1)},${yL(d.dolar).toFixed(1)}`).join(' ')} />
          <circle className="fluxo-hist-ponto" cx={x(i)} cy={yL(p.dolar)} r="4" />
          {pts.map((d, k) => (n - 1 - k) % cada === 0 && x(k) > ESQ + 12 ? <text key={d.m} x={Math.min(x(k), largura - 24)} y={ALTURA - 6} textAnchor="middle">{mesCurto(d.m)}</text> : null)}
        </svg>
      </div>
      <p className="fluxo-hist-chave"><span><i className="entrada" /> entrou mais do que saiu</span><span><i className="saida" /> saiu mais do que entrou</span><span><i className="parcial" /> mês parcial</span></p>
      <details className="table">
        <summary>Ver tabela mês a mês</summary>
        <div className="scroll" role="region" tabIndex={0} aria-label="Tabela do histórico do fluxo cambial">
          <table>
            <thead><tr><th scope="col">Mês</th><th scope="col">Saldo</th><th scope="col">Comercial</th><th scope="col">Financeiro</th><th scope="col">Dólar</th><th scope="col">Var. do dólar</th></tr></thead>
            <tbody>{[...pts].reverse().map((d) => <tr key={d.m}><td>{mesCurto(d.m)}{d === meses.at(-1) ? '*' : ''}</td><td>{bi(d.total)}</td><td>{bi(d.comercial)}</td><td>{bi(d.financeiro)}</td><td>{reais(d.dolar)}</td><td>{sinal(d.varDolar, 2)}%</td></tr>)}</tbody>
          </table>
        </div>
        <p>Saldos em US$ bilhões. * Mês parcial: fluxo e dólar até {historico.ate.split('-').reverse().join('/')}.</p>
      </details>
    </section>
  )
}
