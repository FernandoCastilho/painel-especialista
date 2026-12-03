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
import PracaContratoBusca from './PracaContratoBusca.jsx'
import { cgToday } from './contaGarantida.js'
import { PRACA_PADRAO } from './pracaContrato.js'
import { cprTaxaAnualDeMensal, cprVencimentos, CPR_BASE_PREFIXADA } from './cprEntradas.js'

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

function Campo({ id, texto, children }) {
  return <div className="giro-field cpr-campo"><label htmlFor={id}>{texto}</label>{cloneElement(children, { name: id })}</div>
}

export default function CprCotacao({ onBack }) {
  const [emitente, setEmitente] = useState('')
  const [modalidade, setModalidade] = useState('pre')
  const [funding, setFunding] = useState('manual')
  const painelFunding = useRef(null)
  const atalhoFunding = useRef(null)
  const [apurar, setApurar] = useState('spread')
  const [prazo, setPrazo] = useState('1')
  const [carencia, setCarencia] = useState('0')
  const [primeira, setPrimeira] = useState('')
  const [praca, setPraca] = useState(PRACA_PADRAO)
  const [resultado, setResultado] = useState(null)
  const [risco, setRisco] = useState('')
  const [resultadoFunding, setResultadoFunding] = useState(null)
  const [erroFunding, setErroFunding] = useState('')
  const porPeriodo = modalidade === 'di-periodo'
  const usaDU = modalidade !== 'pre'
  const emissaoHoje = cgToday()
  const agenda = cprVencimentos({ emissao: emissaoHoje, prazo, carencia, primeira, praca })
  const dataLonga = data => data.split('-').reverse().join('/')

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
      const emissao = cgToday()
      const datas = cprVencimentos({ emissao, prazo, carencia, primeira, praca })
      if (!datas.ok) throw new Error(datas.error)
      const spreadMensal = entradaCpr(f.get('cpr-di-spread'))
      setResultado(simularCpr({
        emissao, principal: entradaValorCpr(f.get('cpr-emissao')), despesas: entradaValorCpr(f.get('cpr-despesas')),
        baseAmort: 'igual', modalidade, baseDias: CPR_BASE_PREFIXADA,
        taxaPre: modalidade === 'pre' ? cprTaxaAnualDeMensal(f.get('cpr-pre')) : '', diAnual: entradaCpr(f.get('cpr-cenario-di')),
        percentualDi: entradaCpr(f.get('cpr-di')), spreadDi: spreadMensal ? cprTaxaAnualDeMensal(spreadMensal) : '',
        parcelas: datas.vencimentos.map(({ data }, i) => ({ data,
          diasUteis: f.get('cpr-du-' + i), diAnual: entradaCpr(f.get('cpr-di-anual-' + i)) })),
      }))
    } catch (erro) { setRisco(erro.message) }
  }

  function calcularFunding(event) {
    event.preventDefault()
    const f = new FormData(event.currentTarget)
    setResultadoFunding(null)
    setErroFunding('')
    try {
      const emissao = cgToday()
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
      <span className="fi-help cpr-funding-trigger">
        <button type="button" ref={atalhoFunding} onClick={() => painelFunding.current?.showModal()} aria-haspopup="dialog" aria-controls="cpr-funding-config" aria-label="Funding e spread comercial" title="Funding e spread comercial">!</button>
      </span>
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
    <form className="giro-form cpr-form" noValidate onSubmit={simular} onChange={limparResultado}>
        <fieldset className="giro-card" aria-labelledby="cpr-demanda">
          <legend id="cpr-demanda">{step(1, 'Demanda do cliente')}</legend>
          <div className="cpr-fields">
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
            <Campo id="cpr-prazo" texto="Prazo total (meses)"><input id="cpr-prazo" type="number" min="1" max="600" step="1" inputMode="numeric" value={prazo} onChange={event => setPrazo(event.target.value)} /></Campo>
            <Campo id="cpr-carencia" texto="Carência (meses)"><input id="cpr-carencia" type="number" min="0" step="1" inputMode="numeric" value={carencia} onChange={event => setCarencia(event.target.value)} /></Campo>
            <Campo id="cpr-data" texto="Data de emissão"><input id="cpr-data" type="date" readOnly value={emissaoHoje} /></Campo>
            <Campo id="cpr-praca" texto="Praça do contrato"><PracaContratoBusca id="cpr-praca" value={praca} onChange={value => { setPraca(value); limparResultado() }} /></Campo>
            <Campo id="cpr-primeira" texto="Primeiro vencimento (opcional)"><input id="cpr-primeira" type="date" value={primeira} onChange={event => setPrimeira(event.target.value)} aria-describedby="cpr-vencimento-previsto" /></Campo>
          </div>
          <p id="cpr-vencimento-previsto">{agenda.ok
            ? `1º vencimento: ${dataLonga(agenda.vencimentos[0].data)} · ${agenda.vencimentos.length} ${agenda.vencimentos.length === 1 ? 'parcela' : 'parcelas'}`
            : agenda.error}</p>
          {agenda.ok && <p>Vencimentos no próximo dia útil da praça. O principal é dividido entre as parcelas, com o saldo de centavos na última.</p>}
          {usaDU && agenda.ok && <>
            <h4>Dados do DI por parcela</h4>
            <p>Informe os dias úteis pelo calendário do índice. Os feriados da praça ajustam o vencimento, não determinam os dias úteis do DI.</p>
            {agenda.vencimentos.map(({ data }, i) => <fieldset className="cpr-evento" key={i + ':' + data}>
              <legend>Parcela {i + 1} · {dataLonga(data)}</legend>
              <div className="cpr-fields">
                {porPeriodo && <Campo id={'cpr-di-anual-' + i} texto="CDI anual no período (% a.a.)"><DecimalCpr id={'cpr-di-anual-' + i} /></Campo>}
                <Campo id={'cpr-du-' + i} texto="Dias úteis no intervalo"><input id={'cpr-du-' + i} type="number" min={1} max={756} step={1} inputMode="numeric" /></Campo>
              </div>
            </fieldset>)}
          </>}
        </fieldset>
        <fieldset className="giro-card" aria-labelledby="cpr-encargos">
          <legend id="cpr-encargos">{step(2, 'Encargos')}</legend>
          <div className="cpr-fields">
            <Campo id="cpr-modalidade" texto="Modalidade"><select id="cpr-modalidade" value={modalidade} onChange={e => setModalidade(e.target.value)}><option value="pre">Prefixada</option><option value="di">Pós-fixada em DI (cenário único)</option><option value="di-periodo">Pós-fixada: CDI por período e spread Exp360</option></select></Campo>
            {porPeriodo ? <p>Cenário manual: 100% do CDI informado por parcela e spread contratual.</p> : usaDU ? <p>O DI é um cenário manual constante, não uma projeção oficial.</p> : null}
            {modalidade === 'pre' ? <Campo key="pre" id="cpr-pre" texto="Taxa prefixada (% a.m.)"><DecimalCpr id="cpr-pre" /></Campo> : porPeriodo ? <Campo key="spread360" id="cpr-di-spread" texto="Spread Exp360 (% a.m.)"><DecimalCpr id="cpr-di-spread" /></Campo> : <>
              <Campo id="cpr-cenario-di" texto="DI anual do cenário (% a.a.)"><DecimalCpr id="cpr-cenario-di" /></Campo>
              <Campo id="cpr-di" texto="Percentual do DI (%)"><DecimalCpr id="cpr-di" /></Campo>
              <Campo id="cpr-di-spread" texto="Spread contratual sobre o DI (% a.m.)"><DecimalCpr id="cpr-di-spread" /></Campo>
            </>}
            <Campo id="cpr-despesas" texto="Despesas na contratação (R$)"><ValorCpr id="cpr-despesas" /></Campo>
            <p id="cpr-iof" className="cpr-campo"><strong>IOF:</strong> {emitente === 'primeira' || emitente === 'posterior' || emitente === 'insumos' ? 'Não calculado. Há previsão de incidência para emitentes enquadrados no art. 2º, II. Confira o enquadramento antes de usar a simulação.' : 'Não calculado nesta simulação. Isso não confirma isenção.'}</p>
          </div>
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
    {resultado && <details className="giro-installments">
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
    </details>}
    <dialog id="cpr-funding-config" className="fi-help-dialog cpr-funding-dialog" ref={painelFunding} aria-labelledby="cpr-funding-titulo" onClose={() => atalhoFunding.current?.focus()}>
      <h3 id="cpr-funding-titulo">Funding e spread comercial</h3>
      <form className="cpr-funding-form" noValidate onSubmit={calcularFunding} onChange={() => { setResultadoFunding(null); setErroFunding('') }}>
        <p>Funding é o custo de captação. O spread comercial é separado do spread sobre o DI.</p>
        <div className="cpr-fields">
          <Campo id="cpr-funding" texto="Origem do funding"><select id="cpr-funding" value={funding} onChange={e => setFunding(e.target.value)}><option value="manual">Informar manualmente</option><option value="tabela">Colar tabela própria</option></select></Campo>
          {funding === 'tabela' && <Campo id="cpr-vigencia" texto="Tabela válida até"><input id="cpr-vigencia" type="date" /></Campo>}
          {funding === 'manual' ? <Campo id="cpr-funding-taxa" texto="Custo de funding (% a.a.)"><DecimalCpr id="cpr-funding-taxa" /></Campo> :
            <Campo id="cpr-funding-tabela" texto="Tabela de funding"><textarea id="cpr-funding-tabela" rows={4} placeholder="Ex.: 365;12,00 (dias corridos;taxa anual)" spellCheck={false} /></Campo>}
          <Campo id="cpr-apurar" texto="O que deseja apurar?"><select id="cpr-apurar" value={apurar} onChange={e => setApurar(e.target.value)}><option value="spread">Informar taxa e apurar spread</option><option value="taxa">Informar spread e apurar taxa</option></select></Campo>
          {apurar === 'spread' ? <Campo key="taxa" id="cpr-taxa-comercial" texto="Taxa comercial informada (% a.a.)"><DecimalCpr id="cpr-taxa-comercial" /></Campo> :
            <Campo key="spread" id="cpr-spread-comercial" texto="Spread comercial informado (% a.a.)"><DecimalCpr id="cpr-spread-comercial" /></Campo>}
        </div>
        <div className="cpr-funding-acoes">
          <button className="giro-simulate" type="submit">Calcular funding</button>
          <button className="cpr-acao" type="button" onClick={() => painelFunding.current?.close()}>Voltar à CPR</button>
        </div>
        {erroFunding && <p role="alert">{erroFunding}</p>}
        {resultadoFunding && <p role="status">{resultadoFunding.direcao === 'taxa' ? 'Taxa comercial estimada' : 'Spread comercial estimado'}: <strong>{precisaoFunding.format(resultadoFunding.resultado) + '% a.a.'}</strong></p>}
      </form>
    </dialog>
  </section>
}
