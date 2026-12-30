import ChartFullscreen from './ChartFullscreen.jsx'
import ExpandIcon from './ExpandIcon.jsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import MoneyInput from './MoneyInput.jsx'
import CalculatorHelp from './CalculatorHelp.jsx'
import { cetExplica } from './CetExemplo.jsx'
import LinhaMestra from './LinhaMestra.jsx'
import PracaContratoBusca from './PracaContratoBusca.jsx'
import { step } from './Roteiro.jsx'
import ReferenciaMercado from './ReferenciaMercado.jsx'
import { lmClear, lmDefaults, lmLoad, lmSave } from './linhaMestra.js'
import { estadoInicial, gravarNecessidade, lerNecessidade } from './necessidadeStore.js'
import { CamposDaProposta, Folha, Previa, itemDaOperacao, passosPreenchidos, useDadosDaProposta } from './PropostaFolha.jsx'
import { PRACA_AJUDA, PRACA_RESSALVA, PRACAS_CONTRATO } from './pracaContrato.js'
import { parseMoneyInput } from './moneyInput.js'
import { IOF_REGRA_GERAL_TEXTO, IOF_SIMPLES_TEXTO, IOF_SOURCE, IOF_STF_TEXTO } from './iofRules.js'
import { parseDecimal } from './emprestimo.js'
import { formatarAoSair } from './numeroBr.js'
import { cgToday } from './contaGarantida.js'
import { useDataFile } from './useDataFile.js'
import { creditMarketReference } from './creditComparison.js'
import { CAMPOS_DA_COTACAO, MAX_COLUMNS, MODALITIES, evaluateAll, faltaNaColuna, initialShared } from './creditModalities.js'
import { ModalityCards, ColumnHead, CustoFinal, brl, pct, day, isCdi } from './CreditMatrix.jsx'
import { useCurves } from './useCurves.js'
import { useHolidays } from './useHolidays.js'
import { forwardBetween } from './cdiFuturo.js'
import { busDaysIn } from './holidays.js'
import { REGIMES, PRODUCTS, investmentAlone, creditVsCash, expenseShield } from './aplicacaoPj.js'
import './CreditComparison.css'
import './CalcPattern-comparador.css'
import CalcBack from './CalcBack.jsx'
import FluxoPagamentos from './FluxoPagamentos.jsx'
import NecessidadeCiclo from './NecessidadeCiclo.jsx'
import { creditEml } from './creditEml.js'
import { baixarEml } from './emlOutlook.js'

const COLUMN_COLORS = ['#0075bf', '#c76d00', '#2a8a4a', '#8a3ffc', '#c2185b']
const COLUMN_DASH = ['', '8 4', '2 4', '10 3 2 3', '4 4']

// Fluxo de pagamentos de uma operação da comparação, a selecionada no campo (com uma só, direto). Só apresenta o cronograma já calculado.
function FluxoDaComparacao({ results, inicio }) {
  const validas = results.map((r, i) => ({ r, i })).filter(({ r }) => r.ok && r.rows?.length)
  const [fluxo, setFluxo] = useState(0)
  const atual = validas.find(v => v.i === fluxo) ?? validas[0]
  if (!atual) return null
  const rows = atual.r.rows.filter(p => p.payment > 0).map((p, k) => ({ number: p.number ?? k + 1, date: p.date, payment: p.payment,
    interest: p.interest ?? 0, amortization: p.payment - (p.interest ?? 0), juros: !(p.amortization > 0), fixed: false }))
  return <div className="credit-fluxo">
    {validas.length > 1 && <label className="credit-field credit-fluxo-seletor">Fluxo exibido <select value={atual.i} onChange={e => setFluxo(Number(e.target.value))}>
      {validas.map(({ r, i }) => <option key={i} value={i}>{i + 1}. {String(r.label || 'Operação').replace(/\s+/g, ' ').trim()}</option>)}</select></label>}
    <FluxoPagamentos rows={rows} inicio={inicio} />
  </div>
}

// Envelope (pedido do Fernando, 23/11/2026): um só, no resultado, que baixa um e-mail do Outlook (.eml) executivo com todas as
// operações lado a lado e o cronograma de cada uma; aberto, vira rascunho pronto para enviar. Mesmo ícone do Capital de Giro.
function EmailEnvelope({ label, dados }) {
  const [erro, setErro] = useState('')
  const baixar = () => {
    try { const { nome, conteudo } = creditEml(dados); baixarEml(nome, conteudo); setErro('') } catch { setErro('Não foi possível gerar o arquivo do e-mail. Tente de novo.') }
  }
  return <span className="credit-email-wrap"><button type="button" className="credit-email" onClick={baixar} disabled={!dados} aria-label={label} title={dados ? label : 'Complete as linhas e marque a conferência para liberar o e-mail'}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" />
    </svg>
  </button>{erro && <small role="alert">{erro}</small>}</span>
}

const usesCdiIn = columns => columns.some(isCdi)

const FOOT = 'O que você digita fica guardado só neste navegador, até você limpar. Valor, prazo, carência e amortização valem também nas outras calculadoras de empréstimo, até fechar a aba.'

