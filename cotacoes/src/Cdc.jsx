import { useState } from 'react'
import FundingColar from './FundingColar.jsx'
import Help from './CalculatorHelp.jsx'
import { cetExplica } from './CetExemplo.jsx'
import MoneyInput from './MoneyInput.jsx'
import CalcBack from './CalcBack.jsx'
import { EnvelopeEml } from './EmailEnvelope.jsx'
import WhatsAppCotacao from './WhatsAppCotacao.jsx'
import { parseMoneyInput } from './moneyInput.js'
import { parseDecimal } from './emprestimo.js'
import { cgToday } from './contaGarantida.js'
import { CdcIcon } from './CalculatorIcons.jsx'
import { cdcConta } from './cdcConta.js'
import { cdcEml, cdcResumo } from './cdcEmail.js'
import { cdcImagem } from './cdcImagem.js'
import { formatarAoSair } from './numeroBr.js'
import { carregarFunding, fundingDoPrazo, fundingVencido, guardarFunding, spreadDaTaxa, taxaDoSpread, vigenciaAtiva, vigenciaDeHoje } from './cdcFunding.js'
import { Respostas, Resultado, step } from './Roteiro.jsx'
import './CalculatorStandard.css'
import './LinhaMestra.css'
import './CapitalDeGiro.css'
import './Cdc.css'

// CDC (financiamento de veículo): reconstrução da planilha de CDC de Fernando (25/11/2026), enxugada a pedido dele no mesmo
// dia: sem ano modelo, zero km, categoria, perfil de IOF (sempre PJ geral), seguros e tarifas além da de cadastro; data da
// simulação sempre a de hoje. Vencimentos no dia do contrato, sem dia útil (26/11/2026), por isso sem praça do contrato.
// Campos em grade horizontal (4 colunas no computador). A conta está em cdcConta.js; o funding colado, em cdcFunding.js.
const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct = v => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const dmy = iso => iso.split('-').reverse().join('/')
const INICIAL = { valorBem: '500.000,00', valorLiberado: '500.000,00', carencia: '30', prazo: '48',
  modo: 'taxa', taxa: '1,55', spread: '4,00', cadastro: '2.523,00' }

