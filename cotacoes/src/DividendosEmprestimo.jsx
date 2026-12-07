import { useEffect, useState } from 'react'
import './CalculatorStandard.css'
import './ComparacaoFinanceira.css'
import './DividendosEmprestimo.css'
import CalculatorHelp from './CalculatorHelp.jsx'
import MoneyInput from './MoneyInput.jsx'
import { parseMoneyInput } from './moneyInput.js'
import { latestCdi } from './cdiFuturo.js'
import { useMacro } from './useMacro.js'
import { IOF_PJ } from './emprestimo.js'
import { PIS_COFINS, PIS_COFINS_END } from './aplicacaoPj.js'
import { cgToday } from './contaGarantida.js'
import { FORMATOS, INICIO_IRRF_DIVIDENDOS, parseDecimal, simularDividendosEmprestimo } from './dividendosEmprestimo.js'
import { formatarAoSair } from './numeroBr.js'
import CalcBack from './CalcBack.jsx'

const brl = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const brlCentavos = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const rateText = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pctCurto = (n) => `${rateText(n * 100)}%`
const dateLabel = (d) => (d ? d.split('-').reverse().join('/') : '—')
const nomeFormato = (id) => FORMATOS.find((f) => f.id === id)?.label ?? id
const resultadoDo = (linha, id) => linha?.formatos.find((x) => x.formato === id)
const iofDiaText = IOF_PJ.daily.toLocaleString('pt-BR', { maximumFractionDigits: 4 })

