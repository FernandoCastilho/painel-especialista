import { Component, Suspense, useMemo, useState } from 'react'
import './ApresentacaoBase.css'
import './Apresentar.css'
import './LousaCartao.css'
import { BLOCO_POR_ID, GRUPOS } from './apresentarBlocos.jsx'
import Calculadora from './Calculadora.jsx'
import { CALCULATOR_CATALOG } from './calculatorGroups.js'
import HistoryChart from './HistoryChart.jsx'
import { CURRENCIES } from './useQuotes.js'
import { ITEM_POR_ID, MODALIDADES_COMANDO, lerComando } from './lousaComando.js'
import { COTACAO, blankColumn, evaluateAll, faltaNaColuna, initialShared } from './creditModalities.js'
import { IOF_PJ_GERAL, IOF_REGRA_GERAL_TEXTO, IOF_SOURCE } from './iofRules.js'
import { dataTimestamp } from './dataTimestamp.js'

// Cartão vivo da Lousa (item 56): a mesma peça do Painel, dentro do quadro e da apresentação.
// Quem insere é a barra / da Lousa; aqui o comando é relido e o bloco recalcula/atualiza com a coleta.
class Protecao extends Component {
  state = { falhou: false }
  static getDerivedStateFromError() { return { falhou: true } }
  render() { return this.state.falhou ? <p role="alert">Este item não pôde ser montado agora. Os outros cartões não foram afetados.</p> : this.props.children }
}
const brl = (v) => Number.isFinite(v) ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'
const pct = (v, casas = 2) => Number.isFinite(v) ? `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%` : '—'
const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

function FaltaBloco({ cartao }) {
  return <div className="lc-falta">
    <p><strong>Falta bloco.</strong> Este item está no índice da barra /, mas ainda não tem peça inserível no Painel.</p>
    <p>{cartao.item?.descricao || 'Nenhum número é mostrado sem a peça e a fonte.'}</p>
    <p>Pedido registrado no item 56 da fila. Tela de origem: {cartao.item?.tela || 'Painel'}.</p>
  </div>
}

function Calculadoras({ quotes }) {
  const [view, setView] = useState('')
  if (view) return <div className="lc-calc"><button type="button" className="lc-voltar" onClick={() => setView('')}>← Calculadoras</button>
    <Suspense fallback={<p role="status">Carregando calculadora…</p>}><Calculadora view={view} onView={setView} quotes={quotes} apresentacao /></Suspense></div>
  const extras = [
    ['bndes-tlp-exigivel', 'BNDES · TLP exigível'], ['bndes-selic-lcd', 'BNDES · Selic + LCD'], ['bndes-credito-tfb', 'BNDES · Crédito TFB'],
    ['arvore-credito', 'Árvore de crédito'],
  ]
  return <div className="lc-lista">
    <p>Escolha: o cartão já traz o cálculo feito e editável, pelo mesmo motor da tela.</p>
    {[...CALCULATOR_CATALOG.map((c) => [c.id, c.title, c.sub]), ...extras].map(([id, nome, sub]) =>
      <button key={id} type="button" onClick={() => setView(id)}><b>{nome}</b>{sub && <small>{sub}</small>}</button>)}
    <p className="lc-nota">Calculadora RPN (HP 12C): falta bloco inserível. Comparação de investimento: backlog, não construída agora.</p>
  </div>
}

function Iof({ cartao }) {
  const [valor, setValor] = useState(cartao.valor ? String(cartao.valor).replace('.', ',') : '1000000')
  const [dias, setDias] = useState(cartao.dias ? String(cartao.dias) : '365')
  const v = Number(String(valor).replace(/\./g, '').replace(',', '.')), d = Math.min(IOF_PJ_GERAL.maxDays, Math.max(0, Number(dias) || 0))
  const fixo = v * IOF_PJ_GERAL.additional / 100, diario = v * IOF_PJ_GERAL.daily * d / 100
  return <div className="lc-iof">
    <p>{IOF_REGRA_GERAL_TEXTO}. Finame Materiais: IOF zero. BNDES Giro: regra geral. Câmbio 4131: conferir prazo médio na calculadora própria.</p>
    <label>Valor (R$)<input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} onBlur={() => { if (v > 0) setValor(v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })) }} /></label>
    <label>Dias (teto 365)<input inputMode="numeric" value={dias} onChange={(e) => setDias(e.target.value)} /></label>
    {v > 0 ? <dl><div><dt>Adicional 0,38%</dt><dd>{brl(fixo)}</dd></div><div><dt>Diário 0,0082% × {d} dias</dt><dd>{brl(diario)}</dd></div><div><dt>Total estimado</dt><dd>{brl(fixo + diario)}</dd></div></dl>
      : <p role="alert">Informe um valor maior que zero.</p>}
    <p className="lc-nota">Estimativa sobre o principal no prazo inteiro; no fluxo real o diário segue cada amortização. <a href={IOF_SOURCE} target="_blank" rel="noreferrer">Fonte oficial</a>.</p>
  </div>
}

