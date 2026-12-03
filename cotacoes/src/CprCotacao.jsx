import { cloneElement, useState } from 'react'
import { simularCpr, simularFunding } from './cprSimulation.js'
import './CprCotacao.css'

const dinheiro = { type: 'number', inputMode: 'decimal', min: 0, step: '0.01' }
const taxa = { type: 'number', inputMode: 'decimal', step: '0.0001' }

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const mostrarTaxa = (n, unidade) => percentual.format(n) + '% ' + unidade
const precisaoFunding = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 8 })

function Campo({ id, texto, children }) {
  return <div className="cpr-campo"><label htmlFor={id}>{texto}</label>{cloneElement(children, { name: id })}</div>
}

export default function CprCotacao({ onBack }) {
  const [modalidade, setModalidade] = useState('pre')
  const [funding, setFunding] = useState('manual')
  const [apurar, setApurar] = useState('spread')
  const [parcelas, setParcelas] = useState([1])
  const [proxima, setProxima] = useState(2)
  const [baseDias, setBaseDias] = useState('')
  const [resultado, setResultado] = useState(null)
  const [risco, setRisco] = useState('')
  const [resultadoFunding, setResultadoFunding] = useState(null)
  const [erroFunding, setErroFunding] = useState('')
  const usaDU = modalidade === 'di' || baseDias === '252'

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
        emissao: f.get('cpr-data'), principal: f.get('cpr-emissao'), despesas: f.get('cpr-despesas'),
        baseAmort: f.get('cpr-base-amort'), modalidade, baseDias,
        taxaPre: f.get('cpr-pre'), diAnual: f.get('cpr-cenario-di'),
        percentualDi: f.get('cpr-di'), spreadDi: f.get('cpr-di-spread'),
        parcelas: parcelas.map(id => ({ data: f.get('cpr-venc-' + id),
          diasUteis: f.get('cpr-du-' + id), amortizacao: f.get('cpr-amort-' + id) })),
      }))
    } catch (erro) { setRisco(erro.message) }
  }

  function calcularFunding(event) {
    const f = new FormData(event.currentTarget.form)
    const emissao = f.get('cpr-data')
    const final = f.get('cpr-venc-' + parcelas.at(-1))
    const prazo = (Date.parse(final) - Date.parse(emissao)) / 86400000
    setResultadoFunding(null)
    setErroFunding('')
    try {
      setResultadoFunding(simularFunding({ origem: funding, direcao: apurar, emissao, prazo,
        vigencia: f.get('cpr-vigencia'), tabela: f.get('cpr-funding-tabela'), taxaFunding: f.get('cpr-funding-taxa'),
        taxaComercial: f.get(apurar === 'spread' ? 'cpr-taxa-comercial' : 'cpr-spread-comercial') }))
    } catch (erro) { setErroFunding(erro.message) }
  }


  return <section className="cx bw calc-workspace cpr-cotacao" aria-labelledby="cpr-titulo">
    <div className="bw-heading calc-workspace-heading"><button className="cx-back" type="button" onClick={onBack}>‹ Calculadoras</button><h2 id="cpr-titulo">Cotação de CPR Financeira</h2></div>
    <p className="cx-construcao" role="note"><strong>Simulação estimada sem IOF.</strong> Use valores fictícios. Não é cotação do Itaú.</p>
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
    <form className="cpr-layout" noValidate onSubmit={simular} onChange={event => {
      setResultadoFunding(null)
      setErroFunding('')
      if (!event.target.closest('details')) { setResultado(null); setRisco('') }
    }}>
      <div>
        <section className="cpr-card" aria-labelledby="cpr-demanda">
          <h3 id="cpr-demanda">Demanda</h3>
          <div className="cpr-fields">
            <Campo id="cpr-emissao" texto="Valor de emissão (R$)"><input id="cpr-emissao" {...dinheiro} /></Campo>
            <Campo id="cpr-emitente" texto="Tipo de emitente"><select id="cpr-emitente" defaultValue=""><option value="">Selecione</option><option>Produtor rural PF</option><option>Produtor rural PJ</option><option>Cooperativa agropecuária</option><option>Outro emitente a verificar</option></select></Campo>
            <Campo id="cpr-data" texto="Data de emissão"><input id="cpr-data" type="date" /></Campo>
            <Campo id="cpr-base-amort" texto="Base da amortização"><select id="cpr-base-amort" defaultValue=""><option value="">A confirmar no contrato</option><option value="emissao">Valor de emissão</option><option value="saldo">Saldo remanescente</option></select></Campo>
          </div>
          <h4>Vencimentos e amortizações</h4>
          {parcelas.map((id, index) => <fieldset className="cpr-evento" key={id}>
            <legend>Parcela {index + 1}</legend>
            <div className="cpr-fields">
              <Campo id={'cpr-venc-' + id} texto="Vencimento"><input id={'cpr-venc-' + id} type="date" /></Campo>
              <Campo id={'cpr-amort-' + id} texto="Amortização (%)"><input id={'cpr-amort-' + id} {...dinheiro} max={100} /></Campo>
              {usaDU && <Campo id={'cpr-du-' + id} texto="Dias úteis no intervalo"><input id={'cpr-du-' + id} type="number" min={1} max={756} step={1} inputMode="numeric" /></Campo>}
            </div>
            {parcelas.length > 1 && <button type="button" aria-label={'Remover parcela ' + (index + 1)} onClick={() => { limparResultado(); setParcelas(parcelas.filter(item => item !== id)) }}>Remover</button>}
          </fieldset>)}
          <button type="button" onClick={() => { limparResultado(); setParcelas([...parcelas, proxima]); setProxima(proxima + 1) }}>Adicionar parcela</button>
        </section>
        <section className="cpr-card" aria-labelledby="cpr-encargos">
          <h3 id="cpr-encargos">Taxa e encargos</h3>
          <div className="cpr-fields">
            <Campo id="cpr-modalidade" texto="Modalidade"><select id="cpr-modalidade" value={modalidade} onChange={e => setModalidade(e.target.value)}><option value="pre">Prefixada</option><option value="di">Pós-fixada em DI</option></select></Campo>
            {modalidade === 'pre' ? <Campo id="cpr-dias" texto="Base de contagem"><select id="cpr-dias" value={baseDias} onChange={e => setBaseDias(e.target.value)}><option value="">Selecione</option><option value="252">252 dias úteis</option><option value="360">360 dias corridos</option><option value="365">365 dias corridos</option></select></Campo> : <p>Base: 252 dias úteis informados. O DI é um cenário manual constante, não uma projeção oficial.</p>}
            {modalidade === 'pre' ? <Campo key="pre" id="cpr-pre" texto="Taxa prefixada (% a.a.)"><input id="cpr-pre" {...taxa} /></Campo> : <>
              <Campo id="cpr-cenario-di" texto="DI anual do cenário (% a.a.)"><input id="cpr-cenario-di" {...taxa} /></Campo>
              <Campo id="cpr-di" texto="Percentual do DI (%)"><input id="cpr-di" {...dinheiro} /></Campo>
              <Campo id="cpr-di-spread" texto="Spread contratual sobre o DI (% a.a.)"><input id="cpr-di-spread" {...taxa} /></Campo>
            </>}
            <Campo id="cpr-despesas" texto="Despesas na contratação (R$)"><input id="cpr-despesas" {...dinheiro} /></Campo>
            <p id="cpr-iof" className="cpr-campo"><strong>IOF:</strong> Isento neste cenário</p>
          </div>
          <button type="submit" className="cpr-acao">Simular CPR</button>
        </section>
        <details className="cpr-card">
          <summary>Funding e spread comercial (opcional)</summary>
          <p>Funding é o custo de captação. O spread comercial é separado do spread sobre o DI.</p>
          <div className="cpr-fields">
            <Campo id="cpr-funding" texto="Origem do funding"><select id="cpr-funding" value={funding} onChange={e => setFunding(e.target.value)}><option value="manual">Informar manualmente</option><option value="tabela">Colar tabela própria</option></select></Campo>
            {funding === 'tabela' && <Campo id="cpr-vigencia" texto="Tabela válida até"><input id="cpr-vigencia" type="date" /></Campo>}
            {funding === 'manual' ? <Campo id="cpr-funding-taxa" texto="Custo de funding (% a.a.)"><input id="cpr-funding-taxa" {...taxa} /></Campo> :
              <Campo id="cpr-funding-tabela" texto="Tabela de funding"><textarea id="cpr-funding-tabela" rows={4} placeholder="Ex.: 365;12,00 (dias corridos;taxa anual)" spellCheck={false} /></Campo>}
            <Campo id="cpr-apurar" texto="O que deseja apurar?"><select id="cpr-apurar" value={apurar} onChange={e => setApurar(e.target.value)}><option value="spread">Informar taxa e apurar spread</option><option value="taxa">Informar spread e apurar taxa</option></select></Campo>
            {apurar === 'spread' ? <Campo key="taxa" id="cpr-taxa-comercial" texto="Taxa comercial informada (% a.a.)"><input id="cpr-taxa-comercial" {...taxa} /></Campo> :
              <Campo key="spread" id="cpr-spread-comercial" texto="Spread comercial informado (% a.a.)"><input id="cpr-spread-comercial" {...taxa} /></Campo>}
          </div>
          <button className="cpr-acao" type="button" onClick={calcularFunding}>Calcular funding</button>
          {erroFunding && <p role="alert">{erroFunding}</p>}
          {resultadoFunding && <p role="status">{resultadoFunding.direcao === 'taxa' ? 'Taxa comercial estimada' : 'Spread comercial estimado'}: <strong>{precisaoFunding.format(resultadoFunding.resultado) + '% a.a.'}</strong></p>}
        </details>
      </div>
      <aside className="cpr-card" aria-labelledby="cpr-resultado">
        <h3 id="cpr-resultado">Resultado</h3>
        <p>Custo estimado sem IOF. Não equivale ao CET ou CETCR.</p>
        {risco && <p role="alert">{risco}</p>}
        <dl aria-live="polite">{[
          ['Valor líquido', resultado && reais.format(resultado.liquido)],
          ['Total a pagar', resultado && reais.format(resultado.total)],
          ['Custo efetivo estimado ao mês', resultado && mostrarTaxa(resultado.custoMensal, 'a.m.')],
          ['Custo efetivo estimado ao ano', resultado && mostrarTaxa(resultado.custoAnual, 'a.a.')],
        ].map(([nome, valor]) => <div key={nome}><dt>{nome}</dt><dd>{valor || 'Não calculado'}</dd></div>)}</dl>
        {resultado && <details open>
          <summary>Cronograma de parcelas</summary>
          <ol className="cpr-fluxo">{resultado.parcelas.map(p => <li key={p.data}>
            <strong>{p.data.split('-').reverse().join('/')} · {reais.format(p.total)}</strong>
            <span>Juros: {reais.format(p.juros)} · Amortização: {reais.format(p.amortizacao)}</span>
            <span>Saldo: {reais.format(p.saldo)}</span>
          </li>)}</ol>
        </details>}
      </aside>
    </form>
  </section>
}
