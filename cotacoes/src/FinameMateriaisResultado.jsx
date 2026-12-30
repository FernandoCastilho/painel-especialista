import BndesQuadro from './BndesQuadro.jsx'
import { brl, pct } from './finameMateriaisTela.js'

export default function FinameMateriaisResultado({ res, cet, nomeParcela, primeiraAmortizacao, venceEm, aVista, cetAjuda, ajuda, custoTotal, partesDoCusto, sobra }) {
  return (
    <BndesQuadro id="bq-resultado" icone="resultado" titulo="Resultado da simulação" aberto className="bq-resultado" erro={!res} resumo={res ? `CET ${cet ? pct(cet.anual, 2) : '—'}` : 'Sem resultado'}>
      {res ? <>
        <dl className="bq-numeros">
          <div className="is-parcela"><dt>{nomeParcela}</dt><dd>{brl(res.primeiraParcela)}</dd>
            <dd className="bq-nota">{res.parcelasAmortizacao} {res.parcelasAmortizacao === 1 ? 'parcela' : 'parcelas'} com amortização{primeiraAmortizacao ? ` · ${venceEm(primeiraAmortizacao)}` : ''}</dd></div>
          <div className="is-total"><dt>Total pago</dt><dd>{brl(res.total)}</dd>{aVista > 0 && <dd className="bq-nota">Inclui {brl(aVista)} à vista</dd>}</div>
          <div><dt>{res.indice ? 'CET com índice projetado' : 'CET estimado'}{ajuda('CET anual', cetAjuda)}</dt><dd>{cet ? pct(cet.anual, 2) : '—'}</dd></div>
          <div><dt>Valor líquido</dt><dd>{cet ? brl(cet.liquido) : '—'}</dd></div>
        </dl>
        <dl className="bq-linhas bq-custo">
          <div><dt>Última parcela</dt><dd>{brl(res.ultimaParcela)}</dd></div>
          <div className="is-custo"><dt>Custo total</dt><dd>{brl(custoTotal)}</dd></div>
          {partesDoCusto.map(parte => <div key={parte.label}><dt>{parte.label}</dt><dd>{custoTotal > 0 && <small>{pct(100 * parte.value / custoTotal)}</small>}{brl(parte.value)}</dd></div>)}
          {sobra && <div className="is-sobra"><dt>Arredondamento: as partes somam {brl(sobra.sum)}; a diferença vem de arredondar cada parte em centavos</dt><dd>{brl(sobra.diff)}</dd></div>}
        </dl>
      </> : <p className="cx-hint">Confira os campos marcados em Dados da operação e Encargos e custos para ver o resultado.</p>}
    </BndesQuadro>
  )
}