const COLUNA = {
  'giro-pre': () => blankColumn('giro-pre'), 'giro-cdi': () => blankColumn('giro-cdi'), desconto: () => blankColumn('desconto'),
  'conta-garantida': () => blankColumn('conta-garantida'), '4131': () => blankColumn('4131'), finimp: () => blankColumn('finimp'),
  outra: () => blankColumn('outra'),
  'bndes-finame': () => ({ ...blankColumn('bndes'), bUso: 'finame', bLine: 'tfb' }),
  'bndes-giro': () => ({ ...blankColumn('bndes'), bUso: 'giro', bLine: 'tfb' }),
  'bndes-tlp': () => ({ ...blankColumn('bndes'), bUso: 'finame', bLine: 'tlp' }),
  'bndes-tfb': () => ({ ...blankColumn('bndes'), bUso: 'finame', bLine: 'tfb' }),
}
function Calculo({ cartao, quotes, macro }) {
  const c = cartao.calculo
  const ids = [...new Set([c.principal, ...c.comparar].filter(Boolean))]
  const [shared, setShared] = useState(() => ({
    ...initialShared(hoje()), value: c.valor ? c.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '',
    term: c.prazo ? String(c.prazo) : '', grace: c.carencia !== null ? String(c.carencia) : '',
  }))
  const fx = quotes?.USD?.bid
  const [colunas, setColunas] = useState(() => Object.fromEntries(ids.filter((id) => COLUNA[id]).map((id) => {
    const col = COLUNA[id]()
    if (id === c.principal && c.taxa !== null) {
      if (id.startsWith('bndes')) col.bAgent = String(c.taxa).replace('.', ',')
      else if (id === '4131') col.xRate = String(c.taxa).replace('.', ',')
      else if (id === 'finimp') col.fRate = String(c.taxa).replace('.', ',')
      else if (id === 'conta-garantida') col.cRate = String(c.taxa).replace('.', ',')
      else if (id === 'desconto') col.dRate = String(c.taxa).replace('.', ',')
      else col.rate = String(c.taxa).replace('.', ',')
    }
    if (fx > 0) { if (id === 'finimp') col.fFx = fx.toFixed(4).replace('.', ','); if (id === '4131') col.xFx = fx.toFixed(4).replace('.', ',') }
    return [id, col]
  })))
  const cdi = macro?.data?.cdi?.at(-1)?.[1]
  const resultados = useMemo(() => {
    const lista = ids.filter((id) => colunas[id])
    try { return Object.fromEntries(lista.map((id, i) => [id, evaluateAll(lista.map((x) => colunas[x]), shared, { cdi })[i]])) }
    catch { return {} }
  }, [ids.join('|'), colunas, shared, cdi]) // eslint-disable-line react-hooks/exhaustive-deps
  const campo = (rotulo, valor, aoMudar, tipo = 'decimal') =>
    <label>{rotulo}<input inputMode={tipo} value={valor} onChange={(e) => aoMudar(e.target.value)} onBlur={() => { const n = Number(String(valor).replace(/\./g, '').replace(',', '.')); if (tipo === 'decimal' && Number.isFinite(n) && valor.trim()) aoMudar(n.toLocaleString('pt-BR', { maximumFractionDigits: 4 })) }} /></label>
  return <div className="lc-calculo">
    <div className="lc-campos">
      {campo('Valor (R$)', shared.value, (v) => setShared({ ...shared, value: v }))}
      {campo('Prazo (meses)', shared.term, (v) => setShared({ ...shared, term: v }), 'numeric')}
      {campo('Carência (meses)', shared.grace, (v) => setShared({ ...shared, grace: v }), 'numeric')}
    </div>
    {c.faltam.length > 0 && <p className="lc-faltam" role="status">Falta preencher: {c.faltam.join(', ')}. Nada foi inventado.</p>}
    <div className="lc-modalidades">
      {ids.map((id) => {
        const meta = MODALIDADES_COMANDO.find((m) => m.id === id), col = colunas[id], r = resultados[id]
        if (!col) return <article key={id}><h3>{meta?.nome}</h3><p>Calculadora própria com parâmetros próprios: abra em Calculadoras para cotar. Sem comparação inventada aqui.</p></article>
        const faltam = faltaNaColuna(col)
        return <article key={id}>
          <h3>{meta?.nome}</h3>
          <div className="lc-campos">
            {(COTACAO[col.modality] ?? []).map(([chave, nome]) =>
              <span key={chave}>{campo(nome, col[chave], (v) => setColunas({ ...colunas, [id]: { ...col, [chave]: v } }))}</span>)}
          </div>
          {faltam.length ? <p role="status">Falta a cotação: {faltam.join(', ')}.</p>
            : r?.ok ? <dl>
              <div><dt>Taxa</dt><dd>{r.rateLabel}</dd></div>
              <div><dt>Líquido</dt><dd>{brl(r.net)}</dd></div>
              <div><dt>Primeira parcela</dt><dd>{brl(r.firstPayment)}</dd></div>
              <div><dt>Total pago</dt><dd>{brl(r.paid)}</dd></div>
              <div><dt>Custo</dt><dd>{brl(r.cost)}</dd></div>
              <div><dt>IOF</dt><dd>{brl(r.iof)}</dd></div>
              <div><dt>{r.cetLabel}</dt><dd>{pct(r.cet)}</dd></div>
              {r.floating && <div><dt>{r.projectedLabel}</dt><dd>{pct(r.projectedCost)}</dd></div>}
            </dl> : <p role="alert">{r?.error || 'Confira os campos desta modalidade.'}</p>}
          {r?.ok && r.notes?.length > 0 && <details><summary>Premissas</summary>{r.notes.map((n) => <p key={n}>{n}</p>)}</details>}
        </article>
      })}
    </div>
    <p className="lc-nota">Mesmos motores das calculadoras, sem selo de melhor nem recomendação. Taxa que falta é pedida no cartão; câmbio e CDI vêm da coleta viva quando disponíveis{fx > 0 ? ` (USD/BRL ${fx.toLocaleString('pt-BR', { minimumFractionDigits: 4 })})` : ''}{Number.isFinite(cdi) ? ` · CDI ${cdi.toLocaleString('pt-BR')}% a.a.` : ''}.</p>
  </div>
}

