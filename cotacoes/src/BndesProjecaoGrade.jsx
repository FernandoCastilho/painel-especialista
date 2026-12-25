import './BndesProjecaoGrade.css'
import CalculatorHelp from './CalculatorHelp.jsx'
import { formatarAoSair, lerTaxaTexto } from './numeroBr.js'

// Grade de cenários das projeções BNDES (TLP exigível e Selic + LCD), no perfil da grade do giro:
// colunas editáveis, Detalhes neutro, sem selo nem destaque de vencedor, Total maior que o CET.
// Só apresentação: os números vêm calculados do motor de cada perfil.
export default function BndesProjecaoGrade({ rotuloIndice, rotuloCusto, ajudaCet, grade, calculados, baseIndice, baseAgente, onMudar, onDetalhes, onAdicionar, onRemover, brl, percent }) {
  const classe = i => i === grade.detalhes ? 'is-detalhes' : undefined
  const campo = (cenario, i, chave, rotulo, base) => (
    <span className="bp-cen-unit">
      <input inputMode="decimal" autoComplete="off" aria-label={`${rotulo} do cenário ${i + 1} em % a.a.`}
        value={cenario[chave]} placeholder={base || 'formulário'}
        onChange={event => onMudar(i, { [chave]: event.target.value })}
        onBlur={formatarAoSair(lerTaxaTexto, texto => onMudar(i, { [chave]: texto }))} />
      <span aria-hidden="true">% a.a.</span>
    </span>
  )
  const erros = calculados.filter(item => !item.ok)
  return <section className="bp-cen" aria-labelledby="bp-cen-h">
    <h3 id="bp-cen-h">Cenários</h3>
    <p className="cx-hint">Grade ao vivo sobre o mesmo cronograma: varie índice e spread por coluna (vazio usa o formulário). Detalhes mostra o fluxo. Compare pelo total: o CET fixo não inclui o índice.</p>
    <div className="bp-cen-scroll" role="region" aria-label="Grade de cenários" tabIndex={0}>
      <table className="bp-cen-grade">
        <thead><tr>
          <th scope="col"><span className="bp-cen-sr">Atributo</span></th>
          {grade.cenarios.map((cenario, i) => <th scope="col" key={i} className={classe(i)}>
            <span className="bp-cen-cabecalho">
              <button type="button" className="bp-cen-titulo" onClick={() => onDetalhes(i)} aria-pressed={i === grade.detalhes}
                aria-label={`Cenário ${i + 1}: mostrar fluxo`} title="Mostrar fluxo deste cenário">Detalhes</button>
              <button type="button" className="bp-cen-remover" disabled={grade.cenarios.length <= 1}
                onClick={() => onRemover(i)} aria-label={`Tirar cenário ${i + 1}`}>×</button>
            </span>
          </th>)}
          <td rowSpan={8} className="bp-cen-adicionar-cel">
            <button type="button" className="bp-cen-adicionar" onClick={onAdicionar}><span aria-hidden="true">+</span> Adicionar cenário</button>
          </td>
        </tr></thead>
        <tbody>
          <tr><th scope="row">{rotuloIndice} do cenário</th>
            {grade.cenarios.map((cenario, i) => <td key={i} className={classe(i)}>{campo(cenario, i, 'indice', rotuloIndice, baseIndice)}</td>)}</tr>
          <tr><th scope="row">Spread do agente</th>
            {grade.cenarios.map((cenario, i) => <td key={i} className={classe(i)}>{campo(cenario, i, 'agente', 'Spread do agente', baseAgente)}</td>)}</tr>
          <tr><th scope="row">1ª parcela</th>
            {calculados.map((item, i) => <td key={i} className={classe(i)}>{item.ok ? brl(item.result.rows.find(row => row.paymentCents > 0)?.paymentCents ?? 0) : '—'}</td>)}</tr>
          <tr><th scope="row">Juros exigíveis</th>
            {calculados.map((item, i) => <td key={i} className={classe(i)}>{item.ok ? brl(item.result.totals.interestCents) : '—'}</td>)}</tr>
          <tr className="bp-cen-total"><th scope="row">Total</th>
            {calculados.map((item, i) => <td key={i} className={classe(i)}>{item.ok ? brl(item.totalCents) : '—'}</td>)}</tr>
          <tr className="bp-cen-custo"><th scope="row">{rotuloCusto}</th>
            {calculados.map((item, i) => <td key={i} className={classe(i)}>{item.ok && item.result.cet.projectedAnnualRate != null ? percent(item.result.cet.projectedAnnualRate) : '—'}</td>)}</tr>
          <tr className="bp-cen-cet"><th scope="row">CET · parte fixa a.a.<CalculatorHelp title="CET · parte fixa do cenário">{ajudaCet}</CalculatorHelp></th>
            {calculados.map((item, i) => <td key={i} className={classe(i)}>{item.ok && item.result.cet.fixedAnnualRate != null ? percent(item.result.cet.fixedAnnualRate) : '—'}</td>)}</tr>
        </tbody>
      </table>
    </div>
    <button type="button" className="bp-cen-adicionar-fixo" onClick={onAdicionar}><span aria-hidden="true">+</span> Adicionar cenário</button>
    {/* status, não alert: o erro principal da tela já anuncia; dois alert duplicam o anúncio. */}
    {erros.map(item => <p key={item.numero} className="cx-error" role="status">Cenário {item.numero}: {item.error}</p>)}
  </section>
}
