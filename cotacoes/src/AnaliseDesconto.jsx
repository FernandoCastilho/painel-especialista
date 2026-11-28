import './CalculatorStandard.css'
import { useState } from 'react'
import { nbr5891 } from './format.js'
import MoneyInput from './MoneyInput.jsx'
import { parseDecimal } from './emprestimo.js'
import { formatarAoSair } from './numeroBr.js'
import CalculatorHelp from './CalculatorHelp.jsx'
import { DISCOUNT_INITIAL_FORM, DISCOUNT_TERMS, TITLE_FEE_MODES, discountGiro, parseDiscountForm } from './analiseDesconto.js'
import './AnaliseDesconto.css'
import './CalcPattern-analise-desconto.css'
import { IOF_SOURCE } from './iofRules.js'
import { cgAddDays, cgToday } from './contaGarantida.js'
import LinhaMestra, { useLinhaMestra } from './LinhaMestra.jsx'
import { ComposicaoDoCusto, Respostas, Resultado, step } from './Roteiro.jsx'
import ReferenciaMercado from './ReferenciaMercado.jsx'
import { mesesDoPrazoEmDias } from './faixaCurva.js'
import { lmLoad } from './linhaMestra.js'
import { PRACAS_CONTRATO } from './pracaContrato.js'
import CalcBack from './CalcBack.jsx'