function Bloco({ cartao, ctx }) {
  const bloco = BLOCO_POR_ID[cartao.item?.blocoId]
  const [opcoes, setOpcoes] = useState({})
  if (!bloco) return <FaltaBloco cartao={cartao} />
  const moeda = cartao.item.blocoId.match(/^mercado-moeda-(\w+)$/)?.[1]
  if (moeda && cartao.periodo) {
    const end = new Date(), start = new Date(end)
    if (cartao.periodo.meses) start.setMonth(start.getMonth() - cartao.periodo.meses)
    else start.setDate(start.getDate() - (cartao.periodo.dias ?? 360))
    return <div>
      <p className="lc-nota">Período pedido: {cartao.periodo.rotulo}{cartao.frequencia ? ` · frequência ${cartao.frequencia} (agrupamento no próprio gráfico)` : ''}.</p>
      <HistoryChart currency={CURRENCIES.find((x) => x.code === moeda)} color={ctx.colors?.[moeda]} start={start} end={end} />
    </div>
  }
  const Corpo = bloco.Corpo
  return <div className={`sl sl-g-${bloco.grupo}${bloco.classe ? ` ${bloco.classe}` : ''} lc-bloco`}>
    <div className="sl-corpo"><Corpo ctx={ctx} opcoes={opcoes} onOpcoes={setOpcoes} ativo /></div>
  </div>
}

export default function LousaCartao({ comando, quotes, macro, curves, hol, colors, atualizadoEm, erro }) {
  const cartao = useMemo(() => lerComando(comando), [comando])
  const ctx = useMemo(() => ({ quotes, macro, curves, hol, colors, agora: Date.now() }), [quotes, macro, curves, hol, colors])
  const grupo = cartao.item ? GRUPOS.find((g) => g.id === BLOCO_POR_ID[cartao.item.blocoId]?.grupo)?.label : null
  return <main className="lc" aria-label={`Cartão vivo: ${cartao.titulo}`}>
    <header>
      <p className="lc-comando">{comando}</p>
      <h2>{cartao.titulo}</h2>
      <p className="lc-estado"><span aria-hidden="true">●</span> vivo{grupo ? ` · ${grupo}` : ''}{cartao.item?.estado === 'falta bloco' ? ' · falta bloco' : ''}</p>
    </header>
    <Protecao><Suspense fallback={<p role="status">Carregando item do Painel…</p>}>
      {cartao.tipo === 'bloco' && <Bloco cartao={cartao} ctx={ctx} />}
      {cartao.tipo === 'falta-bloco' && <FaltaBloco cartao={cartao} />}
      {cartao.tipo === 'calculadoras' && <Calculadoras quotes={quotes} />}
      {cartao.tipo === 'iof' && <Iof cartao={cartao} />}
      {cartao.tipo === 'calculo' && <Calculo cartao={cartao} quotes={quotes} macro={macro} />}
      {cartao.tipo === 'nao-achou' && <p role="alert">Nada no índice para “{cartao.busca}”. Confira a escrita ou busque pelo nome.</p>}
    </Suspense></Protecao>
    <footer>
      <span>Origem: {cartao.fonte || cartao.item?.fonte || 'PME'}</span>
      <span>{erro ? `Coleta falhou: ${erro} · último valor marcado pela hora dele` : atualizadoEm ? `Coleta: ${dataTimestamp(atualizadoEm)}` : 'Atualizando pela coleta do Painel'}</span>
    </footer>
  </main>
}
export { ITEM_POR_ID }
