import BndesQuadro from './BndesQuadro.jsx'
import { primeiraParcela, removerCenario } from './finameCenarios.js'
import { num, pct, dmy } from './finameMateriaisTela.js'

export default function FinameMateriaisGrade({
  slide, calculados, REVISAR, variosCenarios, grade, destacarColuna, limparColuna, classeColuna,
  escolher, escolhidoIndice, setCenarioRemovido, guardaGrade, erroCampoGrade, mudaCenario,
  celulaCusto, dataUnica, celulaTaxa, fgiOn, temCorrecao, visto, totalMostrado, menorTotal,
  diferencaTotal, ajuda, cetAjuda, cetMostrado, menorCet,
}) {
  return (
    <BndesQuadro id="bq-comparacao" icone="comparacao" titulo="Comparação de cenários" aberto slide={slide} className="fm-cenarios" erro={calculados.some(item => !item.ok)}
      resumo={calculados.some(item => !item.ok) ? REVISAR : variosCenarios ? `${grade.cenarios.length} cenários` : '1 cenário'}>
      <div className="fm-cen-scroll" role="region" aria-label="Grade de cenários" tabIndex={0} onMouseOver={destacarColuna} onFocus={destacarColuna} onMouseLeave={limparColuna} onBlur={limparColuna}>
        <table className="fm-cen-grade" style={{ '--n': grade.cenarios.length }}>
          <thead><tr>
            <th scope="col">Cenário</th>
            {grade.cenarios.map((cenario, i) => <th scope="col" key={i} className={classeColuna(i)}>
              <span className="fm-cen-cabecalho">
                <button type="button" className="fm-cen-titulo" onClick={() => escolher(i)} aria-pressed={i === escolhidoIndice}
                  aria-label={`Cenário ${i + 1}: mostrar fluxo e e-mail`}
                  title="Mostrar fluxo e e-mail deste cenário">{i === escolhidoIndice && <small>Atual</small>}<b>Cenário {i + 1}</b></button>
                <button type="button" className="fm-cen-remover" disabled={grade.cenarios.length <= 1}
                  onClick={() => { const proxima = removerCenario(grade, i); if (proxima !== grade) { setCenarioRemovido(grade); guardaGrade(proxima) } }}
                  aria-label={`Tirar cenário ${i + 1}`}>×</button>
              </span>
            </th>)}
          </tr></thead>
          <tbody>
            <tr>
              <th scope="row">Prazo (meses)</th>
              {grade.cenarios.map((cenario, i) => <td key={i} className={classeColuna(i)}>
                <span className="fm-cen-campo"><input inputMode="numeric" autoComplete="off" aria-label={`Prazo do cenário ${i + 1} em meses`} {...erroCampoGrade(i, 'prazo')}
                  value={cenario.prazo} onChange={event => mudaCenario(i, { prazo: event.target.value.replace(/\D/g, '').slice(0, 3) })} /></span>
              </td>)}
            </tr>
            <tr>
              <th scope="row">Carência (meses)</th>
              {grade.cenarios.map((cenario, i) => <td key={i} className={classeColuna(i)}>
                <span className="fm-cen-campo"><input inputMode="numeric" autoComplete="off" aria-label={`Carência do cenário ${i + 1} em meses`} {...erroCampoGrade(i, 'carencia')}
                  value={cenario.carencia} onChange={event => mudaCenario(i, { carencia: event.target.value.replace(/\D/g, '').slice(0, 3) })} /></span>
              </td>)}
            </tr>
            <tr>
              <th scope="row">Custo financeiro</th>
              {grade.cenarios.map((cenario, i) => <td key={i} className={classeColuna(i)}>{celulaCusto(cenario, i)}</td>)}
            </tr>
            <tr>
              <th scope="row">Taxa de referência a.a.{dataUnica && <small className="fm-cen-data">Painel · {dmy(dataUnica)}</small>}</th>
              {grade.cenarios.map((cenario, i) => <td key={i} className={classeColuna(i)}>{celulaTaxa(cenario, i)}</td>)}
            </tr>
            <tr>
              <th scope="row">Taxa final a.a.</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? pct(item.result.taxa, 2) : '—'}</td>)}
            </tr>
            <tr className="fm-cen-parcela">
              <th scope="row">1ª parcela</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? num(primeiraParcela(item)) : '—'}</td>)}
            </tr>
            {fgiOn && <tr>
              <th scope="row">ECG à vista</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok && item.result.fgi ? num(item.result.fgi.ecg) : '—'}</td>)}
            </tr>}
            <tr>
              <th scope="row">{temCorrecao ? 'Juros e correção' : 'Juros totais'}</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? num(item.result.juros + (item.result.correcao || 0)) : '—'}</td>)}
            </tr>
            <tr>
              <th scope="row">Valor líquido</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok && item.cet ? num(item.cet.liquido) : '—'}</td>)}
            </tr>
            <tr className="fm-cen-custo">
              <th scope="row">Custo total</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? num(item.result.total - item.result.liberado) : '—'}</td>)}
            </tr>
            <tr className="fm-cen-total">
              <th scope="row">Total pago</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok ? <>{visto(totalMostrado(item) === menorTotal, 'menor total pago')}{num(item.result.total)}</> : '—'}</td>)}
            </tr>
            {calculados.length > 1 && <tr className="fm-cen-diferenca">
              <th scope="row">Diferença para o cenário{'\u00a0'}1</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{i === 0 ? 'base' : diferencaTotal(item)}</td>)}
            </tr>}
            <tr className="fm-cen-cet">
              <th scope="row">CET estimado a.a.{ajuda('CET estimado', cetAjuda)}</th>
              {calculados.map((item, i) => <td key={i} className={classeColuna(i)}>{item.ok && item.cet ? <>{visto(cetMostrado(item) === menorCet, 'menor CET')}{pct(item.cet.anual, 2)}</> : '—'}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      {calculados.map((item, i) => !item.ok && <p key={i} id={`fm-cen-erro-${i}`} className="cx-error fm-cen-erro" role="alert">{`Cenário ${item.numero}: ${item.error}`}</p>)}
    </BndesQuadro>
  )
}
