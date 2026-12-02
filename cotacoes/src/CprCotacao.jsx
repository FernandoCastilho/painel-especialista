import { useState } from 'react'
import './CprCotacao.css'

const dinheiro = { type: 'number', inputMode: 'decimal', min: 0, step: '0.01' }
const taxa = { type: 'number', inputMode: 'decimal', step: '0.0001' }

function Campo({ id, texto, children }) {
  return <div className="cpr-campo"><label htmlFor={id}>{texto}</label>{children}</div>
}

export default function CprCotacao({ onBack }) {
  const [modalidade, setModalidade] = useState('pre')
  const [funding, setFunding] = useState('manual')
  const [apurar, setApurar] = useState('spread')
  const [iof, setIof] = useState('pendente')
  const [parcelas, setParcelas] = useState([1])
  const [proxima, setProxima] = useState(2)

  return <section className="cx bw calc-workspace cpr-cotacao" aria-labelledby="cpr-titulo">
    <div className="bw-heading calc-workspace-heading"><button className="cx-back" type="button" onClick={onBack}>‹ Calculadoras</button><h2 id="cpr-titulo">Cotação de CPR Financeira</h2></div>
    <p className="cx-construcao" role="note"><strong>Prévia sem cálculo.</strong> As fórmulas ainda estão em validação. Não use como proposta comercial.</p>
    <div className="cpr-layout">
      <div>
        <section className="cpr-card" aria-labelledby="cpr-demanda">
          <h3 id="cpr-demanda">Demanda</h3>
          <div className="cpr-fields">
            <Campo id="cpr-emissao" texto="Valor de emissão (R$)"><input id="cpr-emissao" {...dinheiro} /></Campo>
            <Campo id="cpr-emitente" texto="Tipo de emitente"><select id="cpr-emitente" defaultValue=""><option value="">Selecione</option><option>Produtor rural PF</option><option>Produtor rural PJ</option><option>Cooperativa agropecuária</option><option>Outro emitente a verificar</option></select></Campo>
            <Campo id="cpr-data" texto="Data de emissão"><input id="cpr-data" type="date" /></Campo>
            <Campo id="cpr-base-amort" texto="Base da amortização"><select id="cpr-base-amort" defaultValue=""><option value="">A confirmar no contrato</option><option>Valor de emissão</option><option>Saldo atualizado</option></select></Campo>
          </div>
          <h4>Vencimentos e amortizações</h4>
          {parcelas.map((id, index) => <fieldset className="cpr-evento" key={id}>
            <legend>Parcela {index + 1}</legend>
            <div className="cpr-fields">
              <Campo id={'cpr-venc-' + id} texto="Vencimento"><input id={'cpr-venc-' + id} type="date" /></Campo>
              <Campo id={'cpr-amort-' + id} texto="Amortização (%)"><input id={'cpr-amort-' + id} {...dinheiro} max={100} /></Campo>
            </div>
            {parcelas.length > 1 && <button type="button" aria-label={'Remover parcela ' + (index + 1)} onClick={() => setParcelas(parcelas.filter(item => item !== id))}>Remover</button>}
          </fieldset>)}
          <button type="button" onClick={() => { setParcelas([...parcelas, proxima]); setProxima(proxima + 1) }}>Adicionar parcela</button>
        </section>
        <section className="cpr-card" aria-labelledby="cpr-encargos">
          <h3 id="cpr-encargos">Taxa e encargos</h3>
          <div className="cpr-fields">
            <Campo id="cpr-modalidade" texto="Modalidade"><select id="cpr-modalidade" value={modalidade} onChange={e => setModalidade(e.target.value)}><option value="pre">Prefixada</option><option value="di">Pós-fixada em DI</option></select></Campo>
            <Campo id="cpr-dias" texto="Base de contagem"><select id="cpr-dias" defaultValue=""><option value="">A confirmar no contrato</option><option>252 dias úteis</option><option>365 dias corridos</option><option>360 dias corridos</option></select></Campo>
            {modalidade === 'pre' ? <Campo key="pre" id="cpr-pre" texto="Taxa prefixada (% a.a.)"><input id="cpr-pre" {...taxa} /></Campo> : <>
              <Campo id="cpr-di" texto="Percentual do DI (%)"><input id="cpr-di" {...dinheiro} /></Campo>
              <Campo id="cpr-di-spread" texto="Spread contratual sobre o DI (% a.a.)"><input id="cpr-di-spread" {...taxa} /></Campo>
            </>}
            <Campo id="cpr-despesas" texto="Despesas na contratação (R$)"><input id="cpr-despesas" {...dinheiro} /></Campo>
            <Campo id="cpr-iof" texto="IOF"><select id="cpr-iof" value={iof} onChange={e => setIof(e.target.value)}><option value="pendente">Enquadramento a confirmar</option><option value="cobra">Incide: informar valor</option><option value="nao">Não incide: conforme enquadramento confirmado</option></select></Campo>
            {iof === 'cobra' && <Campo id="cpr-iof-valor" texto="Valor do IOF (R$)"><input id="cpr-iof-valor" {...dinheiro} /></Campo>}
          </div>
        </section>
        <details className="cpr-card">
          <summary>Funding e spread comercial (opcional)</summary>
          <p>Funding é o custo de captação. O spread comercial é separado do spread sobre o DI.</p>
          <div className="cpr-fields">
            <Campo id="cpr-funding" texto="Origem do funding"><select id="cpr-funding" value={funding} onChange={e => setFunding(e.target.value)}><option value="manual">Informar manualmente</option><option value="tabela">Colar tabela própria</option></select></Campo>
            <Campo id="cpr-vigencia" texto="Vigência da referência"><input id="cpr-vigencia" type="date" /></Campo>
            {funding === 'manual' ? <Campo id="cpr-funding-taxa" texto="Custo de funding (% a.a.)"><input id="cpr-funding-taxa" {...taxa} /></Campo> :
              <Campo id="cpr-funding-tabela" texto="Tabela de funding"><textarea id="cpr-funding-tabela" rows={4} placeholder="Prazo e taxa da sua referência" spellCheck={false} /></Campo>}
            <Campo id="cpr-apurar" texto="O que deseja apurar?"><select id="cpr-apurar" value={apurar} onChange={e => setApurar(e.target.value)}><option value="spread">Informar taxa e apurar spread</option><option value="taxa">Informar spread e apurar taxa</option></select></Campo>
            {apurar === 'spread' ? <Campo key="taxa" id="cpr-taxa-comercial" texto="Taxa comercial informada (% a.a.)"><input id="cpr-taxa-comercial" {...taxa} /></Campo> :
              <Campo key="spread" id="cpr-spread-comercial" texto="Spread comercial informado (% a.a.)"><input id="cpr-spread-comercial" {...taxa} /></Campo>}
          </div>
        </details>
      </div>
      <aside className="cpr-card" aria-labelledby="cpr-resultado">
        <h3 id="cpr-resultado">Resultado</h3>
        <p>Valores disponíveis após validação das fórmulas.</p>
        <dl>{['Valor líquido', 'Total a pagar', 'Custo efetivo estimado ao mês', 'Custo efetivo estimado ao ano'].map(item => <div key={item}><dt>{item}</dt><dd>Não calculado</dd></div>)}</dl>
      </aside>
    </div>
  </section>
}
