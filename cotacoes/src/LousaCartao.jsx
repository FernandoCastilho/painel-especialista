import { Component, Suspense, useEffect, useMemo, useState } from 'react'
import './ApresentacaoBase.css'
import './Apresentar.css'
import './LousaCartao.css'
import { BLOCO_POR_ID, GRUPOS } from './apresentarBlocos.jsx'
import Calculadora from './Calculadora.jsx'
import { CALCULATOR_CATALOG } from './calculatorGroups.js'
import HistoryChart from './HistoryChart.jsx'
import { CURRENCIES } from './useQuotes.js'
import { ITEM_POR_ID, MODALIDADES_COMANDO, avisoUnidade, lerComando, numeroPt, taxaAnual } from './lousaComando.js'
import { parseDecimal } from './emprestimo.js'
import { parseMoneyInput } from './moneyInput.js'
import { CdiChart, SelicChart, rangeFor } from './Macro.jsx'
import HeavyVehicles from './HeavyVehicles.jsx'
import { useDataFile } from './useDataFile.js'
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
  const [valor, setValor] = useState(cartao.valor ? cartao.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '')
  const [dias, setDias] = useState(cartao.dias ? String(cartao.dias) : '')
  const v = numeroPt(valor) ?? NaN, d = /^\d+$/.test(dias.trim()) ? Math.min(IOF_PJ_GERAL.maxDays, Number(dias)) : NaN
  const fixo = v * IOF_PJ_GERAL.additional / 100, diario = v * IOF_PJ_GERAL.daily * d / 100
  return <div className="lc-iof">
    <p>{IOF_REGRA_GERAL_TEXTO}. Finame Materiais: IOF zero. BNDES Giro: regra geral. Câmbio 4131: conferir prazo médio na calculadora própria.</p>
    <label>Valor (R$)<input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} onBlur={() => { if (v > 0) setValor(v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })) }} /></label>
    <label>Dias (teto 365)<input inputMode="numeric" value={dias} onChange={(e) => setDias(e.target.value)} /></label>
    {cartao.premissa && dias === String(cartao.dias) && <p className="lc-nota">{cartao.premissa}</p>}
    {cartao.faltam?.length > 0 && !(v > 0 && d > 0) && <p className="lc-faltam" role="status">Confira o comando. {cartao.faltam.join(' · ')}</p>}
    {v > 0 && d > 0 ? <dl><div><dt>Adicional 0,38%</dt><dd>{brl(fixo)}</dd></div><div><dt>Diário 0,0082% × {d} dias</dt><dd>{brl(diario)}</dd></div><div><dt>Total estimado</dt><dd>{brl(fixo + diario)}</dd></div></dl>
      : <p role="alert">{!(v > 0) ? 'Qual é o valor em reais? Use o formato 500.000,00.' : 'Qual é o prazo em dias inteiros?'}</p>}
    <p className="lc-nota">Estimativa sobre o principal no prazo inteiro; no fluxo real o diário segue cada amortização. <a href={IOF_SOURCE} target="_blank" rel="noreferrer">Fonte oficial</a>.</p>
  </div>
}

// Finame/BNDES no cartão usa SAC, como a tela Finame Materiais. Desconto e Conta Garantida
// derivam os dias do prazo digitado (campo vazio); FINIMP deriva até o teto de 360 dias.
const COLUNA = {
  'giro-pre': () => blankColumn('giro-pre'), 'giro-cdi': () => blankColumn('giro-cdi'),
  desconto: () => ({ ...blankColumn('desconto'), dDays: '' }),
  'conta-garantida': () => ({ ...blankColumn('conta-garantida'), cDays: '' }),
  '4131': () => blankColumn('4131'), finimp: () => blankColumn('finimp'),
  outra: () => blankColumn('outra'),
  'bndes-finame': () => ({ ...blankColumn('bndes'), bUso: 'finame', bLine: 'tfb', system: 'sac' }),
  'bndes-giro': () => ({ ...blankColumn('bndes'), bUso: 'giro', bLine: 'tfb', system: 'sac' }),
  'bndes-tlp': () => ({ ...blankColumn('bndes'), bUso: 'finame', bLine: 'tlp', system: 'sac' }),
  'bndes-tfb': () => ({ ...blankColumn('bndes'), bUso: 'finame', bLine: 'tfb', system: 'sac' }),
}
// No campo numérico, o sinal de porcentagem só pode vir no fim.
const decimalValido = (t) => /^\d+(?:[.,]\d+)?\s*%?$/.test(t.trim())

