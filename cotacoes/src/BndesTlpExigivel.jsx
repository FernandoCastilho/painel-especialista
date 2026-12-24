import ExpandablePanel from './ExpandablePanel.jsx'
import BndesDetails from './BndesDetails.jsx'
import './CalculatorStandard.css'
import { useState } from 'react'
import { nbr5891 } from './format.js'
import MoneyInput from './MoneyInput.jsx'
import BndesScheduleEditor from './BndesScheduleEditor.jsx'
import { parseMoneyInput } from './moneyInput.js'
import { formatarAoSair, lerTaxaTexto } from './numeroBr.js'
import Help from './CalculatorHelp.jsx'
import { cetExplica } from './CetExemplo.jsx'
import { simulateTlpExigivel, parseTlpSchedule, TLP_EXIGIVEL_SOURCE } from './bndesTlpExigivel.js'
import { BNDES_PROFILE_IOF_OPTIONS } from './bndesProfileIof.js'
import BndesProjecaoGrade from './BndesProjecaoGrade.jsx'
import { TLP_CENARIOS_KEY, abrirDetalhes, adicionarCenario, atualizarCenario, calcularCenarios, carregarCenarios, estadoInicialCenarios, removerCenario, salvarCenarios } from './bndesProjecaoCenarios.js'
import './BndesProfiles.css'

const brl = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const date = iso => iso.split('-').reverse().join('/')
const rateText = value => value.trim().replace(',', '.')
const percent = rate => `${nbr5891(rate * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% a.a.`
const EMPTY = { amount: '', fee: '', release: '', j: '', jSource: '', jConfirmed: false, bndes: '', agent: '', ipca: '', scenarioConfirmed: false, schedule: '', scheduleSource: '', scheduleConfirmed: false, iof: 'pj', iofEligible: false }
const TAXAS = ['j', 'bndes', 'agent', 'ipca']

export function TlpIcon() {
  return <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 20V4M4 20h16M7 15l4-4 4 2 5-7M16 6h4v4" /></svg>
}

