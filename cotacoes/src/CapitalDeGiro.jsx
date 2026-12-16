import { useEffect, useRef, useState } from 'react'
import Help from './CalculatorHelp.jsx'
import PracaContratoBusca from './PracaContratoBusca.jsx'
import MoneyInput from './MoneyInput.jsx'
import { formatMoneyText, parseMoneyInput } from './moneyInput.js'
import { SYSTEMS, parseDecimal } from './emprestimo.js'
import { formatarAoSair } from './numeroBr.js'
import { cetPct, dmy } from './format.js'
import { PERIODICIDADES, giroConta } from './giroConta.js'
import { GIRO_ENCARGOS, giroEncargos, giroEncargosTotais } from './giroEncargos.js'
import { giroEmailLink, giroEml } from './giroEmail.js'
import { baixarEml } from './emlOutlook.js'
import { cgToday } from './contaGarantida.js'
import LinhaMestra, { useLinhaMestra } from './LinhaMestra.jsx'
import { ComposicaoDoCusto, Respostas, Resultado, step } from './Roteiro.jsx'
import ReferenciaMercado from './ReferenciaMercado.jsx'
import FluxoPagamentos from './FluxoPagamentos.jsx'
import { lmDefaults } from './linhaMestra.js'
import { resolveCreditIof } from './iofRules.js'
import { PRACA_AJUDA, PRACAS_CONTRATO, pracaCalendars } from './pracaContrato.js'
import { adicionarCenario, ajustarTaxaCenarios, atualizarCenario, atualizarCliente, calcularCenarios, carregarCenarios, cenarioParaDemanda,
  escolherCenario, estadoInicialCenarios, ordenarPorCusto, primeiraParcela, removerCenario, salvarCenarios } from './giroCenarios.js'
import './CalculatorStandard.css'
import './CapitalDeGiro.css'
import CalcBack from './CalcBack.jsx'

// Nomes padrão dos encargos nas calculadoras (escolha do Fernando, 21/11/2026): Taxa, IOF, Fee, TAC, Outros.
// Registro / Avaliação e Seguro prestamista ganharam campo próprio em 13/12/2026 (antes moravam em Outros).
const EXPENSES = [{ id: 'iof', label: 'IOF' }, ...GIRO_ENCARGOS]
// Nota curta de cada encargo no cartão Encargos e custos (imagem de 15/12/2026).
const EXPENSE_NOTES = { iof: 'Imposto sobre operações financeiras', fee: 'Taxa de originação',
  tac: 'Taxa administrativa de contrato', registro: 'Registro e avaliação', seguro: 'Opcional', other: 'Outros custos da operação' }