// 1 Demanda do cliente (roteiro de 21/11/2026): valor, prazo, carência e amortização à vista.
// Data, praça, regime tributário e adicional do IR quase nunca mudam: ficam na gaveta "Detalhes do contrato".
function SharedFields({ shared, set, onClear, apresentacao, taxa, setTaxa }) {
  const update = (key, value) => set({ ...shared, [key]: value })
  // Linha mestra comum (19/11/2026): valor, prazo, carência, amortização, data e praça passam para as outras calculadoras de empréstimo.
  // Regime tributário e adicional do IR são só do Comparador.
  const startError = shared.start ? null : 'Informe a data da liberação.'
  const summary = [`liberação em ${shared.start ? day(shared.start) : '—'}`, PRACAS_CONTRATO.find(p => p.id === shared.praca)?.label, regimeLabel(shared.regime),
    shared.regime !== 'simples' && (shared.adicional ? 'com adicional de IRPJ' : 'sem adicional de IRPJ')].filter(Boolean).join(' · ')
  return <div className="credit-shared-wrap"><LinhaMestra prefix="credit-shared" pracaControl={PracaContratoBusca} title={step(1, 'Demanda do cliente')} values={shared} onChange={update} onClear={onClear}
    foot={null} help={{ title: 'Demanda do cliente', children: <><p>Cada linha pode ter condições próprias, em Ajustes finos.</p><p>{FOOT}</p></> }} fields={['value', 'term', 'system']} errors={{ start: startError }} labels={{ grace: 'Carência sugerida' }}
    bloco={{ title: 'Taxa e carência', fields: ['grace'], children: <div className="lm-field">
      <span className="lm-label"><label htmlFor="credit-taxa-estimada">Taxa estimada</label><CalculatorHelp title="Taxa estimada"><p>Estima a parcela da necessidade pelo ciclo, no quadro de cima, pela tabela Price. Não entra na conta das linhas: cada uma usa a taxa da proposta do banco.</p></CalculatorHelp></span>
      <div className="lm-unit"><input id="credit-taxa-estimada" inputMode="decimal" autoComplete="off" value={taxa} onChange={e => setTaxa(e.target.value)} onBlur={formatarAoSair(parseDecimal, setTaxa)} /><span aria-hidden="true">% a.m.</span></div>
    </div> }}
    details={{ fields: ['start', 'praca'], open: !!apresentacao, alert: startError, summary, children: <>
      <div className="lm-field"><span className="lm-label"><label htmlFor="credit-shared-regime">Regime tributário</label><CalculatorHelp title="Regime tributário da empresa"><p>Regime tributário da empresa que toma o crédito. Define o imposto da aplicação financeira e se juros, IOF e tarifas reduzem o IRPJ/CSLL.</p></CalculatorHelp></span><select id="credit-shared-regime" value={shared.regime} onChange={e => update('regime', e.target.value)}>{REGIMES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
      {shared.regime !== 'simples' && <label className="credit-check lm-wide"><input type="checkbox" checked={shared.adicional} onChange={e => update('adicional', e.target.checked)} /> Paga o adicional de 10% do IRPJ (lucro acima de R$ 20 mil por mês): IRPJ + CSLL = {shared.adicional ? '34%' : '24%'}</label>}
    </> }} /></div>
}

function ResultPanel({ title, children, className = '' }) {
  const [expanded, setExpanded] = useState(false)
  const close = useCallback(() => setExpanded(false), [])
  return <section className={`credit-result-panel ${className}`}>
    <header><h3>{title}</h3><button type="button" className="btn-expand" onClick={() => setExpanded(true)} aria-label={`Ampliar ${title}`} title="Ampliar"><ExpandIcon /></button></header>
    {!expanded && children}
    {expanded && <Presentation title={title} onClose={close}>{children}</Presentation>}
  </section>
}

function Results({ results, numeros, slide, columns, scenario, cdi, source, equivalent, investment, shared }) {
  const [pair, setPair] = useState([0, 1])
  // A seleção só muda a apresentação. Todos os motores e resultados são preservados.
  const selected = pair.map((i, slot) => i < results.length ? i : slot)
  const choose = (slot, value) => setPair(previous => {
    const next = previous.map((i, n) => i < results.length ? i : n)
    const other = slot === 0 ? 1 : 0
    if (next[other] === value) next[other] = next[slot]
    next[slot] = value
    return next
  })
  const columnClass = i => selected.includes(i) ? '' : 'credit-extra-column'

  const single = results.length === 1
  // Alinha pela data real, não pelo número da parcela. Não soma nem recalcula fluxos.
  const paymentDates = [...new Set(results.flatMap(r => r.rows.map(row => row.date)))].sort()
  const paymentsByDate = results.map(r => {
    const byDate = new Map()
    for (const row of r.rows) {
      if (!byDate.has(row.date)) byDate.set(row.date, [])
      byDate.get(row.date).push(row.payment)
    }
    return byDate
  })
  // Sem selo nem classificação entre operações: os números aparecem lado a lado, na ordem das colunas.
  const head = i => `${numeros[i]}. ${results[i].label}`
  const naoMensuravel = results.map((r, i) => r.cet === null ? i : null).filter(i => i !== null)
  const tiposDiferentes = new Set(results.map(r => r.floating ? 'pos' : 'pre')).size > 1
  // Linhas agrupadas por categoria: taxas; valor e parcelas; custos terminando no total; prazo; caixa próprio; garantia. A aplicação é a última coluna.
  const investAlone = investment?.alone.ok ? investment.alone : null
  const costPart = (amount, total) => <>{brl(amount)}{total > 0 && <><br /><small>{pct(100 * amount / total)} do custo</small></>}</>
  const investRateLabel = investAlone ? (investment.product === 'cdb-pre' ? `Prefixada · ${pctRate(investment.rate)} a.a.` : `${pctRate(investment.rate)} do CDI`) : ''
  const groups = [
    ['Taxas e custo efetivo', [
      ['Taxa / indexador', r => r.rateLabel, '', () => investRateLabel],
      ['CET estimado · parte fixa (regra do BC) · a.a.', r => `${pct(r.cet === null ? NaN : r.cet * 100)}${r.x4131 ? ' · custo efetivo com NDF, estimado' : ''}`],
      ...(results.some(r => r.floating) ? [[`${[...new Set(results.filter(r => r.floating).map(r => r.projectedLabel))].length === 1 ? results.find(r => r.floating).projectedLabel : 'Custo com índice ou prazo de uso'} · a.a. (não é CET)`, r => pct(r.projectedCost === null ? NaN : r.projectedCost * 100)]] : []),
      ...(results.some(r => r.declaredCet !== null) ? [['CET informado pelo banco', r => r.declaredCet === null ? '—' : pct(r.declaredCet)]] : []),
    ]],
    ['Valor e parcelas', [
      ['Valor contratado', r => brl(r.value), '', inv => `${brl(inv.deposit)} aplicado`], ['Valor líquido recebido', r => brl(r.net)],
      ['Parcela estimada (1ª)', r => brl(r.firstPayment)], ['Maior pagamento', r => brl(r.maxPayment)],
    ], 'credit-num'],
    ['Custos da operação', [
      ['Juros totais', r => costPart(r.interest, r.cost), '', inv => `${brl(inv.gross)} de rendimento`], ['IOF', r => costPart(r.iof, r.cost), '', inv => brl(inv.iof)],
      ['Tarifas e encargos totais (sem IOF)', r => costPart(r.fees, r.cost), '', inv => `${brl(inv.tax + inv.pisCofins)} de impostos`],
      ...(results.some(r => Number.isFinite(r.ndfAdjust)) ? [['Ajuste do câmbio travado no NDF', r => Number.isFinite(r.ndfAdjust) ? costPart(r.ndfAdjust, r.cost) : '—']] : []),
      ['Custo sobre o líquido', r => brl(r.cost)],
      ...(!single ? [[`Diferença de custo para a linha ${numeros[0]}`, (r, i) => i === 0 ? '—' : brl(r.cost - results[0].cost)]] : []),
      ...(shared ? [[`Custo após IRPJ/CSLL (${regimeLabel(shared.regime)})`, r => brl(r.cost - expenseShield(shared.regime, shared.adicional) * r.cost)]] : []),
      [investAlone ? 'Total desembolsado · na aplicação, saldo final líquido' : 'Total desembolsado', r => brl(r.total), 'credit-total-row', inv => brl(inv.deposit + inv.net)],
    ], 'credit-num'],
    ['Prazo e fluxo', [
      ['Sistema e pagamentos', r => r.systemLabel, '', () => 'Resgate no fim do período'],
      ['Liberação / último vencimento', r => `${day(r.start)} / ${day(r.lastDate)}`, '', inv => `${day(inv.start)} / ${day(inv.end)}`],
      ['Carência / observação', r => r.graceNote || '—'],
    ]],
    ...(investment ? [['Caixa próprio', [
      ['Tomar o crédito e manter o caixa aplicado', (r, i) => { const v = investment.vsCash[i]; return !v?.ok ? (v?.error ?? '—') : `${v.leftover >= 0 ? '+' : '−'} ${brl(Math.abs(v.leftover))}${v.leftover >= 0 ? ' · sobra mantendo o caixa aplicado' : ' · sobra usando o caixa próprio'}` }],
    ]]] : []),
    ['Garantia', [
      ['Garantia', r => r.guarantee], ['Valor da garantia', r => brl(r.guaranteeValue)], ['Cobertura nominal', r => pct(r.coverage)],
    ]],
  ]
  return <div className="credit-results">
    {slide && <CustoFinal results={results} numeros={numeros} cdi={cdi} />}
    <p className="credit-notice">Simulação · {scenario} · {equivalent ? 'Mesmo valor líquido' : 'Condições originais'}. {usesCdiIn(columns) && <>CDI constante de {pct(cdi)} a.a. · {source}. Projeção, não taxa futura garantida.</>}</p>
    <section className="credit-analysis credit-reading"><h3>Leitura da comparação</h3>
      <p>{single ? 'Cotação individual: confira custo, CET e fluxo da operação. ' : 'As operações aparecem lado a lado, na ordem dos cartões, sem classificação. '}{!single && tiposDiferentes && 'Há tipos diferentes de taxa: o CET do pós-fixado é só o da parte fixa, então ele não se compara direto com o do prefixado; o custo em reais de cada operação está em cada cartão. '}{naoMensuravel.length > 0 && <>CET não mensurável em: {naoMensuravel.map(i => head(i)).join(', ')}. </>}</p>
      <div className="credit-help-line"><span>Como ler CET e custo projetado</span><CalculatorHelp title="Como ler CET e custo projetado">{cetExplica('parcelado')}<p>O CET compara linhas do mesmo tipo (prefixado com prefixado, pós-fixado com pós-fixado). Prazos, risco de juros e garantias também importam.</p><p>CET estimado do fluxo informado, não certificado do contrato. Prefixado: juros compostos em dias corridos/30. CDI: dias úteis/252, segunda a sexta menos feriados nacionais e os informados; o feriado da praça não sai dessa contagem. Vencimento em dia não útil passa para o próximo dia útil, pelos feriados nacionais, os da praça, os informados e também em 31/12 (sem expediente bancário). Cada modalidade segue as convenções da sua calculadora. Confira as condições contratuais.</p>
      <p>No pós-fixado, o CET segue a Resolução CMN 4.881/2020, art. 5º: a taxa flutuante (CDI) não entra. Mostramos o CET da parte fixa (mesmo contrato com CDI zero, só o spread) e, à parte, o custo com o CDI projetado, que não é CET. Nas modalidades prefixadas os dois números coincidem. No BNDES com TLP capitalizada, o IPCA fica fora do CET da mesma forma. Na conta garantida, o CET segue o art. 6º (30 dias sobre o limite, igual à calculadora própria) e o custo pelo prazo de uso aparece à parte. O CET da parte fixa refaz o IOF no ritmo de amortização sem CDI, o que pode mudar o líquido em centavos.</p></CalculatorHelp></div>
      <p>{single ? 'Considere o valor líquido recebido. ' : new Set(results.map(r => r.net.toFixed(2))).size > 1 ? 'Os valores líquidos são diferentes. Use a comparação pelo mesmo valor líquido antes de comparar custos absolutos. ' : 'O líquido recebido é equivalente. '}</p>
      <div className="credit-help-line"><span>Cobertura nominal</span><CalculatorHelp title="Cobertura nominal"><p>Cobertura nominal = valor da garantia ÷ crédito contratado. Não representa avaliação, liquidez ou aceitação pelo banco e não indica condição melhor ou pior.</p></CalculatorHelp></div></section>
    {investment && <InvestmentBlock alone={investment.alone} regime={shared.regime} adicional={shared.adicional} product={investment.product} />}
    {investment && <section className="credit-analysis"><h3>Crédito ou caixa próprio?</h3>
      <div className="credit-help-line"><span>Como funciona a comparação com caixa próprio</span><CalculatorHelp title="Crédito ou caixa próprio">      <p>Conta: a empresa recebe o líquido do crédito, mantém essa quantia na aplicação e resgata para pagar cada parcela, com o imposto do regime. {shared.regime === 'real' ? `No Lucro Real, juros, IOF e tarifas do crédito reduzem o IRPJ/CSLL (${shared.adicional ? '34%' : '24%'}).` : 'Neste regime, as despesas do crédito não reduzem o imposto.'}{investment.product.startsWith('fundo') && shared.regime !== 'simples' ? ' Fora do Simples, o come-cotas é antecipação e não muda o imposto final; não é simulado.' : ''} Sobra positiva no fim: manter o caixa aplicado deixa esse valor a mais; negativa: usar o caixa próprio deixa esse valor a mais.</p><p>Projeção pela curva DI do dia, não garantia. Prejuízo fiscal, compensações e o momento exato do recolhimento não são simulados.</p></CalculatorHelp></div>
      <ul>{results.map((r, i) => { const v = investment.vsCash[i]; return <li key={i}><b>{head(i)}:</b> {!v?.ok ? v?.error : v.leftover >= 0 ? <>manter o caixa aplicado deixa <b>{brl(v.leftover)}</b> a mais no fim ({day(r.lastDate)}).</> : <>usar o caixa próprio economiza <b>{brl(-v.leftover)}</b>{v.shortfall > 0 ? ' (a aplicação não cobre todas as parcelas)' : ''}.</>}</li> })}</ul></section>}
    <details className="credit-more"><summary>Quadro completo, condição por condição</summary>
    <ResultPanel title={single ? 'Cotação da operação' : 'Comparação financeira das operações'}>
      {results.length > 2 && <div className="credit-pair-picker" role="group" aria-label="Modalidades visíveis em telas estreitas"><span>Em telas estreitas, compare duas por vez:</span>{selected.map((value, slot) => <label key={slot}>Modalidade visível {slot + 1}<select value={value} onChange={e => choose(slot, Number(e.target.value))}>{results.map((r, i) => <option key={i} value={i}>{head(i)}</option>)}</select></label>)}</div>}
      <div className={`credit-scroll credit-matrix-scroll${single ? ' credit-single-matrix' : ''}`} tabIndex="0" role="region" aria-label={single ? 'Indicadores da operação' : 'Quadro comparativo por modalidade'}><table className="credit-table credit-matrix"><caption>{single ? 'Indicadores da operação' : 'Indicadores em linhas · modalidades em colunas'}</caption><thead><tr><th scope="col">Modalidade</th>{results.map((r, i) => <th scope="col" className={columnClass(i)} key={i}>{head(i)}</th>)}{investAlone && <th scope="col" className="credit-invest-col">Aplicação financeira<br /><small>{PRODUCTS.find(x => x.id === investment.product)?.label}</small></th>}</tr></thead><tbody>{groups.map(([group, rows, groupClass]) => [
        <tr key={group} className="credit-grp"><th scope="colgroup" colSpan={results.length + 1 + (investAlone ? 1 : 0)}>{group}</th></tr>,
        ...rows.map(([label, get, rowClass, getInvest]) => <tr key={label} className={[groupClass, rowClass].filter(Boolean).join(' ') || undefined}><th scope="row">{label}</th>{results.map((r, i) => <td className={columnClass(i)} key={i}>{get(r, i)}</td>)}{investAlone && <td className="credit-invest-col">{getInvest ? getInvest(investAlone) : '—'}</td>}</tr>),
      ])}</tbody></table></div>
    </ResultPanel>
    </details>
    <details className="credit-more"><summary>Parcelas por data e gráfico dos fluxos</summary>
    <div className="credit-result-grid">
      <ResultPanel title="Parcelas · data e valor">
        <div className={`credit-scroll credit-matrix-scroll credit-payment-scroll${single ? ' credit-single-matrix' : ''}`} tabIndex="0" role="region" aria-label="Parcelas alinhadas por data e modalidade"><table className="credit-table credit-matrix credit-payment-matrix"><caption>Valor da parcela por data · — indica ausência de pagamento</caption><thead><tr><th scope="col">Data</th>{results.map((r, i) => <th scope="col" className={columnClass(i)} key={i}>{head(i)}</th>)}</tr></thead><tbody>{paymentDates.map(date => <tr key={date}><th scope="row">{day(date)}</th>{paymentsByDate.map((byDate, i) => <td className={columnClass(i)} key={i}>{byDate.has(date) ? byDate.get(date).map((payment, n) => <span className="credit-payment-value" key={n}>{brl(payment)}</span>) : <span aria-label="Sem pagamento nesta data">—</span>}</td>)}</tr>)}</tbody></table></div>
      </ResultPanel>
      <ResultPanel title="Gráficos dos fluxos"><CreditChart results={results} numeros={numeros} /></ResultPanel>
    </div>
    </details>
    {results.some(r => r.notes.length) && <details className="credit-notes"><summary>Premissas de cada linha</summary><ul>{results.map((r, i) => {
      if (r.notes.length === 0) return null
      // No BNDES, a última nota descreve o calendário. As anteriores são avisos da operação.
      const warnings = r.modality === 'bndes' ? r.notes.slice(0, -1) : []
      const premises = r.notes.slice(warnings.length)
      const exchange = r.modality === 'finimp' ? r.notes[0].split(', constante até o vencimento.')[0] : null
      return <li key={i}><b>{head(i)}</b><CalculatorHelp title={`Premissas · ${head(i)}`}><ul>{premises.map(note => <li key={note}>{note}</li>)}</ul></CalculatorHelp>
        {exchange && <p>{exchange}</p>}
        {warnings.length > 0 && <ul>{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      </li>
    })}</ul></details>}
    <details><summary>Fluxos completos e memória do cálculo</summary><div className="credit-help-line"><span>Como ler a memória do cálculo</span><CalculatorHelp title="Memória do cálculo"><p>CET estimado desconta cada pagamento em dias corridos/365 a partir da liberação. Valores exibidos arredondados; cálculo usa precisão integral.</p></CalculatorHelp></div>{results.map((r, i) => <div className="credit-scroll" key={i}><table><caption>{head(i)} · pagamentos em reais</caption><thead><tr>{['Nº', 'Data', 'Amortização', 'Juros', 'Pagamento', 'Saldo'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{r.rows.map(row => <tr key={row.number}><td>{row.number}</td><td>{day(row.date)}</td><td>{brl(row.amortization)}</td><td>{brl(row.interest)}</td><td>{brl(row.payment)}</td><td>{brl(row.balance)}</td></tr>)}</tbody></table></div>)}</details>
  </div>
}
function CreditChart({ results, numeros }) {
  const start = Math.min(...results.map(r => new Date(r.start).getTime()))
  const end = Math.max(...results.map(r => new Date(r.lastDate).getTime()))
  const max = Math.max(...results.map(r => r.paid), 1)
  const points = r => [{ date: r.start, cumulative: 0 }, ...r.rows].map(row => `${40 + (new Date(row.date).getTime() - start) / (end - start) * 620},${210 - row.cumulative / max * 180}`).join(' ')
  const names = results.map((r, i) => `${numeros[i]} ${r.label}`)
  return <figure className="credit-chart"><figcaption>Pagamentos acumulados · {names.map((n, i) => `${n} (${['azul', 'laranja', 'verde', 'roxo', 'rosa'][i]})`).join(', ')}<CalculatorHelp title="Gráfico dos fluxos"><p>Somente pagamentos futuros, sem descontos na liberação. Linhas ligam vencimentos e não representam cobranças diárias. O gráfico usa datas reais, inclusive prazos diferentes.</p></CalculatorHelp></figcaption>
    <ChartFullscreen><svg viewBox="0 0 700 250" role="img" aria-label={`Pagamentos acumulados até o fim de cada operação: ${results.map((r, i) => `${numeros[i]} ${brl(r.paid)}`).join(', ')}. Datas e valores completos na memória.`}><path d="M40 25V210H670" fill="none" stroke="currentColor" />
      {results.map((r, i) => <polyline key={i} points={points(r)} fill="none" stroke={COLUMN_COLORS[i]} strokeWidth="3" strokeDasharray={COLUMN_DASH[i] || undefined} />)}
      <text x="40" y="240">Liberação</text><text x="510" y="240">Último vencimento</text></svg></ChartFullscreen>
  </figure>
}
const pctRate = v => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const regimeLabel = id => REGIMES.find(r => r.id === id)?.label ?? ''

function InvestmentFields({ invest, set, fixar, curveBase }) {
  const update = (key, value) => set({ ...invest, [key]: value })
  const fixarCampo = (key, value) => fixar({ ...invest, [key]: value })
  const pre = invest.product === 'cdb-pre'
  return <section className="desk-panel credit-controls credit-invest" aria-labelledby="credit-invest-title">
    <h3 id="credit-invest-title"><label><input type="checkbox" checked={invest.on} onChange={e => update('on', e.target.checked)} /> Comparar com aplicação financeira</label></h3>
    {invest.on && !curveBase && <p className="credit-alert" role="status">Curva DI indisponível agora: a aplicação não pode ser calculada.</p>}
    <div className="credit-help-line"><span>Tributação e projeção</span><CalculatorHelp title="Comparar com aplicação financeira"><p>Mostra quanto a empresa ganharia deixando o dinheiro aplicado e, em cada operação, quanto sobra mantendo o caixa aplicado ou usando o caixa próprio. Tributação pelo regime informado nos detalhes do contrato (bloco 1).</p>{curveBase && <p>Nos cenários de alta ou queda, a curva sobe ou desce na mesma variação.</p>}</CalculatorHelp></div>
    {invest.on && <>
      <label className="credit-field" htmlFor="credit-invest-product"><span>Aplicação</span><select id="credit-invest-product" value={invest.product} onChange={e => update('product', e.target.value)}>{PRODUCTS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      <label className="credit-field" htmlFor="credit-invest-rate"><span>{pre ? 'Taxa (% a.a., 252 dias úteis)' : 'Remuneração (% do CDI)'}</span><input id="credit-invest-rate" inputMode="decimal" value={invest.rate} onChange={e => update('rate', e.target.value)} onBlur={formatarAoSair(parseDecimal, v => fixarCampo('rate', v))} /></label>
      {invest.product.startsWith('fundo') && <label className="credit-field" htmlFor="credit-invest-fee"><span>Taxa de administração (% a.a.)</span><input id="credit-invest-fee" inputMode="decimal" value={invest.adminFee} onChange={e => update('adminFee', e.target.value)} onBlur={formatarAoSair(parseDecimal, v => fixarCampo('adminFee', v))} /></label>}
      {curveBase && <p className="credit-hint">CDI projetado pela curva DI x pré da B3 de {day(curveBase)}.</p>}
    </>}
  </section>
}

function InvestmentBlock({ alone, regime, adicional, product }) {
  if (!alone.ok) return <p className="credit-errors" role="status">Aplicação financeira: {alone.error}</p>
  const real = regime === 'real', simples = regime === 'simples'
  const rows = [
    ['Período', `${day(alone.start)} a ${day(alone.end)} · ${alone.days} dias`],
    ['Valor aplicado', brl(alone.deposit)],
    [product.startsWith('fundo') ? 'Rendimento bruto (após taxa de administração)' : 'Rendimento bruto', brl(alone.gross)],
    ...(alone.iof > 0 ? [['IOF (resgate antes de 30 dias)', brl(-alone.iof)]] : []),
    ...(real ? [['PIS/Cofins (4,65% até 31/12/2026)', brl(-alone.pisCofins)]] : []),
    [simples ? 'IR retido na fonte (imposto final)' : `IRPJ + CSLL (${adicional ? '34%' : '24%'})`, brl(-alone.tax)],
    ...(!simples ? [['IR retido na fonte (antecipação, abatido do IRPJ)', brl(alone.withheld)]] : []),
    ['Rendimento líquido', brl(alone.net)],
    ['Taxa líquida ao ano', alone.netRate == null ? '—' : pctRate(alone.netRate)],
  ]
  return <section className="credit-invest-block"><h3>Aplicação financeira · {PRODUCTS.find(x => x.id === product)?.label} · {regimeLabel(regime)}<CalculatorHelp title="Tributação e garantia da aplicação"><p>{simples ? `No Simples, o IR retido pelo banco é o imposto final: ${product === 'fundo-cp' ? '22,5% até 180 dias e 20% acima' : '22,5% até 180 dias, 20% até 360, 17,5% até 720 e 15% acima'}${product.startsWith('fundo') ? ', com come-cotas em maio e novembro' : ''}.` : real ? 'No Lucro Real, o rendimento entra no lucro pelo regime de competência; o IR retido pelo banco só antecipa o imposto. A partir de 2027, sem PIS/Cofins sobre o rendimento (a CBS não incide).' : 'No Lucro Presumido, o rendimento entra inteiro na base do IRPJ e da CSLL no resgate; o IR retido pelo banco só antecipa o imposto. Não há PIS/Cofins sobre o rendimento.'} LCI e LCA não são isentas para empresa. CDB tem garantia do FGC até R$ 250 mil por CNPJ em cada banco.</p></CalculatorHelp></h3>
    <div className="credit-scroll"><table><tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table></div>
  </section>
}

function Presentation({ children, onClose, title }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current, trigger = document.activeElement, overflow = document.body.style.overflow
    element.showModal(); document.body.style.overflow = 'hidden'
    window.addEventListener('hashchange', onClose)
    return () => { window.removeEventListener('hashchange', onClose); element.close(); document.body.style.overflow = overflow; if (trigger?.isConnected) trigger.focus() }
  }, [onClose])
  return <dialog className="credit-presentation" ref={dialog} onCancel={onClose} aria-label={title}><header><h2>{title}</h2><button type="button" onClick={onClose}>Fechar ×</button></header>{children}</dialog>
}
// O pedido do cliente em uma linha e as premissas da folha: só repetem o que está na tela.
const pedidoDaProposta = (shared, liquido) => `${liquido ? `${brl(liquido)} líquidos` : brl(parseMoneyInput(shared.value).value)} · ${shared.term} ${shared.term === '1' ? 'mês' : 'meses'}${Number(shared.grace) > 0 && shared.system !== 'bullet' ? ` · carência de ${shared.grace} ${Number(shared.grace) === 1 ? 'mês' : 'meses'}` : ''}`
const premissasDaProposta = ({ shared, equivalent, usesCdi, cdi, scenario, source, results, columns }) => [
  equivalent ? 'Linhas comparadas pelo mesmo valor líquido; o valor contratado muda em cada uma.' : `Liberação em ${day(shared.start)}.`,
  'CET estimado do fluxo informado, não CET certificado do contrato.',
  ...(usesCdi ? [`CDI constante de ${pct(cdi)} a.a. (${source}; cenário ${scenario.toLowerCase()}). Projeção, não taxa futura garantida.`] : []),
  ...columns.filter(c => c.modality === 'bndes' && c.bLine === 'tlp').map(c => `No BNDES com TLP, IPCA projetado de ${c.bIpca}% a.a., que pode mudar.`),
  ...results.filter(r => r.fgiAviso).map(r => `${r.label}: ${r.fgiAviso}`),
  ...results.filter(r => r.x4131).slice(0, 1).map(() => 'No 4131, os pagamentos em reais são estimados pelo DI e pelo juro da moeda informados, até o NDF ser fechado.'),
]

const TAXA_EXEMPLO = '1,50'

export default function CreditComparison({ onBack, apresentacao, quotes }) {
  const hoje = cgToday()
  // Começa com três linhas: Capital de Giro, BNDES e o 4131 (pedido de Fernando, 01/12/2026), com as taxas em branco. O que foi
  // digitado volta na próxima visita; na mesma aba, a demanda digitada em outra calculadora de empréstimo vale mais.
  const [salvo] = useState(() => lerNecessidade(hoje))
  const [columns, setColumns] = useState(salvo.columns), [count, setCount] = useState(salvo.count)
  const [shared, setSharedState] = useState(() => ({ ...initialShared(hoje), ...salvo.shared, ...lmLoad(hoje, salvo.shared) }))
  const setShared = next => { setSharedState(next); lmSave(Object.fromEntries(Object.keys(lmDefaults('')).map(k => [k, next[k]]))) }
  const [scenario, setScenario] = useState(salvo.scenario), [manual, setManual] = useState(salvo.manual), [cdiText, setCdi] = useState(salvo.cdiText)
  const [cdiFromCurve, setCdiFromCurve] = useState(salvo.cdiFromCurve)
  const [shock, setShock] = useState(salvo.shock), [equivalent, setEquivalent] = useState(salvo.equivalent), [target, setTarget] = useState(salvo.target)
  const [present, setPresent] = useState(null), [confirmed, setConfirmed] = useState(null)
  const close = useCallback(() => setPresent(null), [])
  const [dados, mudarDados, limparDados] = useDadosDaProposta()
  const [invest, setInvest] = useState(salvo.invest), [area, setArea] = useState('compare')
  const estado = { columns, count, scenario, manual, cdiText, cdiFromCurve, shock, equivalent, target, invest, shared }
  const chave = JSON.stringify(estado)
  // Só estima a parcela do ciclo; como os outros exemplos daquele quadro, não é gravada.
  const [taxaEstimada, setTaxaEstimada] = useState(TAXA_EXEMPLO)
  const [gravou, setGravou] = useState(true), [desfazer, setDesfazer] = useState(null)
  useEffect(() => { if (!apresentacao) setGravou(gravarNecessidade(JSON.parse(chave))) }, [chave, apresentacao])
  const aplicar = e => {
    setConfirmed(null); setColumns(e.columns); setCount(e.count); setScenario(e.scenario); setManual(e.manual); setCdi(e.cdiText); setCdiFromCurve(e.cdiFromCurve)
    setShock(e.shock); setEquivalent(e.equivalent); setTarget(e.target); setInvest(e.invest); setShared(e.shared)
  }
  // Limpar zera a tela inteira, com volta: o que havia fica em memória até Desfazer ou até sair da página.
  const limpar = () => { setDesfazer({ estado, dados, taxaEstimada }); aplicar({ ...estadoInicial(), shared: { ...initialShared(hoje), ...lmDefaults(hoje) } }); lmClear(); limparDados(); setTaxaEstimada(TAXA_EXEMPLO) }
  const voltar = () => { aplicar(desfazer.estado); for (const [campo, valor] of Object.entries(desfazer.dados)) mudarDados(campo, valor); setTaxaEstimada(desfazer.taxaEstimada); setDesfazer(null) }
  const curves = useCurves(), bndes = useDataFile('bndes.json'), hol = useHolidays()
  const curveToday = curves.data?.br?.compare?.find(c => c.id === 'hoje')
  const curvePts = curveToday ? curves.data.br.curves?.[curveToday.date] : null
  const macro = useDataFile('macro.json'), reference = creditMarketReference(macro.data)
  // CDI médio da curva DI da B3 no prazo informado na linha mestra (meses × 21 dias úteis), a partir da liberação.
  const termMonths = Number.parseInt(shared.term, 10)
  const curveAvg = (() => {
    if (!curveToday || !curvePts || !(termMonths > 0)) return null
    const startDu = busDaysIn(curveToday.date, shared.start, ['BR'], hol.ctx)
    const maxDu = Math.max(...curvePts.map(x => x[0]))
    const endDu = Math.min(startDu + termMonths * 21, maxDu)
    const value = forwardBetween(curvePts, startDu, endDu)
    return value == null ? null : { value, months: Math.round((endDu - startDu) / 21), limited: startDu + termMonths * 21 > maxDu, date: curveToday.date }
  })()
  const curveAvgText = curveAvg ? curveAvg.value.toFixed(2).replace('.', ',') : ''
  // A referência do sistema acompanha o prazo; edição explícita pertence ao usuário.
  const cdiInputText = cdiFromCurve ? curveAvgText : cdiText
  const toggleManual = on => invalidate(setManual)(on)
  const editCdi = value => { invalidate(setCdi)(value); setCdiFromCurve(false) }
  const useCurveAverage = () => invalidate(setCdiFromCurve)(true)
  const baseCdi = manual ? parseDecimal(cdiInputText) : reference?.value
  const delta = parseDecimal(shock), cdi = scenario === 'Base' ? baseCdi : Number.isFinite(baseCdi) && delta !== null ? Math.max(0, baseCdi + (scenario === 'Alta' ? delta : -delta)) : NaN
  const visible = columns.slice(0, count)
  const usesCdi = usesCdiIn(visible)
  // "Cenários e comparações" abre sozinho quando há operação pós-CDI (a referência do CDI é necessária) ou opção marcada,
  // e fecha quando a última operação pós-CDI sai sem nada marcado. Fora isso, quem abre e fecha é a pessoa.
  const needsScenarios = usesCdi || invest.on || equivalent
  const scenariosDrawer = useRef(null), hadCdi = useRef(usesCdi), [scenariosStartOpen] = useState(needsScenarios || !!apresentacao)
  useEffect(() => {
    const drawer = scenariosDrawer.current
    if (drawer && !apresentacao && (needsScenarios || hadCdi.current)) drawer.open = needsScenarios
    hadCdi.current = usesCdi
  }, [needsScenarios, usesCdi, apresentacao])
  const scenariosSummary = [usesCdi && `cenário do CDI: ${scenario}`, invest.on && 'com aplicação financeira', equivalent && 'mesmo valor líquido'].filter(Boolean).join(' · ') || 'nenhuma opção marcada'
  const source = manual ? 'Premissa manual' : reference ? `${reference.source} · observação ${day(reference.date)}${reference.stale || macro.stale ? ' · referência atrasada/atualização pendente' : ''}` : 'Referência indisponível'
  const targetValue = equivalent ? parseMoneyInput(target).value ?? NaN : null
  // Linha com taxa por digitar não entra na conta nem no resultado.
  const results = evaluateAll(visible, shared, { cdi, targetNet: equivalent ? targetValue : null }).map((r, i) => faltaNaColuna(visible[i]).length ? { ok: false, error: 'Falta preencher a cotação.' } : r)
  const numeros = results.flatMap((r, i) => r.ok ? [i + 1] : []), validas = results.filter(r => r.ok)
  const shift = !usesCdiIn(visible) || scenario === 'Base' || !Number.isFinite(cdi) || !Number.isFinite(baseCdi) ? 0 : cdi - baseCdi
  const investParams = { regime: shared.regime, adicional: shared.adicional, product: invest.product, rate: parseDecimal(invest.rate), adminFee: parseDecimal(invest.adminFee), pts: curvePts, curveBase: curveToday?.date, ctx: hol.ctx, shift }
  const horizon = validas.map(r => r.lastDate).sort().at(-1)
  const sharedValue = parseMoneyInput(shared.value).value
  const investment = invest.on ? {
    product: invest.product, rate: investParams.rate,
    alone: horizon && sharedValue > 0 ? investmentAlone({ ...investParams, start: shared.start, end: horizon, deposit: sharedValue }) : { ok: false, error: 'Preencha as operações para definir o período.' },
    vsCash: validas.map(r => creditVsCash(r, investParams)),
  } : null
  const signature = JSON.stringify([count, visible, shared, scenario, cdi, source, equivalent, target, invest, curveToday?.date ?? null])
  const complete = confirmed === signature
  // Mexeu depois de limpar: o Desfazer sai, para não apagar o que acabou de ser digitado.
  const invalidate = fn => value => { setConfirmed(null); setDesfazer(null); fn(value) }
  const fixarColuna = i => col => setColumns(list => list.map((c, k) => k === i ? col : c))
  // Mexeu numa taxa da cotação: guarda o dia, para avisar quando ela ficar velha.
  const setColumn = i => invalidate(col => {
    const em = { ...col.em }
    for (const key of CAMPOS_DA_COTACAO) if (col[key] !== columns[i][key]) { if (col[key].trim()) em[key] = hoje; else delete em[key] }
    fixarColuna(i)({ ...col, em })
  })
  // Tirar uma coluna a esconde logo depois das visíveis: o que foi digitado nela fica guardado e volta com + Modalidade.
  const addColumn = () => invalidate(setCount)(Math.min(MAX_COLUMNS, count + 1))
  const removeColumn = i => {
    setConfirmed(null); setDesfazer(null)
    setColumns(list => { const rest = list.filter((_, k) => k !== i); rest.splice(count - 1, 0, list[i]); return rest })
    setCount(Math.max(1, count - 1))
  }
  const content = validas.length > 0 && <Results results={validas} numeros={numeros} slide={apresentacao} columns={visible.filter((_, i) => results[i].ok)} scenario={scenario} cdi={cdi} source={source} equivalent={equivalent} investment={investment} shared={shared} />
  // E-mail e proposta saem para o cliente: só com todas as linhas completas e a conferência marcada.
  const allOk = validas.length === results.length, liberado = allOk && complete
  const emailDados = liberado ? { results, contexto: { equivalent, scenario, cdi, complete, objetivo: dados.objetivo.trim(), passos: passosPreenchidos(dados), contato: dados.contato.trim() } } : null
  const apresentar = () => setPresent(<Folha titulo={count === 1 ? 'Proposta de crédito' : 'Possibilidades de crédito'} pedido={pedidoDaProposta(shared, targetValue)} dados={dados} inicio={shared.start} hoje={hoje} conferi cdi={cdi}
    resultados={results.map((r, i) => itemDaOperacao(r, i, count > 1, shared.regime))}
    premissas={premissasDaProposta({ shared, equivalent, usesCdi, cdi, scenario, source, results, columns: visible })} />)
  return <div className="credit-workspace"><section className="cx bw credit-comparison credit-bw" aria-labelledby="credit-title">
    <div className="bw-heading"><div className="calc-title-row"><CalcBack onBack={onBack} /><h2 id="credit-title"><span>Necessidade do Cliente</span></h2><CalculatorHelp title={count === 1 ? 'Como gerar a cotação' : 'Como usar o comparador'}><p>{count === 1 ? 'Preencha a operação e veja a cotação na hora.' : 'Preencha a operação e compare as modalidades.'}</p><p>{count === 1 ? 'Preencha a demanda do cliente, informe a modalidade e os encargos e confira custo, CET e fluxo.' : 'Preencha a demanda do cliente uma vez, informe as modalidades e os encargos de cada uma e compare custo, CET e fluxo.'} Opcional: contra deixar o dinheiro aplicado, com a tributação da empresa.</p></CalculatorHelp></div>
    <nav className="bw-nav" aria-label="Área da necessidade do cliente">
      <button type="button" aria-pressed={area === 'compare'} onClick={() => setArea('compare')}>{count === 1 ? 'Cotar operação' : 'Comparar operações'}</button>
      <button type="button" aria-pressed={area === 'rules'} onClick={() => setArea('rules')}>Premissas e fontes</button>
    </nav></div>
    <div className="credit-bw-body" hidden={area !== 'compare'}>
    <NecessidadeCiclo taxa={taxaEstimada} carencia={shared.system === 'bullet' ? '0' : shared.grace.trim() || '0'} onUsarNaDemanda={({ valor, prazoMeses }) => { invalidate(setShared)({ ...shared, value: valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), term: String(prazoMeses) }) }} />
    <SharedFields shared={shared} set={invalidate(setShared)} onClear={limpar} apresentacao={apresentacao} taxa={taxaEstimada} setTaxa={setTaxaEstimada} />
    {desfazer && <p className="credit-notice credit-desfazer" role="status">Tudo limpo. <button type="button" className="credit-link" onClick={voltar}>Desfazer</button></p>}
    {!gravou && <p className="credit-notice credit-alert" role="status">Este navegador não está guardando o que você digita. Ao recarregar, a simulação se perde.</p>}
    <section className="credit-charges" aria-labelledby="credit-charges-title">
    <h3 id="credit-charges-title">{step(2, 'Encargos')}</h3>
    <div className="credit-help-line"><span>Digite as taxas da proposta do banco. O resultado aparece na hora, em cada linha.</span>
      <CalculatorHelp title="Encargos"><p>Encargos: o que o banco cobra em cada operação.</p><p>Cada linha usa a conta da calculadora da sua modalidade. Tarifas, garantia, amortização e as demais condições ficam em Ajustes finos.</p><p>Use + Modalidade para comparar até {MAX_COLUMNS}. Ao tirar uma linha, o que foi digitado nela fica guardado e volta quando você acrescenta outra.</p></CalculatorHelp></div>
    <ModalityCards bndes={bndes.data} quotes={quotes} hoje={hoje} columns={visible} results={results} shared={shared} setColumn={setColumn} fixarColuna={fixarColuna} onAdd={addColumn} canAdd={count < MAX_COLUMNS} cdi={cdi} scenario={scenario}>
      {visible.map((col, i) => <ColumnHead individual={count === 1} key={i} index={i} col={col} set={setColumn(i)} onRemove={() => removeColumn(i)} canRemove={count > 1} />)}
    </ModalityCards>
    </section>
    {/* Opções que mudam o resultado, num bloco só, antes do resultado. */}
    <details className="credit-scenarios" ref={scenariosDrawer} open={scenariosStartOpen}>
    <summary>Cenários e comparações<small> · {scenariosSummary}</small></summary>
    {usesCdi && <section className="desk-panel credit-controls credit-cdi"><h3>Cenários do CDI<CalculatorHelp title="Cenários do CDI"><p>CDI constante em cada cenário; queda limitada a zero. Variação ilustrativa ajustável, não previsão de mercado. Referência de mercado não define o CDI futuro do contrato.</p></CalculatorHelp></h3><p className={!manual && !reference ? 'credit-alert' : undefined} role={!manual && !reference ? 'status' : undefined}>{source}</p><label><input type="checkbox" checked={manual} onChange={e => toggleManual(e.target.checked)} /> Informar referência manual</label>{manual && <label className="credit-field">CDI base (% a.a.)<input inputMode="decimal" value={cdiInputText} onChange={e => editCdi(e.target.value)} onBlur={cdiFromCurve ? undefined : formatarAoSair(parseDecimal, setCdi)} /></label>}{manual && curveAvg && <p className="credit-hint">Média da curva DI da B3 de {day(curveAvg.date)} em {curveAvg.months} meses{curveAvg.limited ? ' (prazo limitado ao último vértice da curva)' : ''}: <strong>{pct(curveAvg.value)} a.a.</strong> <button type="button" className="credit-link" onClick={useCurveAverage}>Usar a média</button></p>}<label className="credit-field">Variação dos cenários (pontos percentuais a.a.)<input inputMode="decimal" value={shock} onChange={e => invalidate(setShock)(e.target.value)} onBlur={formatarAoSair(parseDecimal, setShock)} /></label><div className="seg" aria-label="Cenário">{['Queda', 'Base', 'Alta'].map(s => <button type="button" key={s} aria-pressed={s === scenario} onClick={() => invalidate(setScenario)(s)}>{s}</button>)}</div></section>}
    <InvestmentFields invest={invest} set={invalidate(setInvest)} fixar={setInvest} curveBase={curveToday?.date} />
    <section className="desk-panel credit-controls"><label><input type="checkbox" checked={equivalent} onChange={e => invalidate(setEquivalent)(e.target.checked)} /> {count === 1 ? 'Definir o valor líquido desejado' : 'Comparar pelo mesmo valor líquido'}</label>{equivalent && <label className="credit-field" htmlFor="credit-target">{count === 1 ? 'Líquido desejado' : 'Líquido comum'}<MoneyInput id="credit-target" value={target} onChange={invalidate(setTarget)} /></label>}<CalculatorHelp title={count === 1 ? 'Definir o valor líquido desejado' : 'Comparar pelo mesmo valor líquido'}><p>{count === 1 ? 'Ajusta o valor contratado para o líquido desejado, mantendo taxas, encargos fixos, prazo e garantias.' : 'Recalcula o valor contratado de cada coluna para o líquido comum, mantendo taxas, encargos fixos, prazos e garantias.'} Os valores originais permanecem nos formulários.</p></CalculatorHelp></section>
    </details>
    {/* Único quadro com borda laranja; abaixo dos dados em largura total. Vale o que já está completo; o que falta é dito. */}
    <div className="rt-outcome calc-result-shell credit-outcome">
    <section className="credit-result-box" aria-labelledby="credit-result-title">
      <header className="credit-result-head">
        <h3 id="credit-result-title">{step(3, 'Resultado e proposta ao cliente')}</h3>
        <EmailEnvelope label={count > 1 ? `Baixar e-mail do Outlook com as ${count} operações da comparação` : 'Baixar e-mail do Outlook com a cotação'} dados={emailDados} />
      </header>
      <div className="credit-result-body">
        {!allOk && <p className="credit-falta">{validas.length ? 'Ainda sem resultado' : 'O resultado aparece quando as taxas estiverem preenchidas'}: {results.flatMap((r, i) => r.ok ? [] : [`${i + 1}. ${MODALITIES.find(m => m.id === visible[i].modality)?.label}`]).join(', ')}.</p>}
        {content && <>
        <p className="credit-result-status">CET estimado do fluxo informado, não CET certificado do contrato. {complete ? 'Conferência declarada pelo usuário; não é auditoria contratual.' : 'Encargos ainda não conferidos: resultados são preliminares.'}</p>
        {content}
        <section className="credit-proposta" aria-labelledby="credit-proposta-title"><h3 id="credit-proposta-title">Proposta ao cliente</h3>
          <CamposDaProposta prefixo="credit-proposta" dados={dados} onChange={mudarDados} />
        </section>
        <div className="credit-result-actions">
          <label className="credit-confirm"><input type="checkbox" checked={complete} onChange={e => setConfirmed(e.target.checked ? signature : null)} /> Conferi todos os encargos e as convenções para esta simulação.</label>
          <button type="button" className="cx-action" disabled={!liberado} onClick={apresentar}>Apresentar proposta</button>
          {!liberado && <small className="credit-hint">{allOk ? 'Marque a conferência para liberar a proposta e o e-mail.' : 'Complete ou tire as linhas sem resultado para liberar a proposta e o e-mail.'}</small>}
        </div></>}
      </div>
    </section>
    </div>
    {/* Fluxo de pagamentos depois do resultado (pedido do Fernando, 23/11/2026), como no Capital de Giro e no BNDES. */}
    {content && <FluxoDaComparacao results={results} inicio={shared.start} />}
    </div>
    <div className="credit-bw-body" hidden={area !== 'rules'}>
    <section className="credit-method">
      <header>
        <h3>Premissas, limites e fonte do IOF</h3>
        <CalculatorHelp title="Premissas, limites e fonte do IOF">
          <p>Giro e Outra modalidade: prefixado em juros compostos dias corridos/30; CDI em dias úteis/252 com os feriados nacionais e os informados (o feriado da praça adia a parcela para o próximo dia útil, sem sair da contagem), taxa diária do CDI multiplicada pelo percentual e spread composto à parte. Price tem pagamento constante, SAC amortiza o mesmo valor; dias até o primeiro vencimento além de 30 são carência capitalizada. Bullet tem vencimento único. IOF incide sobre o principal original, com teto de 365 dias.</p>
          <p>BNDES: custo financeiro, taxa do BNDES e spread do agente compostos ou somados; carência com juros pagos; vencimentos no dia 15 ou próximo dia útil e juros por dias corridos; na TLP capitalizada, CET sem o IPCA (art. 5º) e custo com IPCA à parte; regras e limites de prazo e carência da calculadora BNDES; na coluna BNDES, escolha a linha. Finame Materiais tem IOF zero (recursos da FINAME); BNDES Giro cobra o IOF de empresa e usa a taxa do BNDES dessa linha. FINIMP: juros simples ano de 360 dias, flat e TAC, em reais pelo câmbio informado, sem variação cambial e sem IOF de câmbio. Conta Garantida: saldo utilizado integralmente por todo o período, juros e IOF pagos no fim. Desconto de duplicata: juros descontados na liberação, nominal pago no vencimento. 4131 com NDF: a conta da calculadora 4131, com o valor do topo convertido pelo câmbio de entrada, pagamentos a cada 30 dias corridos (ou no próximo dia útil), IOF-câmbio automático pelo prazo médio e cada pagamento travado em reais pelo NDF estimado pelo DI e pelo cupom informados; o custo efetivo usa a mesma base de 365 dias das outras colunas (na tela do 4131 ele aparece em base 360).</p>
          <p>{PRACA_AJUDA} Vale para Giro, Outra modalidade, BNDES e Desconto de duplicata; FINIMP e Conta Garantida seguem as próprias convenções (na Conta Garantida, só os feriados informados). {PRACA_RESSALVA}</p>
          <p>O CET de todas as modalidades é estimado pelo mesmo fluxo de caixa: líquido recebido na liberação e pagamentos datados, desconto ACT/365. Carência com juros pagos em giro, múltiplas liberações, amortizações extraordinárias, renegociação e garantias compartilhadas não são simuladas. Confira os cronogramas contra o contrato. <a href={IOF_SOURCE} target="_blank" rel="noreferrer">Fonte legal do IOF</a>. Regras compartilhadas com as demais calculadoras, para PJ e Simples/MEI a partir de 17/07/2025. {IOF_REGRA_GERAL_TEXTO}. {IOF_SIMPLES_TEXTO}. {IOF_STF_TEXTO}</p>
        </CalculatorHelp>
      </header>
    </section>
    <section className="credit-method">
      <header>
        <h3>Aplicação financeira e tributação da empresa</h3>
        <CalculatorHelp title="Aplicação financeira e tributação da empresa">
          <p>Simples Nacional: o IR retido pelo banco é o imposto final (LC 123/2006, art. 13, § 1º, V). Lucro Presumido: o rendimento entra inteiro na base do IRPJ e da CSLL no resgate (Lei 9.430/1996, art. 25, II); o IR retido é antecipação; não há PIS/Cofins sobre o rendimento. Lucro Real: IRPJ e CSLL por competência; PIS/Cofins de 4,65% sobre o rendimento até 31/12/2026 (Decreto 8.426/2015), dedutível; a partir de 2027 a CBS não incide sobre rendimento financeiro (LC 214/2025, art. 6º, V); juros, IOF e tarifas do crédito reduzem o IRPJ/CSLL.</p>
          <p>IOF regressivo sobre o rendimento no resgate com menos de 30 dias (Decreto 6.306/2007). Fundos: come-cotas em maio e novembro (15% longo prazo, 20% curto prazo), definitivo só no Simples. LCI e LCA não são isentas para empresa. Prejuízo fiscal e o momento exato do recolhimento não são simulados. Confira com um tributarista antes do uso com cliente.</p>
        </CalculatorHelp>
      </header>
    </section>
    </div>
    {present && <Previa onClose={close}>{present}</Previa>}
    {/* Referência de mercado: curva prefixada para operação de taxa fixa, CDI futuro para pós-CDI. Sempre o último bloco da tela. */}
    {/* O gráfico termina no prazo da operação mais longa da comparação (regra de 23/11/2026). */}
    <ReferenciaMercado tipos={[!visible.every(isCdi) && 'pre', usesCdi && 'pos'].filter(Boolean)}
      prazoMeses={Math.max(0, ...visible.map(col => Number.parseInt(col.term || shared.term, 10)).filter(Number.isFinite)) || undefined} />
  </section></div>
}