// Campo da taxa que a pessoa digitou no comando, em cada modalidade; e a unidade escrita no nome de cada campo de taxa.
const CHAVE_TAXA = (id) => (id.startsWith('bndes') ? 'bAgent' : { '4131': 'xRate', finimp: 'fRate', 'conta-garantida': 'cRate', desconto: 'dRate' }[id] ?? 'rate')
const comUnidade = (id, chave, nome) => (/Fx$/.test(chave) ? nome : `${nome} (% ao ${taxaAnual(id) ? 'ano' : 'mês'})`)
const textoTaxa = (v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 8, useGrouping: false })
// A precisão da taxa informada fica no motor. Só a exibição usa duas casas.
const percentualAnual = (t) => parseDecimal(t)?.toLocaleString('pt-BR', {
  minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false,
}) ?? t

function TaxaEfetivaAnual({ valor, aoMudar }) {
  const [editando, setEditando] = useState(false)
  return <label>taxa de juros (% ao ano)<input inputMode="decimal" value={editando ? valor : percentualAnual(valor)}
    onChange={(e) => { setEditando(true); aoMudar(e.target.value) }} onBlur={() => setEditando(false)} /></label>
}

function Calculo({ cartao, quotes, macro }) {
  const c = cartao.calculo
  const pedidos = [...new Set([c.principal, ...c.comparar].filter(Boolean))]
  const tfbDuplicada = pedidos.includes('bndes-finame') && pedidos.includes('bndes-tfb')
  const ids = tfbDuplicada ? pedidos.filter((id) => id !== 'bndes-tfb') : pedidos
  const [shared, setShared] = useState(() => ({
    ...initialShared(hoje()), value: c.valor ? c.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '',
    term: c.prazo ? String(c.prazo) : '', grace: c.carencia !== null ? String(c.carencia) : '',
  }))
  const fx = quotes?.USD?.bid
  const [colunas, setColunas] = useState(() => Object.fromEntries(ids.filter((id) => COLUNA[id]).map((id) => {
    const col = COLUNA[id]()
    if (id === c.principal && c.taxa !== null) col[CHAVE_TAXA(id)] = textoTaxa(c.taxa)
    if (fx > 0) { if (id === 'finimp') col.fFx = fx.toFixed(4).replace('.', ','); if (id === '4131') col.xFx = fx.toFixed(4).replace('.', ',') }
    if (id === 'finimp') col.fDays = ''
    return [id, col]
  })))
  const cdi = macro?.data?.cdi?.at(-1)?.[1]
  // Câmbio que chega depois da montagem entra nos campos vazios, sem sobrescrever edição manual.
  useEffect(() => {
    if (!(fx > 0)) return
    setColunas((antes) => {
      let mudou = false
      const depois = { ...antes }
      for (const [id, chave] of [['finimp', 'fFx'], ['4131', 'xFx']]) {
        if (depois[id] && !String(depois[id][chave] ?? '').trim()) {
          depois[id] = { ...depois[id], [chave]: fx.toFixed(4).replace('.', ',') }; mudou = true
        }
      }
      return mudou ? depois : antes
    })
  }, [fx])
  // Dinheiro e taxa têm leitores diferentes: 500.000 é valor, 1.5 é taxa. O que não for entendido fica como foi digitado.
  const arrumar = {
    dinheiro: (t) => { const n = numeroPt(t); return n === null ? t : n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    decimal: (t) => !decimalValido(t) ? t : t.trim().replace(/\s*%$/, '').replace('.', ','),
    numeric: (t) => t,
  }
  const campo = (rotulo, valor, aoMudar, tipo = 'decimal') =>
    <label>{rotulo}<input inputMode={tipo === 'numeric' ? 'numeric' : 'decimal'} value={valor} onChange={(e) => aoMudar(e.target.value)} onBlur={() => aoMudar(arrumar[tipo](valor))} /></label>
  // A pendência some quando o campo dela é preenchido; enquanto houver uma, nenhum resultado aparece.
  const valorOk = parseMoneyInput(shared.value).value > 0
  const prazoOk = /^\d+$/.test(shared.term.trim()) && Number(shared.term) > 0
  const carenciaOk = /^\d+$/.test(shared.grace.trim())
  const principal = colunas[c.principal]
  const taxaEscrita = Boolean(principal && String(principal[CHAVE_TAXA(c.principal)] ?? '').trim())
  const cotacaoOk = principal && !faltaNaColuna(principal).length
  // Taxa sem unidade: a pessoa toca em "ao mês" ou "ao ano". Só a unidade que a conta usa preenche o campo; a outra vira aviso.
  const [unidade, setUnidade] = useState('')
  // Só uma modalidade com cálculo no cartão tem campo para receber a taxa.
  const anualConfirmada = c.principal === 'giro-pre' && principal?.unit === 'aa'
  const perguntaTaxa = principal && !anualConfirmada && c.taxaSemUnidade !== null && !taxaEscrita
  const anual = c.efetivaAnual ?? (unidade === 'ano' && c.principal === 'giro-pre' ? c.taxaSemUnidade : null)
  const confirmarAnual = () => {
    const rate = String(anual).replace('.', ',')
    setColunas({ ...colunas, 'giro-pre': { ...principal, rate, unit: 'aa' } })
  }
  const responder = (u) => {
    setUnidade(u)
    if (!avisoUnidade(c.taxaSemUnidade, u, c.principal)) setColunas({ ...colunas, [c.principal]: { ...principal, [CHAVE_TAXA(c.principal)]: textoTaxa(c.taxaSemUnidade) } })
  }
  const pendentes = c.faltam.filter((f) => {
    const campo = f.replace(/^confirmar /, '')
    if (campo.startsWith('valor')) return !valorOk
    if (campo.startsWith('prazo e carência')) return !prazoOk || !carenciaOk
    if (campo.startsWith('prazo')) return !prazoOk
    if (campo.startsWith('carência')) return !carenciaOk
    if (campo.startsWith('taxa')) return Boolean(principal) && !taxaEscrita
    return true
  })
  const pedir = (campo, aviso) => {
    if (!pendentes.some(f => f.includes(campo))) pendentes.push(aviso)
  }
  if (!valorOk) pedir('valor', 'Use o formato 500.000,00')
  if (!prazoOk) pedir('prazo', 'prazo em meses inteiros')
  if (!carenciaOk) pedir('carência', 'carência em meses inteiros')
  if (principal && !cotacaoOk) pedir('taxa', faltaNaColuna(principal).join(', '))
  for (const col of Object.values(colunas)) {
    for (const [chave, nome] of COTACAO[col.modality]) {
      if (col[chave].trim() && !decimalValido(col[chave])) pedir(nome, nome + ' em formato numérico')
    }
  }
  const travado = pendentes.length > 0
  const pergunta = !c.principal ? 'Qual é a modalidade? Complete o comando na barra / e insira o cartão de novo.'
    : pendentes.some(f => f.includes('modalidade')) ? 'Qual modalidade deseja comparar? Corrija o comando na barra / e insira o cartão de novo.'
    : !valorOk ? 'Qual é o valor em reais?'
      : !prazoOk ? 'Qual é o prazo em meses?'
        : !carenciaOk ? 'Quantos meses de carência?'
          : perguntaTaxa ? 'Falta uma resposta.'
            : 'Quais são os dados corretos da cotação?'
  const resultados = useMemo(() => {
    if (travado) return {}
    const lista = Object.keys(colunas)
    // FINIMP sem dias escritos segue o prazo do topo, até 360 dias: mudar o prazo muda a conta.
    const diasDoPrazo = String(Math.min(360, Number(shared.term) * 30))
    const prontas = lista.map((id) => (id === 'finimp' && !String(colunas[id].fDays ?? '').trim() ? { ...colunas[id], fDays: diasDoPrazo } : colunas[id]))
    try {
      const contas = evaluateAll(prontas, shared, { cdi })
      return Object.fromEntries(lista.map((id, i) => [id, contas[i]]))
    } catch { return {} }
  }, [colunas, shared, cdi, travado])
  return <div className="lc-calculo">
    <div className="lc-campos">
      {campo('Valor (R$)', shared.value, (v) => setShared({ ...shared, value: v }), 'dinheiro')}
      {campo('Prazo (meses)', shared.term, (v) => setShared({ ...shared, term: v }), 'numeric')}
      {campo('Carência (meses)', shared.grace, (v) => setShared({ ...shared, grace: v }), 'numeric')}
    </div>
    {pendentes.length > 0 && <p className="lc-faltam" role="status">{pergunta} {pendentes.map(f => f.charAt(0).toUpperCase() + f.slice(1)).join(' · ')}{/[?!]$/.test(pendentes.at(-1)) ? '' : '.'}</p>}
    {perguntaTaxa && <div className="lc-unidade" role="group" aria-label={`A taxa de ${textoTaxa(c.taxaSemUnidade)}% é ao mês ou ao ano?`}>
      <p>A taxa de {textoTaxa(c.taxaSemUnidade)}% é:</p>
      {['mês', 'ano'].map((u) => <button key={u} type="button" aria-pressed={unidade === u} onClick={() => responder(u)}>ao {u}</button>)}
      {unidade && anual === null && <p role="status">{avisoUnidade(c.taxaSemUnidade, unidade, c.principal).replace(/^confirmar taxa: veio/, 'Ficou')}. Escreva a taxa no campo abaixo para calcular.</p>}
    </div>}
    {!anualConfirmada && !taxaEscrita && anual !== null && <div className="lc-unidade">
      <button type="button" onClick={confirmarAnual}>Usar como taxa efetiva ao ano</button>
    </div>}
    <p className="lc-nota">Premissas da comparação: mesmo valor, prazo e carência do topo. BNDES/Finame em SAC, como a tela. Desconto e Conta Garantida usam dias derivados do prazo (editáveis em cada coluna). FINIMP vai até 360 dias, mesmo se o prazo digitado for maior. Sem selo de melhor.</p>
    {tfbDuplicada && <p className="lc-nota">TFB é a linha do Finame Materiais acima: não repetida como coluna separada.</p>}
    <div className="lc-modalidades">
      {ids.map((id) => {
        const meta = MODALIDADES_COMANDO.find((m) => m.id === id), col = colunas[id], r = resultados[id]
        if (!col) return <article key={id}><h3>{meta?.nome}</h3><p>Calculadora própria com parâmetros próprios: abra em Calculadoras para cotar. Sem comparação inventada aqui.</p></article>
        const giroAnual = id === 'giro-pre' && col.unit === 'aa'
        const faltam = faltaNaColuna(col)
        return <article key={id}>
          <h3>{meta?.nome}</h3>
          <div className="lc-campos">
            {(COTACAO[col.modality] ?? []).map(([chave, nome]) => {
              const editar = (v) => setColunas({ ...colunas, [id]: { ...col, [chave]: v } })
              return <span key={chave}>{giroAnual && chave === 'rate'
                ? <TaxaEfetivaAnual valor={col.rate} aoMudar={editar} />
                : campo(comUnidade(id, chave, nome), col[chave], editar)}</span>
            })}
            {id === 'finimp' && <span>{campo('Dias FINIMP (vazio = prazo, até 360)', col.fDays, (v) => setColunas({ ...colunas, [id]: { ...col, fDays: v } }), 'numeric')}</span>}
            {id === 'desconto' && <span>{campo('Dias do título (vazio = prazo)', col.dDays, (v) => setColunas({ ...colunas, [id]: { ...col, dDays: v } }), 'numeric')}</span>}
            {id === 'conta-garantida' && <span>{campo('Dias de uso (vazio = prazo)', col.cDays, (v) => setColunas({ ...colunas, [id]: { ...col, cDays: v } }), 'numeric')}</span>}
          </div>
          {travado ? <p role="status">Responda ao que falta acima para ver a conta.</p>
            : faltam.length ? <p role="status">Falta a cotação: {faltam.join(', ')}.</p>
            : r?.ok ? <dl>
              <div><dt>Sistema e prazo</dt><dd>{r.systemLabel}</dd></div>
              <div><dt>Taxa</dt><dd>{giroAnual ? `Prefixada · ${percentualAnual(col.rate)}% a.a. efetiva` : r.rateLabel}</dd></div>
              <div><dt>Líquido</dt><dd>{brl(r.net)}</dd></div>
              <div><dt>Primeira parcela</dt><dd>{brl(r.firstPayment)}</dd></div>
              <div><dt>Total pago</dt><dd>{brl(r.paid)}</dd></div>
              <div><dt>Custo</dt><dd>{brl(r.cost)}</dd></div>
              <div><dt>IOF</dt><dd>{brl(r.iof)}</dd></div>
              <div><dt>{r.cetLabel}</dt><dd>{pct(r.cet)}</dd></div>
              {r.floating && <div><dt>{r.projectedLabel}</dt><dd>{pct(r.projectedCost)}</dd></div>}
            </dl> : <p role="alert">{r?.error || 'Confira os campos desta modalidade.'}</p>}
          {r?.ok && r.notes?.length > 0 && <details open><summary>Premissas desta modalidade</summary>{r.notes.map((n) => <p key={n}>{n}</p>)}</details>}
        </article>
      })}
    </div>
    <p className="lc-nota">Mesmos motores das calculadoras, sem selo de melhor nem recomendação. Taxa que falta é pedida no cartão; câmbio e CDI vêm da coleta viva quando disponíveis{fx > 0 ? ` (USD/BRL ${fx.toLocaleString('pt-BR', { minimumFractionDigits: 4 })})` : ''}{Number.isFinite(cdi) ? ` · CDI ${cdi.toLocaleString('pt-BR')}% a.a.` : ''}.</p>
  </div>
}

function Bloco({ cartao, ctx }) {
  const bloco = BLOCO_POR_ID[cartao.item?.blocoId]
  const [opcoes, setOpcoes] = useState({})
  const id = cartao.item?.id
  if (id === 'dado-caminhao' || id === 'dado-veiculos') {
    return <div>
      <p className="lc-nota">{id === 'dado-caminhao' ? 'Só caminhões, sem ônibus. Publicação mensal da ANFAVEA.' : 'Caminhões e ônibus. Publicação mensal da ANFAVEA.'}</p>
      <HeavyVehicles segmentos={id === 'dado-caminhao' ? ['caminhoes'] : undefined} />
    </div>
  }
  if ((id === 'selic' || id === 'juros-cdi') && ctx.macro?.data) {
    const dias = cartao.periodo?.meses ? cartao.periodo.meses * 30 : cartao.periodo?.dias ?? 365
    const range = rangeFor(dias)
    return <div>
      <p className="lc-nota">Período: {cartao.periodo?.rotulo ?? '1 ano'}{cartao.frequencia ? ` · frequência ${cartao.frequencia} (um ponto por ${cartao.frequencia === 'mensal' ? 'mês' : cartao.frequencia === 'semanal' ? 'semana' : 'dia'})` : ''}.</p>
      {id === 'selic'
        ? <SelicChart macro={ctx.macro.data} range={range} frequencia={cartao.frequencia} />
        : <CdiChart macro={ctx.macro.data} range={range} frequencia={cartao.frequencia} />}
    </div>
  }
  if (!bloco) return <FaltaBloco cartao={cartao} />
  const moeda = cartao.item.blocoId.match(/^mercado-moeda-(\w+)$/)?.[1]
  if (moeda && (cartao.periodo || cartao.frequencia)) {
    const end = new Date(), start = new Date(end)
    if (cartao.periodo?.meses) start.setMonth(start.getMonth() - cartao.periodo.meses)
    else start.setDate(start.getDate() - (cartao.periodo?.dias ?? 360))
    return <div>
      <p className="lc-nota">Período pedido: {cartao.periodo?.rotulo ?? '12 meses'}{cartao.frequencia ? ` · frequência ${cartao.frequencia} (um ponto por ${cartao.frequencia === 'mensal' ? 'mês' : cartao.frequencia === 'semanal' ? 'semana' : 'dia'})` : ''}.</p>
      <HistoryChart currency={CURRENCIES.find((x) => x.code === moeda)} color={ctx.colors?.[moeda]} start={start} end={end} frequencia={cartao.frequencia} />
    </div>
  }
  const Corpo = bloco.Corpo
  return <div>
    {(cartao.periodo || cartao.frequencia) && <p className="lc-nota" role="status">Período/frequência pedidos não se aplicam a este bloco: mostrando o bloco atual, com a data dele.</p>}
    <div className={`sl sl-g-${bloco.grupo}${bloco.classe ? ` ${bloco.classe}` : ''} lc-bloco`}>
      <div className="sl-corpo"><Corpo ctx={ctx} opcoes={opcoes} onOpcoes={setOpcoes} ativo /></div>
    </div>
  </div>
}

// Estado e hora são do dado deste cartão, nunca da coleta de câmbio para todo mundo.
function estadoDoCartao(cartao, { quotes, macro, erro, pesados }) {
  if (cartao.tipo === 'nao-achou') return { selo: 'não encontrado', detalhe: 'Nada foi inserido como dado.' }
  if (cartao.tipo === 'falta-bloco') return { selo: 'falta bloco', detalhe: 'Sem peça inserível: nenhum número mostrado.' }
  if (cartao.tipo === 'calculadoras') return { selo: 'calculado na tela', detalhe: 'Cada calculadora usa o motor e a fonte da tela dela.' }
  if (cartao.tipo === 'iof') return { selo: 'calculado na tela', detalhe: 'Regra geral PJ do Decreto 6.306/2007; Finame zero.' }
  if (cartao.tipo === 'calculo') {
    const usd = quotes?.USD
    return {
      selo: 'calculado na tela',
      detalhe: `Motores das calculadoras${usd?.timestamp ? ` · USD/BRL de ${dataTimestamp(usd.timestamp)}${usd.stale || erro ? ' (último valor, coleta falhou ou reteve)' : ''}` : ''}${macro?.data?.generatedAt ? ` · CDI da coleta de ${dataTimestamp(macro.data.generatedAt)}` : ''}.`,
    }
  }
  const id = cartao.item?.id
  if (id === 'dado-caminhao' || id === 'dado-veiculos') {
    const d = pesados?.data
    if (!d) return { selo: pesados?.status === 'error' ? 'fonte indisponível' : 'carregando', detalhe: 'ANFAVEA mensal: aguardando a referência.' }
    return {
      selo: pesados.stale || d.stale ? 'última referência validada' : 'referência mensal',
      detalhe: `Referência ${d.period} · extração ${dataTimestamp(d.generatedAt)} · conferência ${dataTimestamp(d.checkedAt)}${pesados.stale ? ' · atualização falhou, mantida a última válida' : ''}.`,
    }
  }
  if (id === 'selic' || id === 'juros-cdi') {
    const serie = id === 'selic' ? macro?.data?.selic : macro?.data?.cdi
    const ultimo = serie?.at(-1)
    return {
      selo: macro?.stale ? 'último dado guardado' : 'série do Banco Central',
      detalhe: `${ultimo ? `Último ponto em ${dataTimestamp(ultimo[0])}` : 'Sem ponto na série'}${macro?.data?.generatedAt ? ` · coleta de ${dataTimestamp(macro.data.generatedAt)}` : ''}${macro?.stale ? ' · atualização falhou' : ''}.`,
    }
  }
  const moeda = cartao.item?.blocoId?.match(/^mercado-moeda-(\w+)$/)?.[1]
  if (moeda) {
    const q = quotes?.[moeda]
    if (!q?.timestamp) return { selo: erro ? 'coleta falhou' : 'carregando', detalhe: erro ? `Sem valor novo: ${erro}` : 'Aguardando a cotação desta moeda.' }
    return {
      selo: q.stale || erro ? 'último valor' : 'cotação atual',
      detalhe: `${moeda}/BRL de ${dataTimestamp(q.timestamp)}${q.stale || erro ? ` · coleta falhou ou reteve${q.error || erro ? `: ${q.error || erro}` : ''}` : ''}.`,
    }
  }
  return { selo: 'bloco do Painel', detalhe: 'A data do dado está no próprio bloco; não é a hora da coleta de câmbio.' }
}

export default function LousaCartao({ comando, quotes, macro, curves, hol, colors, erro }) {
  const cartao = useMemo(() => lerComando(comando), [comando])
  const pesados = useDataFile('heavy-vehicles.json')
  const ctx = useMemo(() => ({ quotes, macro, curves, hol, colors, agora: Date.now() }), [quotes, macro, curves, hol, colors])
  const grupo = cartao.item ? GRUPOS.find((g) => g.id === BLOCO_POR_ID[cartao.item.blocoId]?.grupo)?.label : null
  const estado = estadoDoCartao(cartao, { quotes, macro, erro, pesados })
  const vivo = ['cotação atual', 'série do Banco Central', 'referência mensal'].includes(estado.selo)
  return <main className="lc" aria-label={`Cartão do Painel: ${cartao.titulo}`}>
    <header>
      <p className="lc-comando">{comando}</p>
      <h2>{cartao.titulo}</h2>
      <p className="lc-estado"><span aria-hidden="true" className={vivo ? 'lc-vivo' : 'lc-parado'}>●</span> {estado.selo}{grupo ? ` · ${grupo}` : ''}</p>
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
      <span>{estado.detalhe}</span>
    </footer>
  </main>
}
export { ITEM_POR_ID }
