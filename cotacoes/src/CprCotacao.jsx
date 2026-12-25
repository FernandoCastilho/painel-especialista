import { taxaExibida } from './taxaExibicao.js'
import { cloneElement, Fragment, useRef, useState } from 'react'
import CalcBack from './CalcBack.jsx'
import MoneyInput from './MoneyInput.jsx'
import { formatMoneyText } from './moneyInput.js'
import { Respostas, Resultado, step } from './Roteiro.jsx'
import CalculatorHelp from './CalculatorHelp.jsx'
import { cetExplica } from './CetExemplo.jsx'
import { entradaCpr, entradaValorCpr, formatarDecimalCpr } from './cprNumeros.js'
import './CapitalDeGiro.css'
import { simularCpr, simularFunding } from './cprSimulation.js'
import CprConsultaNcm from './CprConsultaNcm.jsx'
import CprFlexEditor from './CprFlexEditor.jsx'
import { ajustarVencimentosCpr } from './cprFlexEntradas.js'
import './CprCotacao.css'
import FundingColar from './FundingColar.jsx'
import { carregarFundingCpr, guardarFundingCpr, referenciasFundingCpr } from './cprFundingTabela.js'
import { cgToday } from './contaGarantida.js'
import { cprTaxaAnualDeMensal, cprVencimentos, CPR_BASE_PREFIXADA } from './cprEntradas.js'
import { obterExemploCpr } from './cprExemplos.js'
import { busDaysIn, paymentCalendars } from './holidays.js'
import { pracaCalendars } from './pracaContrato.js'
import { periodosCdiCpr, trechosCdiCpr } from './cprCdiAnual.js'
import './CalculatorPattern.css'
import PracaContratoBusca from './PracaContratoBusca.jsx'

function ValorCpr({ id, name, inicial = '' }) {
  const [valor, setValor] = useState(inicial)
  return <MoneyInput id={id} name={name} value={valor} onChange={setValor} onBlur={e => { if (/^\d+\.\d{1,2}$/.test(e.target.value)) setValor(formatMoneyText(e.target.value.replace('.', ','))) }} />
}

function DecimalCpr({ id, name, inicial = '' }) {
  const [valor, setValor] = useState(inicial)
  return <input id={id} name={name} inputMode="decimal" autoComplete="off" value={valor} onChange={e => setValor(e.target.value)} onBlur={e => setValor(formatarDecimalCpr(e.target.value))} />
}

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const mostrarTaxa = (n, unidade) => taxaExibida(n) + ' ' + unidade
const precisaoFunding = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 8 })

function Campo({ id, texto, oculto, children }) {
  return <div className="giro-field cpr-campo" hidden={oculto}><label htmlFor={id}>{texto}</label>{cloneElement(children, { name: id })}</div>
}

// Mesma régua visual de encargos do Giro; os campos ainda usam as unidades da CPR.
function Encargo({ id, texto, unidade, momento, children }) {
  return <div className="giro-cost giro-cost-rate cpr-encargo">
    <label className="giro-cost-label" htmlFor={id}>{texto}<span className="sr-only"> ({unidade})</span></label>
    <div className="giro-input-unit">
      {cloneElement(children, { name: id })}
      <span className="cpr-encargo-unidade" aria-hidden="true">{unidade}</span>
    </div>
    <span className="giro-cost-fixed">{momento}</span>
  </div>
}