export default function BndesTlpExigivel({ onBack }) {
  const [form, setForm] = useState(EMPTY)
  const [submitted, setSubmitted] = useState(false)
  // Grade de cenários (Frente C): mesmo cronograma informado, IPCA e spread do agente por coluna.
  const [grade, setGrade] = useState(() => carregarCenarios(TLP_CENARIOS_KEY) ?? estadoInicialCenarios())
  const guardaGrade = proxima => { setGrade(proxima); salvarCenarios(proxima, TLP_CENARIOS_KEY) }
  const update = (key, value) => {
    setForm(previous => ({
      ...previous, [key]: value,
      ...(['j', 'jSource'].includes(key) ? { jConfirmed: false } : {}),
      ...(key === 'ipca' ? { scenarioConfirmed: false } : {}),
      ...(key === 'iof' ? { iofEligible: false } : {}),
      ...(['release', 'schedule', 'scheduleSource'].includes(key) ? { scheduleConfirmed: false } : {}),
    }))
    setSubmitted(false)
  }
  const money = parseMoneyInput(form.amount)
  const fee = parseMoneyInput(form.fee, { optional: true })
  const schedule = parseTlpSchedule(form.schedule)
  const simularCenario = cenario => simulateTlpExigivel({
    mode: 'projection', principalCents: Math.round(money.value * 100), releaseFeeCents: Math.round(fee.value * 100), releaseDate: form.release,
    j: { annualPct: rateText(form.j), source: form.jSource, confirmed: form.jConfirmed },
    spreads: { bndes: rateText(form.bndes), agent: rateText(cenario.agente.trim() || form.agent) },
    ipcaScenario: { annualPct: rateText(cenario.indice.trim() || form.ipca), acknowledged: form.scenarioConfirmed },
    schedule: { events: schedule.events, source: form.scheduleSource, confirmed: form.scheduleConfirmed },
    iof: { profile: form.iof, eligible: form.iof === 'simples' && form.iofEligible },
  })
  const calculados = !submitted || !money.ok || !fee.ok || !schedule.ok ? []
    : calcularCenarios({ cenarios: grade.cenarios, simularCenario })
  const detalhes = grade.detalhes < calculados.length ? grade.detalhes : 0
  const result = !submitted ? null : !money.ok ? { ok: false, error: { message: money.error } } : !fee.ok ? { ok: false, error: { message: `Tarifa na liberação: ${fee.error}` } } : !schedule.ok ? schedule
    : calculados[detalhes]?.ok ? calculados[detalhes].result : { ok: false, error: { message: calculados[detalhes]?.error ?? 'Não foi possível calcular.' } }
  const field = (key, label, hint, type = 'text') => <div className="cx-field"><div className="cx-field-label"><label htmlFor={`tlp-${key}`}>{label}</label><Help title={label}><p>{hint}</p></Help></div><input id={`tlp-${key}`} type={type} value={form[key]} onChange={event => update(key, event.target.value)} inputMode={TAXAS.includes(key) ? 'decimal' : undefined} autoComplete="off"
    onBlur={TAXAS.includes(key) ? formatarAoSair(lerTaxaTexto, value => setForm(previous => ({ ...previous, [key]: value }))) : undefined} /></div>
  const check = (key, label) => <label className="bndes-check" htmlFor={`tlp-${key}`}><input id={`tlp-${key}`} type="checkbox" checked={form[key]} onChange={event => update(key, event.target.checked)} />{label}</label>
  return <section className="cx bndes-profile calc-standard" aria-labelledby="tlp-heading">
    <h2 id="tlp-heading" className="cx-title"><span className="cx-icon"><TlpIcon /></span>BNDES TLP exigível</h2>
    <p className="status">Projeção de IPCA constante · Juros pagos nos vencimentos · CET pela regra do BC, sem IPCA · Não é TLPCAP</p>
    <p className="cx-hint">Informe as taxas e o cronograma próprios desta operação.<Help title="Composição da TLP exigível"><p>IPCA, J da TLP e spreads compõem os juros exigíveis. IPCA positivo não aumenta o principal, inclusive na carência. Informe o cronograma e as taxas do caso; nenhuma condição do Finame é transferida automaticamente.</p></Help></p>
    <form onSubmit={event => { event.preventDefault(); setSubmitted(true) }} noValidate>
      <article className="desk-panel cx-panel">
        <header><h3 className="cx-heading">Condições da projeção<Help title="TLP exigível: regra e limite da projeção"><p>Regra da seção 1 do Anexo IV: juros = saldo × (fator TLP × fator spread − 1). O fator TLP contratual combina IPCA mensal defasado, aniversários no dia 15 e J em dias úteis/252. Os spreads BNDES e agente se multiplicam em dias úteis/252.</p><p>Esta projeção substitui os índices mensais por uma hipótese explícita de IPCA anual constante em DU/252. Não calcula uma memória histórica nem reproduz truncagem contratual de 16 casas. Não capitaliza IPCA no saldo.</p></Help></h3></header>
        <div className="cx-form bndes-projection-workspace"><div className="bndes-projection-conditions">
          <div className="cx-field"><label htmlFor="tlp-amount">Principal financiado</label><MoneyInput id="tlp-amount" value={form.amount} onChange={value => update('amount', value)} /></div>
          <div className="cx-field"><div className="cx-field-label"><label htmlFor="tlp-fee">Tarifa na liberação (opcional)</label><Help title="Tarifa na liberação"><p>Tarifas e encargos pagos pelo cliente na liberação. Só entram no CET: o valor líquido é o principal menos esta tarifa. Não mudam juros nem parcelas.</p><p>O IOF é escolhido no campo ao lado e também sai do valor líquido. Em branco, não há tarifa.</p></Help></div><MoneyInput id="tlp-fee" value={form.fee} onChange={value => update('fee', value)} /></div>
          <div className="cx-field"><div className="cx-field-label"><label htmlFor="tlp-iof">IOF</label><Help title="IOF da operação"><p>O padrão é PJ geral. A alíquota zero geral do BNDES (Decreto 6.306/2007, art. 8º, XXX) foi revogada pelo Decreto 8.511/2015. Continuam a dar zero, conforme o enquadramento: recursos da FINAME (art. 8º, IX), agente de fundo ou programa de governo instituído por lei (XV) e bens de capital e outros itens da Lei 12.096/2009, pelos critérios do CMN (XXVIII). Texto oficial conferido em 12/11/2026. Escolha zero só se a instituição confirmar o enquadramento; o painel não verifica.</p><p>Sem enquadramento, use PJ geral (0,0082% ao dia) ou Simples/MEI (0,00274% ao dia em operação de até R$ 30 mil), mais 0,38% de adicional sobre o valor. O IOF diário incide sobre o principal de cada amortização, pelos dias corridos da liberação ao vencimento, com teto de 365 dias. Tudo é cobrado na liberação: entra no valor líquido do CET e não muda juros nem parcelas.</p></Help></div><select id="tlp-iof" value={form.iof} onChange={event => update('iof', event.target.value)}>{BNDES_PROFILE_IOF_OPTIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>{form.iof === 'zero' ? <p className="cx-hint">Zero depende de enquadramento confirmado (ex.: recursos FINAME, art. 8º, IX); o painel não verifica.</p> : form.iof === 'simples' ? <label className="bndes-check" htmlFor="tlp-iofEligible"><input id="tlp-iofEligible" type="checkbox" checked={form.iofEligible} onChange={event => update('iofEligible', event.target.checked)} />Confirmo a opção pelo Simples/MEI e o enquadramento com a instituição.</label> : null}</div>
          {field('release', 'Data da liberação', 'Data útil efetiva. Não é a data de assinatura.', 'date')}
          {field('j', 'J da TLP aplicável (% a.a.)', 'Parcela real fixada para a contratação, já ajustada pelo fator aplicável. Não use o último J publicado como substituto automático do contratado. Zero deve ser informado explicitamente.')}
          {field('jSource', 'Fonte do J informado', 'Identifique o contrato ou a referência e sua data. Não inclua CPF, números de conta ou outros dados pessoais.')}
          {field('bndes', 'Spread BNDES (% a.a.)', 'Remuneração total do BNDES, incluindo intermediação financeira quando aplicável. Não some a intermediação duas vezes.')}
          {field('agent', 'Spread do agente (% a.a.)', 'Remuneração da instituição financeira aplicável ao contrato. Os fatores são multiplicados, não somados.')}
          {field('ipca', 'IPCA anual do cenário (%)', 'Hipótese constante, inclusive se negativa. Não é previsão garantida nem o IPCA mensal defasado usado no contrato.')}
          <div className="cx-field bndes-full">{check('jConfirmed', 'Conferi o J aplicável e sua fonte; ele já está ajustado para esta contratação.')}{check('scenarioConfirmed', 'Entendo que o IPCA constante em DU/252 é uma hipótese de projeção, não uma memória contratual.')}</div>
          </div><div className="bndes-projection-schedule"><h4>Cronograma informado</h4><div className="cx-field bndes-full"><div className="cx-field-label"><label htmlFor="tlp-schedule">Cronograma de juros e amortização</label><Help title="Como informar o cronograma"><p>Uma linha por cobrança: data em AAAA-MM-DD; dias úteis do período; C para apenas juros na carência ou A para juros mais amortização SAC. Inclua todos os vencimentos até a quitação. Os dias úteis contam desde a liberação ou cobrança anterior.</p><p>Datas devem estar ajustadas conforme o contrato, inclusive feriados locais e bancários. A tela não cria nem certifica o calendário. Não há retorno à carência, múltiplas liberações ou pagamentos extraordinários.</p></Help></div><BndesScheduleEditor id="tlp-schedule" value={form.schedule} onChange={value => update('schedule', value)} describedBy="tlp-schedule-hint" /><p id="tlp-schedule-hint" className="cx-hint">Formato: data; dias úteis; C ou A.<Help title="Exemplo de sintaxe do cronograma"><p>Exemplo de sintaxe: 2027-02-15; 21; A. O número de dias é ilustrativo e precisa ser conferido.</p></Help></p></div>
          {field('scheduleSource', 'Fonte das datas e dias úteis', 'Identifique a memória ou o calendário usado e as regras de vencimento. A confirmação não valida automaticamente a contagem informada.')}
          <div className="cx-field bndes-full">{check('scheduleConfirmed', 'Conferi datas ajustadas, dias úteis e periodicidades com a fonte informada.')}</div>
          <div className="bndes-full"><button className="cx-action" type="submit">Calcular projeção exigível</button></div></div>
        </div>
      </article>
    </form>
    {submitted && calculados.length > 0 && <article className="desk-panel cx-panel"><BndesProjecaoGrade
      rotuloIndice="IPCA" rotuloCusto="Custo com IPCA projetado a.a." ajudaCet={cetExplica('tlp')} grade={grade} calculados={calculados}
      baseIndice={form.ipca} baseAgente={form.agent} brl={brl} percent={percent}
      onMudar={(i, patch) => guardaGrade(atualizarCenario(grade, i, patch))}
      onDetalhes={i => guardaGrade(abrirDetalhes(grade, i))}
      onAdicionar={() => guardaGrade(adicionarCenario(grade))}
      onRemover={i => guardaGrade(removerCenario(grade, i))} /></article>}
    <article className="desk-panel cx-panel calc-result-shell" aria-live="polite">
      <ExpandablePanel title="Resultado" toggleLabel="Modo apresentação"><div className="calc-panel-context"><small>Sem seguros · CET sem IPCA</small></div>
      {!result?.ok ? <p className="cx-hint cx-pad" role={result ? 'alert' : 'status'}>{result?.error?.message || 'Preencha e confirme as condições para calcular. Não há taxas ou datas presumidas.'}</p> : <>
        <div className="fm-grade">
          <div className="fm-kpi"><span>Principal inicial</span><b>{brl(result.totals.principalCents)}</b></div>
          <div className="fm-kpi"><span>Juros exigíveis</span><b>{brl(result.totals.interestCents)}</b><small>Inclui IPCA, J e spreads</small></div>
          <div className="fm-kpi"><span>Pagamentos projetados</span><b>{brl(result.totals.paymentCents)}</b><small>Principal e juros</small></div>
          <div className="fm-kpi"><span>Saldo final</span><b>{brl(result.totals.closingCents)}</b><small>Sem capitalização de IPCA positivo</small></div>
        </div>
        <div className="fm-grade tlp-cet">
          <div className="fm-kpi"><span className="cx-field-label">CET · parte fixa (regra do BC)<Help title="CET · parte fixa">{cetExplica('tlp')}<p><strong>Regra desta tela.</strong> Taxa anual que iguala o valor líquido liberado ao valor presente das parcelas, em dias corridos/365 desde a liberação (Res. CMN 4.881/2020, art. 4º).</p><p>Pelo art. 5º, o IPCA fica fora. As parcelas são recalculadas só com J da TLP e spreads, que ficam fixos no contrato. Mesmas datas e mesma base de juros (dias úteis/252).</p><p>Valor líquido = principal menos a tarifa informada e o IOF escolhido, ambos cobrados na liberação.</p></Help></span><b>{result.cet.fixedAnnualRate == null ? 'Indisponível' : percent(result.cet.fixedAnnualRate)}</b><small>{result.cet.fixedAnnualRate == null ? (result.cet.fixedUnavailable || 'Taxa negativa ou sem solução: o painel não mostra CET abaixo de zero.') : `J + spreads, sem IPCA · líquido ${brl(result.cet.netReleaseCents)}`}</small></div>
          <div className="fm-kpi"><span className="cx-field-label">Custo com IPCA projetado<Help title="Custo com IPCA projetado"><p>Mesmo método do CET, aplicado às parcelas projetadas completas, com o IPCA do cenário.</p><p>Não é o CET regulatório: depende da hipótese de IPCA.</p></Help></span><b>{result.cet.projectedAnnualRate == null ? 'Indisponível' : percent(result.cet.projectedAnnualRate)}</b><small>{result.cet.projectedAnnualRate == null ? 'Taxa negativa ou sem solução: o painel não mostra custo abaixo de zero.' : `IPCA de ${result.annualIpcaScenarioPct.toLocaleString('pt-BR')}% a.a. no cenário`}</small></div>
          <div className="fm-kpi"><span className="cx-field-label">IOF na liberação<Help title="IOF na liberação"><p>Adicional sobre o valor mais o diário sobre o principal de cada amortização, em dias corridos até o vencimento, com teto de 365 dias. Cobrado na liberação e descontado do valor líquido nas duas linhas de custo.</p><p>Alíquota zero só vale com enquadramento confirmado (ex.: recursos FINAME, art. 8º, IX); o painel não verifica.</p></Help></span><b>{brl(result.iof.totalCents)}</b><small>{result.iof.profile === 'zero' ? 'Alíquota zero · enquadramento não verificado' : `${brl(result.iof.additionalCents)} adicional + ${brl(result.iof.dailyCents)} diário`}</small></div>
        </div>
        <BndesDetails title="Parcelas · data e valor"><div className="cx-wrap"><table className="cx-matrix"><thead><tr><th>Data</th><th>Parcela</th></tr></thead><tbody>{result.rows.map(row => <tr key={row.date}><th scope="row">{date(row.date)}</th><td>{brl(row.paymentCents)}</td></tr>)}</tbody></table></div></BndesDetails>
        <BndesDetails title="Memória de cálculo"><div className="cx-wrap" role="region" aria-label="Cronograma TLP exigível" tabIndex={0}><table className="cx-matrix"><caption>Valores em reais. Juros negativos reduzem a prestação e, quando excedentes, o principal.</caption><thead><tr><th>Nº</th><th>Vencimento</th><th>DU</th><th>Saldo inicial</th><th>Juros exigíveis</th><th>Amortização</th><th>Redução por juros negativos</th><th>Pagamento</th><th>Saldo final</th></tr></thead><tbody>{result.rows.map(row => <tr key={row.number}><th scope="row">{row.number}{row.phase === 'grace' ? ' · carência' : ''}</th><td>{date(row.date)}</td><td>{row.businessDays}</td>{['openingCents', 'interestCents', 'amortizationCents', 'negativeInterestPrincipalReductionCents', 'paymentCents', 'closingCents'].map(key => <td key={key}>{brl(row[key])}</td>)}</tr>)}</tbody></table></div></BndesDetails>
        <ul className="cx-hint cx-pad">{result.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
      </>}
      </ExpandablePanel>
    </article>
    <details className="bndes-limits"><summary>Fonte e limites desta calculadora</summary><p><a href={TLP_EXIGIVEL_SOURCE} target="_blank" rel="noreferrer">BNDES · Circular 13/2022, Anexo IV, seção 1 · TLP exigível</a>. A seção 2 trata de TLPCAP e não é usada aqui.</p><p>SAC com amortização do saldo remanescente. Sem Price, seguros, antecipações, liberação múltipla ou cálculo histórico de índices. IOF zero é premissa de recursos elegíveis, não verificada pelo painel. Taxas e cronograma precisam ser confirmados separadamente; a aprovação do formulário não certifica o contrato.</p></details>
  </section>
}
