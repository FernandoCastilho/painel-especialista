import { useEffect, useMemo, useState } from 'react'
import { Aviso } from './Avisos.jsx'
import Estado from './Estado.jsx'
import IndicatorTable from './IndicatorTable.jsx'
import { DATA_BASE } from './useQuotes.js'
import { comexUrl, dataBr, filtrarProdutos, fmtMilhoes, fmtMilT, fmtPct, fmtUsdKg, fretePctFob, fretePorKg, linhasComex, periodoTexto, validarComex } from './comexStat.js'
import './MarketContext.css'

// Cenários > Comércio exterior: frete da importação e FOB da exportação por produto (SH4), porto/aduana (URF) e país.
// Base mensal do Comex Stat (MDIC), coletada pelo comex.yml e publicada na branch `comex-data`.
function useComex() {
  const url = comexUrl(DATA_BASE)
  const [state, setState] = useState(() => ({ data: null, failed: !url }))
  useEffect(() => {
    if (!url) return undefined
    const ctl = new AbortController()
    fetch(`${url}?t=${Math.floor(Date.now() / 3600000)}`, { signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(30000)]) })
      .then((r) => { if (!r.ok) throw new Error('Base indisponível'); return r.json() })
      .then((data) => setState({ data: validarComex(data), failed: false }))
      .catch(() => { if (!ctl.signal.aborted) setState({ data: null, failed: true }) })
    return () => ctl.abort()
  }, [url])
  return state
}

// Regra do painel: o catálogo de fontes fica na Base de dados; aqui só o período e a data de atualização dos dados.
function Fonte({ data }) {
  return <p className="context-method">Dados do Comex Stat (MDIC) · {periodoTexto(data.period)} · atualizado em {dataBr(data.releaseDate)}</p>
}

function Busca({ id, label, value, onChange, placeholder }) {
  return <div className="commodity-search">
    <label htmlFor={id}>{label}</label>
    <div className="commodity-search__field">
      <input id={id} type="text" inputMode="search" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {value && <button type="button" onClick={(e) => { e.currentTarget.parentElement.querySelector('input').focus(); onChange('') }}>Limpar</button>}
    </div>
  </div>
}

const COLS_IMP = [{ label: 'Frete', small: '(US$/kg)' }, { label: 'Frete % FOB', aria: 'Frete em percentual do valor FOB' }, { label: 'Frete', small: '(US$ mi)' }, { label: 'Peso', small: '(mil t)' }, { label: 'FOB', small: '(US$ mi)' }]
const COLS_EXP = [{ label: 'FOB', small: '(US$ mi)' }, { label: 'Peso', small: '(mil t)' }]
const celulas = (l, imp) => (imp ? [fmtUsdKg(l.freteKg), fmtPct(l.fretePct), fmtMilhoes(l.frete), fmtMilT(l.kg), fmtMilhoes(l.fob)] : [fmtMilhoes(l.fob), fmtMilT(l.kg)]).map((text) => ({ text }))

function Tabela({ produto, fluxo, dim, nomes, busca, caption, first }) {
  const imp = fluxo === 'imp'
  const linhas = linhasComex(produto, fluxo, dim, nomes, busca)
  if (!produto[fluxo]?.[dim]?.length) return <Estado tipo="info">{caption}: sem registro no período.</Estado>
  if (!linhas.length) return <Estado tipo="info">{caption}: nada encontrado com esse filtro.</Estado>
  return <IndicatorTable caption={caption} first={first} ariaLabel={`${caption}; role para ver todas as colunas`} columns={imp ? COLS_IMP : COLS_EXP}
    rows={linhas.map((l, i) => ({ id: `${fluxo}-${dim}-${i}`, name: l.nome, cells: celulas(l, imp) }))} />
}