export default function DividendosEmprestimo({ onBack }) {
  const [form, setForm] = useState(() => ({
    valor: '10.000.000,00', dataInicio: cgToday(), taxa: '1,31', cdi: '', pctCdi: '100', aliquotaPj: '34',
    dividendoAnterior: '', irrfAnterior: '',
  }))
  const [comIof, setComIof] = useState(true)
  const [transicaoConfirmada, setTransicaoConfirmada] = useState(false)
  const [cdiOwn, setCdiOwn] = useState(false)
  const [prazo, setPrazo] = useState(12)
  const [formatoEscolhido, setFormatoEscolhido] = useState(null) // null = o mais eficiente do prazo
  const macro = useMacro()
  const cdiPainel = latestCdi(macro.data)
  useEffect(() => {
    if (cdiPainel && !cdiOwn) setForm((old) => (old.cdi ? old : { ...old, cdi: rateText(cdiPainel.rate) }))
  }, [cdiPainel?.rate, cdiOwn]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (key, value) => {
    const mudouMes = key === 'dataInicio' && value.slice(0, 7) !== form.dataInicio.slice(0, 7)
    setForm((old) => (mudouMes
      ? { ...old, [key]: value, dividendoAnterior: '', irrfAnterior: '' }
      : { ...old, [key]: value }))
    if ((key === 'dataInicio' || key === 'valor') && value !== form[key]) setTransicaoConfirmada(false)
    if (key === 'cdi') setCdiOwn(true)
  }

  const money = parseMoneyInput(form.valor)
  const dividendoAnterior = parseMoneyInput(form.dividendoAnterior, { optional: true })
  const irrfAnterior = parseMoneyInput(form.irrfAnterior, { optional: true })
  const p = {
    valor: money.ok ? money.value : NaN,
    dataInicio: form.dataInicio,
    taxaMes: parseDecimal(form.taxa) / 100,
    cdi: parseDecimal(form.cdi) / 100,
    pctCdi: parseDecimal(form.pctCdi) / 100,
    aliquotaPj: parseDecimal(form.aliquotaPj) / 100,
    dividendoAnterior: dividendoAnterior.ok ? dividendoAnterior.value : NaN,
    irrfAnterior: irrfAnterior.ok ? irrfAnterior.value : NaN,
    comIof,
    transicaoConfirmada,
  }
  const filled = ['valor', 'dataInicio', 'taxa', 'cdi', 'pctCdi', 'aliquotaPj'].every((k) => form[k].trim())
  const result = filled ? simularDividendosEmprestimo(p) : null
  const retencao = result?.retencao
  const prazos = result?.ok ? result.prazos : null
  const linha = prazos?.find((x) => x.n === prazo)
  const formato = formatoEscolhido ?? linha?.melhor
  const r = resultadoDo(linha, formato)
  const melhor = resultadoDo(linha, linha?.melhor)
  const diferencaCaixa = r && Math.round(r.emprestimoVsCaixa * 100) / 100

  const field = (key, label, input, hint) => (
    <div className="cx-field" key={key}>
      <div className="cx-field-label"><label htmlFor={`de-${key}`}>{label}</label>{hint && <CalculatorHelp title={label}><p>{hint}</p></CalculatorHelp>}</div>
      {input}
    </div>
  )
  const text = (key, label, hint, placeholder) => field(key, label, <input id={`de-${key}`} type="text" inputMode="decimal" autoComplete="off" placeholder={placeholder} value={form[key]} onChange={(e) => set(key, e.target.value)} onBlur={formatarAoSair(parseDecimal, (v) => setForm((old) => ({ ...old, [key]: v })))} />, hint)
  const moneyField = (key, label, hint, optional) => field(key, label, <MoneyInput id={`de-${key}`} value={form[key]} onChange={(v) => set(key, v)} placeholder={optional ? '0,00' : undefined} />, hint)
  const check = (id, checked, onChange, label, description) => <label className="de-check cd-pad-x" htmlFor={id}><input id={id} type="checkbox" checked={checked} aria-describedby={description} onChange={(e) => onChange(e.target.checked)} /> {label}</label>

  return (
    <section className="cx cx-cd bw calc-standard calc-workspace cd-pattern de-pattern" aria-labelledby="de-heading">
      <div className="bw-heading calc-workspace-heading">
        <div className="calc-title-row"><CalcBack onBack={onBack} /><h2 id="de-heading" className="cx-title"><span>Dividendos via empréstimo</span></h2></div>
        <CalculatorHelp title="Dividendos via empréstimo"><p>A empresa toma crédito e paga o dividendo ao sócio. O sócio investe o saldo após a retenção e oferece a aplicação em garantia. Compare o resultado estimado na data final e confira se a empresa consegue cumprir as parcelas.</p></CalculatorHelp>
      </div>
      <p className="cd-notice">Para empresa não financeira no Lucro Real, com PIS/Cofins não cumulativos por competência, e sócio pessoa física residente no Brasil. CDI constante. Os dados ficam só nesta tela.</p>

      <div className="cd-layout">
        <div className="cd-grid">
          <article className="desk-panel cx-panel cd-input">
            <header className="cx-heading"><h3>1. Empréstimo da empresa</h3></header>
            <div className="cx-form">
              {moneyField('valor', 'Valor bruto do dividendo atual', 'Valor do novo evento tributário, antes da retenção. Quando o dividendo é creditado antes de ser pago, conte o evento na data do crédito. A simulação toma esse mesmo valor emprestado.')}
              {field('dataInicio', 'Data da operação', <input id="de-dataInicio" type="date" min={INICIO_IRRF_DIVIDENDOS} value={form.dataInicio} onChange={(e) => set('dataInicio', e.target.value)} />, 'A simulação considera o empréstimo e o fato gerador do dividendo na mesma data. Ela define o mês da retenção e o início do rendimento do caixa.')}
              {text('taxa', 'Taxa do empréstimo (% a.m.)', 'Taxa mensal da operação. Garantia: aplicação do sócio.', 'ex.: 1,31')}
              {text('aliquotaPj', 'IRPJ + CSLL da empresa (%)', 'Taxa adotada para o rendimento da empresa e para estimar a economia com juros e IOF dedutíveis. Use a alíquota aplicável à empresa.', 'ex.: 34')}
            </div>
            {check('de-iof', comIof, setComIof, 'Operação com IOF')}
            <p className="cx-hint cd-pad-x">{comIof
              ? <>IOF pago na contratação: {rateText(IOF_PJ.fixed)}% + {iofDiaText}% ao dia sobre cada amortização, até {IOF_PJ.maxDays} dias.</>
              : 'Sem IOF: para operações estruturadas sem incidência. Confirme o enquadramento.'}</p>
            {form.valor && !money.ok && <p className="cx-error cx-pad" role="alert">{money.error}</p>}
          </article>

          <article className="desk-panel cx-panel cd-input">
            <header className="cx-heading"><h3>2. Sócio e dividendo</h3></header>
            <div className="cx-form">
              {text('cdi', 'CDI (% a.a.)', 'Entra o último CDI do Banco Central coletado pelo painel. A conta mantém essa taxa constante em todo o prazo.', 'ex.: 14,15')}
              {text('pctCdi', 'Aplicação rende (% do CDI)', 'CDB ou aproximação para fundo de renda fixa de longo prazo, com resgate no fim. O mesmo percentual vale para o caixa da empresa.', 'ex.: 100')}
              {!transicaoConfirmada && moneyField('dividendoAnterior', 'Dividendos tributáveis anteriores no mês', 'Some os valores tributáveis da mesma empresa para este sócio no mês. Conte cada distribuição uma vez, no seu fato gerador, mesmo que o crédito e o pagamento ocorram em datas diferentes.', true)}
              {!transicaoConfirmada && moneyField('irrfAnterior', 'IRRF já retido no mês', 'Retenção sobre os dividendos anteriores informados acima. O valor é abatido da retenção acumulada.', true)}
            </div>
            {check('de-transicao', transicaoConfirmada, setTransicaoConfirmada, 'Enquadramento na transição confirmado', 'de-transicao-hint')}
            <p id="de-transicao-hint" className="cx-hint cd-pad-x">Marque após confirmar o enquadramento na transição de todo este dividendo. A regra exige lucro apurado até 2025, aprovação no prazo aplicável e distribuição exigível conforme os termos do ato de aprovação.</p>
            {cdiPainel && !cdiOwn && <p className="cx-hint cd-pad-x">CDI do painel: {rateText(cdiPainel.rate)}% a.a. em {dateLabel(cdiPainel.date)} (Banco Central).</p>}
            {cdiPainel && cdiOwn && <button type="button" className="cd-link cd-pad-x" onClick={() => { setCdiOwn(false); setForm((old) => ({ ...old, cdi: rateText(cdiPainel.rate) })) }}>Usar CDI do Painel ({rateText(cdiPainel.rate)}%)</button>}
          </article>
        </div>

        <aside className="cd-results" aria-label="Resultado estimado">
          <article className="desk-panel cx-panel cd-quote">
            <header className="cx-heading"><h3>3. Eficiência da operação</h3><CalculatorHelp title="Eficiência da operação"><p>Resultado estimado de empresa e sócio na data final. O rendimento líquido da aplicação é reduzido pela retenção deste dividendo e pelo custo do empréstimo para a empresa, incluindo o efeito das datas dos pagamentos.</p></CalculatorHelp></header>
            <div aria-live="polite" className="cd-status">
              {!filled && <p className="cd-notice cd-guide">Preencha os campos para ver o resultado.</p>}
              {retencao && <p className="cd-notice">
                {retencao.baseMensal === null ? 'Regra de transição aplicada ao dividendo atual.' : <>Base tributável acumulada no mês <b>{brlCentavos(retencao.baseMensal)}</b></>}
                <br />IRRF calculado no evento <b>{brlCentavos(retencao.impostoDividendo)}</b> · Disponível para aplicar <b>{brlCentavos(retencao.valorAplicado)}</b>
                {retencao.insuficiencia > 0 && <><br />O pagamento cobre <b>{brlCentavos(p.valor)}</b> do IRRF. Diferença a regularizar <b>{brlCentavos(retencao.insuficiencia)}</b>.</>}
              </p>}
              {result && !result.ok && <p className="cd-notice" role="alert">{result.error}</p>}
            </div>
            {r && (
              <div className="cd-result">
                <div className="de-prazos" role="group" aria-label="Prazo do empréstimo">
                  {prazos.map((x) => <button key={x.n} type="button" aria-pressed={x.n === prazo} onClick={() => setPrazo(x.n)}>{x.n} meses</button>)}
                </div>
                <div className="de-formatos" role="group" aria-label="Formato de pagamento">
                  {linha.formatos.map((x) => (
                    <button key={x.formato} type="button" aria-pressed={x.formato === formato} onClick={() => setFormatoEscolhido(x.formato)}>
                      <span>{nomeFormato(x.formato)}{x.formato === linha.melhor && <em>Mais eficiente</em>}</span>
                      <b className={x.eficiencia < 0 ? 'de-neg-ink' : undefined}>{brl(x.eficiencia)}</b>
                    </button>
                  ))}
                </div>
                <div className="cd-answer-main">
                  <small>Eficiência em {r.n} meses · {nomeFormato(r.formato)}</small>
                  <b className={r.eficiencia < 0 ? 'de-neg' : undefined}>{brl(r.eficiencia)}</b>
                  <span>Resultado conjunto estimado da empresa e do sócio</span>
                </div>
                {r.formato !== linha.melhor && <p className="cd-warn"><span aria-hidden="true">!</span><span>Neste prazo, <b>{nomeFormato(linha.melhor)}</b> é mais eficiente: <b>{brl(melhor.eficiencia)}</b> ({brl(melhor.eficiencia - r.eficiencia)} a mais). <button type="button" className="cd-link" onClick={() => setFormatoEscolhido(null)}>Usar o mais eficiente</button></span></p>}

                <section className="cd-card" aria-labelledby="de-composicao">
                  <h4 id="de-composicao">De onde vem o resultado · {r.n} meses</h4>
                  <table className="cd-steps"><caption className="sr-only">Composição da eficiência</caption><tbody>
                    <tr><td className="cd-op" aria-hidden="true">+</td><th scope="row">Rendimento líquido da aplicação do sócio (IR de {pctCurto(r.ir)})</th><td>{brlCentavos(r.ganhoSocio)}</td></tr>
                    <tr className="cd-minus"><td className="cd-op" aria-hidden="true">−</td><th scope="row">Juros e IOF do empréstimo</th><td>{brlCentavos(r.juros + r.iof)}</td></tr>
                    <tr><td className="cd-op" aria-hidden="true">+</td><th scope="row">Economia estimada de IRPJ/CSLL sobre juros e IOF</th><td>{brlCentavos(r.economiaIr)}</td></tr>
                    <tr className={r.efeitoTempo > 0 ? 'cd-minus' : undefined}><td className="cd-op" aria-hidden="true">{r.efeitoTempo > 0 ? '−' : '+'}</td><th scope="row">Efeito das datas dos pagamentos no custo da empresa</th><td>{brlCentavos(Math.abs(r.efeitoTempo))}</td></tr>
                    {r.impostoDividendo > 0 && <tr className="cd-minus"><td className="cd-op" aria-hidden="true">−</td><th scope="row">IRRF sobre o dividendo neste pagamento</th><td>{brlCentavos(r.impostoDividendo)}</td></tr>}
                    <tr className="cd-total"><td className="cd-op" aria-hidden="true">=</td><th scope="row">Eficiência da operação</th><td>{brlCentavos(r.eficiencia)}</td></tr>
                  </tbody></table>
                </section>
                <p className="cd-answer"><span>
                  {diferencaCaixa === 0 && 'Empréstimo e caixa próprio têm o mesmo custo estimado neste cenário.'}
                  {diferencaCaixa > 0 && <>O empréstimo tem custo estimado <b>{brlCentavos(diferencaCaixa)}</b> menor que usar caixa próprio.</>}
                  {diferencaCaixa < 0 && <>Usar caixa próprio tem custo estimado <b>{brlCentavos(-diferencaCaixa)}</b> menor que tomar o empréstimo.</>}
                </span></p>
              </div>
            )}
          </article>
        </aside>

        {prazos && (
          <article className="desk-panel cx-panel de-table-panel">
            <header className="cx-heading"><h3>4. Eficiência por prazo e formato</h3></header>
            <div className="cx-wrap"><table className="cx-matrix de-table"><caption className="sr-only">Eficiência da operação por prazo e formato de pagamento</caption>
              <thead><tr><th scope="col">Formato</th>{prazos.map((x) => <th scope="col" key={x.n}>{x.n} meses</th>)}</tr></thead>
              <tbody>
                {FORMATOS.map((f) => (
                  <tr key={f.id}><th scope="row">{f.label}</th>{prazos.map((x) => {
                    const c = resultadoDo(x, f.id)
                    return <td key={x.n} className={x.melhor === f.id ? 'de-best' : c.eficiencia < 0 ? 'de-neg-cell' : undefined}>{brl(c.eficiencia)}</td>
                  })}</tr>
                ))}
                <tr className="de-block"><th scope="rowgroup" colSpan={prazos.length + 1}>No formato mais eficiente</th></tr>
                {[
                  ['Primeiro pagamento mensal da empresa', (c) => c.primeiroPagamento],
                  ['Juros e IOF', (c) => c.juros + c.iof],
                  ['Economia de IR/CSLL', (c) => c.economiaIr],
                  ['Rendimento líquido do sócio', (c) => c.ganhoSocio],
                  ['Empréstimo x caixa próprio (+ = empréstimo mais barato)', (c) => c.emprestimoVsCaixa],
                ].map(([label, get]) => <tr key={label}><th scope="row">{label}</th>{prazos.map((x) => <td key={x.n}>{brl(get(resultadoDo(x, x.melhor)))}</td>)}</tr>)}
              </tbody>
            </table></div>
            <p className="cx-hint cd-pad-x">Em destaque, o formato mais eficiente de cada prazo.</p>
          </article>
        )}

        <article className="desk-panel cx-panel de-avisos" aria-labelledby="de-avisos-h">
          <header className="cx-heading"><h3 id="de-avisos-h">Como ler o resultado</h3></header>
          <ul>
            <li><b>Eficiência.</b> Um valor positivo indica ganho conjunto estimado. Um valor negativo indica perda. O destaque compara os formatos de pagamento no mesmo prazo. A linha de caixa próprio compara somente o custo para a empresa.</li>
            <li><b>Retenção no dividendo.</b> Acima de R$ 50 mil tributáveis no mês, da mesma empresa para o mesmo sócio, o IRRF é de 10% sobre o total, abatido o que já foi retido. A simulação considera o desembolso agora. O ajuste anual depende dos demais rendimentos e das regras da declaração.</li>
            <li><b>Dedutibilidade.</b> A economia de IRPJ/CSLL depende da dedução admitida e de lucro tributável. A conta aplica a economia mensalmente. O tratamento de juros de empréstimo para distribuir dividendos exige validação fiscal.</li>
            <li><b>Rendimento do caixa.</b> A conta usa o mesmo percentual do CDI para a empresa e o sócio. No regime não cumulativo por competência, PIS/Cofins de {pctCurto(PIS_COFINS)} incide sobre o rendimento do caixa até {dateLabel(PIS_COFINS_END)}. IRPJ e CSLL incidem sobre o rendimento após essas contribuições. Na aproximação para fundo de longo prazo, o IR entra no resgate. O come-cotas fica fora.</li>
          </ul>
        </article>
      </div>

      <div className="cx-heading cd-method"><h3>Premissas e fórmulas</h3><CalculatorHelp title="Premissas e fórmulas"><ul>
        <li>Formatos: Price (parcelas iguais), SAC (amortização constante + juros), juros mensais com principal no fim, e tudo no fim (juros acumulados mês a mês, pagos com o principal no vencimento).</li>
        <li>IOF (opcional) = {rateText(IOF_PJ.fixed)}% do valor + {iofDiaText}% ao dia sobre cada amortização do principal (30 dias por mês, até 365 dias), pago na contratação.</li>
        <li>Economia de IR/CSLL = alíquota × (juros + IOF). Juros entram no mês em que correm, mesmo quando pagos no fim.</li>
        <li>Aplicação do sócio usa CDI em base 252 e 21 dias úteis equivalentes por mês. O IR incide sobre o rendimento, com dias corridos estimados por meses × 365/12. Alíquotas de 22,50% até 180 dias, 20,00% até 360, 17,50% até 720 e 15,00% acima.</li>
        <li>O custo da empresa leva IOF, pagamentos e economia estimada de IRPJ/CSLL à data final pelo rendimento líquido do caixa. Deduz o valor recebido no empréstimo. No mês que cruza 31/12/2026, o rendimento sujeito a PIS/Cofins é calculado pela proporção de dias úteis nacionais até essa data.</li>
        <li>Eficiência = rendimento líquido da aplicação do sócio − IRRF deste pagamento de dividendo − custo da empresa.</li>
        <li>Empréstimo x caixa próprio = rendimento que o valor teria no caixa da empresa no prazo − custo da empresa com o empréstimo.</li>
      </ul></CalculatorHelp></div>
    </section>
  )
}