export default function Cdc({ onBack }) {
  const [form, setForm] = useState(INICIAL)
  const [dirty, setDirty] = useState(false)
  const [hoje, setHoje] = useState(cgToday)
  // Funding salvo: ao abrir, se a validade passou, ele já vem apagado e fica a data em que venceu, para o aviso.
  const [salvo, setSalvo] = useState(() => carregarFunding(hoje))
  const { tabela, validoAte, vencidoEm } = salvo
  const [vigencia, setVigencia] = useState('')
  const set = (key, value) => { setForm(old => ({ ...old, [key]: value })); setDirty(true) }
  const trocarTabela = (t, validade) => {
    guardarFunding(t, validade)
    setSalvo({ tabela: t, validoAte: validade })
    setVigencia('')
    setHoje(cgToday())
    setDirty(true)
  }
  // Tela aberta de um dia para o outro: confere a validade de novo a cada Simular.
  const simular = () => {
    const agora = cgToday()
    setHoje(agora)
    if (validoAte && fundingVencido(validoAte, agora)) { guardarFunding(null); setSalvo({ tabela: null, vencidoEm: validoAte }); setVigencia('') }
    setDirty(false)
  }
  const int = key => /^\d+$/.test(String(form[key]).trim()) ? Number(form[key]) : NaN
  const valores = { valorBem: parseMoneyInput(form.valorBem), valorLiberado: parseMoneyInput(form.valorLiberado), cadastro: parseMoneyInput(form.cadastro, { optional: true }) }
  const erroValor = Object.values(valores).find(v => !v.ok)
  // Taxa ou spread: um vem digitado e o outro sai do funding do prazo (conta reversa direta).
  const vig = tabela ? tabela.find(v => v.id === vigencia && vigenciaAtiva(v, hoje)) ?? vigenciaDeHoje(tabela, hoje) : null
  const funding = vig && int('prazo') > 0 ? fundingDoPrazo(vig, int('prazo')) : null
  const digitado = parseDecimal(form.modo === 'taxa' ? form.taxa : form.spread)
  // Pelo spread, a taxa é arredondada a duas casas antes da conta (decisão de Fernando, 25/11/2026): o cliente vê a taxa usada.
  const taxa = form.modo === 'taxa' ? digitado : digitado !== null && funding ? Math.round(taxaDoSpread(digitado, funding.taxa) * 100) / 100 : null
  const spread = form.modo === 'taxa' && digitado !== null && funding ? spreadDaTaxa(digitado, funding.taxa) : null
  // Sem funding, só o cálculo pelo spread para; pela taxa segue normal.
  let erroTaxa = null
  if (form.modo === 'spread' && !funding) {
    const mensagem = tabela ? `Nenhum funding vigente em ${dmy(hoje)}.` :
      vencidoEm ? `O funding venceu em ${dmy(vencidoEm)} e foi apagado.` : 'Não há funding cadastrado.'
    erroTaxa = vig ? 'Informe o prazo para consultar o funding.' :
      `${mensagem} Para simular pelo spread, cadastre uma tabela vigente no botão "!". Pela taxa, a simulação segue normal.`
  }
  const calc = dirty ? null : erroValor ? { ok: false, error: erroValor.error } : erroTaxa ? { ok: false, error: erroTaxa } : cdcConta({
    valorBem: valores.valorBem.value, valorLiberado: valores.valorLiberado.value, tarifas: valores.cadastro.value,
    taxa: taxa ?? NaN, prazo: int('prazo'), carenciaDias: int('carencia'), inicio: hoje })
  const r = calc?.ok ? calc : null
  const alerta = r ? null : { error: !!calc?.error, warning: !!calc?.error, text: calc?.error || 'Clique em Simular para atualizar o resultado.' }
  const info = { carenciaDias: int('carencia'), dataSimulacao: hoje }
  const fundingNota = funding ? `funding de ${pct(funding.taxa)} a.a.${funding.nota ? ` (${funding.nota})` : ''}` : null
  const derivado = form.modo === 'taxa'
    ? (spread !== null ? `Spread: ${pct(spread)} a.a. sobre ${fundingNota}` : '')
    : (taxa !== null ? `Taxa: ${pct(taxa)} a.m. (${pct(((1 + taxa / 100) ** 12 - 1) * 100)} a.a.) · spread efetivo de ${pct(spreadDaTaxa(taxa, funding.taxa))} a.a. com a taxa arredondada · ${fundingNota}` : '')
  const campo = (key, label, input, nota) => <div className={`lm-field cdc-${key}`} key={key}>
    <span className="lm-label"><label htmlFor={`cdc-${key}`}>{label}</label></span>{input}{nota && <small className="cdc-nota">{nota}</small>}</div>
  const texto = (key, label, mode = 'numeric', nota) => campo(key, label, <input id={`cdc-${key}`} inputMode={mode} value={form[key]} onChange={e => set(key, e.target.value)}
    onBlur={mode === 'decimal' ? formatarAoSair(parseDecimal, v => setForm(old => ({ ...old, [key]: v }))) : undefined} />, nota)
  const dinheiro = (key, label) => campo(key, label, <MoneyInput id={`cdc-${key}`} value={form[key]} onChange={v => set(key, v)} />)

  return <section className="cx bw calc-standard calc-workspace giro-screen cdc-screen" aria-labelledby="calc-h">
    <div className="bw-heading calc-workspace-heading giro-header">
      <div className="calc-title-row"><CalcBack onBack={onBack} /><h2 id="calc-h" className="cx-title"><span className="cx-icon cdc-icon" aria-hidden="true"><CdcIcon /></span><span>CDC</span></h2></div>
      <span className="cdc-header-tools">
        <Help title="CDC: cálculo e premissas">
          <p>Reconstrução da planilha de CDC. Valor financiado = valor liberado + tarifa de cadastro + IOF, tudo financiado. A data da simulação é sempre a de hoje.</p>
          <p>A 1ª parcela vence na data da simulação + carência (em dias); as seguintes no mesmo dia dos meses seguintes, como no contrato. O vencimento não muda para dia útil: juros e IOF contam até a data do contrato, e pagar no dia útil seguinte não muda os valores.</p>
          <p>Juros de cada parcela = saldo × ((1 + taxa ao mês) elevado a dias corridos do período ÷ 30, menos 1). Parcela fixa, que zera o saldo na última; a última acerta os centavos.</p>
          <p>% de entrada = (valor do bem − valor liberado) ÷ valor do bem.</p>
          <p>CET (Resolução CMN 4.881/2020, art. 4º): taxa anual que iguala o valor liberado ao valor presente das parcelas, em dias corridos/365 desde a liberação; o mensal é o equivalente de 1/12 do ano. Tarifa de cadastro e IOF são financiados, então já estão dentro das parcelas e do CET. O CET do contrato prevalece.</p>
          <p>IOF (Decreto 6.306/2007, art. 7º), sempre pessoa jurídica geral e sempre financiado: adicional de 0,38% sobre o valor financiado, já com o próprio IOF; diário de 0,0082% sobre a amortização de cada parcela, pelos dias até o vencimento, com limite de 365 dias.</p>
          <p>Taxa ou spread: escolha qual informar. Spread composto: (1 + taxa ao ano) = (1 + funding ao ano) × (1 + spread ao ano), com a taxa ao ano = (1 + taxa ao mês)^12 − 1; informando o spread, a taxa é arredondada a duas casas antes da conta e a tela mostra o spread efetivo com essa taxa. O funding vem da tabela colada no "!", pelo prazo; entre dois prazos, em linha reta; fora da tabela, o da ponta. Ele fica salvo neste navegador até a data "válido até" e se apaga sozinho no dia seguinte; sem funding, só a simulação pelo spread fica bloqueada.</p>
          <p>O spread não vai para o cliente.</p>
          <p>O envelope baixa um arquivo de e-mail do Outlook (.eml), com o resumo, as parcelas e os avisos de cotação indicativa. O ícone do WhatsApp copia o resultado como imagem, com os mesmos avisos.</p>
        </Help>
        <FundingColar tabela={tabela} validoAte={validoAte} onTabela={trocarTabela} />
      </span>
    </div>

    <div className="giro-flow cdc-flow">
      <form className="giro-form" noValidate onSubmit={e => { e.preventDefault(); simular() }}>
        <section className="lm" aria-labelledby="cdc-op">
          <header className="lm-head"><h3 id="cdc-op">{step(1, 'Entrada')}</h3>
            <div className="lm-head-side"><button type="button" className="lm-clear" onClick={() => { setForm(INICIAL); setDirty(true) }}>Limpar</button></div>
          </header>
          <div className="lm-grid">
            {dinheiro('valorBem', 'Valor do bem')}
            {dinheiro('valorLiberado', 'Valor liberado')}
            {dinheiro('cadastro', 'Tarifa de cadastro')}
            {campo('data', 'Data da simulação', <output id="cdc-data" className="giro-readonly">{dmy(hoje)}</output>)}
            {texto('prazo', 'Prazo (parcelas)')}
            {texto('carencia', 'Carência (dias)')}
            {campo('modo', 'Informar', <select id="cdc-modo" value={form.modo} onChange={e => set('modo', e.target.value)}>
              <option value="taxa">Taxa (% a.m.)</option><option value="spread">Spread (% a.a.)</option></select>)}
            {form.modo === 'taxa' ? texto('taxa', 'Taxa (% a.m.)', 'decimal', derivado) : texto('spread', 'Spread (% a.a.)', 'decimal', derivado)}
            {vig && tabela.length > 1 && campo('vigencia', 'Funding (vigência)', <select id="cdc-vigencia" value={vig.id} onChange={e => { setVigencia(e.target.value); setDirty(true) }}>
              {tabela.map(v => <option key={v.id} value={v.id} disabled={!vigenciaAtiva(v, hoje)}>{v.label}</option>)}</select>)}
          </div>
          {vencidoEm && <p className="cdc-funding-aviso" role="status">A tabela de funding venceu em {dmy(vencidoEm)} e foi apagada. Cadastre a nova no &quot;!&quot; lá em cima para simular pelo spread; pela taxa, segue normal.</p>}
        </section>
        <button className={`giro-simulate${dirty ? ' is-pending' : ''}`} type="submit">Simular</button>
      </form>

      <div className="rt-outcome giro-outcome calc-result-shell" aria-live="polite">
        <Resultado id="cdc-result-title" number={2} title="Resultado da simulação" className="giro-result" alert={alerta}
          actions={r && <div className="cdc-share">
            <EnvelopeEml label="Baixar e-mail da cotação para o Outlook" gerar={() => cdcEml({ result: r, info })} />
            <WhatsAppCotacao dados={cdcResumo(r, info)} gerar={cdcImagem} arquivo="cotacao-cdc.png" titulo="Cotação CDC" />
          </div>}>
          <Respostas items={[
            { question: 'Valor da parcela', value: r ? brl(r.parcela) : '—', note: r ? `${r.rows.length} parcelas mensais` : 'Parcela fixa', main: true },
            { question: 'Taxa', value: r ? `${pct(r.taxa)} a.m.` : '—', note: r ? `${pct(((1 + r.taxa / 100) ** 12 - 1) * 100)} a.a. · entrada de ${pct(r.pctEntrada * 100)}` : null },
            { question: 'CET', help: <Help title="CET do CDC">{cetExplica('cdc')}<p><strong>Regra desta tela.</strong> A tarifa e o IOF são financiados. Eles não diminuem o valor liberado para o bem, mas aumentam a dívida e as parcelas. A conta usa dias corridos, em ano de 365 dias.</p></Help>, value: r?.cet ? `${pct(r.cet.mensal)} a.m.` : '—', note: r?.cet ? `${pct(r.cet.anual)} a.a. · com tarifa e IOF financiados` : 'Com tarifa e IOF financiados' },
          ]} />
          <dl className="rt-parts">
            <div><dt>1ª e última parcela</dt><dd>{r ? `${dmy(r.primeira)} a ${dmy(r.ultima)}` : '—'}</dd></div>
            <div className="rt-total"><dt>IOF total</dt><dd>{r ? brl(r.iof) : '—'}</dd></div>
            <div className="rt-muted"><dt>Valor financiado</dt><dd>{r ? brl(r.principal) : '—'}</dd></div>
            <div className="rt-muted"><dt>Total das parcelas</dt><dd>{r ? brl(r.paid) : '—'}</dd></div>
          </dl>
        </Resultado>
      </div>
    </div>

    {r ? <details className="giro-installments">
      <summary>Ver parcelas</summary>
      <div className="giro-table-scroll" role="region" aria-label="Cronograma de pagamentos" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Mês</th><th scope="col">Data pagto</th><th scope="col">Saldo</th><th scope="col">Amortização</th><th scope="col">Juros</th><th scope="col">Parcela</th></tr></thead>
          <tbody>
            <tr><th scope="row">0</th><td>{dmy(hoje)}</td><td>{brl(r.principal)}</td><td>{brl(0)}</td><td>{brl(0)}</td><td>{brl(0)}</td></tr>
            {r.rows.map(row => <tr key={row.number}><th scope="row">{row.number}</th><td>{dmy(row.date)}</td><td>{brl(row.balance)}</td>
              <td>{brl(row.amortization)}</td><td>{brl(row.interest)}</td><td>{brl(row.payment)}</td></tr>)}
          </tbody>
          <tfoot><tr><th scope="row" colSpan={5}>Total das parcelas</th><td>{brl(r.paid)}</td></tr></tfoot>
        </table>
      </div>
    </details> : <button className="giro-installments giro-installments-disabled" type="button" disabled>Ver parcelas</button>}
  </section>
}
