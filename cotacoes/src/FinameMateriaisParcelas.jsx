import BndesQuadro from './BndesQuadro.jsx'
import { brl, num, data } from './finameMateriaisTela.js'

export default function FinameMateriaisParcelas({ res, giro, ajuda, hoje, formalizacao, venceEm }) {
  return (
    <BndesQuadro id="bq-parcelas" icone="parcelas" titulo="Parcelas" resumo={`${res.parcelas.filter(p => p.pago > 0).length} pagamentos · total pago ${brl(res.total)}`}>
      <div className="desk-panel cx-panel fm-fluxo-panel">
        <p className="cx-hint cx-pad" id="fm-calendario-hipotetico">Calendário estimado. Não use como memória contratual.{giro && ' O IOF diário aparece dividido pelas parcelas; no valor à vista, ele entra inteiro na liberação.'}{ajuda('Fluxo parcela a parcela', `Formalização em ${data(formalizacao)}; liberação em ${data(hoje)}. Vencimentos definidos pela formalização, com ajuste para o próximo dia útil. Juros a partir da liberação. O dia é o 15; se não for útil (fim de semana ou feriado nacional), vale o próximo. Os juros de cada linha contam os dias corridos desde o vencimento anterior, sobre os dias do ano civil; não é memória contratual. O indexador é o da cotação em uso. Em TLP e LCD, os juros usam os dias úteis do período sobre 252 (só feriados nacionais na contagem; o feriado da praça só adia o vencimento); em TFBD, os dias corridos sobre 360. "Juros pagos" é o que vence no mês: na carência, os juros acumulam e são pagos na periodicidade escolhida. ${giro ? 'IOF PJ geral cobrado na liberação; na tabela, o IOF diário aparece na linha da parcela só para fechar o total.' : 'IOF zero pela premissa de recursos FINAME elegíveis.'} Na linha de liberação, "Total pago" soma as despesas à vista: IOF adicional, TAC e ECG do FGI quando pago à vista.`)}</p>
        <div className="cx-wrap fm-fluxo" role="region" aria-label="Fluxo parcela a parcela" aria-describedby="fm-calendario-hipotetico" tabIndex={0}>
          <table className="cx-matrix fm-tabela">
            <thead><tr><th scope="col">Nº</th><th scope="col">Vencimento</th><th scope="col">Saldo inicial</th>{res.correcao !== 0 && <th scope="col">Correção</th>}<th scope="col">Juros pagos</th><th scope="col">Amortização</th><th scope="col">Parcela</th><th scope="col">Total pago</th><th scope="col">Saldo final</th></tr></thead>
            <tbody>
              <tr className="fm-liberacao"><th scope="row">00 · liberação</th><td>{data(hoje)}</td><td>—</td>{res.correcao !== 0 && <td>—</td>}<td>—</td><td>—</td><td>—</td><td>{num(res.iofFixo + res.tac + (res.fgi && !res.fgi.incorporado ? res.fgi.ecg : 0))}</td><td>{num(res.financiado)}</td></tr>
              {res.parcelas.map((p) => <tr key={p.mes} className={p.carencia ? 'fm-carencia' : undefined}><th scope="row">{String(p.mes).padStart(2, '0')}{p.carencia ? ' · carência' : ''}</th><td>{venceEm(p)}</td><td>{num(p.saldoInicial)}</td>{res.correcao !== 0 && <td>{num(p.correcao)}</td>}<td>{num(p.juros)}</td><td>{num(p.amortizacao)}</td><td>{num(p.parcela)}</td><td>{num(p.pago)}</td><td>{num(p.saldo)}</td></tr>)}
            </tbody>
            <tfoot><tr><th scope="row">Total</th><td>{res.parcelas.length} meses</td><td>—</td>{res.correcao !== 0 && <td>{num(res.correcao)}</td>}<td>{num(res.juros)}</td><td>{num(res.financiado + res.correcao)}</td><td>{num(res.juros + res.financiado + res.correcao)}</td><td>{num(res.total)}</td><td>—</td></tr></tfoot>
          </table>
        </div>
      </div>
    </BndesQuadro>
  )
}