const GUARANTEES = ['A definir', 'Sem garantia', 'Aval', 'Recebíveis', 'Aplicação financeira', 'Imóvel', 'Outras']
// Por período, no plural e no "quanto paga por ..." da resposta.
const PERIOD_WORDS = { 1: ['mensais', 'mês'], 2: ['bimestrais', 'bimestre'], 3: ['trimestrais', 'trimestre'], 4: ['quadrimestrais', 'quadrimestre'], 6: ['semestrais', 'semestre'] }
const formatMoney = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brl = value => formatMoney.format(value)
const percent = rate => `${cetPct(rate * 100)}% a.a.`
// Duas casas decimais em todas as calculadoras (decisão de Fernando, 23/11/2026).
const share = (part, whole) => `${(part / whole * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const FOOT = 'Valor, liberação e praça valem também nas outras calculadoras de empréstimo, até você fechar esta aba. Ficam só neste navegador.'

// Padrão próprio do Capital de Giro na linha mestra: 36 meses (pedido do Fernando em 22/11/2026; as outras seguem em 24).
const GIRO_PADRAO = Object.freeze({ term: '36' })

// Ajuste de uma parcela (flex): data e/ou valor do pagamento. Só vale se a conta aceitar; senão, o erro aparece aqui.
function FlexEditor({ row, onApply, onCancel, error }) {
  const [date, setDate] = useState(row.date)
  const [payment, setPayment] = useState(formatMoneyText(String(row.payment.toFixed(2)).replace('.', ',')))
  const [carregarJuros, setCarregarJuros] = useState(row.carregarJuros === true)
  const parsed = parseMoneyInput(payment)
  const apply = () => {
    const change = {}
    if (date && date !== row.date) change.date = date
    if (parsed.ok && Math.round(parsed.value * 100) !== Math.round(row.payment * 100)) change.payment = parsed.value
    if (carregarJuros !== (row.carregarJuros === true)) {
      change.carregarJuros = carregarJuros
      if (carregarJuros && parsed.ok) change.payment = parsed.value
    }
    onApply(change)
  }
  return <tr className="giro-flex-edit"><td colSpan={7}>
    <div className="giro-flex-form">
      <label>Vencimento da parcela {row.number}<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
      <label>Pagamento da parcela {row.number}<MoneyInput aria-invalid={!parsed.ok} value={payment} onChange={setPayment} /></label>
      <button type="button" disabled={!parsed.ok || !date} onClick={apply}>Aplicar</button>
      <button type="button" className="giro-link" onClick={onCancel}>Cancelar</button>
    </div>
    <label className="giro-flex-carrego"><input type="checkbox" checked={carregarJuros} onChange={event => setCarregarJuros(event.target.checked)} /> Levar juros não pagos para a próxima parcela</label>
    {(error || !parsed.ok) && <small className="giro-error" role="alert">{error || parsed.error}</small>}
  </td></tr>
}

// Roteiro da tela (15/12/2026, imagem preto e âmbar do Fernando): três cartões lado a lado no
// notebook — 1 Dados da operação, 2 Encargos e custos, 3 Resultado da simulação — e a grade
// Cenários por prazo abaixo. Sem sliders e sem valores rápidos clicáveis. Prazo, carência, taxa e
// amortização do cartão Dados são os da coluna em Detalhes da grade (mesmo estado, dois lugares).
// A grade compara vários prazos, taxas e carências ao vivo, sem botão Simular, como o "Comparar amortizações" já faz:
// cada cenário é uma chamada de giroConta com a mesma base. A conta é a giroConta: nas opções de hoje, idêntica ao
// giroOperation; com periodicidade, juros na carência e flex, as regras estão em docs/giro-conta-ajustes-2026-11-21.md.
export default function CapitalDeGiro({ onBack }) {
  // Valor, liberação e praça vêm da linha mestra comum (19/11/2026); prazo, carência e amortização vivem na grade,
  // um por cenário, e o cenário escolhido vai para a linha mestra (a primeira coluna é o comportamento atual).
  const [lm, setLm, clearLm] = useLinhaMestra(cgToday(), GIRO_PADRAO)
  // Persistência (15/12/2026, decisão de Fernando: lembrar tudo entre visitas):
  // definição, encargos e ajustes de parcela ficam neste navegador; Limpar apaga.
  const FORM_PADRAO = { firstDue: '', profile: 'pj', eligible: false, period: 1, bulletPeriod: 0, graceInterest: false,
    feeUnit: 'brl', guarantee: GUARANTEES[0], costs: { fee: '0,00', tac: '0,00', registro: '0,00', seguro: '0,00', other: '0,00' }, timings: {}, iofOn: true }
  const lerSalvo = chave => { try { return JSON.parse(localStorage.getItem(chave)) } catch { return null } }
  const [form, setForm] = useState(() => ({ ...FORM_PADRAO, ...(lerSalvo('painel-giro-form') ?? {}),
    costs: { ...FORM_PADRAO.costs, ...(lerSalvo('painel-giro-form')?.costs ?? {}) } }))
  useEffect(() => { try { localStorage.setItem('painel-giro-form', JSON.stringify(form)) } catch { /* sem espaço: segue sem salvar */ } }, [form])
  // Grade de cenários: começa com 1 cenário, o comportamento atual; fica na sessão, como a linha mestra.
  const [grade, setGrade] = useState(() => carregarCenarios() ?? estadoInicialCenarios(lm, '2,00', 'am'))
  // Campos diretos na grade (design do Stitch, 13/12/2026): prazo, carência, taxa e amortização são
  // campos sempre visíveis, sem duplo clique. Enquanto um campo da grade tem o foco, a ordem das
  // colunas fica congelada: a edição muda o custo ao vivo e a grade reordenaria a cada tecla,
  // fazendo a coluna andar debaixo dos dedos de quem digita. Ao sair da grade, a ordem volta.
  const [focoGrade, setFocoGrade] = useState(false)
  const [ordenacao, setOrdenacao] = useState('prazo')
  const ordemRef = useRef(null)
  // Prazo anterior, para voltar atrás quando o prazo digitado é inválido ao fechar (vazio, 0 ou acima de 600):
  // um cenário sem prazo válido some na próxima visita (sanitizarCenario o descarta).
  const termoAnteriorRef = useRef(null)
  // Parcelas ajustadas (flex): { [nº]: { date?, payment? } }. Qualquer mudança na base ou no cenário escolhido desfaz os ajustes.
  const [flex, setFlex] = useState(() => lerSalvo('painel-giro-flex') ?? {})
  useEffect(() => { try { localStorage.setItem('painel-giro-flex', JSON.stringify(flex)) } catch { /* idem */ } }, [flex])
  const [flexDesfeito, setFlexDesfeito] = useState(null)
  const [cenarioRemovido, setCenarioRemovido] = useState(null) // grade anterior, para Desfazer ao tirar cenário (Impeccable 15/12)
  const [editing, setEditing] = useState(null)
  const [flexError, setFlexError] = useState(null)
  // Painel "Ajustar" (13/12/2026, protótipo do Stitch): ajuste rápido de negociação na seção 1 —
  // taxa de todos os cenários ±0,10% a.m. e arredondar o valor para a dezena de milhar.
  const [painelAjustar, setPainelAjustar] = useState(false)
  // Parcelas: as 12 primeiras, com "Ver todas" para expandir (13/12/2026, protótipo do Stitch).
  const [todasParcelas, setTodasParcelas] = useState(false)
  // Trabalho não some em silêncio (P1 Impeccable, 15/12/2026): mudar a base com
  // ajustes de parcela guarda os ajustes e oferece Desfazer na tela.
  const resetFlex = () => {
    setFlex(atual => { if (Object.keys(atual).length) setFlexDesfeito(atual); return {} })
    setEditing(null); setFlexError(null)
  }
  const change = patch => {
    setForm(previous => ({ ...previous, ...patch }))
    resetFlex()
  }
  const changeLm = (key, value) => { setLm(key, value); resetFlex() }
  const bind = key => ({ value: form[key], onChange: event => change({ [key]: event.target.value }) })
  const guardaGrade = next => { setGrade(next); salvarCenarios(next) }
  const mudaCenario = (indice, patch) => {
    guardaGrade(atualizarCenario(grade, indice, patch))
    if (indice === escolhidoIndice) {
      const demanda = cenarioParaDemanda({ ...grade.cenarios[indice], ...patch })
      setLm('term', demanda.term); setLm('grace', demanda.grace); setLm('system', demanda.system)
      resetFlex()
    }
  }
  const escolher = indice => {
    guardaGrade(escolherCenario(grade, indice))
    const demanda = cenarioParaDemanda(grade.cenarios[indice])
    setLm('term', demanda.term); setLm('grace', demanda.grace); setLm('system', demanda.system)
    resetFlex()
  }
  const limparTudo = () => {
    // Confirmação antes de resetar (13/12/2026, Diretor 1.8.1 — Nielsen 5): "Limpar" voltava ao padrão sem avisar e sem Desfazer.
    if (!window.confirm('Limpar a simulação? Os valores preenchidos voltam ao padrão.')) return
    clearLm()
    const fresco = estadoInicialCenarios(lmDefaults(cgToday(), GIRO_PADRAO), '2,00', 'am')
    guardaGrade(fresco)
    setForm(FORM_PADRAO); setFlex({}); setFlexDesfeito(null); setEditing(null); setFlexError(null)
    try { localStorage.removeItem('painel-giro-form'); localStorage.removeItem('painel-giro-flex') } catch { /* idem */ }
  }
  const mudaCliente = patch => guardaGrade(atualizarCliente(grade, patch))
  // Ações do painel Ajustar: só entrada de dados. Mexer na taxa ou no valor desfaz os ajustes de
  // parcela, como qualquer mudança na base (resetFlex).
  const ajustarTaxas = delta => { guardaGrade(ajustarTaxaCenarios(grade, delta)); resetFlex() }

  const escolhidoIndice = grade.escolhido < grade.cenarios.length ? grade.escolhido : 0
  const escolhido = grade.cenarios[escolhidoIndice]
  const principal = parseMoneyInput(lm.value)
  const arredondarValor = () => {
    if (!principal.ok || principal.value <= 0) return
    const arredondado = Math.max(10000, Math.round(principal.value / 10000) * 10000)
    changeLm('value', formatMoneyText(String(arredondado.toFixed(2)).replace('.', ',')))
  }
  const isBullet = escolhido.system === 'bullet'
  // No Bullet a periodicidade é dos juros: 0 = pagamento único (padrão, como hoje); 1 a 6 = juros a cada p meses, principal no fim.
  const period = isBullet ? form.bulletPeriod : form.period
  const periodOptions = isBullet ? [{ id: 0, label: 'Pagamento único' }, ...PERIODICIDADES] : PERIODICIDADES
  // Encargos separados por rubrica (13/12/2026): Fee, TAC, Registro / Avaliação, Seguro prestamista
  // (% da operação) e Outros. A composição mora em giroEncargos.js; o motor recebe só os totais
  // à vista e financiados, como antes.
  const expenses = giroEncargos({ costs: form.costs, feeUnit: form.feeUnit, principal: principal.ok ? principal.value : NaN })
  const { fees: feesAvista, financedFees } = giroEncargosTotais(expenses, form.timings)
  // Sem campo de perfil (14/12/2026, ordem de Fernando): clientes acima de R$ 30 MM/ano,
  // IOF sempre pela regra geral PJ (0,38% + 0,0082% ao dia). Sem alíquota reduzida de Simples/MEI.
  const profile = 'pj'
  const eligible = false
  const tax = resolveCreditIof({ date: lm.start, profile, operationValue: principal.value + financedFees, eligible })

  // A grade calcula ao vivo, sem Simular: cada cenário é uma giroConta com a mesma base.
  const baseCalculo = { value: principal.value, start: lm.start, firstDue: form.firstDue, period, bulletPeriod: form.bulletPeriod,
    graceInterest: form.graceInterest, profile, eligible, fees: feesAvista, financedFees,
    financeIof: form.iofOn && !!form.timings.iof, iofOn: form.iofOn, calendars: pracaCalendars(lm.praca) }
  const calculados = calcularCenarios({ base: baseCalculo, cenarios: grade.cenarios })
  // Ordem da grade (13/12/2026): do menor para o maior custo total, recalculada a cada mudança.
  // Custo total = juros + IOF + despesas: a coluna mais curta aparece primeiro. O cenário escolhido
  // é uma identidade (grade.escolhido), não uma posição — ele acompanha a coluna ao reordenar.
  const ordem = ordenacao === 'prazo'
    ? grade.cenarios.map((cenario, i) => i).sort((a, b) => Number(grade.cenarios[a].term) - Number(grade.cenarios[b].term))
    : ordenarPorCusto(calculados)
  const ordemVisivel = focoGrade && ordemRef.current ? ordemRef.current.filter(i => i < grade.cenarios.length) : ordem
  const focarGrade = i => event => {
    if (!ordemRef.current) ordemRef.current = ordem
    if (event.target.dataset.campo === 'term') termoAnteriorRef.current = grade.cenarios[i].term
    setFocoGrade(true)
  }
  const desfocarGrade = event => {
    if ((typeof Node === 'undefined' || event.relatedTarget instanceof Node) && event.currentTarget.contains(event.relatedTarget)) return
    ordemRef.current = null
    setFocoGrade(false)
  }
  // Prazo inválido ao sair do campo (vazio, 0 ou acima de 600) volta ao anterior: um cenário sem
  // prazo válido some na próxima visita (sanitizarCenario o descarta).
  const conferirPrazo = i => () => {
    const atual = grade.cenarios[i]?.term
    if (atual === undefined || String(atual).trim() === '' || Number(atual) < 1 || Number(atual) > 600) {
      mudaCenario(i, { term: termoAnteriorRef.current ?? '36' })
    }
  }
  // Classe da coluna na grade: só a escolhida (fundo do tema). O selo "Menor CET" e o destaque verde da coluna
  // saíram em 13/12/2026 — o CET compara ofertas do mesmo prazo, e a grade mistura prazos; o menor custo total
  // é o que a ordem das colunas já mostra.
  const classeColuna = i => i === escolhidoIndice ? 'is-detalhes' : undefined // marcador neutro: identifica a coluna em Detalhes, sem cor de vencedor
  const escolhidoCalc = calculados[escolhidoIndice]
  const schedule = escolhidoCalc.schedule
  const parcels = escolhidoCalc.parcels
  const firstDue = escolhidoCalc.firstDue
  // Parcelas = (prazo − carência) / periodicidade; 1º vencimento = liberação + carência + periodicidade (bullet: no fim do prazo).
  // O 1º vencimento informado à mão prevalece.
  const n = schedule.ok ? (isBullet ? schedule.n : parcels.ok ? parcels.n : null) : null
  const graceAllowed = !isBullet && (form.firstDue ? true : schedule.ok && schedule.grace > 0)
  const graceInterest = graceAllowed && form.graceInterest
  const rate = parseDecimal(escolhido.rate)
  // Aviso de data só quando o problema é de data. Sem prazo ou carência válidos não há vencimento automático a conferir:
  // quem avisa é o campo do prazo, e a grade mostra o erro do cenário.
  const datesOk = firstDue ? lm.start && firstDue > lm.start : !lm.start || schedule.ok
  const errors = {
    value: principal.ok && principal.value > 0 ? null : principal.error || 'Informe um valor maior que zero.',
    n: schedule.ok || /carência/.test(schedule.error) ? null : schedule.error,
    grace: schedule.ok || !/carência/.test(schedule.error) ? null : schedule.error,
    period: parcels && !parcels.ok ? parcels.error : null,
    rate: rate !== null && rate <= 1000 ? null : 'Informe uma taxa entre 0% e 1.000%.',
    dates: datesOk ? null : 'Informe a liberação e o primeiro vencimento posterior à liberação.',
    iof: form.iofOn && !tax.ok ? tax.error : null,
  }
  for (const item of expenses) errors[item.id] = item.parsed.ok ? null : item.parsed.error
  const hasErrors = Object.values(errors).some(Boolean)
  const params = { value: principal.value, n, rate, unit: escolhido.unit, start: lm.start, firstDue,
    profile, eligible, fees: feesAvista, financedFees,
    financeIof: form.iofOn && !!form.timings.iof, calendars: pracaCalendars(lm.praca), periodicidade: period, jurosNaCarencia: graceInterest,
    semIof: !form.iofOn }
  const calculation = !hasErrors ? giroConta({ ...params, system: escolhido.system, flex }) : null
  const result = calculation?.ok ? calculation : null
  const moneyText = value => result ? brl(value) : '—'
  // Valor calculado de cada encargo no cartão (15/12/2026): IOF da coluna em Detalhes; os demais,
  // o valor já composto por giroEncargos (Fee/Seguro em % viram R$ sobre o valor solicitado).
  const encargoValor = id => id === 'iof'
    ? (form.iofOn ? (escolhidoCalc.ok ? brl(escolhidoCalc.result.iof) : '—') : brl(0))
    : brl(expenses.find(item => item.id === id)?.parsed.value ?? 0)
  const iofValor = form.iofOn && escolhidoCalc.ok ? escolhidoCalc.result.iof : 0
  const totalEncargos = iofValor + feesAvista + financedFees
  const encargosAvista = feesAvista + (form.timings.iof ? 0 : iofValor)
  const encargosFinanciados = financedFees + (form.timings.iof ? iofValor : 0)
  const last = result?.rows.at(-1)
  const adjusted = result ? result.rows.filter(row => row.fixed).length : 0
  // Tabela truncada nas 12 primeiras parcelas (13/12/2026): ajuste manual além da 12ª nunca fica
  // escondido sem aviso — o botão de expandir diz em qual parcela há ajuste.
  const parcelasVisiveis = result ? (todasParcelas ? result.rows : result.rows.slice(0, 12)) : []
  const ajustesAlem12 = Object.keys(flex).map(Number).filter(numero => numero > 12).sort((a, b) => a - b)
  const graceRows = result ? result.rows.filter(row => row.juros).length : 0
  const installments = result ? result.rows.length - graceRows : 0
  const [plural] = PERIOD_WORDS[period] ?? PERIOD_WORDS[1]
  // Custo total = juros + IOF + despesas (à vista e financiadas): só reparte o que a conta já devolve.
  // O percentual de cada parte sobre o custo total é só apresentação, com uma casa (não precisa somar 100).
  const parts = [
    { label: 'Juros', value: result?.interest },
    { label: 'IOF', value: result?.iof },
    { label: 'Fee, TAC, registro, seguro e outros', value: result ? result.fees + result.financedFees : undefined },
  ].map(part => result && result.cost > 0 ? { ...part, label: `${part.label} · ${share(part.value, result.cost)}` } : part)
  let paymentNote = 'Primeira parcela'
  if (isBullet) paymentNote = graceRows ? `Principal e juros do último período. Antes, ${graceRows} ${graceRows === 1 ? 'pagamento' : 'pagamentos'} só de juros` : 'Pagamento único'
  else if (result) {
    paymentNote = installments === 1 ? 'Parcela única' : `1ª de ${installments} parcelas ${plural}`
    if (escolhido.system === 'sac' && installments > 1) paymentNote = `1ª parcela. A última é de ${brl(last.payment)}`
    if (graceRows) paymentNote += `. Antes, ${graceRows} ${graceRows === 1 ? 'pagamento' : 'pagamentos'} só de juros`
  }
  const single = isBullet || installments === 1 ? 'Pagamento único' : null
  const upfront = result ? Math.round((result.value - result.net) * 100) / 100 : 0
  const totalNote = upfront > 0 ? `${single ?? 'Parcelas'} mais o que é pago na liberação` : single ?? 'Soma das parcelas'
  const PARCELA_WORD = { 1: 'mensal', 2: 'bimestral', 3: 'trimestral', 4: 'quadrimestral', 6: 'semestral' }
  const paymentQuestion = isBullet ? 'Pagamento único' : `Parcela ${PARCELA_WORD[period] ?? 'mensal'}`
  // Aviso do quadro de resultado enquanto não há resultado.
  const resultAlert = result ? null : { error: !!calculation?.error, warning: !!calculation?.error || hasErrors,
    text: calculation?.error || 'Confira os campos indicados.' }
  const fieldError = (key, id) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `${id}-err` : undefined })
  const flexNotice = result && (result.earlyEnd || adjusted > 0) ? [
    adjusted > 0 && `${adjusted === 1 ? '1 parcela ajustada' : `${adjusted} parcelas ajustadas`} na tabela de parcelas.`,
    result.earlyEnd && `A operação termina antes: quitada na parcela ${result.earlyEnd.number}, em ${dmy(result.earlyEnd.date)}.`,
  ].filter(Boolean).join(' ') : null
  // E-mail da cotação (formato profissional, 11/12/2026): a grade inteira no corpo; o cronograma do cenário escolhido
  // (com os ajustes, quando houver) segue a regra atual — completo quando couber, senão o resumo com o cronograma copiado.
  const emailItens = calculados.map((item, i) => i === escolhidoIndice && result ? { ...item, result } : item)
  const email = result ? giroEmailLink({ itens: emailItens, escolhido: escolhidoIndice,
    base: { value: principal.value, start: lm.start, pracaLabel: PRACAS_CONTRATO.find(praca => praca.id === lm.praca)?.label,
      periodLabel: isBullet ? (period ? `Juros ${PERIOD_WORDS[period][0]}, principal no fim` : 'Pagamento único no fim')
        : PERIODICIDADES.find(item => item.id === period).label, guarantee: form.guarantee, iofOn: form.iofOn,
      charges: expenses.map(item => ({ label: item.label, value: item.parsed.value, timing: form.timings[item.id] ? 'financiado' : 'à vista, na liberação',
        note: item.pct ? `${item.pct.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}% do valor solicitado` : null })) },
    cliente: grade.cliente, simuladoEm: cgToday() }) : undefined
  const copiarCronograma = () => {
    if (!email?.copiar) return
    const copia = navigator.clipboard?.writeText(email.copiar)
    if (copia) copia.catch(() => {})
  }
  // Erros da grade aparecem por coluna, junto ao campo (erroCampoGrade).
  const applyFlex = number => change => {
    const next = { ...flex }
    const merged = { ...(flex[number] ?? {}), ...change }
    if (!Object.keys(merged).length) { setEditing(null); return }
    next[number] = merged
    const attempt = giroConta({ ...params, system: escolhido.system, flex: next })
    if (!attempt.ok) { setFlexError(attempt.error); return }
    setFlex(next); setEditing(null); setFlexError(null)
  }

  // Hover/foco de coluna sem teto (Impeccable 15/12): marca a coluna sob o mouse ou com
  // foco de teclado (:focus-within equivalente), para qualquer número de cenários — sem
  // enumerar nth-child até 30 no CSS.
  const destacarColuna = event => {
    const celula = event.target.closest?.('th, td')
    const tabela = event.currentTarget.querySelector('table')
    if (!celula || !tabela || celula.cellIndex === 0) return
    tabela.querySelectorAll('.is-coluna-ativa').forEach(el => el.classList.remove('is-coluna-ativa'))
    tabela.querySelectorAll('tr').forEach(linha => linha.cells[celula.cellIndex]?.classList.add('is-coluna-ativa'))
  }
  const limparColuna = event => {
    // relatedTarget pode ser window ao sair para a interface do navegador (Chrome novo):
    // Node.contains(window) lança TypeError e derruba o smoke; não-Node conta como fora.
    if ((typeof Node === 'undefined' || event.relatedTarget instanceof Node) && event.currentTarget.contains(event.relatedTarget)) return
    event.currentTarget.querySelectorAll('.is-coluna-ativa').forEach(el => el.classList.remove('is-coluna-ativa'))
  }
  // Erro junto ao campo (Impeccable 15/12): cada campo da grade aponta para o erro da sua coluna.
  const erroCampoGrade = (i, campo) => {
    const item = calculados[i]
    if (!item || item.ok) return {}
    const msg = item.error || ''
    const doCampo = campo === 'term' ? /prazo/i.test(msg)
      : campo === 'grace' ? /carência/i.test(msg)
      : campo === 'rate' ? /taxa/i.test(msg) : false
    return doCampo ? { 'aria-invalid': true, 'aria-describedby': `giro-grade-erro-${i}` } : {}
  }

  return <section className="cx bw calc-standard calc-workspace giro-screen" aria-labelledby="calc-h">
    <div className="bw-heading calc-workspace-heading giro-header">
      <div className="calc-title-row">
        <CalcBack onBack={onBack} />
        <div className="giro-titulo-bloco">
          <h2 id="calc-h" className="cx-title"><span>Capital de giro</span></h2>
          <p className="giro-subtitulo">Simulador de crédito empresarial para atendimento presencial e remoto</p>
        </div>
        <span className="giro-chip" role="status" title="Status: qualquer alteração recalcula na hora, sem botão Simular" aria-label="Status: recálculo automático, qualquer alteração recalcula na hora, sem botão Simular"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z"/></svg>Recalcula ao alterar</span>
        <Help title="Capital de Giro: cálculo e premissas">
        <p>Operação prefixada com juros por dias corridos na base de 30 dias. Todo vencimento que cai em fim de semana ou feriado passa para o próximo dia útil da praça do contrato. No Bullet, o pagamento é único, no fim do prazo.</p>
        <p>Prazo total e carência em meses, como na seção Necessidade do Cliente. Parcelas = (prazo − carência) ÷ periodicidade: mensal 1, bimestral 2, trimestral 3, quadrimestral 4, semestral 6 meses. A primeira vence uma periodicidade depois do fim da carência e as seguintes a cada periodicidade. Os juros são pagos junto com o principal, na mesma periodicidade.</p>
        <p>Carência: sem marcar “Pagar juros na carência”, os juros da carência (da liberação até liberação + carência) são somados ao saldo. Sem carência, os juros do 1º período entram na 1ª parcela. Marcando, há pagamentos só de juros na mesma periodicidade, contados para trás a partir do fim da carência (como no BNDES: o período mais curto fica no começo); o saldo fica igual ao valor financiado.</p>
        <p>Bullet: o principal é pago no fim do prazo. Em Periodicidade, “Pagamento único” paga também todos os juros no fim (somados ao saldo); escolhendo mensal, trimestral etc., os juros são pagos a cada período, contados para trás a partir do vencimento, e no fim paga o principal com os juros do último período.</p>
        <p>Os custos à vista são abatidos na liberação. Custos financiados compõem o saldo e as parcelas. O Fee pode ser em R$ ou em % do valor solicitado (arredondado a centavos); o Seguro prestamista é sempre em % do valor solicitado, também arredondado a centavos. Registro / Avaliação e Outros são em R$. O CET é anual, calculado sobre o fluxo em dias corridos na base de 365 dias. O CET do contrato prevalece.</p>
        <p>O botão “Ajustar”, no cartão Dados da operação, abre o ajuste rápido de negociação: baixar ou subir a taxa de todos os cenários em 0,10% a.m. de uma vez (quem está em % a.a. anda o equivalente mensal) e arredondar o valor solicitado para a dezena de milhar mais próxima. É só entrada de dados: a conta continua a mesma.</p>
        <p>Em “Do que é feito o custo”, o percentual de cada parte é sobre o custo total, com uma casa; por arredondamento, a soma pode não dar exatamente 100%.</p>
        <p>Prazo, carência, taxa e amortização do cartão Dados da operação são os da coluna aberta em Detalhes na grade: mudar num lugar muda no outro, e o resultado recalcula na hora, sem botão Calcular.</p>
        <p>A grade Cenários por prazo já vem com 12, 24, 36, 48 e 60 meses, um por coluna, na ordem de prazo; o prazo, a carência, a taxa e a amortização de cada coluna são campos diretos, editáveis na própria grade. 1ª parcela, IOF, total e CET são calculados na hora; o “?” ao lado de “CET a.a.” explica o CET. O botão Detalhes de uma coluna mostra as parcelas, os ajustes e o e-mail daquele cenário, sem marcar nenhuma operação como melhor. O botão “+ Cenário” inclui um prazo novo, o “−” tira a coluna (mínimo 1) e “Ordenar por custo total” alterna a ordem das colunas entre custo total e prazo.</p>
        <p>O envelope baixa um arquivo .eml com a cotação completa (operação, grade de cenários e parcelas do cenário em Detalhes), sem limite de tamanho. O botão de rascunho abre um e-mail curto no Outlook, sempre dentro do limite de 2.000 caracteres do endereço; quando o cronograma não cabe nesse endereço, o botão Copiar cronograma completo copia o cronograma para colar no e-mail (Ctrl+V). Abrir o rascunho não copia nada.</p>
        <p>{FOOT}</p>
        <p>{PRACA_AJUDA}</p>
        </Help>
      </div>
    </div>

    <div className="giro-flow">
      <div className="giro-cartoes">
      <div className="giro-definicao giro-dados">
        <LinhaMestra prefix="cx" helpOnLabel pracaControl={PracaContratoBusca} title={step(1, 'Dados da operação')} values={lm} onChange={changeLm} foot={null}
          onClear={limparTudo} fields={['value']}
          labels={{ value: 'Valor solicitado' }} errors={{ value: errors.value }}>
          {/* Prazo, carência, taxa e amortização da coluna em Detalhes (15/12/2026): mesmo estado da grade. */}
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-term">Prazo (meses)</label></span>
            <div className="lm-unit"><input id="cx-term" inputMode="numeric" autoComplete="off" value={escolhido.term} {...erroCampoGrade(escolhidoIndice, 'term')}
              onFocus={() => { termoAnteriorRef.current = escolhido.term }} onBlur={conferirPrazo(escolhidoIndice)}
              onChange={event => mudaCenario(escolhidoIndice, { term: event.target.value.replace(/\D/g, '').slice(0, 3) })}
              onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur() }} /><span aria-hidden="true">meses</span></div>
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-grace">Carência</label></span>
            {isBullet
              ? <input id="cx-grace" disabled value="" placeholder="Pagamento único" />
              : <div className="lm-unit"><input id="cx-grace" inputMode="numeric" autoComplete="off" value={escolhido.grace} {...erroCampoGrade(escolhidoIndice, 'grace')}
                  onChange={event => mudaCenario(escolhidoIndice, { grace: event.target.value.replace(/\D/g, '').slice(0, 3) })}
                  onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur() }} /><span aria-hidden="true">meses</span></div>}
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-rate">Taxa de juros</label></span>
            <div className="giro-input-unit">
              <input id="cx-rate" inputMode="decimal" autoComplete="off" value={escolhido.rate} {...erroCampoGrade(escolhidoIndice, 'rate')}
                onChange={event => mudaCenario(escolhidoIndice, { rate: event.target.value })}
                onBlur={formatarAoSair(parseDecimal, rate => mudaCenario(escolhidoIndice, { rate }))}
                onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur() }} />
              <select aria-label="Período da taxa" value={escolhido.unit}
                onChange={event => mudaCenario(escolhidoIndice, { unit: event.target.value })}>
                <option value="am">% a.m.</option><option value="aa">% a.a.</option>
              </select>
            </div>
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-system">Amortização</label></span>
            <select id="cx-system" value={escolhido.system}
              onChange={event => mudaCenario(escolhidoIndice, { system: event.target.value })}>
              {SYSTEMS.map(system => <option key={system.id} value={system.id}>{system.label}</option>)}
            </select>
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-period">Periodicidade</label></span>
            <select id="cx-period" value={period} {...fieldError('period', 'cx-period')}
              onChange={event => change({ [isBullet ? 'bulletPeriod' : 'period']: Number(event.target.value) })}>
              {periodOptions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            {errors.period && <small id="cx-period-err" className="lm-error" role="alert">{errors.period}</small>}
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-guarantee">Garantia</label></span>
            <select id="cx-guarantee" {...bind('guarantee')}>{GUARANTEES.map(label => <option key={label}>{label}</option>)}</select>
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-start">Data da liberação</label></span>
            <input id="cx-start" type="date" max="9999-12-31" value={lm.start ?? ''} {...fieldError('dates', 'cx-start')}
              onChange={event => changeLm('start', event.target.value)} />
            {errors.dates && <small id="cx-start-err" className="lm-error" role="alert">{errors.dates}</small>}
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-praca">Praça do contrato</label></span>
            <PracaContratoBusca id="cx-praca" value={lm.praca} onChange={value => changeLm('praca', value)} />
          </div>
          <div className="lm-field">
            <span className="lm-label"><label htmlFor="cx-firstDue">{isBullet ? 'Vencimento (opcional)' : 'Primeiro vencimento (opcional)'}</label></span>
            <input id="cx-firstDue" type="date" {...fieldError('dates', 'cx-firstDue')} {...bind('firstDue')} />
            {errors.dates && <small id="cx-firstDue-err" className="lm-error" role="alert">{errors.dates}</small>}
          </div>
          <div className="lm-field giro-grace-interest">
            <label><input id="cx-graceInterest" type="checkbox" disabled={!graceAllowed} checked={graceInterest}
              onChange={event => change({ graceInterest: event.target.checked })} /> Pagar juros na carência</label>
          </div>
        <div className="lm-field lm-wide giro-ajustar">
          <button type="button" className="giro-acao" aria-expanded={painelAjustar}
            aria-controls="giro-painel-ajustar" onClick={() => setPainelAjustar(!painelAjustar)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 6h10v2H4V6zm12 0h4v2h-4V6zM4 11h4v2H4v-2zm6 0h10v2H10v-2zM4 16h12v2H4v-2zm14 0h2v2h-2v-2zM15 4h2v6h-2V4zM7 9h2v6H7V9zM17 14h2v6h-2v-6z"/></svg>
            Ajustar</button>
          {painelAjustar && <div id="giro-painel-ajustar" className="giro-ajustar-painel">
            <div className="giro-ajustar-texto">
              <strong>Ajuste rápido de negociação</strong>
              <span>Baixe ou suba a taxa de todos os cenários de uma vez, ou arredonde o valor solicitado.</span>
            </div>
            <div className="giro-ajustar-acoes">
              <button type="button" className="giro-acao" onClick={() => ajustarTaxas(-0.10)}>-0,10% a.m. em todos</button>
              <button type="button" className="giro-acao" onClick={() => ajustarTaxas(0.10)}>+0,10% a.m. em todos</button>
              <button type="button" className="giro-acao" onClick={arredondarValor}
                disabled={!principal.ok || principal.value <= 0}>Arredondar valor (R$ 10 mil)</button>
            </div>
          </div>}
        </div>
        </LinhaMestra>
      </div>
      <fieldset className="giro-card giro-encargos">
          <legend>{step(2, 'Encargos e custos')}</legend>
          <p className="giro-card-nota">Inclusos na simulação, com o valor de cada um.</p>
          <div className="giro-costs">
            {EXPENSES.map(({ id, label }) => <div className={`giro-cost${id === 'fee' ? ' giro-cost-fee' : ''}`} key={id}>
              <div className="giro-cost-topo"><span className="giro-cost-nome"><span className="giro-cost-label">{id === 'iof' ? <><Help title="IOF: como é calculado" trigger={label}>
                <p>IOF da operação de crédito (Decreto 6.306/2007, art. 7º): alíquota adicional de 0,38% sobre o valor da operação, mais a alíquota diária sobre o principal de cada parcela, pelos dias corridos até o vencimento, com limite de 365 dias.</p>
                <p>Regra geral de pessoa jurídica: diária de 0,0082%.</p>
                <p>À vista, o IOF é abatido na liberação. Financiado (incorporado ao principal da mesma operação), integra o saldo financiado.</p>
                <p>O IOF incide sobre as amortizações e seus prazos: pagamentos só de juros, na carência, não pagam IOF.</p>
                {tax.ok && <p><a href={tax.source} target="_blank" rel="noreferrer">Base legal do IOF automático</a></p>}
              </Help></> : id === 'seguro' ? <>{label} <small>% da operação</small></> : label}</span><small className="giro-cost-nota">{EXPENSE_NOTES[id]}</small></span><strong className="giro-cost-valor">{encargoValor(id)}</strong></div>
              <div className="giro-cost-controles">{id === 'iof' ? <div className="giro-iof-toggle" role="group" aria-label="IOF">
                  <button type="button" className={form.iofOn ? 'is-on' : undefined} aria-pressed={form.iofOn} onClick={() => change({ iofOn: true })}>Sim</button>
                  <button type="button" className={!form.iofOn ? 'is-on' : undefined} aria-pressed={!form.iofOn} onClick={() => change({ iofOn: false })}>Não</button>
                </div>
                : id === 'seguro' ? <div><div className="giro-input-unit">
                  <input id="cx-seguro" inputMode="decimal" autoComplete="off" aria-label="Seguro prestamista em % da operação" {...fieldError('seguro', 'cx-seguro')} value={form.costs.seguro}
                    onChange={event => change({ costs: { ...form.costs, seguro: event.target.value } })}
                    onBlur={formatarAoSair(parseDecimal, seguro => setForm(previous => ({ ...previous, costs: { ...previous.costs, seguro } })))} />
                  <span aria-hidden="true">%</span>
                </div>{errors.seguro && <small id="cx-seguro-err" className="giro-error" role="alert">{errors.seguro}</small>}</div>
                : id === 'fee' ? <div><div className="giro-input-unit">
                  <input id="cx-fee" inputMode="decimal" autoComplete="off" aria-label="Valor de Fee" {...fieldError('fee', 'cx-fee')} value={form.costs.fee}
                    onChange={event => change({ costs: { ...form.costs, fee: event.target.value } })}
                    onBlur={event => { if (form.feeUnit === 'brl') { const text = formatMoneyText(event.target.value); if (text !== event.target.value) change({ costs: { ...form.costs, fee: text } }) } else formatarAoSair(parseDecimal, fee => setForm(previous => ({ ...previous, costs: { ...previous.costs, fee } })))(event) }} />
                  <select aria-label="Unidade do Fee" value={form.feeUnit} onChange={event => change({ feeUnit: event.target.value, costs: { ...form.costs, fee: '0,00' } })}>
                    <option value="brl">R$</option><option value="pct">%</option>
                  </select>
                </div>{errors.fee && <small id="cx-fee-err" className="giro-error" role="alert">{errors.fee}</small>}</div>
                : <div><MoneyInput id={`cx-${id}`} aria-label={`Valor de ${label}`} {...fieldError(id, `cx-${id}`)}
                  value={form.costs[id]} onChange={value => change({ costs: { ...form.costs, [id]: value } })} />
                  {errors[id] && <small id={`cx-${id}-err`} className="giro-error" role="alert">{errors[id]}</small>}</div>}
              {id === 'iof'
                ? form.iofOn
                  ? <select aria-label="Forma de pagamento do IOF" value={form.timings.iof ? 'financed' : 'upfront'}
                    onChange={event => change({ timings: { ...form.timings, iof: event.target.value === 'financed' } })}>
                    <option value="upfront">À vista</option><option value="financed">Financiado</option>
                  </select>
                  : <span className="giro-cost-fixed">Sem IOF na simulação</span>
                : <select aria-label={`Forma de pagamento de ${label}`} value={form.timings[id] ? 'financed' : 'upfront'}
                  onChange={event => change({ timings: { ...form.timings, [id]: event.target.value === 'financed' } })}>
                  <option value="upfront">À vista</option><option value="financed">Financiado</option>
                </select>}
              </div>
            </div>)}
          </div>
          <div className="giro-encargos-total">
            <span>Total em encargos</span><strong>{brl(totalEncargos)}</strong>
            <small>À vista {brl(encargosAvista)} · Financiado {brl(encargosFinanciados)}</small>
          </div>
      </fieldset>

      {/* O quadro de resultado é o que o modo Apresentar mostra em "Resultado". */}
      <div className="rt-outcome giro-outcome calc-result-shell">
        <p className="giro-sr" role="status">{result ? `Total ${brl(result.total)}. Valor líquido liberado ${brl(result.net)}.` : 'Sem resultado: confira os campos indicados.'}</p>
        <Resultado id="giro-result-title" number={3} title="Resultado da simulação" className="giro-result" alert={resultAlert}>
          {flexNotice && <small className="rt-alert">{flexNotice}</small>}
          <Respostas items={[
            { question: paymentQuestion, value: moneyText(isBullet ? last?.payment : result?.installment), note: paymentNote, main: true },
            { question: 'Total pago', value: moneyText(result?.total), note: totalNote },
            { question: 'CET', value: result ? percent(result.cet) : '—', note: 'Custo Efetivo Total, em dias corridos' },
            { question: 'Valor líquido', value: moneyText(result?.net), note: result ? `Recebido na conta, de ${brl(result.value)} solicitados` : 'Valor líquido liberado' },
          ]} />
          <ComposicaoDoCusto parts={parts} format={moneyText} total={{ label: 'Custo total', value: result?.cost }} rows={[
            { label: 'Saldo financiado', value: moneyText(result?.financedBalance), kind: 'muted' },
            ...(result?.capitalizedGrace > 0 ? [{ label: 'Juros da carência somados ao saldo', value: brl(result.capitalizedGrace), kind: 'muted' }] : []),
          ]} />
        </Resultado>
      </div>
      </div>
      <div className="giro-email-bloco giro-email">
        <div className="giro-email-campos">
          <label>Nome do cliente<input value={grade.cliente.nome} onChange={event => mudaCliente({ nome: event.target.value })} placeholder="[Nome do cliente]" /></label>
          <label>Empresa<input value={grade.cliente.empresa} onChange={event => mudaCliente({ empresa: event.target.value })} placeholder="[empresa]" /></label>
          <label>E-mail do cliente<input type="email" value={grade.cliente.email} onChange={event => mudaCliente({ email: event.target.value })} placeholder="[e-mail do cliente]" /></label>
        </div>
        <div className="giro-email-envio">
          <button type="button" className="credit-email giro-email giro-exportar" disabled={!result}
            aria-label="Baixar e-mail com o resultado (.eml)" title="Baixar e-mail com o resultado (.eml), mesmo perfil do BNDES"
            onClick={() => { const eml = giroEml({ itens: emailItens, escolhido: escolhidoIndice,
              base: { value: principal.value, start: lm.start, pracaLabel: PRACAS_CONTRATO.find(praca => praca.id === lm.praca)?.label,
                periodLabel: isBullet ? (period ? `Juros ${PERIOD_WORDS[period][0]}, principal no fim` : 'Pagamento único no fim')
                  : PERIODICIDADES.find(item => item.id === period).label, guarantee: form.guarantee, iofOn: form.iofOn,
                charges: expenses.map(item => ({ label: item.label, value: item.parsed.value, timing: form.timings[item.id] ? 'financiado' : 'à vista, na liberação',
                  note: item.pct ? `${item.pct.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}% do valor solicitado` : null })) },
              cliente: grade.cliente, simuladoEm: cgToday() }); baixarEml(eml.nome, eml.conteudo) }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" />
            </svg>
            <span>Exportar simulação</span>
          </button>
          {email?.copiar && <button type="button" className="giro-acao" onClick={copiarCronograma}>Copiar cronograma completo</button>}
          {email?.href
            ? <a className="giro-email-botao" href={email.href} target="_blank" rel="noopener noreferrer"
                title="Abrir rascunho curto no Outlook (endereço dentro do limite de 2.000 caracteres)">Abrir rascunho no Outlook</a>
            : <span className="giro-email-meta">Rascunho por link indisponível nesta configuração: use o arquivo .eml ou copie o cronograma.</span>}
          <p className="giro-email-meta">Para: {grade.cliente.email.trim() || '[e-mail do cliente]'}<br />
            Assunto: {email?.subject ?? 'Cotação de Capital de Giro'}</p>
        </div>
        {flexDesfeito && <small className="giro-copia" role="status">Ajustes de parcela removidos pela mudança na base. <button type="button" className="giro-link" onClick={() => { setFlex(flexDesfeito); setFlexDesfeito(null) }}>Desfazer</button></small>}
      </div>

      <fieldset className="giro-card giro-grade">
        <legend>Cenários por prazo</legend>
        <div className="giro-grade-acoes">
          <button type="button" className="giro-acao" onClick={() => setOrdenacao(ordenacao === 'custo' ? 'prazo' : 'custo')}
            aria-pressed={ordenacao === 'custo'}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 6h13v2H3V6zm0 5h9v2H3v-2zm0 5h5v2H3v-2zm14 4V8h2v12h-2zm-3.5-3L17 13l3.5 4h-7z"/></svg>
            {ordenacao === 'custo' ? 'Ordenar por prazo' : 'Ordenar por custo total'}</button>
          <button type="button" className="giro-acao giro-acao-primaria" onClick={() => guardaGrade(adicionarCenario(grade))}
            aria-label="Incluir cenário" title="Incluir cenário">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5z"/></svg>
            Cenário</button>
        </div>
        <p className="giro-grade-dica">Edite prazo, carência, taxa e amortização nos campos — recalcula na hora. Detalhes mostra parcelas e e-mail da coluna. Ordenar por custo não marca melhor operação.</p>
        <div className="giro-table-scroll giro-grade-scroll" role="region" aria-label="Grade de cenários" tabIndex={0} onMouseOver={destacarColuna} onFocus={destacarColuna} onMouseLeave={limparColuna} onBlur={limparColuna}>
          <table onBlur={desfocarGrade}>
            <thead><tr>
              <th scope="col"><span className="giro-grade-atributo">Atributo / Prazo</span></th>
              {ordemVisivel.map(i => { const cenario = grade.cenarios[i]; return <th scope="col" key={i} className={classeColuna(i)}>
                <span className="giro-grade-cabecalho">
                  <span className="giro-grade-cabecalho-linha giro-grade-topo">
                    <button type="button" className="giro-grade-titulo" onClick={() => escolher(i)} aria-pressed={i === escolhidoIndice}
                      aria-label={`Cenário ${i + 1}: mostrar parcelas e e-mail`}
                      title="Mostrar parcelas e e-mail deste cenário">Detalhes</button>
                    <button type="button" className="giro-grade-remover" disabled={grade.cenarios.length <= 1}
                      onClick={() => { const next = removerCenario(grade, i); if (next !== grade) { setCenarioRemovido(grade); guardaGrade(next); if (i === escolhidoIndice) resetFlex() } }}
                      aria-label={`Tirar cenário ${i + 1}`} title="Tirar esta coluna">×</button>
                  </span>
                  <span className="giro-grade-cabecalho-linha">
                    <span className="giro-grade-prazo-campo">
                      <input className="giro-grade-prazo-input" data-campo="term" inputMode="numeric" autoComplete="off"
                        aria-label={`Prazo do cenário ${i + 1} em meses`} value={cenario.term} {...erroCampoGrade(i, 'term')}
                        onFocus={focarGrade(i)} onBlur={conferirPrazo(i)}
                        onChange={event => mudaCenario(i, { term: event.target.value.replace(/\D/g, '').slice(0, 3) })}
                        onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur() }} />
                      <span aria-hidden="true">meses</span>
                    </span>
                  </span>
                </span>
              </th> })}
            </tr></thead>
            <tbody>
              <tr>
                <th scope="row">Carência</th>
                {ordemVisivel.map(i => { const cenario = grade.cenarios[i]; return <td key={i} className={classeColuna(i)}>
                  {cenario.system === 'bullet'
                    ? '—'
                    : <div className="lm-unit"><input data-campo="grace" inputMode="numeric" autoComplete="off" aria-label={`Carência do cenário ${i + 1} em meses`} {...erroCampoGrade(i, 'grace')}
                        value={cenario.grace} onFocus={focarGrade(i)}
                        onChange={event => mudaCenario(i, { grace: event.target.value.replace(/\D/g, '').slice(0, 3) })}
                        onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur() }} /><span aria-hidden="true">meses</span></div>}
                </td> })}
              </tr>
              <tr>
                <th scope="row">Taxa</th>
                {ordemVisivel.map(i => { const cenario = grade.cenarios[i]; return <td key={i} className={classeColuna(i)}>
                  <div className="giro-input-unit">
                    <input data-campo="rate" inputMode="decimal" aria-label={`Taxa do cenário ${i + 1}`} {...erroCampoGrade(i, 'rate')}
                      value={cenario.rate} onFocus={focarGrade(i)}
                      onChange={event => mudaCenario(i, { rate: event.target.value })}
                      onBlur={formatarAoSair(parseDecimal, rate => mudaCenario(i, { rate }))}
                      onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur() }} />
                    <select data-campo="unit" aria-label={`Período da taxa do cenário ${i + 1}`} value={cenario.unit} onFocus={focarGrade(i)}
                      onChange={event => mudaCenario(i, { unit: event.target.value })}>
                      <option value="am">% a.m.</option><option value="aa">% a.a.</option>
                    </select></div>
                </td> })}
              </tr>
              <tr>
                <th scope="row">Amortização</th>
                {ordemVisivel.map(i => { const cenario = grade.cenarios[i]; return <td key={i} className={classeColuna(i)}>
                  <select data-campo="system" aria-label={`Amortização do cenário ${i + 1}`} value={cenario.system} onFocus={focarGrade(i)}
                    onChange={event => mudaCenario(i, { system: event.target.value })}>
                    {SYSTEMS.map(system => <option key={system.id} value={system.id}>{system.label}</option>)}
                  </select>
                </td> })}
              </tr>
              <tr>
                <th scope="row">1ª parcela</th>
                {ordemVisivel.map(i => { const item = calculados[i]; return <td key={i} className={classeColuna(i)}>{item.ok ? brl(primeiraParcela(item)) : '—'}</td> })}
              </tr>
              <tr>
                <th scope="row">IOF</th>
                {ordemVisivel.map(i => { const item = calculados[i]; return <td key={i} className={classeColuna(i)}>{item.ok ? brl(item.result.iof) : '—'}</td> })}
              </tr>
              <tr>
                <th scope="row">Líquido liberado</th>
                {ordemVisivel.map(i => { const item = calculados[i]; return <td key={i} className={classeColuna(i)}>{item.ok ? brl(item.result.net) : '—'}</td> })}
              </tr>
              <tr className="giro-grade-total">
                <th scope="row">Total</th>
                {ordemVisivel.map(i => { const item = calculados[i]; return <td key={i} className={classeColuna(i)}>{item.ok ? brl(item.result.total) : '—'}</td> })}
              </tr>
              <tr className="giro-grade-cet">
                <th scope="row"><span className="giro-grade-rotulo">CET a.a. <Help title="CET: o que é"><p>CET é a taxa anual que iguala tudo o que você paga ao valor líquido recebido. Serve para comparar ofertas do mesmo prazo. Entre prazos diferentes, compare o custo total em reais.</p></Help></span></th>
                {ordemVisivel.map(i => { const item = calculados[i]; return <td key={i} className={classeColuna(i)}>{item.ok ? percent(item.result.cet) : '—'}</td> })}
              </tr>
            </tbody>
          </table>
        </div>
        {calculados.map((item, i) => !item.ok && <p key={i} id={`giro-grade-erro-${i}`} className="giro-error giro-grade-erro" role="alert">{`Cenário ${item.numero}: ${item.error}`}</p>)}
        {cenarioRemovido && <p className="giro-notice" role="status">Cenário removido da grade. <button type="button" className="giro-link" onClick={() => { guardaGrade(cenarioRemovido); setCenarioRemovido(null) }}>Desfazer</button> <button type="button" className="giro-link" onClick={() => setCenarioRemovido(null)}>Fechar aviso</button></p>}
      </fieldset>

    </div>

    {result ? <details className="giro-installments">
      <summary><span>Ver parcelas</span><span className="giro-parcelas-resumo">Detalhes: {Number(escolhido.term)} meses · {escolhido.rate}% {escolhido.unit === 'aa' ? 'a.a.' : 'a.m.'} · {SYSTEMS.find(system => system.id === escolhido.system)?.label ?? escolhido.system}</span>{adjusted > 0 && <small> · {adjusted === 1 ? '1 ajustada' : `${adjusted} ajustadas`}</small>}</summary>
      <p className="giro-parcelas-linha">{result.rows.length} parcelas · 1ª parcela {brl(result.rows[0]?.payment ?? 0)} · Total pago {brl(result.total)}</p>
      <div className="giro-table-tools">
        <Help title="Parcelas e ajustes (flex)">
          <p>O CET usa o valor líquido e as parcelas deste cronograma, em centavos. Nas tabelas Price e SAC, o arredondamento pode gerar diferenças de centavos entre parcelas ou amortizações.</p>
          <p>Ajustar uma parcela: mude a data e/ou o valor do pagamento. A parcela ajustada fica fixa. As anteriores à primeira ajustada não mudam; as seguintes, não ajustadas, são recalculadas juntas para quitar o saldo no último vencimento: no Price com o mesmo pagamento-base, no SAC com a mesma amortização. A parcela que recebe juros anteriores pode ficar maior. Pode ajustar várias.</p>
          <p>Data ajustada: passa para o próximo dia útil se cair em fim de semana ou feriado e precisa ficar entre a parcela anterior e a seguinte. Ajustada só na data, a parcela mantém a amortização: adiada, ela sobe (mais dias de juros) e as seguintes caem um pouco; antecipada, o contrário.</p>
          <p>Para simular um pagamento menor que os juros, inclusive R$ 0 ou R$ 1, marque a opção de levar os juros não pagos para a próxima parcela. Os juros carregados não rendem novos juros. Esta simulação não representa atraso no contrato. Se o saldo for quitado antes do fim, as parcelas restantes saem.</p>
          <p>A última parcela deve quitar o saldo. Se houver juros carregados e o valor fixado não quitar o saldo, ajuste o valor da última parcela. Nos demais casos, o arredondamento pode gerar diferença de centavos.</p>
          <p>A tabela mostra as 12 primeiras parcelas; o botão “Ver todas” expande o cronograma inteiro. Se houver parcela ajustada além da 12ª, um aviso ao lado do botão diz em qual parcela está o ajuste.</p>
          <p>O IOF, o total pago, o custo e o CET usam o fluxo ajustado. O IOF é calculado sobre esse fluxo; numa quitação antecipada de um contrato já assinado, o IOF já pago não é devolvido.</p>
          <p>Qualquer mudança na demanda ou nos encargos desfaz os ajustes.</p>
        </Help>
        {Object.keys(flex).length > 0 && <button type="button" className="giro-link" onClick={resetFlex}>Desfazer ajustes</button>}
      </div>
      {result.earlyEnd && <p className="giro-notice" role="status">A operação termina antes: quitada na parcela {result.earlyEnd.number}, em {dmy(result.earlyEnd.date)}.</p>}
      <div className="giro-table-scroll" role="region" aria-label="Cronograma de pagamentos" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Parcela</th><th scope="col">Vencimento</th><th scope="col">Amortização</th><th scope="col">Juros</th><th scope="col">Pagamento</th><th scope="col">Saldo</th>{!isBullet && <th scope="col"><span className="giro-sr">Ajuste</span></th>}</tr></thead>
          <tbody>{parcelasVisiveis.flatMap(row => [<tr key={row.number} className={row.fixed ? 'is-fixed' : undefined}>
            <th scope="row">{row.number}{row.juros && <small> só juros</small>}{row.fixed && <small> ajustada</small>}</th><td>{dmy(row.date)}</td><td>{brl(row.amortization)}</td><td>{brl(row.jurosPagos ?? row.interest)}{row.jurosCarregados > 0 && <small> Carregados: {brl(row.jurosCarregados)}</small>}{row.jurosAnterioresPagos > 0 && <small> De parcelas anteriores: {brl(row.jurosAnterioresPagos)}</small>}</td><td>{brl(row.payment)}</td><td>{brl(row.balance)}</td>
            {!isBullet && <td><button type="button" className="giro-link" aria-label={`Ajustar parcela ${row.number}`} aria-expanded={editing === row.number}
              onClick={() => { setEditing(editing === row.number ? null : row.number); setFlexError(null) }}>Ajustar</button></td>}
          </tr>, editing === row.number && <FlexEditor key={`edit-${row.number}`} row={row} error={flexError}
            onApply={applyFlex(row.number)} onCancel={() => { setEditing(null); setFlexError(null) }} />])}</tbody>
          <tfoot><tr><th scope="row" colSpan={4}>Total das parcelas</th><td>{brl(result.paid)}</td><td>—</td>{!isBullet && <td />}</tr></tfoot>
        </table>
      </div>
      {result.rows.length > 12 && <div className="giro-parcelas-mais">
        <button type="button" className="giro-acao" aria-expanded={todasParcelas}
          onClick={() => setTodasParcelas(!todasParcelas)}>
          {todasParcelas ? 'Mostrar só as 12 primeiras' : `Ver todas as ${result.rows.length} parcelas`}</button>
        {!todasParcelas && ajustesAlem12.length > 0 && <span className="giro-parcelas-aviso" role="status">
          {ajustesAlem12.length === 1 ? `Há ajuste na parcela ${ajustesAlem12[0]}, fora das 12 primeiras.`
            : `Há ajustes nas parcelas ${ajustesAlem12.join(', ')}, fora das 12 primeiras.`}</span>}
      </div>}
      <details className="giro-settings giro-comparison">
        <summary>Comparar amortizações</summary>
        <div className="giro-table-scroll" role="region" aria-label="Comparação dos sistemas" tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Amortização</th><th scope="col">Total pago</th><th scope="col">Juros totais</th><th scope="col">CET</th></tr></thead>
            <tbody>{SYSTEMS.filter(system => system.id !== 'bullet' || isBullet).map(system => {
              const item = system.id === escolhido.system ? result : giroConta({ ...params, system: system.id })
              return <tr key={system.id}><th scope="row">{system.label}</th><td>{item.ok ? brl(item.total) : '—'}</td><td>{item.ok ? brl(item.interest) : '—'}</td><td>{item.ok ? percent(item.cet) : '—'}</td></tr>
            })}</tbody>
          </table>
        </div>
      </details>
    </details> : <button className="giro-installments giro-installments-disabled" type="button" disabled>Ver parcelas</button>}
    {/* Taxa prefixada: a referência é a curva DI x pré da B3. */}
    <ReferenciaMercado tipos={['pre']} prazoMeses={schedule.ok ? schedule.term : undefined} />
    {/* Depois da referência de mercado, o fluxo de pagamentos da simulação em barras, mês a mês (22/11/2026). */}
    {result && <FluxoPagamentos rows={result.rows} inicio={lm.start} />}
  </section>
}