export default function ComercioExterior() {
  const { data, failed } = useComex()
  const [buscaProduto, setBuscaProduto] = useState('')
  const [escolhido, setEscolhido] = useState('')
  const [buscaPorto, setBuscaPorto] = useState('')
  const [buscaPais, setBuscaPais] = useState('')
  const lista = useMemo(() => filtrarProdutos(data?.produtos ?? [], buscaProduto), [data, buscaProduto])
  const produto = lista.find((p) => p.sh4 === escolhido) ?? lista[0]
  const nomes = data?.nomes ?? []
  const imp = produto?.imp
  return <div className="market-context comex">
    <section className="cen-section" aria-labelledby="comex-heading">
      <div className="ctx-head"><h2 id="comex-heading">Comércio exterior · frete por produto, porto e país</h2></div>
      <Aviso title="Comércio exterior"><p className="context-intro">Frete pago na importação e valor exportado por produto (SH4 do Sistema Harmonizado), porto ou aduana (URF) e país. Dados oficiais do Comex Stat (MDIC), acumulados no ano. Não é cotação de frete nem orçamento de transportadora.</p></Aviso>
      {!data && <Estado tipo={failed ? 'erro' : 'info'}>{failed ? 'Não foi possível carregar a base do Comex Stat.' : 'Carregando a base do Comex Stat…'}</Estado>}
      {data && <>
        {data.stale && <Estado tipo="aviso">Mostrando a última base disponível: a atualização mais recente não foi confirmada.</Estado>}
        <Busca id="comex-busca-produto" label="Buscar produto (código SH4 ou nome)" value={buscaProduto} onChange={setBuscaProduto} placeholder="Ex.: 8703, soja ou fertilizantes" />
        {lista.length > 0 ? <div className="commodity-search">
          <label htmlFor="comex-produto-lista">Produto ({lista.length === 1 ? '1 encontrado' : `${lista.length} encontrados`})</label>
          <div className="commodity-search__field">
            <select id="comex-produto-lista" value={produto.sh4} onChange={(e) => setEscolhido(e.target.value)}>
              {lista.map((p) => <option key={p.sh4} value={p.sh4}>{p.sh4} · {p.nome}</option>)}
            </select>
          </div>
        </div> : <Estado tipo="info">Nenhum produto encontrado com essa busca.</Estado>}
        <Busca id="comex-busca-porto" label="Filtrar porto ou aduana (URF)" value={buscaPorto} onChange={setBuscaPorto} placeholder="Ex.: Santos, Paranaguá ou Viracopos" />
        <Busca id="comex-busca-pais" label="Filtrar país" value={buscaPais} onChange={setBuscaPais} placeholder="Ex.: China, Estados Unidos" />
      </>}
    </section>
    {data && produto && <section id="comex-importacao" className="cen-section" aria-labelledby="comex-imp-heading">
      <div className="ctx-head"><h2 id="comex-imp-heading">Frete da importação · {produto.sh4}</h2></div>
      <Fonte data={data} />
      {imp ? <>
        <p className="context-intro">Total importado no período: frete de US$ {fmtUsdKg(fretePorKg(imp.frete, imp.kg))}/kg, ou {fmtPct(fretePctFob(imp.frete, imp.fob))} do FOB. Frete total de US$ {fmtMilhoes(imp.frete)} mi, FOB de US$ {fmtMilhoes(imp.fob)} mi e {fmtMilT(imp.kg)} mil t.</p>
        <Tabela produto={produto} fluxo="imp" dim="urf" nomes={nomes} busca={buscaPorto} caption="Por porto ou aduana de entrada (URF)" first="Porto ou aduana" />
        <Tabela produto={produto} fluxo="imp" dim="pais" nomes={nomes} busca={buscaPais} caption="Por país de origem" first="País" />
      </> : <Estado tipo="info">Sem importação deste produto no período.</Estado>}
    </section>}
    {data && produto && <section id="comex-exportacao" className="cen-section" aria-labelledby="comex-exp-heading">
      <div className="ctx-head"><h2 id="comex-exp-heading">Exportação · {produto.sh4}</h2></div>
      <Fonte data={data} />
      <p className="context-intro">O Comex Stat só publica o frete na importação. Na exportação, aparecem o valor FOB e o peso.</p>
      {produto.exp ? <>
        <p className="context-intro">Total exportado no período: FOB de US$ {fmtMilhoes(produto.exp.fob)} mi e {fmtMilT(produto.exp.kg)} mil t.</p>
        <Tabela produto={produto} fluxo="exp" dim="urf" nomes={nomes} busca={buscaPorto} caption="Por porto ou aduana de saída (URF)" first="Porto ou aduana" />
        <Tabela produto={produto} fluxo="exp" dim="pais" nomes={nomes} busca={buscaPais} caption="Por país de destino" first="País" />
      </> : <Estado tipo="info">Sem exportação deste produto no período.</Estado>}
    </section>}
    {data && <Aviso title="Comércio exterior · método"><p className="context-method">Recorte: ano corrente até o último mês publicado ({periodoTexto(data.period)}); os {data.recorte?.produtosImportacao ?? 300} produtos SH4 de maior valor importado e os {data.recorte?.produtosExportacao ?? 100} de maior valor exportado; em cada produto e fluxo, os {data.recorte?.locaisPorProduto ?? 10} maiores portos ou aduanas e os {data.recorte?.locaisPorProduto ?? 10} maiores países pelo valor FOB. Os totais do produto incluem os demais locais. Frete por kg = frete ÷ peso líquido. Frete % FOB = frete ÷ valor FOB. Valores em dólar (US$), sem conversão para reais. Valores ausentes aparecem como —, nunca como zero. A base é atualizada uma vez por mês; se a atualização falhar, a última base continua na tela, com aviso.</p></Aviso>}
  </div>
}