export default function CprCotacao({ onBack }) {
  const [preset, setPreset] = useState(() => obterExemploCpr('pre'))
  const [revisaoPreset, setRevisaoPreset] = useState(0)
  const [modalidade, setModalidade] = useState(preset.modalidade)
  const [funding, setFunding] = useState('manual')
  const painelFunding = useRef(null)
  const [cadastro, setCadastro] = useState(() => carregarFundingCpr(cgToday()))
  const [custoManual, setCustoManual] = useState('')
  const [referenciaCopiada, setReferenciaCopiada] = useState(null)
  const retornoFunding = useRef(null)
  const [hoje, setHojeFunding] = useState(cgToday)
  const tabelaAtiva = cadastro.validoAte && hoje <= cadastro.validoAte ? cadastro.tabela : null
  const taxasDisponiveis = referenciasFundingCpr(cadastro, hoje)
  const [apurar, setApurar] = useState('spread')
  const [prazo, setPrazo] = useState(preset.prazo)
  const [carencia, setCarencia] = useState(preset.carencia)
  const [primeira, setPrimeira] = useState('')
  const [praca, setPraca] = useState(preset.praca)
  const [resultado, setResultado] = useState(null)
  const [risco, setRisco] = useState('')
  const [cotacaoBase, setCotacaoBase] = useState(null)
  const [ajustesFlex, setAjustesFlex] = useState([])
  const [editarFlex, setEditarFlex] = useState(null)
  const [erroFlex, setErroFlex] = useState('')
  const [avisosFlex, setAvisosFlex] = useState([])
  const [resultadoFunding, setResultadoFunding] = useState(null)
  const [erroFunding, setErroFunding] = useState('')
  const porPeriodo = modalidade === 'di-periodo'
  const usaDU = modalidade !== 'pre'
  const [emissaoHoje, setEmissaoHoje] = useState(cgToday)
  const agenda = cprVencimentos({ emissao: emissaoHoje, prazo, carencia, primeira, praca })
  const periodosCdi = porPeriodo && agenda.ok ? periodosCdiCpr(emissaoHoje, prazo, agenda.vencimentos.at(-1).data) : []
  const dataLonga = data => data.split('-').reverse().join('/')
  const demonstracaoPos = preset.modalidade === 'di-periodo'
  const diasUteisExemplo = (data, i) => demonstracaoPos
    ? busDaysIn(i ? agenda.vencimentos[i - 1].data : emissaoHoje, data, ['BR'])
    : ''

  function limparFlex() {
    setCotacaoBase(null)
    setAjustesFlex([])
    setEditarFlex(null)
    setErroFlex('')
    setAvisosFlex([])
  }

  function limparResultado() {
    limparFlex()
    setResultado(null)
    setRisco('')
    setResultadoFunding(null)
    setErroFunding('')
  }

  function carregarExemplo(id) {
    const novo = obterExemploCpr(id)
    setPreset(novo)
    setModalidade(novo.modalidade)
    setPrazo(novo.prazo)
    setCarencia(novo.carencia)
    setPrimeira('')
    setEmissaoHoje(cgToday())
    setPraca(novo.praca)
    setRevisaoPreset(n => n + 1)
    limparResultado()
  }

  function emissaoConferida() {
    const hojeLocal = cgToday()
    if (hojeLocal !== emissaoHoje) {
      setEmissaoHoje(hojeLocal)
      limparResultado()
      throw new Error('A data de emissão mudou. Revise as novas datas e os dias úteis antes de simular novamente.')
    }
    return emissaoHoje
  }

  function simular(event) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    limparFlex()
    setResultado(null)
    setRisco('')
    try {
      const emissao = emissaoConferida()
      const datas = cprVencimentos({ emissao, prazo, carencia, primeira, praca })
      if (!datas.ok) throw new Error(datas.error)
      const spreadMensal = entradaCpr(f.get('cpr-di-spread'))
      const calendarios = paymentCalendars(pracaCalendars(praca))
      const taxasCdi = Object.fromEntries(periodosCdi.map(p => [p.ano, entradaCpr(f.get('cpr-cdi-ano-' + p.ano))]))
      const entrada = {
        emissao, principal: entradaValorCpr(f.get('cpr-emissao')), despesas: entradaValorCpr(f.get('cpr-despesas')),
        baseAmort: 'igual', modalidade, baseDias: CPR_BASE_PREFIXADA, spreadExp360: true,
        taxaPre: modalidade === 'pre' ? cprTaxaAnualDeMensal(f.get('cpr-pre')) : '',
        diAnual: entradaCpr(f.get('cpr-cenario-di')), percentualDi: entradaCpr(f.get('cpr-di')),
        spreadDi: spreadMensal ? cprTaxaAnualDeMensal(spreadMensal) : '',
        parcelas: datas.vencimentos.map(({ data }, i) => ({ data,
          ...(porPeriodo ? trechosCdiCpr({
            de: i ? datas.vencimentos[i - 1].data : emissao, ate: data, periodos: periodosCdi, calendarios,
            diasInformados: f.get('cpr-du-' + i), taxaDoPeriodo: p => taxasCdi[p.ano],
            indice: i + 1,
          }) : { diasUteis: f.get('cpr-du-' + i) }) })),
      }
      const calculo = simularCpr(entrada)
      setResultado(calculo)
      setCotacaoBase({ entradaBase: entrada, calculo, calendarios, periodos: periodosCdi, taxasCdi })
    } catch (erro) { setRisco(erro.message) }
  }

  function aplicarAjusteCpr(indice, valores) {
    try {
      emissaoConferida()
      if (!cotacaoBase) throw new Error('Simule novamente antes de ajustar as parcelas.')
      const ajustes = [...ajustesFlex.filter(a => a.indice !== indice), { indice, ...valores }]
      const candidato = ajustarVencimentosCpr({ ...cotacaoBase, ajustes })
      const calculo = simularCpr(candidato.entrada)
      setResultado(calculo)
      setAjustesFlex(ajustes)
      setAvisosFlex(candidato.avisos)
      setEditarFlex(null)
      setErroFlex('')
    } catch (erro) {
      if (cgToday() !== emissaoHoje) setRisco(erro.message)
      else setErroFlex(erro.message)
    }
  }

  function desfazerAjustesCpr() {
    if (!cotacaoBase) return
    setResultado(cotacaoBase.calculo)
    setAjustesFlex([])
    setEditarFlex(null)
    setErroFlex('')
    setAvisosFlex([])
  }

  function trocarCadastro(tabela, validoAte) {
    guardarFundingCpr(tabela, validoAte)
    setCadastro({ tabela, validoAte })
  }

  function calcularFunding(event) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    setResultadoFunding(null)
    setErroFunding('')
    try {
      if (funding === 'manual' && referenciaCopiada &&
          !referenciasFundingCpr(cadastro, cgToday()).some(v => v.id === referenciaCopiada.id && v.taxa === referenciaCopiada.taxa)) {
        throw new Error('A referência copiada não está mais vigente. Escolha outra ou informe o custo manualmente.')
      }
      const emissao = emissaoConferida()
      const datas = cprVencimentos({ emissao, prazo, carencia, primeira, praca })
      if (!datas.ok) throw new Error(datas.error)
      const prazoEmDias = (Date.parse(datas.vencimentos.at(-1).data) - Date.parse(emissao)) / 86400000
      setResultadoFunding(simularFunding({ origem: funding, direcao: apurar, emissao, prazo: prazoEmDias,
        vigencia: f.get('cpr-vigencia'), tabela: f.get('cpr-funding-tabela'), taxaFunding: entradaCpr(f.get('cpr-funding-taxa')),
        taxaComercial: entradaCpr(f.get(apurar === 'spread' ? 'cpr-taxa-comercial' : 'cpr-spread-comercial')) }))
    } catch (erro) { setErroFunding(erro.message) }
  }


  return <section className="cx bw calc-standard calc-workspace giro-screen cpr-cotacao" aria-labelledby="cpr-titulo">
    <div className="bw-heading calc-workspace-heading giro-header">
      <div className="calc-title-row"><CalcBack onBack={onBack} /><h2 id="cpr-titulo" className="cx-title"><span>Cotação de CPR Financeira</span></h2></div>
      <FundingColar idPrefix="cpr-funding" tabela={tabelaAtiva} validoAte={cadastro.validoAte} onTabela={trocarCadastro}
        onAbrir={() => {
          const agora = cgToday()
          setHojeFunding(agora)
          if (cadastro.validoAte && agora > cadastro.validoAte) setCadastro(carregarFundingCpr(agora))
        }}
        acaoExtra={(fechar, atalho) => <button type="button" className="giro-link" onClick={() => {
          setHojeFunding(cgToday())
          retornoFunding.current = atalho.current
          fechar()
          painelFunding.current?.showModal()
        }}>Calcular taxa ou spread</button>} />
    </div>
    <p className="cx-construcao" role="note"><strong>Simulação estimada.</strong> A tela abre com um exemplo fictício.</p>
    <div className="cpr-consultas">
      <CprConsultaNcm />
    </div>
    <details className="cpr-card">
      <summary>Quem pode emitir CPR? Entenda o enquadramento</summary>
      <p>A atividade, o produto e o emitente precisam ser conferidos. O NCM ajuda a identificar o produto, mas não confirma, por si só, a elegibilidade no banco.</p>
      <ol>
        <li><strong>Produção rural:</strong> produtos das atividades do art. 1º, § 2º, I; a legitimidade do produtor, da cooperativa ou da associação é tratada no art. 2º, I.</li>
        <li><strong>Beneficiamento ou primeira industrialização:</strong> produtos ainda previstos no art. 1º, § 2º, I. Quem emite nessa condição se enquadra no art. 2º, II.</li>
        <li><strong>Industrialização posterior:</strong> produtos da industrialização de que trata o art. 1º, § 2º, III. Somente com liquidação financeira.</li>
        <li><strong>Insumos e bens agrícolas:</strong> produção ou comercialização de insumos, máquinas, implementos agrícolas e equipamentos de armazenagem (art. 1º, § 2º, IV). Somente com liquidação financeira.</li>
      </ol>
      <p><strong>IOF:</strong> a simulação atual não inclui IOF. A lei prevê incidência para emitentes enquadrados no art. 2º, II (§ 2º do mesmo artigo). Não use o resultado sem IOF como cotação desses casos.</p>
      <p><a href="https://www.planalto.gov.br/ccivil_03/leis/l8929.htm" target="_blank" rel="noreferrer">Lei nº 8.929/1994</a> · <a href="https://portalunico.siscomex.gov.br/classif/#/sumario" target="_blank" rel="noreferrer">Consultar NCM oficial no Classif</a></p>
    </details>
    <div className="giro-flow cpr-layout">
    <form className="giro-form cpr-form" noValidate key={revisaoPreset} onSubmit={simular} onChange={event => {
      setResultadoFunding(null)
      setErroFunding('')
      if (!event.target.closest('details') || event.target.name?.startsWith('cpr-du-')) { limparFlex(); setResultado(null); setRisco('') }
    }}>
        <fieldset className="giro-card" aria-labelledby="cpr-demanda">
          <legend id="cpr-demanda">{step(1, 'Demanda do cliente')}</legend>
          <div className="cpr-exemplos" role="group" aria-label="Carregar exemplo fictício de CPR">
            <button type="button" className="giro-link" onClick={() => carregarExemplo('pre')}>Carregar exemplo pré</button>{' '}
            <button type="button" className="giro-link" onClick={() => carregarExemplo('di-periodo')}>Carregar exemplo pós</button>
          </div>
          <p className="muted">Os exemplos substituem os campos da cotação com dados fictícios. Revise os valores e clique em Simular CPR.</p>
          <div className="cpr-fields cpr-demanda-fields">
            <Campo id="cpr-emissao" texto="Valor de emissão (R$)"><ValorCpr id="cpr-emissao" inicial={preset.principal} /></Campo>
            <Campo id="cpr-prazo" texto="Prazo total (meses)"><input id="cpr-prazo" type="number" min="1" max="600" step="1" inputMode="numeric" value={prazo} onChange={e => setPrazo(e.target.value)} /></Campo>
            <Campo id="cpr-carencia" texto="Carência (meses)"><input id="cpr-carencia" type="number" min="0" step="1" inputMode="numeric" value={carencia} onChange={e => setCarencia(e.target.value)} /></Campo>
            <Campo id="cpr-data" texto="Data de emissão"><input id="cpr-data" type="date" readOnly value={emissaoHoje} /></Campo>
            <Campo id="cpr-praca" texto="Praça do contrato"><PracaContratoBusca id="cpr-praca" value={praca} onChange={value => { setPraca(value); limparResultado() }} /></Campo>
            <Campo id="cpr-primeira" texto="Primeiro vencimento (opcional)"><input id="cpr-primeira" type="date" value={primeira} onChange={e => setPrimeira(e.target.value)} aria-describedby="cpr-vencimento-previsto" /></Campo>
          </div>
          <div id="cpr-vencimento-previsto" aria-live="polite">
            {agenda.ok && primeira && primeira !== agenda.vencimentos[0].data && (
              <p className="giro-error cpr-vencimento-ajuste">{dataLonga(primeira)} não é dia útil. Vencimento ajustado para {dataLonga(agenda.vencimentos[0].data)}.</p>
            )}
            <p className={agenda.ok ? undefined : 'giro-error'}>{agenda.ok
              ? `1º vencimento: ${dataLonga(agenda.vencimentos[0].data)} · ${agenda.vencimentos.length} ${agenda.vencimentos.length === 1 ? 'parcela' : 'parcelas'}`
              : agenda.error}</p>
          </div>
          {usaDU && agenda.ok && (porPeriodo ? <details>
            <summary>Revisar dias úteis por parcela</summary>
            <p>Em branco, use os dias úteis do calendário da praça. Se uma parcela cruzar anos, o total informado precisa ser igual ao calendário.</p>
            {agenda.vencimentos.map(({ data }, i) => <fieldset className="cpr-evento" key={modalidade + ':' + (i ? agenda.vencimentos[i - 1].data : emissaoHoje) + ':' + i + ':' + data}>
              <legend>Parcela {i + 1} · {dataLonga(data)}</legend>
              <div className="cpr-fields">
                <Campo id={'cpr-du-' + i} texto="Dias úteis no intervalo"><input id={'cpr-du-' + i} type="number" min={1} max={756} step={1} inputMode="numeric" defaultValue={porPeriodo ? '' : diasUteisExemplo(data, i)} /></Campo>
              </div>
            </fieldset>)}
          </details> : <>
            <h4>Dados do CDI por parcela</h4>
            <p>Confira os dias úteis de cada período. O exemplo usa dias úteis financeiros nacionais como estimativa, sem os feriados da cidade.</p>
            {agenda.vencimentos.map(({ data }, i) => <fieldset className="cpr-evento" key={modalidade + ':' + (i ? agenda.vencimentos[i - 1].data : emissaoHoje) + ':' + i + ':' + data}>
              <legend>Parcela {i + 1} · {dataLonga(data)}</legend>
              <div className="cpr-fields">
                <Campo id={'cpr-du-' + i} texto="Dias úteis no intervalo"><input id={'cpr-du-' + i} type="number" min={1} max={756} step={1} inputMode="numeric" defaultValue={porPeriodo ? '' : diasUteisExemplo(data, i)} /></Campo>
              </div>
            </fieldset>)}
          </>)}
        </fieldset>
        <fieldset className="giro-card" aria-labelledby="cpr-encargos">
          <legend id="cpr-encargos">{step(2, 'Encargos')}</legend>
          <div className="cpr-fields">
            <Campo id="cpr-modalidade" texto="Modalidade"><select id="cpr-modalidade" value={modalidade} onChange={e => setModalidade(e.target.value)}><option value="pre">Prefixada</option><option value="di">Pós-fixada em DI (cenário único)</option><option value="di-periodo">Pós-fixada em CDI por período</option></select></Campo>
            {porPeriodo ? <p>Informe um CDI de cenário por ano da operação.</p> : usaDU ? <p>Use um CDI de cenário para toda a operação.</p> : null}
          </div>
          {periodosCdi.length > 0 && <div className="cx-field fm-projecao">
            <span className="cx-label" id="cpr-cdi-projecao">CDI projetado por ano da operação (% a.a.)</span>
            <div className="fm-proj-anos" role="group" aria-labelledby="cpr-cdi-projecao">
              {periodosCdi.map(p => <label className="fm-proj-ano" key={p.id}>
                <span>Ano {p.ano}{p.parcial ? ' (parcial)' : ''}</span>
                <DecimalCpr id={'cpr-cdi-ano-' + p.ano} name={'cpr-cdi-ano-' + p.ano}
                  inicial={demonstracaoPos ? preset.diAnual : ''} />
                <span>{dataLonga(p.de)} a {dataLonga(p.ate)}</span>
              </label>)}
            </div>
            <p className="cx-hint">Projeção manual em % a.a. As taxas não são cotações de mercado.</p>
          </div>}
          <div className="giro-costs cpr-encargos">
            <div className="giro-cost-head" aria-hidden="true"><span>Encargo</span><span>Valor</span><span>Como paga</span></div>
            {modalidade === 'pre' ? <Encargo key="pre" id="cpr-pre" texto="Taxa prefixada" unidade="% a.m." momento="Nas parcelas"><DecimalCpr id="cpr-pre" inicial={preset.taxaPreMensal} /></Encargo> : porPeriodo ? <Encargo key="spread360" id="cpr-di-spread" texto="Spread contratual sobre o CDI" unidade="% a.m." momento="Nas parcelas"><DecimalCpr id="cpr-di-spread" inicial={preset.spreadMensal} /></Encargo> : <>
              <Encargo id="cpr-cenario-di" texto="DI anual do cenário" unidade="% a.a." momento="Referência"><DecimalCpr id="cpr-cenario-di" /></Encargo>
              <Encargo id="cpr-di" texto="Percentual do DI" unidade="%" momento="Nas parcelas"><DecimalCpr id="cpr-di" /></Encargo>
              <Encargo id="cpr-di-spread" texto="Spread contratual sobre o DI" unidade="% a.m." momento="Nas parcelas"><DecimalCpr id="cpr-di-spread" /></Encargo>
            </>}
            <div className="giro-cost giro-cost-rate cpr-encargo">
              <label className="giro-cost-label" htmlFor="cpr-despesas">Despesas na contratação<span className="sr-only"> (R$)</span></label>
              <ValorCpr id="cpr-despesas" name="cpr-despesas" inicial={preset.despesas} />
              <span className="giro-cost-fixed">Na liberação</span>
            </div>
          </div>
          <p id="cpr-iof" className="cpr-iof-nota"><strong>IOF:</strong> Não calculado nesta simulação. Isso não confirma isenção. Há previsão de incidência para emitentes enquadrados no art. 2º, II.</p>
        </fieldset>
      <button type="submit" className="giro-simulate">Simular CPR</button>
    </form>
    <div className="rt-outcome giro-outcome calc-result-shell" aria-live="polite">
      <Resultado id="cpr-resultado" number={3} className="giro-result" title="Resultado">
        <p>Custo efetivo estimado pelas datas, pelo valor líquido recebido e pelas parcelas da simulação. O IOF fica fora. Para CET ou CETCR, consulte a cotação oficial.</p>
        {risco && <p role="alert">{risco}</p>}
        <Respostas items={[
          { question: 'Quanto custa', help: <CalculatorHelp title="Custo efetivo estimado">{cetExplica('cpr')}</CalculatorHelp>, value: resultado ? mostrarTaxa(resultado.custoAnual, 'a.a.') : '—', note: 'Custo efetivo estimado ao ano', main: true },
          { question: 'Custo efetivo estimado ao mês', value: resultado ? mostrarTaxa(resultado.custoMensal, 'a.m.') : '—' },
          { question: 'Quanto entra no caixa', value: resultado ? reais.format(resultado.liquido) : '—', note: 'Valor líquido' },
          { question: 'Quanto paga no total', value: resultado ? reais.format(resultado.total) : '—', note: 'Total a pagar' },
        ]} />
      </Resultado>
    </div>
    </div>
    {resultado ? <details className="giro-installments">
      <summary>Ver parcelas</summary>
      {ajustesFlex.length > 0 && <p><button type="button" className="giro-link" onClick={desfazerAjustesCpr}>Desfazer ajustes</button></p>}
      {avisosFlex.length > 0 && <div aria-live="polite">{avisosFlex.map(aviso => <p key={aviso} className={aviso.includes('não é dia útil') ? 'giro-error' : 'cx-hint'}>{aviso}</p>)}</div>}
      <div className="giro-table-scroll" tabIndex={0} aria-label="Cronograma de parcelas">
        <table>
          <thead><tr>{['Vencimento', 'Parcela', 'Juros', 'Amortização', 'Saldo', 'Ajuste'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{resultado.parcelas.map((p, i) => <Fragment key={i}>
            <tr>
              <th scope="row">{dataLonga(p.data)}{p.editada && <small> · ajustada</small>}</th>
              <td>{reais.format(p.total)}</td>
              <td>{reais.format(p.juros)}{p.jurosManuais && <small> · informados</small>}
                {p.carregoNovo > 0 && <small> · Carregados: {reais.format(p.carregoNovo)}</small>}
                {p.carregoAnteriorPago > 0 && <small> · De parcelas anteriores: {reais.format(p.carregoAnteriorPago)}</small>}
              </td>
              <td>{reais.format(p.amortizacao)}</td><td>{reais.format(p.saldo)}</td>
              <td><button type="button" className="giro-link" aria-label={`Ajustar parcela ${i + 1}`} aria-expanded={editarFlex === i}
                onClick={() => { setErroFlex(''); setEditarFlex(editarFlex === i ? null : i) }}>Ajustar</button></td>
            </tr>
            {editarFlex === i && <CprFlexEditor parcela={p} indice={i + 1} intermediaria={i > 0 && i < resultado.parcelas.length - 1} colSpan={6}
              ajusteAtual={ajustesFlex.find(a => a.indice === i)} onAplicar={valores => aplicarAjusteCpr(i, valores)} onCancelar={() => { setErroFlex(''); setEditarFlex(null) }} erro={erroFlex} />}
          </Fragment>)}</tbody>
        </table>
      </div>
    </details> : <button className="giro-installments giro-installments-disabled" type="button" disabled>Ver parcelas</button>}
    <dialog id="cpr-funding-calculo" className="fi-help-dialog cpr-funding-dialog" ref={painelFunding} aria-labelledby="cpr-funding-calculo-titulo" onClose={() => retornoFunding.current?.focus()}>
      <h3 id="cpr-funding-calculo-titulo">Calcular taxa ou spread</h3>
      <form onSubmit={calcularFunding} onChange={() => { setResultadoFunding(null); setErroFunding('') }}>
          <p>Funding é o custo de captação. O spread comercial é separado do spread sobre o DI. A tabela usa o prazo da cotação original, sem ajustes nas parcelas.</p>
          <div className="cpr-fields">
            <Campo id="cpr-funding" texto="Origem do funding"><select id="cpr-funding" value={funding} onChange={e => setFunding(e.target.value)}><option value="manual">Informar manualmente</option><option value="tabela">Colar tabela própria</option></select></Campo>
            {funding === 'tabela' && <Campo id="cpr-vigencia" texto="Tabela válida até"><input id="cpr-vigencia" type="date" /></Campo>}
            {funding === 'manual' ? <>
              {taxasDisponiveis.length > 0 && <Campo id="cpr-funding-referencia" texto="Copiar taxa da tabela para o campo abaixo">
                <select id="cpr-funding-referencia" value="" onChange={e => {
                  const linha = referenciasFundingCpr(cadastro, cgToday()).find(v => v.id === e.target.value)
                  setReferenciaCopiada(linha ?? null)
                  setCustoManual(linha ? precisaoFunding.format(linha.taxa) : '')
                }}>
                  <option value="">Escolha uma referência. Não há ajuste automático de prazo.</option>
                  {taxasDisponiveis.map(v => <option key={v.id} value={v.id}>{v.meses} meses · {taxaExibida(v.taxa)} a.a. · {v.label}</option>)}
                </select>
              </Campo>}
              <Campo id="cpr-funding-taxa" texto="Custo de funding (% a.a.)"><input id="cpr-funding-taxa" inputMode="decimal" autoComplete="off" value={custoManual} onChange={e => { setReferenciaCopiada(null); setCustoManual(e.target.value) }} onBlur={e => setCustoManual(formatarDecimalCpr(e.target.value))} /></Campo>
            </> :
              <Campo id="cpr-funding-tabela" texto="Tabela de funding"><textarea id="cpr-funding-tabela" rows={4} placeholder="Ex.: 365;12,00 (dias corridos;taxa anual)" spellCheck={false} /></Campo>}
            <Campo id="cpr-apurar" texto="O que deseja apurar?"><select id="cpr-apurar" value={apurar} onChange={e => setApurar(e.target.value)}><option value="spread">Informar taxa e apurar spread</option><option value="taxa">Informar spread e apurar taxa</option></select></Campo>
            {apurar === 'spread' ? <Campo key="taxa" id="cpr-taxa-comercial" texto="Taxa comercial informada (% a.a.)"><DecimalCpr id="cpr-taxa-comercial" /></Campo> :
              <Campo key="spread" id="cpr-spread-comercial" texto="Spread comercial informado (% a.a.)"><DecimalCpr id="cpr-spread-comercial" /></Campo>}
          </div>
          <div className="cdc-funding-acoes">
            <button className="giro-simulate" type="submit">Calcular funding</button>
            <button type="button" className="fi-help-close" onClick={() => painelFunding.current?.close()}>Fechar</button>
          </div>
          {erroFunding && <p role="alert">{erroFunding}</p>}
          {resultadoFunding && <p role="status">{resultadoFunding.direcao === 'taxa' ? 'Taxa comercial estimada' : 'Spread comercial estimado'}: <strong>{mostrarTaxa(resultadoFunding.resultado, 'a.a.')}</strong></p>}
        </form>
    </dialog>
  </section>
}
