import { useDataFile } from './useDataFile.js'
import Help from './Help.jsx'
import Lampada from './Lampada.jsx'
import FluxoHistorico from './FluxoHistorico.jsx'
import { leituraFluxo } from './fluxoLeitura.js'
import './FluxoCambial.css'

// US$ milhões -> "+US$ 1,72 bi" (sinal sempre, menos tipográfico)
export const bi = (v) => !Number.isFinite(v) ? '—' : `${v < 0 ? '−' : '+'}US$ ${Math.abs(v / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} bi`
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const nomeMes = (ym) => ym ? MESES[Number(ym.slice(5, 7)) - 1] : ''
const diaMes = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : ''

// Barras entrada/saída do mês em escala comum aos dois blocos, com o valor ao lado.
function Barras({ entrada, saida, max }) {
  return (
    <span className="fluxo-barras">
      <span className="fluxo-barra-linha"><small>saída</small><span className="fluxo-barra saida" style={{ width: `${saida / max * 100}%` }} /><em>{bi(saida).slice(1)}</em></span>
      <span className="fluxo-barra-linha"><small>entrada</small><span className="fluxo-barra entrada" style={{ width: `${entrada / max * 100}%` }} /><em>{bi(entrada).slice(1)}</em></span>
    </span>
  )
}

function Bloco({ titulo, dados, max }) {
  return (
    <div className="fluxo-bloco">
      <div className="fluxo-bloco-topo"><span>{titulo}</span><strong className={dados.saldo < 0 ? 'down' : 'up'}>{bi(dados.saldo)}</strong></div>
      <Barras entrada={dados.entrada} saida={dados.saida} max={max} />
    </div>
  )
}

// Card do Panorama, abaixo de dólar/euro: saldo parcial do mês, comercial e financeiro
// com barras entrada/saída, acumulado no ano, mês anterior fechado e histórico mensal ao lado do dólar. Dado preliminar do BCB,
// sempre com a data do último dado; se a coleta parar, a data antiga fica visível.
export default function FluxoCambial() {
  const file = useDataFile('fluxo-cambial.json')
  const s = file.data?.series
  if (!s?.ate || !s.total) return null
  const stale = s.stale || file.stale
  const leitura = s.total.saldo >= 0
    ? `Entrou mais do que saiu em ${nomeMes(s.mes)}, puxado pelo ${s.comercial.saldo >= s.financeiro.saldo ? 'comercial' : 'financeiro'}.`
    : `Saiu mais do que entrou em ${nomeMes(s.mes)}, puxado pelo ${s.comercial.saldo <= s.financeiro.saldo ? 'comercial' : 'financeiro'}.`
  const analise = leituraFluxo(s.historico)
  return (
    <section className="fluxo-card" aria-label="Fluxo cambial">
      <header className="fluxo-topo">
        <div>
          <div className="fluxo-titulo">
            <h2>Fluxo cambial</h2>
            <Help label="O que é: fluxo cambial" wide>BCB, Movimento de câmbio contratado. Contratos fechados, sem interbancário nem operações do BCB.</Help>
            {analise && <Lampada titulo="Fluxo cambial e dólar" {...analise} />}
          </div>
          <p>Entrada e saída de moeda estrangeira · BCB</p>
        </div>
        <span className={`fluxo-selo${stale ? ' stale' : ''}`}>{stale ? 'preliminar · último dado' : 'preliminar'} · até {diaMes(s.ate)}</span>
      </header>
      <div className="fluxo-saldo">
        <strong className={s.total.saldo < 0 ? 'down' : 'up'}>{bi(s.total.saldo)}</strong>
        <span>em {nomeMes(s.mes)}</span>
      </div>
      <p className="fluxo-leitura">{leitura}</p>
      <div className="fluxo-blocos">
        <Bloco titulo="Comercial" dados={s.comercial} max={Math.max(s.comercial.entrada, s.comercial.saida, s.financeiro.entrada, s.financeiro.saida, 1)} />
        <Bloco titulo="Financeiro" dados={s.financeiro} max={Math.max(s.comercial.entrada, s.comercial.saida, s.financeiro.entrada, s.financeiro.saida, 1)} />
      </div>
      <dl className="fluxo-resumo">
        <div><dt>Acumulado no ano</dt><dd className={s.total.saldoAno < 0 ? 'down' : 'up'}>{bi(s.total.saldoAno)}</dd></div>
        <div><dt>{nomeMes(s.mesAnterior)[0].toUpperCase() + nomeMes(s.mesAnterior).slice(1)} fechado</dt><dd className={s.total.mesAnterior < 0 ? 'down' : 'up'}>{bi(s.total.mesAnterior)}</dd></div>
        <div><dt>Comercial no ano</dt><dd className={s.comercial.saldoAno < 0 ? 'down' : 'up'}>{bi(s.comercial.saldoAno)}</dd></div>
        <div><dt>Financeiro no ano</dt><dd className={s.financeiro.saldoAno < 0 ? 'down' : 'up'}>{bi(s.financeiro.saldoAno)}</dd></div>
      </dl>
      <FluxoHistorico historico={s.historico} />
    </section>
  )
}