const brl = (value) => value == null ? '—' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const number = (value) => value == null ? '—' : value.toLocaleString('pt-BR')
const pct = (value) => `${nbr5891(value * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
// CET anual (decimal) com o equivalente mensal composto.
const cetText = (cet) => cet == null ? 'Não mensurável' : `${pct(cet)} a.a.`
const cetMonthly = (cet) => cet == null ? '—' : `${pct(Math.expm1(Math.log1p(cet) / 12))} a.m.`
// Direção da economia em símbolo, além da cor: ▲ giro com menor custo, ▼ giro com maior custo.
const arrow = (value) => value > 0 ? '▲' : value < 0 ? '▼' : '='
const dateBr = (iso) => iso ? iso.split('-').reverse().join('/') : ''
const plain = (value) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const daysText = (value) => `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${value === 1 ? 'dia' : 'dias'}`
const FOOT = 'A data e a praça valem também nas outras calculadoras de empréstimo, até você fechar esta aba. Ficam só neste navegador.'
const CET_HELP = 'CET (Resolução CMN 4.881/2020, arts. 4º e 6º, texto oficial): nas operações de desconto, o CET usa o prazo de 30 dias e o valor do limite pactuado — aqui, o valor nominal da operação. Líquido = nominal − juros de 30 dias − IOF de 30 dias − TAC − tarifa de títulos; o nominal volta em 30 dias corridos; taxa anual em dias corridos/365. O custo pelo prazo real usa a data de pagamento de cada título e não é o CET da norma.'

// Roteiro da tela (21/11/2026): 1 Demanda, 2 Encargos, 3 Resultado do desconto (a linha do tempo saiu em 21/11/2026); depois, a
// comparação com o giro. Tela limpa (21/11/2026): explicações ficam nos "?".
// Só ordem, nomes e apresentação: os números são os mesmos que parseDiscountForm já devolvia.
export default function AnaliseDesconto({ onBack, apresentacao }) {
  // A linha mestra fornece apenas a data e a praça.
  const [lm, setLm, clearLm] = useLinhaMestra(cgToday())
  // O exemplo de títulos vence 30 dias depois da data da operação, como no exemplo de referência (05/11 → 05/12).
  const [form, setForm] = useState(() => ({ ...DISCOUNT_INITIAL_FORM, titleRows: DISCOUNT_INITIAL_FORM.titleRows.map(row => ({ ...row, dueDate: cgAddDays(lmLoad(cgToday()).start, 30) ?? row.dueDate })) }))
  const [visited, setVisited] = useState({})
  const [giroManual, setGiroManual] = useState(null)
  const filled = { ...form, date: lm.start, praca: lm.praca, taxProfile: 'pj', eligible: false, giroTaxProfile: 'pj', giroEligible: false,
    giroPrincipalMode: giroManual === null ? 'monthly' : 'manual', giroPrincipal: giroManual ?? '' }
  const { errors: found, parsed, params, operation, hypothetical, singleTitleIof, result: calculated } = parseDiscountForm(filled, { projectionFromDemand: true })
  const nominal = parsed.averageValue
  const giroDemanda = nominal > 0 && parsed.giroRate !== undefined && parsed.giroTac !== undefined && !found.date && !found.praca
    ? discountGiro({ ...params.giro, principal: nominal, months: DISCOUNT_TERMS[0] }) : null
  const baseMensal = nominal > 0 && parsed.operations ? plain(nominal * parsed.operations) : ''
  const average = form.titleMode === 'average'
  const result = calculated?.ok ? calculated : null
  // A tela abre sem vermelho: o erro de um campo só aparece depois que a pessoa passa por ele e sai.
  // O erro de um grupo de títulos também aparece ao mexer na data da operação; o aviso geral da operação só
  // aparece quando não resta campo pendente ainda não visitado. A validação usa sempre a lista completa (found).
  const visit = (key) => setVisited((old) => old[key] ? old : { ...old, [key]: true })
  // O aviso do ticket (maior que o total, boletos demais) também aparece ao mexer no valor total.
  const seen = (key) => !!visited[key] || (key.startsWith('titleRow') && !!visited.date) || (key === 'averageTicket' && !!visited.totalValue)
  const unseen = Object.keys(found).filter((key) => key !== 'operation' && !seen(key))
  const errors = Object.fromEntries(Object.entries(found).filter(([key]) => key === 'operation' ? unseen.length === 0 : seen(key)))
  const pending = Object.keys(found).length > 0, flagged = Object.keys(errors).length > 0
  const guide = (what) => unseen.length === 1 && unseen[0] === 'titleFeeMode' ? `Escolha como a tarifa dos títulos é cobrada para ver ${what}.` : `Preencha os campos que faltam para ver ${what}.`
  const set = (key, value) => setForm((old) => ({ ...old, [key]: value }))
  const changeLm = (key, value) => { setLm(key, value); visit(key === 'start' ? 'date' : key) }
  const props = (key) => ({ id: `ad-${key}`, 'aria-invalid': !!errors[key], 'aria-describedby': `ad-${key}-err ad-${key}-hint`, onBlur: () => visit(key) })
  const field = (key, label, control, hint = '') => <div className="cx-field" key={key}>
    <div className="cx-field-label"><label htmlFor={`ad-${key}`}>{label}</label>{hint && <CalculatorHelp title={label}><p>{hint}</p></CalculatorHelp>}</div>{control}
    <p className="sr-only" id={`ad-${key}-hint`}>{hint}</p>
    <p className="cx-error" id={`ad-${key}-err`} role={errors[key] ? 'alert' : undefined}>{errors[key] || ''}</p>
  </div>
  const textField = (key, label, hint, inputMode = 'decimal') => field(key, label, <input {...props(key)} inputMode={inputMode} autoComplete="off" value={form[key]} onChange={(event) => set(key, event.target.value)} onFocus={(event) => event.target.select()}
    onBlur={(event) => { visit(key); if (inputMode === 'decimal') formatarAoSair(parseDecimal, (value) => set(key, value))(event) }} />, hint)
  const moneyField = (key, label, hint) => field(key, label, <MoneyInput {...props(key)} value={form[key]} onChange={(value) => set(key, value)} />, hint)
  const outputField = (key, label, value) => field(key, label, <output id={`ad-${key}`} className="dsc-readonly">{value}</output>)
  // Campos da demanda (quadro da linha mestra): mesmo desenho dos campos comuns, com o erro logo abaixo.
  const demandField = (key, label, control, hint, title = label) => <div className="lm-field" key={key}>
    <span className="lm-label"><label htmlFor={`ad-${key}`}>{label}</label>{hint && <CalculatorHelp title={title}><p>{hint}</p></CalculatorHelp>}</span>
    {control}
    {errors[key] && <small id={`ad-${key}-err`} className="lm-error" role="alert">{errors[key]}</small>}
  </div>
  const demandProps = (key) => ({ id: `ad-${key}`, 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `ad-${key}-err` : undefined, onBlur: () => visit(key) })
  const demandMoney = (key) => <MoneyInput {...demandProps(key)} value={form[key]} onChange={value => set(key, value)} />
  // Borderô hipotético na tela: uma linha por data de pagamento (vencimentos de fim de semana caem no mesmo dia útil).
  const payments = Object.values((hypothetical && operation ? operation.rows : []).reduce((byDate, row) => {
    const sum = byDate[row.paymentDate] ?? { paymentDate: row.paymentDate, days: row.days, count: 0, value: 0, interest: 0, iof: 0 }
    return { ...byDate, [row.paymentDate]: { ...sum, count: sum.count + row.count, value: sum.value + row.value, interest: sum.interest + row.interest, iof: sum.iof + row.iof } }
  }, {}))
  const boletos = hypothetical && `${number(hypothetical.titles)} ${hypothetical.titles === 1 ? 'boleto' : 'boletos'}`
  const setRow = (index, key, value) => set('titleRows', form.titleRows.map((row, i) => i === index ? { ...row, [key]: value } : row))
  const feeField = form.titleFeeMode === 'total' ? moneyField('titleFeeTotal', 'Tarifa total de títulos por operação', 'Total cobrado pelo conjunto de títulos. Não multiplica pela quantidade.')
    : form.titleFeeMode === 'unit' ? moneyField('titleFeeUnit', 'Custo unitário por título', 'Multiplicado pela quantidade de títulos em cada operação.')
      : form.titleFeeMode === 'percent' ? textField('titleFeePercent', 'Tarifa sobre o valor bruto (%)', '0,25% reproduz os centavos da tabela de referência; é uma hipótese, não uma tarifa contratual confirmada.') : null
  const summaryRows = [
    ['Quantidade de operações', result?.operations, true],
    ['Volume bruto de operações', result?.monthly.value],
    ['Tarifa de títulos', result?.monthly.titleFee],
    ['Tarifa de contratação (TAC)', result?.monthly.tac],
    ['Juros pagos', result?.monthly.interest],
    ['IOF pago', result?.monthly.iof],
    ['Custo total do desconto', result?.monthly.cost],
  ]
  const first = result?.comparisons[0]
  // Sem a operação completa, o resultado do desconto avisa o que falta (o aviso da comparação fica no bloco dela).
  const resultAlert = operation ? null : { warning: flagged, text: flagged ? 'Preencha ou corrija os campos sinalizados para ver o resultado.' : guide('o resultado') }
  return <section className="cx cx-desconto bw calc-standard calc-workspace" aria-labelledby="ad-heading">
    <div className="bw-heading calc-workspace-heading"><div className="calc-title-row"><CalcBack onBack={onBack} /><h2 id="ad-heading" className="cx-title"><span>Análise de desconto</span></h2></div><CalculatorHelp title="Análise de desconto"><p>Compare o custo recorrente de antecipar títulos com um capital de giro Price em 12, 24, 36 e 48 meses.</p><p>Exemplo editável. Informe o valor total, o prazo médio e o ticket médio (ou os títulos, um a um) e a convenção contratual. O IOF usa a regra geral de pessoa jurídica. Juros, IOF e CET são calculados automaticamente. A quantidade de operações vale apenas para a comparação mensal.</p><p>Simulação estimada, com CET pela Resolução CMN 4.881. Não é proposta nem recomendação de contratação.</p></CalculatorHelp></div>

    {/* Roteiro de 21/11/2026: primeiro o custo do desconto (blocos 1 a 4); a comparação com o giro vem depois. Só apresentação. */}
    <div className="dsc-flow">
      <div className="dsc-form">
        <LinhaMestra prefix="ad-lm" title={step(1, 'Demanda do cliente')} values={lm} onChange={changeLm} onClear={clearLm} foot={null} help={{ title: 'Demanda do cliente', children: <p>{FOOT}</p> }}
          fields={['start']} labels={{ start: 'Data da operação' }} errors={{ start: errors.date }}
          details={{ fields: ['praca'], open: !!apresentacao, summary: PRACAS_CONTRATO.find(praca => praca.id === lm.praca)?.label }}>
          {demandField('titleMode', 'Informar por', <select id="ad-titleMode" value={form.titleMode} onChange={event => set('titleMode', event.target.value)}><option value="average">Prazo médio</option><option value="titles">Título a título</option></select>,
            'Prazo médio: informe valor total, prazo médio e ticket médio; a calculadora monta um borderô hipotético e faz a conta título a título. É uma estimativa: o IOF real depende da data de cada boleto. Título a título: informe os grupos do borderô real.', 'Como informar os títulos')}
          {average ? <>
            {demandField('totalValue', 'Valor total da operação', demandMoney('totalValue'))}
            {demandField('averageDays', <>Prazo médio<span className="sr-only"> em dias</span></>, <div className="lm-unit"><input {...demandProps('averageDays')} inputMode="numeric" autoComplete="off" value={form.averageDays} onChange={event => set('averageDays', event.target.value.replace(/\D/g, '').slice(0, 3))} onFocus={event => event.target.select()} /><span aria-hidden="true">dias</span></div>,
              'Dias corridos da operação até o vencimento, na média ponderada pelo valor dos títulos. É o que mais pesa nos juros e no IOF.', 'Prazo médio dos títulos')}
            {demandField('averageTicket', 'Ticket médio', demandMoney('averageTicket'),
              'Define a quantidade de boletos (valor total ÷ ticket médio, arredondada). Pesa na tarifa cobrada por título. Em juros e IOF o efeito é pequeno: muda quais vencimentos caem em fim de semana ou feriado.', 'Ticket médio por boleto')}
            {hypothetical && operation && <div className="dsc-bordero lm-wide">
              <p><b>Estimativa:</b> {boletos} de {hypothetical.maxValue - hypothetical.minValue < 0.005 ? brl(hypothetical.ticket) : `${brl(hypothetical.minValue)} a ${brl(hypothetical.maxValue)}`}, vencendo em {hypothetical.firstDays === hypothetical.lastDays ? '' : `${hypothetical.firstDays} a `}{daysText(hypothetical.lastDays)}. Prazo médio até o pagamento, já no dia útil: <b>{daysText(operation.averageDays)}</b>.{Math.abs(hypothetical.ticket - parsed.averageTicket) > parsed.averageTicket / 1000 && <> Ticket médio efetivo: {brl(hypothetical.ticket)}.</>}{operation.rows.some(row => row.days > 365) && <> Há boletos com mais de 365 dias: neles, o IOF diário para no teto de 365 dias.{singleTitleIof - operation.iof >= 0.005 && <> Com isso e com os vencimentos espalhados, o IOF estimado fica <b>{brl(singleTitleIof - operation.iof)} abaixo</b> do de um título único em {daysText(parsed.averageDays)}.</>}</>}</p>
              <details className="dsc-drawer"><summary>Ver o borderô hipotético<small> · {boletos}</small></summary>
                <div className="cx-wrap" role="region" aria-label="Borderô hipotético por data de pagamento; role para ver todas as colunas" tabIndex={0}>
                  <table className="cx-matrix desconto-table"><caption className="sr-only">Boletos hipotéticos por data de pagamento, com dias, quantidade, valor, juros e IOF</caption><thead><tr><th scope="col">Pagamento</th><th scope="col">Dias</th><th scope="col">Boletos</th><th scope="col">Valor (R$)</th><th scope="col">Juros (R$)</th><th scope="col">IOF (R$)</th></tr></thead>
                    <tbody>{payments.map(row => <tr key={row.paymentDate}><th scope="row">{dateBr(row.paymentDate)}</th><td>{number(row.days)}</td><td>{number(row.count)}</td><td>{plain(row.value)}</td><td>{plain(row.interest)}</td><td>{plain(row.iof)}</td></tr>)}</tbody>
                    <tfoot><tr><th scope="row">Total</th><td></td><td>{number(operation.titles)}</td><td>{plain(operation.value)}</td><td>{plain(operation.interest)}</td><td>{plain(operation.iof)}</td></tr></tfoot></table>
                </div>
              </details>
            </div>}
            {errors.operation && <p role="alert" className="cx-error lm-wide">{errors.operation}</p>}
          </> : <>
          <div className="lm-field"><span className="lm-label"><label htmlFor="ad-gross">Valor total dos títulos</label></span><output id="ad-gross" className="dsc-readonly">{brl(operation?.value)}</output></div>
          <div className="desconto-titles lm-wide">
            <div className="cx-field-label"><h4>Títulos ou grupos com o mesmo vencimento</h4><CalculatorHelp title="Títulos ou grupos com o mesmo vencimento"><p>Informe o valor nominal total de cada grupo e a quantidade de títulos. Não multiplique o valor pela quantidade. Todos usam a taxa de juros dos encargos.</p></CalculatorHelp></div>
            {form.titleRows.map((row, index) => <fieldset key={index} className="cx-form" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) visit('titleRow' + index) }}><legend>Grupo {index + 1}</legend>
              <label>Valor nominal total do grupo<MoneyInput value={row.value} onChange={value => setRow(index, 'value', value)} /></label>
              <label>Quantidade de títulos<input inputMode="numeric" value={row.count} onChange={event => setRow(index, 'count', event.target.value)} /></label>
              <label>Vencimento contratual<input type="date" value={row.dueDate} onChange={event => setRow(index, 'dueDate', event.target.value)} /></label>
              {operation?.rows[index]?.adjusted && <p className="desconto-paydate">Pago em {dateBr(operation.rows[index].paymentDate)}, próximo dia útil.</p>}
              <button type="button" disabled={form.titleRows.length === 1} onClick={() => { set('titleRows', form.titleRows.filter((_, i) => i !== index)); setVisited((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !key.startsWith('titleRow')))) }}>Remover grupo {index + 1}</button>
              {errors['titleRow' + index] && <p role="alert">{errors['titleRow' + index]}</p>}
            </fieldset>)}
            <button type="button" disabled={form.titleRows.length >= 500} onClick={() => set('titleRows', [...form.titleRows, { value: '', count: '1', dueDate: '' }])}>Adicionar grupo de títulos</button>
            {errors.operation && <p role="alert" className="cx-error">{errors.operation}</p>}
          </div>
          </>}
        </LinhaMestra>

        <article className="desk-panel cx-panel desconto-input-panel">
          <header className="cx-heading"><h3>{step(2, 'Encargos')}</h3><CalculatorHelp title="Encargos do desconto"><p>O custo completo inclui juros, IOF, TAC e tarifa dos títulos. Os valores iniciais são um exemplo ilustrativo: substitua pelos títulos e condições do contrato.</p></CalculatorHelp></header>
          <div className="cx-form">
            {textField('operationRate', 'Taxa de juros (% a.m.)', 'Aplicada a cada grupo de títulos pelos dias corridos até o vencimento informado, conforme a convenção selecionada.')}
            {field('convention', 'Convenção contratual de desconto', <select {...props('convention')} value={form.convention} onChange={event => set('convention', event.target.value)}><option value="commercial30">Comercial simples (por fora), mês de 30 dias</option><option value="rational30">Racional simples (por dentro), mês de 30 dias</option></select>, 'Selecione a convenção efetiva do contrato. Vencimento em fim de semana, feriado nacional ou feriado da praça do contrato passa para o próximo dia útil; juros e IOF contam até essa data.')}
            {field('titleFeeMode', 'Tarifa dos títulos: como é cobrada', <select {...props('titleFeeMode')} value={form.titleFeeMode} onChange={(event) => set('titleFeeMode', event.target.value)}><option value="">Selecione a forma de cobrança</option>{TITLE_FEE_MODES.map((mode) => <option key={mode.id} value={mode.id}>{mode.label}</option>)}</select>, 'A referência mostra R$ 564,00 como “unitário”, mas os totais o tratam como tarifa da operação. Escolha a interpretação correta.')}
            {feeField}
            {moneyField('tac', 'TAC', 'Tarifa de contratação, cobrada a cada operação de desconto.')}
            <div className="cx-field"><div className="cx-field-label"><label htmlFor="ad-iof">IOF <small>calculado</small></label></div><output id="ad-iof" className="dsc-readonly">{brl(operation?.iof)}</output></div>
          </div>
        </article>
      </div>

      {/* Resultado do desconto: é o que o modo Apresentar mostra em "Resultado". */}
      <div className="rt-outcome calc-result-shell" aria-live="polite">
        <Resultado id="ad-result-title" number={3} alert={resultAlert}>
          <Respostas items={[
            { question: 'Quanto entra no caixa', value: brl(operation?.net), note: average ? 'Valor líquido estimado · borderô hipotético' : 'Valor líquido da operação' },
            { question: 'Quanto é descontado', value: brl(operation?.cost), note: 'Custo total completo' },
            { question: 'Quanto custa', value: operation ? cetText(operation.cet) : '—', main: true,
              note: `CET do desconto (art. 6º · 30 dias)${operation ? ` · ${cetMonthly(operation.cet)} · prazo real: ${cetText(operation.termCost)}` : ''}` },
          ]} />
          <ComposicaoDoCusto format={brl} parts={[
            { label: 'Juros', value: operation?.interest },
            { label: 'IOF', value: operation?.iof },
            { label: 'Tarifa dos títulos', value: operation?.titleFee },
            { label: 'TAC', value: operation?.tac },
          ].map(part => operation?.cost > 0
            ? { ...part, label: `${part.label} · ${pct(part.value / operation.cost)}` }
            : part)} total={{ label: 'Custo total completo', value: operation?.cost }} rows={[
            { label: 'Subtotal sem tarifa de títulos', value: brl(operation?.costWithoutTitles), kind: 'muted' },
            { label: 'Base do IOF', value: brl(operation?.base), kind: 'muted' },
          ]} />
          <div className="dsc-result-foot"><span>Como o CET do desconto é calculado</span><CalculatorHelp title="CET do desconto"><p>{CET_HELP}</p><p>O líquido é o valor bruto menos todos os custos. O subtotal sem a tarifa de títulos soma TAC, juros e IOF. A base do IOF é o nominal menos os juros antecipados.</p></CalculatorHelp></div>
        </Resultado>
      </div>
    </div>

    <section className="dsc-giro-demanda" aria-labelledby="ad-giro-demanda-title">
      <h3 id="ad-giro-demanda-title">Simulação de capital de giro para esta demanda</h3>
      <div className="dsc-equiv">
        <div><label htmlFor="ad-giroIndividual">Valor financiado</label><b><output id="ad-giroIndividual">{brl(nominal)}</output></b></div>
        <div><span>Parcela Price · 12 meses</span><b>{giroDemanda?.ok ? brl(giroDemanda.installment) : '—'}</b></div>
        <div><span>CET · 12 meses</span><b>{giroDemanda?.ok ? cetText(giroDemanda.cet) : '—'}</b></div>
      </div>
      <p className="desconto-result-caption">Usa o valor bruto da demanda, a taxa e a tarifa do giro abaixo. Não usa a quantidade mensal.</p>
    </section>
    <section className="dsc-comparison" aria-labelledby="ad-comparison-title">
    <div className="dsc-compare-head"><h3 id="ad-comparison-title">Comparação com o capital de giro</h3><CalculatorHelp title="Comparação com o capital de giro"><p>O desconto se repete todo mês; o giro Price é pago em 12, 24, 36 ou 48 meses. São fluxos diferentes: compare custos e CET sem tratar a diferença como economia garantida.</p></CalculatorHelp></div>
    <div className="dsc-workspace">
    <div className="dsc-inputs">
    <article className="desk-panel cx-panel desconto-input-panel">
      <header className="cx-heading"><h3>Projeção mensal do desconto</h3><CalculatorHelp title="Projeção mensal do desconto"><p>A projeção repete a operação informada acima, com os mesmos títulos, vencimentos, taxa, TAC e forma de cobrança da tarifa de títulos.</p></CalculatorHelp></header>
      <div className="cx-form">
        {textField('operations', 'Operações por mês', 'Quantidade de vezes que a operação de desconto se repete no mês.', 'numeric')}
        {outputField('averageValue', 'Valor médio bruto por operação', brl(nominal))}
        {outputField('discountRate', 'Taxa de desconto (% a.m.)', parsed.discountRate === undefined ? '—' : pct(parsed.discountRate / 100))}
        {outputField('projectionTac', 'TAC do desconto por operação', brl(parsed.tac))}
        {outputField('projectionTitleFee', 'Tarifa dos títulos por operação', brl(operation?.titleFee))}
      </div>
    </article>

    <article className="desk-panel cx-panel desconto-input-panel">
      <header className="cx-heading"><h3>Premissas do capital de giro</h3><CalculatorHelp title="Premissas do capital de giro"><p>Mesmo cálculo do Capital de Giro. Juros pelos dias corridos entre vencimentos: (1 + taxa a.m.) elevado a dias/30. Vencimento em fim de semana, feriado nacional, feriado da praça do contrato ou 31/12 (sem expediente bancário) passa para o próximo dia útil. TAC e IOF são descontados na liberação: o principal é financiado inteiro e o líquido recebido é menor. O IOF usa a regra geral de pessoa jurídica.</p><p>Liberação do giro na data da operação ({dateBr(lm.start) || '—'}), na mesma praça do contrato.</p></CalculatorHelp></header>
      <div className="cx-form">
        {field('giroPrincipal', 'Valor financiado no giro', <>
          <MoneyInput {...props('giroPrincipal')} value={giroManual ?? baseMensal} onChange={setGiroManual} />
          {giroManual !== null && <button className="dsc-restore" type="button" onClick={() => setGiroManual(null)}>Voltar ao valor calculado</button>}
        </>, 'O padrão é valor médio bruto × operações por mês. Altere só se quiser comparar com outro principal. O giro individual acima não muda.')}
        {outputField('giroRate', 'Taxa do giro Price (% a.m.)', parsed.giroRate === undefined ? '—' : pct(parsed.giroRate / 100))}
        {moneyField('giroTac', 'TAC do giro, uma única vez', 'Informe a tarifa do capital de giro. Ela entra uma vez, na liberação.')}
      </div>
    </article>
    </div>
    <aside className="dsc-result-col" aria-label="Resultado da comparação">
    <article className="desk-panel cx-panel dsc-result-box">
      <header className="dsc-result-head"><h3>Desconto × giro: resultado</h3></header>
      {/* Falta de dados: faixa no topo do quadro do resultado. */}
      <div aria-live="polite" className="desconto-result-status">
        {pending && (flagged
          ? <p className="desconto-notice">Preencha ou corrija os campos sinalizados para liberar a comparação.</p>
          : <p className="desconto-notice desconto-guide">{guide('a comparação')}</p>)}
        {calculated && !calculated.ok && <p role="alert" className="cx-error">{calculated.error}</p>}
      </div>
      {result && <div className="dsc-result-content">
        {/* a. Resposta principal: quanto o giro custa a menos (ou a mais) que o desconto em 12 meses. Só reorganiza números já calculados. */}
        <div className="dsc-answer">
          <div className="dsc-answer-main" data-direction={first.savings > 0 ? 'giro' : first.savings < 0 ? 'desconto' : 'igual'}>
            <small>Economia estimada com giro · 12 meses</small>
            <b><span aria-hidden="true">{arrow(first.savings)}</span> {brl(first.savings)}</b>
            <span>{first.savings > 0 ? 'O giro custa menos que o desconto neste cenário.' : first.savings < 0 ? 'O giro custa mais: neste cenário o desconto sai mais barato.' : 'Os dois caminhos custam o mesmo neste cenário.'}</span>
          </div>
          <div className="dsc-answer-side"><small>Por mês</small><b>{brl(first.savings / 12)}</b><span>Média do cenário de 12 meses</span></div>
        </div>
        {/* b. Equivalências: taxa efetiva (CET) dos dois caminhos */}
        <div className="dsc-equiv">
          <div><span>CET do desconto</span><b>{cetText(result.projected.cet)}</b><small>Projeção mensal · art. 6º</small></div>
          <div><span>CET do giro · 12 meses</span><b>{cetText(first.giro.cet)}</b><small>Price · art. 4º</small></div>
        </div>
        {/* c. Valores em reais, agrupados, terminando no total */}
        <div className="dsc-values" role="group" aria-label="Valores em reais">
          <h4 className="dsc-grp">Desconto · por mês</h4>
          {summaryRows.map(([label, monthly, count]) => <div key={label} className={label === 'Custo total do desconto' ? 'dsc-sub' : undefined}><span>{label}</span><b>{count ? number(monthly) : brl(monthly)}</b></div>)}
          <h4 className="dsc-grp">Economia estimada com giro · por prazo</h4>
          {DISCOUNT_TERMS.map((months, index) => <div key={months}><span>{months} meses</span><b><span aria-hidden="true">{arrow(result.comparisons[index].savings)}</span> {brl(result.comparisons[index].savings)}</b></div>)}
          <h4 className="dsc-grp">Em 12 meses</h4>
          <div><span>Desconto: juros + TAC + títulos + IOF</span><b>{brl(first.discountCost)}</b></div>
          <div><span>Giro: juros + TAC + IOF</span><b>{brl(first.giro.cost)}</b></div>
          <div className="dsc-total"><span>Economia estimada com giro</span><b>{brl(first.savings)}</b></div>
        </div>
        {/* Notas depois dos números */}
        <p className="desconto-result-caption">Principal do giro: <b>{brl(result.principal)}</b> · {number(result.operations)} operações de desconto por mês · Price a {pct(parsed.giroRate / 100)} a.m.</p>
        <div className="calc-panel-context dsc-note"><span>Como ler a economia</span><CalculatorHelp title="Economia estimada com giro"><p>Economia = custo do desconto − custo do giro. ▲ positivo: giro com menor custo; ▼ negativo: maior custo. Não comprova economia efetiva.</p></CalculatorHelp></div>
      </div>}
    </article>
    </aside>
    </div>
    </section>

    <div className="desconto-method cx-heading"><h3>Premissas e fórmulas</h3><CalculatorHelp title="Premissas, fórmulas e pontos de atenção">
      <ul>
        <li>Tarifa por operação: total informado, custo unitário × títulos ou valor bruto × percentual. Sem arredondamento intermediário; os valores exibidos são arredondados para centavos.</li>
        <li>Desconto mensal = operações × (tarifa de títulos + TAC + juros pagos + IOF pago). Custo do prazo = custo mensal × meses.</li>
        <li>Desconto: juros e IOF de cada título contam da operação até a data de pagamento (vencimento ou próximo dia útil, se cair em fim de semana, feriado nacional, feriado da praça do contrato ou 31/12, sem expediente bancário).</li>
        <li>Por prazo médio, a conta usa um borderô hipotético: quantidade de boletos = valor total ÷ ticket médio; vencimentos espalhados por igual entre a metade e uma vez e meia do prazo médio; valores diferentes, de metade a uma vez e meia do ticket, em sequência fixa (cada valor aparece em dois boletos, um antes e outro depois do prazo médio). Valor total e prazo médio fecham no que foi digitado; o ticket fecha quando o total divide certo pela quantidade. O ajuste de dia útil pode alongar um pouco o prazo. É estimativa: o IOF real depende da data de cada boleto.</li>
        <li>Giro Price: juros de cada parcela = saldo × ((1 + i) elevado a dias/30 − 1), pelos dias corridos entre vencimentos; parcela fixa que quita o saldo nessas datas. Vencimentos no próximo dia útil.</li>
        <li>IOF do giro = adicional × principal + diária × soma de cada amortização multiplicada por seus dias corridos, limitados a 365. Percentuais são divididos por 100.</li>
        <li>CET (Resolução CMN 4.881/2020, texto oficial): taxa anual que iguala o líquido liberado aos pagamentos, em dias corridos/365. Desconto (art. 6º): prazo de 30 dias sobre o limite (aqui, o nominal): nominal − juros e IOF de 30 dias − TAC − tarifa de títulos, contra o nominal em 30 dias; o custo pelo prazo real usa o nominal de cada título na data de pagamento e não é CET. Giro (art. 4º): principal − TAC − IOF, contra as parcelas.</li>
        <li>Custo do giro = soma das parcelas − principal + TAC + IOF. Média mensal all-in = (principal + custo do giro) / meses.</li>
        <li>Não inclui juros de mora por títulos vencidos, despesas de baixa de duplicatas, seguros, outros encargos, renegociações nem reinvestimento dos fluxos.</li>
        <li>Feriados considerados: nacionais e, se escolhida, os da praça do contrato. Confirme convenção de juros, tarifas e calendário na proposta. IOF segue o regime suportado a partir de 17/07/2025; datas anteriores são bloqueadas. Os dados iniciais são um exemplo, não condições comerciais vigentes.</li>
        <li><a href={IOF_SOURCE} target="_blank" rel="noreferrer">Decreto 6.306/2007: art. 7º, II, VI e §§ 1º, 4º e 15</a>. PJ: 0,0082% ao dia + 0,38%. IOF diário limitado a 365 dias por título.</li>
      </ul>
    </CalculatorHelp></div>
    {/* Desconto com taxa prefixada: a referência é a curva DI x pré da B3. Sempre o último bloco da tela. */}
    {/* O gráfico termina no prazo digitado (regra de 23/11/2026), em meses arredondados para cima: por prazo médio, o próprio */}
    {/* prazo médio (o boleto mais longo é hipotético); título a título, o título mais longo. */}
    <ReferenciaMercado tipos={['pre']} prazoMeses={mesesDoPrazoEmDias(average ? parsed.averageDays ?? 0 : Math.max(0, ...(operation?.rows ?? []).map(row => row.days)))} />
  </section>
}
