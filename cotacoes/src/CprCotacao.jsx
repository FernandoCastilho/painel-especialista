import { cloneElement, useRef, useState } from 'react'
import CalcBack from './CalcBack.jsx'
import MoneyInput from './MoneyInput.jsx'
import { formatMoneyText } from './moneyInput.js'
import { Respostas, Resultado, step } from './Roteiro.jsx'
import { entradaCpr, entradaValorCpr, formatarDecimalCpr } from './cprNumeros.js'
import './CapitalDeGiro.css'
import { simularCpr, simularFunding } from './cprSimulation.js'
import CprConsultaNcm from './CprConsultaNcm.jsx'
import './CprCotacao.css'
import FundingColar from './FundingColar.jsx'
import { carregarFundingCpr, guardarFundingCpr, referenciasFundingCpr } from './cprFundingTabela.js'
import { cgToday } from './contaGarantida.js'

function ValorCpr({ id, name }) {
  const [valor, setValor] = useState('')
  return <MoneyInput id={id} name={name} value={valor} onChange={setValor} onBlur={e => { if (/^\d+\.\d{1,2}$/.test(e.target.value)) setValor(formatMoneyText(e.target.value.replace('.', ','))) }} />
}

function DecimalCpr({ id, name }) {
  const [valor, setValor] = useState('')
  return <input id={id} name={name} inputMode="decimal" autoComplete="off" value={valor} onChange={e => setValor(e.target.value)} onBlur={e => setValor(formatarDecimalCpr(e.target.value))} />
}

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const mostrarTaxa = (n, unidade) => percentual.format(n) + '% ' + unidade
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
  const [emitente, setEmitente] = useState('')
  const [modalidade, setModalidade] = useState('pre')
  const [funding, setFunding] = useState('manual')
  const painelFunding = useRef(null)
  const formularioCpr = useRef(null)
  const [cadastro, setCadastro] = useState(() => carregarFundingCpr(cgToday()))
  const [custoManual, setCustoManual] = useState('')
  const [referenciaCopiada, setReferenciaCopiada] = useState(null)
  const retornoFunding = useRef(null)
  const [hoje, setHojeFunding] = useState(cgToday)
  const tabelaAtiva = cadastro.validoAte && hoje <= cadastro.validoAte ? cadastro.tabela : null
  const taxasDisponiveis = referenciasFundingCpr(cadastro, hoje)
  const [apurar, setApurar] = useState('spread')
  const [parcelas, setParcelas] = useState([1])
  const [proxima, setProxima] = useState(2)
  const [baseDias, setBaseDias] = useState('')
  const [baseAmort, setBaseAmort] = useState('')
  const [resultado, setResultado] = useState(null)
  const [risco, setRisco] = useState('')
  const [resultadoFunding, setResultadoFunding] = useState(null)
  const [erroFunding, setErroFunding] = useState('')
  const porPeriodo = modalidade === 'di-periodo'
  const usaDU = modalidade !== 'pre' || baseDias === '252'

  function limparResultado() {
    setResultado(null)
    setRisco('')
    setResultadoFunding(null)
    setErroFunding('')
  }

  function simular(event) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    setResultado(null)
    setRisco('')
    try {
      setResultado(simularCpr({
        emissao: f.get('cpr-data'), principal: entradaValorCpr(f.get('cpr-emissao')), despesas: entradaValorCpr(f.get('cpr-despesas')),
        baseAmort: f.get('cpr-base-amort'), modalidade, baseDias,
        taxaPre: entradaCpr(f.get('cpr-pre')), diAnual: entradaCpr(f.get('cpr-cenario-di')),
        percentualDi: entradaCpr(f.get('cpr-di')), spreadDi: entradaCpr(f.get('cpr-di-spread')),
        parcelas: parcelas.map(id => ({ data: f.get('cpr-venc-' + id),
          diasUteis: f.get('cpr-du-' + id), diAnual: entradaCpr(f.get('cpr-di-anual-' + id)), amortizacao: entradaCpr(f.get('cpr-amort-' + id)) })),
      }))
    } catch (erro) { setRisco(erro.message) }
  }

  function trocarCadastro(tabela, validoAte) {
    guardarFundingCpr(tabela, validoAte)
    setCadastro({ tabela, validoAte })
  }

  function calcularFunding(event) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    const operacao = new FormData(formularioCpr.current)
    const emissao = operacao.get('cpr-data')
    const final = operacao.get('cpr-venc-' + parcelas.at(-1))
    const prazo = (Date.parse(final) - Date.parse(emissao)) / 86400000
    setResultadoFunding(null)
    setErroFunding('')
    try {
      if (funding === 'manual' && referenciaCopiada &&
          !referenciasFundingCpr(cadastro, cgToday()).some(v => v.id === referenciaCopiada.id && v.taxa === referenciaCopiada.taxa)) {
        throw new Error('A referência copiada não está mais vigente. Escolha outra ou informe o custo manualmente.')
      }
      setResultadoFunding(simularFunding({ origem: funding, direcao: apurar, emissao, prazo,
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
    <p className="cx-construcao" role="note"><strong>Simulação estimada.</strong> Use valores fictícios.</p>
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
    <form className="giro-form cpr-form" noValidate ref={formularioCpr} onSubmit={simular} onChange={event => {
      setResultadoFunding(null)
      setErroFunding('')
      if (!event.target.closest('details')) { setResultado(null); setRisco('') }
    }}>
        <fieldset className="giro-card" aria-labelledby="cpr-demanda">
          <legend id="cpr-demanda">{step(1, 'Demanda do cliente')}</legend>
          <div className="cpr-fields cpr-demanda-fields">
            <Campo id="cpr-emissao" texto="Valor de emissão (R$)"><ValorCpr id="cpr-emissao" /></Campo>
            <Campo id="cpr-emitente" texto="Tipo de emitente ou atividade"><select id="cpr-emitente" value={emitente} onChange={event => setEmitente(event.target.value)}>
              <option value="">Selecione</option>
              <optgroup label="Produção rural (art. 2º, I)">
                <option value="produtor-pf">Produtor rural PF</option>
                <option value="produtor-pj">Produtor rural PJ</option>
                <option value="cooperativa">Cooperativa agropecuária</option>
                <option value="associacao">Associação de produtores rurais</option>
              </optgroup>
              <option value="primeira">Beneficiamento ou primeira industrialização (art. 2º, II)</option>
              <option value="posterior">Industrialização posterior (art. 1º, § 2º, III)</option>
              <option value="insumos">Insumos, máquinas e equipamentos agrícolas (art. 1º, § 2º, IV)</option>
              <option value="outro">Outro emitente a verificar</option>
            </select></Campo>
            <Campo id="cpr-data" texto="Data de emissão"><input id="cpr-data" type="date" /></Campo>
            <Campo id="cpr-base-amort" texto="Base da amortização"><select id="cpr-base-amort" value={baseAmort} onChange={event => setBaseAmort(event.target.value)}><option value="">A confirmar no contrato</option><option value="emissao">Valor de emissão</option><option value="saldo">Saldo remanescente</option><option value="igual">Amortização em valores iguais</option></select></Campo>
          </div>
          <h4>Vencimentos e amortizações</h4>
          {baseAmort === 'igual' && <p>O principal é dividido pelo número de parcelas. Os centavos restantes entram na última. Os juros variam conforme o saldo e o período.</p>}
          {parcelas.map((id, index) => <fieldset className="cpr-evento" key={id}>
            <legend>Parcela {index + 1}</legend>
            <div className="cpr-fields">
              <Campo id={'cpr-venc-' + id} texto="Vencimento"><input id={'cpr-venc-' + id} type="date" /></Campo>
              <Campo id={'cpr-amort-' + id} texto="Amortização (%)" oculto={baseAmort === 'igual'}><DecimalCpr id={'cpr-amort-' + id} /></Campo>
              {porPeriodo && <Campo id={'cpr-di-anual-' + id} texto="CDI anual no período (% a.a.)"><DecimalCpr id={'cpr-di-anual-' + id} /></Campo>}
              {usaDU && <Campo id={'cpr-du-' + id} texto="Dias úteis no intervalo"><input id={'cpr-du-' + id} type="number" min={1} max={756} step={1} inputMode="numeric" /></Campo>}
            </div>
            {parcelas.length > 1 && <button type="button" aria-label={'Remover parcela ' + (index + 1)} onClick={() => { limparResultado(); setParcelas(parcelas.filter(item => item !== id)) }}>Remover</button>}
          </fieldset>)}
          <button type="button" className="cpr-acao cpr-adicionar" onClick={() => { limparResultado(); setParcelas([...parcelas, proxima]); setProxima(proxima + 1) }}>Adicionar parcela</button>
        </fieldset>
        <fieldset className="giro-card" aria-labelledby="cpr-encargos">
          <legend id="cpr-encargos">{step(2, 'Encargos')}</legend>
          <div className="cpr-fields">
            <Campo id="cpr-modalidade" texto="Modalidade"><select id="cpr-modalidade" value={modalidade} onChange={e => setModalidade(e.target.value)}><option value="pre">Prefixada</option><option value="di">Pós-fixada em DI (cenário único)</option><option value="di-periodo">Pós-fixada: CDI por período e spread Exp360</option></select></Campo>
            {modalidade === 'pre' ? <Campo id="cpr-dias" texto="Base de contagem"><select id="cpr-dias" value={baseDias} onChange={e => setBaseDias(e.target.value)}><option value="">Selecione</option><option value="252">252 dias úteis</option><option value="360">360 dias corridos</option><option value="365">365 dias corridos</option></select></Campo> : porPeriodo ? <p>Projeção manual: informe o CDI anual por parcela. A simulação usa 100% do CDI em dias úteis (base 252) e spread exponencial em dias corridos (base 360).</p> : <p>Base: 252 dias úteis informados. O DI é um cenário manual constante, não uma projeção oficial.</p>}
          </div>
          <div className="giro-costs cpr-encargos">
            <div className="giro-cost-head" aria-hidden="true"><span>Encargo</span><span>Valor</span><span>Como paga</span></div>
            {modalidade === 'pre' ? <Encargo key="pre" id="cpr-pre" texto="Taxa prefixada" unidade="% a.a." momento="Nas parcelas"><DecimalCpr id="cpr-pre" /></Encargo> : porPeriodo ? <Encargo key="spread360" id="cpr-di-spread" texto="Spread Exp360" unidade="% a.a." momento="Nas parcelas"><DecimalCpr id="cpr-di-spread" /></Encargo> : <>
              <Encargo id="cpr-cenario-di" texto="DI anual do cenário" unidade="% a.a." momento="Referência"><DecimalCpr id="cpr-cenario-di" /></Encargo>
              <Encargo id="cpr-di" texto="Percentual do DI" unidade="%" momento="Nas parcelas"><DecimalCpr id="cpr-di" /></Encargo>
              <Encargo id="cpr-di-spread" texto="Spread contratual sobre o DI" unidade="% a.a." momento="Nas parcelas"><DecimalCpr id="cpr-di-spread" /></Encargo>
            </>}
            <div className="giro-cost giro-cost-rate cpr-encargo">
              <label className="giro-cost-label" htmlFor="cpr-despesas">Despesas na contratação<span className="sr-only"> (R$)</span></label>
              <ValorCpr id="cpr-despesas" name="cpr-despesas" />
              <span className="giro-cost-fixed">Na liberação</span>
            </div>
          </div>
          <p id="cpr-iof" className="cpr-iof-nota"><strong>IOF:</strong> {emitente === 'primeira' || emitente === 'posterior' || emitente === 'insumos' ? 'Não calculado. Há previsão de incidência para emitentes enquadrados no art. 2º, II. Confira o enquadramento antes de usar a simulação.' : 'Não calculado nesta simulação. Isso não confirma isenção.'}</p>
        </fieldset>
      <button type="submit" className="giro-simulate">Simular CPR</button>
    </form>
    <div className="rt-outcome giro-outcome calc-result-shell" aria-live="polite">
      <Resultado id="cpr-resultado" number={3} className="giro-result" title="Resultado">
        <p>Custo estimado sem IOF. Não equivale ao CET ou CETCR.</p>
        {risco && <p role="alert">{risco}</p>}
        <Respostas items={[
          { question: 'Quanto custa', value: resultado ? mostrarTaxa(resultado.custoAnual, 'a.a.') : '—', note: 'Custo efetivo estimado ao ano', main: true },
          { question: 'Custo efetivo estimado ao mês', value: resultado ? mostrarTaxa(resultado.custoMensal, 'a.m.') : '—' },
          { question: 'Quanto entra no caixa', value: resultado ? reais.format(resultado.liquido) : '—', note: 'Valor líquido' },
          { question: 'Quanto paga no total', value: resultado ? reais.format(resultado.total) : '—', note: 'Total a pagar' },
        ]} />
      </Resultado>
    </div>
    </div>
    {resultado ? <details className="giro-installments">
      <summary>Ver parcelas</summary>
      <div className="giro-table-scroll" tabIndex={0} aria-label="Cronograma de parcelas">
        <table>
          <thead><tr>{['Vencimento', 'Parcela', 'Juros', 'Amortização', 'Saldo'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{resultado.parcelas.map(p => <tr key={p.data}>
            <th scope="row">{p.data.split('-').reverse().join('/')}</th>
            <td>{reais.format(p.total)}</td><td>{reais.format(p.juros)}</td><td>{reais.format(p.amortizacao)}</td><td>{reais.format(p.saldo)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details> : <button className="giro-installments giro-installments-disabled" type="button" disabled>Ver parcelas</button>}
    <dialog id="cpr-funding-calculo" className="fi-help-dialog cpr-funding-dialog" ref={painelFunding} aria-labelledby="cpr-funding-calculo-titulo" onClose={() => retornoFunding.current?.focus()}>
      <h3 id="cpr-funding-calculo-titulo">Calcular taxa ou spread</h3>
      <form onSubmit={calcularFunding} onChange={() => { setResultadoFunding(null); setErroFunding('') }}>
          <p>Funding é o custo de captação. O spread comercial é separado do spread sobre o DI.</p>
          <div className="cpr-fields">
            <Campo id="cpr-funding" texto="Origem do funding"><select id="cpr-funding" value={funding} onChange={e => setFunding(e.target.value)}><option value="manual">Informar manualmente</option><option value="tabela">Colar tabela própria</option></select></Campo>
            {funding === 'tabela' && <Campo id="cpr-vigencia" texto="Tabela válida até"><input id="cpr-vigencia" type="date" /></Campo>}
            {funding === 'manual' ? <>
              {taxasDisponiveis.length > 0 && <Campo id="cpr-funding-referencia" texto="Copiar taxa da tabela para o campo abaixo">
                <select id="cpr-funding-referencia" value="" onChange={e => {
                  const linha = referenciasFundingCpr(cadastro, cgToday()).find(v => v.id === e.target.value)
                  setReferenciaCopiada(linha ?? null)
                  setCustoManual(linha ? formatarDecimalCpr(linha.taxa.toFixed(8)) : '')
                }}>
                  <option value="">Escolha uma referência. Não há ajuste automático de prazo.</option>
                  {taxasDisponiveis.map(v => <option key={v.id} value={v.id}>{v.meses} meses · {precisaoFunding.format(v.taxa)}% a.a. · {v.label}</option>)}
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
          {resultadoFunding && <p role="status">{resultadoFunding.direcao === 'taxa' ? 'Taxa comercial estimada' : 'Spread comercial estimado'}: <strong>{precisaoFunding.format(resultadoFunding.resultado) + '% a.a.'}</strong></p>}
        </form>
    </dialog>
  </section>
}
