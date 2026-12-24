import { useMemo } from 'react'
import { LampadaQuadro } from './Lampada.jsx'
import { GraficoExtras } from './GraficoExtras.jsx'
import { useDataFile } from './useDataFile.js'
import { useEuroCurve } from './Curves.jsx'
import { useNtnb } from './useNtnb.js'
import { ntnbView } from './ntnb.js'
import { analiseGrafico, comSinal, dadosJuros, leituraExecutiva } from './jurosAnalise.js'

// Os mesmos arquivos dos gráficos da aba (leitura compartilhada): nenhuma busca nova.
export function useDadosJuros({ macro, curves }) {
  const estr = useDataFile('estr.json'), policy = useDataFile('policy-rates.json'), euro = useEuroCurve(), bruto = useNtnb()
  return useMemo(() => dadosJuros({ macro, curves, estr, policy, euro, ntnb: ntnbView(bruto) }), [macro, curves, estr, policy, euro, bruto])
}

// Lâmpada e rodapé de um gráfico: o próprio gráfico os desenha no título e no pé (GraficoExtras.jsx).
export function ComLeitura({ kind, dados, children }) {
  return <GraficoExtras.Provider value={dados ? analiseGrafico(kind, dados) : null}>{children}</GraficoExtras.Provider>
}

const TITULO = { brasil: 'Brasil · leitura executiva', exterior: 'Mundo · leitura executiva' }

export function LeituraJuros({ regiao, dados }) {
  const l = leituraExecutiva(regiao, dados)
  if (!l.cards.length) return null
  return (
    <section className="chart juros-leitura" aria-label={TITULO[regiao]}>
      <LampadaQuadro titulo={TITULO[regiao]} aberto={false}>
        <p className="juros-leitura-data">{l.data}</p>
        {l.avisos.map((t) => <p className="status stale" role="status" key={t}>{t}</p>)}
        {l.resumo && <p className="juros-leitura-resumo"><strong>{l.resumo}</strong></p>}
        <ul className="juros-leitura-numeros" aria-label="Taxa de cada gráfico, com a variação em 1 mês e em 12 meses">
          {l.cards.map((c) => (
            <li key={c.nome}>
              <span>{c.nome}</span>
              <strong>{c.valor}</strong>
              <span>1 mês: <b>{comSinal(c.mes)}</b></span>
              <span>12 meses: <b>{comSinal(c.ano)}</b></span>
            </li>
          ))}
        </ul>
        {l.ligacoes.length > 0 && <h4>Como os gráficos se ligam</h4>}
        <div className="juros-leitura-ligacoes">
          {l.ligacoes.map((x) => (
            <div key={x.titulo}>
              <h5>{x.titulo}</h5>
              <p>{x.fato}</p>
              <p className="juros-leitura-reage"><b>Como costuma reagir:</b> {x.leitura}</p>
            </div>
          ))}
        </div>
        {l.correlacao && <p><strong>Correlação medida:</strong> {l.correlacao}</p>}
        {l.mesa && <p><strong>Na mesa:</strong> {l.mesa}</p>}
        <p><strong>O que observar:</strong> {l.observar}</p>
        <p className="juros-leitura-nota">Os números saem dos gráficos abaixo e mudam com eles; “—” indica que a comparação não está disponível. Andar junto no mesmo período não prova que um causou o outro. “Como costuma reagir” é explicação de mercado, não fato do dia. Não é previsão nem recomendação de investimento.</p>
      </LampadaQuadro>
    </section>
  )
}
