import { useEffect, useState } from 'react'
import { nbr5891 } from './format.js'
import MoneyInput from './MoneyInput.jsx'
import CalculatorHelp from './CalculatorHelp.jsx'
import { parseDecimal } from './emprestimo.js'
import { comSinal, formatarAoSair, lerNumeroSimples } from './numeroBr.js'
import { FINIMP_TERMS } from './finimpComparison.js'
import { MODALITIES, SYSTEM_OPTIONS, FINIMP_CURRENCY_LIST, PORTES, COMPOSICOES, PERIODICIDADES, FGI, FREQS, MOEDAS, AMORTS, IRRF_OPTIONS, newColumn, highlights, cetGroup, CET_GROUPS } from './creditModalities.js'

// Matriz da Necessidade do Cliente (desenho aprovado por Fernando em 01/12/2026): rótulos à esquerda e uma coluna por modalidade.
// Primeiro as linhas comuns, no padrão do Capital de Giro; depois as linhas próprias de cada modalidade, só quando ela está numa coluna,
// na ordem das colunas; por fim o custo final para o cliente, na hora. Só apresentação: as contas são as de creditModalities.js.

export const brl = v => Number.isFinite(v) ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'
// Duas casas decimais em todas as calculadoras (decisão de Fernando, 23/11/2026).
export const pct = v => Number.isFinite(v) ? `${nbr5891(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : 'Não mensurável'
export const day = d => d.split('-').reverse().join('/')
const GUARANTEES = ['', 'Aval', 'Recebíveis', 'Alienação fiduciária', 'Fundo garantidor (FGI)', 'Outra garantia']
export const isCdi = c => c.modality === 'giro-cdi' || (c.modality === 'outra' && c.rateType === 'cdi')

// Leitor de cada campo: o mesmo que a conta usa, para o formato ao sair do campo nunca mudar o número.
const LEITOR = { bIpca: comSinal(parseDecimal), xCupom: comSinal(parseDecimal), fFx: lerNumeroSimples,
  ...Object.fromEntries(['rate', 'cdiPercent', 'declaredCet', 'bAgent', 'bCost', 'bPart', 'bFgi', 'fFlat', 'fRate', 'cRate', 'dRate', 'dFee', 'xFx', 'xRate', 'xFlat', 'xGuar', 'xDi', 'xNdf'].map(key => [key, parseDecimal])) }

// Parcela que vai para a tela: a fixa, ou a média quando ela varia (pós-CDI, IPCA, SAC, 4131 travado no NDF).
// Só lê o fluxo que a conta já devolve; nenhuma projeção nova.
export function parcela(r, cdi) {
  const pays = r.rows.map(x => x.payment)
  const min = Math.min(...pays), max = Math.max(...pays), avg = r.paid / pays.length
  if (pays.length === 1) return { label: 'Pagamento único', value: r.firstPayment, note: `em ${day(r.lastDate)}` }
  if (r.modality === '4131') return { label: 'Parcela média', value: avg, note: `vai de ${brl(min)} a ${brl(max)}, travada no NDF` }
  if (r.floating && r.modality === 'bndes') return { label: 'Parcela média', value: avg, note: 'com o IPCA projetado; muda se o IPCA mudar' }
  if (r.floating) return { label: 'Parcela média', value: avg, note: `com o CDI de ${pct(cdi)} que a conta já usa; muda se o CDI mudar` }
  if (max - min > 0.005) return { label: 'Parcela média', value: avg, note: `vai de ${brl(min)} a ${brl(max)}` }
  return { label: 'Parcela', value: r.firstPayment, note: `1ª de ${pays.length}, em ${day(r.rows[0].date)}` }
}

// Legenda do CET de cada coluna: o que o número é e o que ele deixa de fora.
export function cetNote(r) {
  if (r.modality === '4131') return 'Custo efetivo com NDF, na mesma base das outras colunas. Estimado pelo DI e cupom até o NDF ser fechado.'
  if (r.floating && r.modality === 'bndes') return `CET sem o IPCA (regra do BC). ${r.projectedLabel}: ${pct(r.projectedCost * 100)} a.a., que não é CET.`
  if (r.floating && ['conta-garantida', 'desconto'].includes(r.modality)) return `${r.cetLabel}. ${r.projectedLabel}: ${r.projectedCost === null ? 'não mensurável' : `${pct(r.projectedCost * 100)} a.a.`}`
  if (r.floating) return `CET só da parte fixa (regra do BC). Custo com o CDI projetado: ${r.projectedCost === null ? 'não mensurável' : `${pct(r.projectedCost * 100)} a.a.`}, que não é CET.`
  return ''
}

// Selos objetivos: menor custo em reais entre todas; menor CET dentro do mesmo tipo de taxa. O 4131 com NDF disputa com os
// prefixados (decisão de Fernando, 01/12/2026); o pós-CDI fica de fora e se compara pelo custo em reais.
export function selos(results) {
  const best = highlights(results)
  const cet = (r, i) => {
    if (!r.ok) return ''
    const g = cetGroup(r)
    const won = best.lowestCet === i || best.lowestCetByGroup[g] === i
    if (!won) return ''
    const base = best.lowestCet === i || g === 'pre' ? 'menor CET' : `menor CET entre ${CET_GROUPS[g]}`
    return r.estimated ? `${base} · estimado` : base
  }
  return { best, cost: i => best.lowestCost === i ? 'menor custo' : '', cet }
}

function ModalityIcon({ id }) {
  const paths = {
    'giro-pre': 'M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7',
    'giro-cdi': 'M3 17l6-6 4 4 8-8M15 7h6v6',
    bndes: 'M4 4h16v16H4zM9 8l7 4-7 4z',
    finimp: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    'conta-garantida': 'M4 7h16v12H4zM4 11h16M8 15h3',
    desconto: 'M5 4h14v16l-3-2-2 2-2-2-2 2-2-2-3 2zM9 9h6M9 13h6',
    '4131': 'M3 12h13M12 8l4 4-4 4M20 5v14',
    outra: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18',
  }
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[id] ?? paths.outra} /></svg>
}

// Cabeçalho de cada coluna: modalidade, ajuda e o botão de tirar a coluna. O erro da conta aparece logo abaixo.
export function ColumnHead({ index, col, set, onRemove, canRemove, result, individual }) {
  const m = col.modality
  const label = MODALITIES.find(x => x.id === m)?.label ?? 'Modalidade'
  const name = individual ? 'Operação' : `Coluna ${index + 1}`
  return <div className={`credit-mx-head credit-card-${m}`}>
    <div className="credit-mx-head-row">
      <span className="credit-card-icon"><ModalityIcon id={m} /></span>
      <label htmlFor={`credit-c${index + 1}-modality`}><span>{name}</span>
        <select id={`credit-c${index + 1}-modality`} value={m} onChange={e => set({ ...newColumn(e.target.value), value: col.value, term: col.term, grace: col.grace, system: col.system, guarantee: col.guarantee, guaranteeValue: col.guaranteeValue })}>{MODALITIES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      <CalculatorHelp title={label}><p>{MODALITIES.find(x => x.id === m)?.hint}</p><p><b>Valores iniciais são exemplos.</b> Troque pelos dados da proposta antes de {individual ? 'gerar a cotação' : 'comparar'}.</p><p>Campo vazio segue a demanda do cliente, no topo.</p></CalculatorHelp>
      <button type="button" className="credit-mx-remove" onClick={onRemove} disabled={!canRemove} aria-label={`Tirar a ${name.toLowerCase()}`} title={canRemove ? 'Tirar esta coluna' : 'Fica pelo menos uma operação'}>×</button>
    </div>
    {result && !result.ok && <p className="credit-card-error credit-alert" role="status">{result.error ?? '—'}</p>}
  </div>
}

// Campos de uma coluna. Cada célula devolve { node, cap } (campo ou texto com legenda) ou null (não se aplica).
function fieldKit(col, i, update, fixar, colName) {
  const id = key => `credit-c${i + 1}-${key}`
  const aria = label => `${label} · ${colName}`
  const blur = key => LEITOR[key] ? formatarAoSair(LEITOR[key], v => fixar(key, v)) : undefined
  const input = (key, label, { unit, placeholder, numeric = true, disabled } = {}) => <span className="credit-mx-input">
    <input id={id(key)} aria-label={aria(label)} inputMode={numeric ? 'decimal' : undefined} placeholder={placeholder} disabled={disabled} value={col[key]} onChange={e => update(key, e.target.value)} onBlur={blur(key)} />{unit && <em>{unit}</em>}</span>
  const choose = (key, label, options, { disabled } = {}) => <select id={id(key)} aria-label={aria(label)} disabled={disabled} value={col[key]} onChange={e => update(key, e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
  const amount = (key, label, placeholder) => <MoneyInput id={id(key)} aria-label={aria(label)} placeholder={placeholder} value={col[key]} onChange={v => update(key, v)} />
  const check = (key, label) => <label className="credit-check"><input type="checkbox" id={id(key)} checked={col[key]} onChange={e => update(key, e.target.checked)} /> {label}</label>
  const area = (key, label) => <textarea id={id(key)} aria-label={aria(label)} placeholder="AAAA-MM-DD" value={col[key]} onChange={e => update(key, e.target.value)} />
  return { input, choose, amount, check, area }
}
const cell = (node, cap) => ({ node, cap })
const fixed = (text, cap) => ({ node: <span className="credit-mx-fixed">{text}</span>, cap })
const calc = (text, cap) => ({ node: <span className="credit-mx-calc">{text}</span>, cap })

// Linhas comuns, na ordem do Capital de Giro (escolha de Fernando: as oito).
const COMMON = [
  ['indexador', 'Indexador'], ['taxa', 'Taxa de juros'], ['prazo', 'Prazo', 'vazio segue o topo'], ['carencia', 'Carência', 'vazio segue o topo'],
  ['tac', 'TAC e fee na liberação'], ['outros', 'Outros, em cada pagamento'], ['iof', 'IOF'], ['garantia', 'Garantia'],
]
const EXTRA_TITLE = { 'giro-cdi': 'Só do Capital de Giro pós-CDI', bndes: 'Só do BNDES', '4131': 'Só do 4131', finimp: 'Só do FINIMP', 'conta-garantida': 'Só da Conta Garantida', desconto: 'Só do Desconto de duplicata', outra: 'Só de Outra modalidade' }

function columnSpec(col, i, r, shared, k, cdi, scenario) {
  const m = col.modality
  const ok = r?.ok
  const cdiMode = isCdi(col)
  const iofPj = cell(<>{k.choose('profile', 'IOF', [['pj', 'Pessoa jurídica'], ['simples', 'Simples Nacional / MEI']])}{col.profile === 'simples' && k.check('eligible', 'Confirmo a opção pelo Simples/MEI')}</>)
  const garantia = cell(k.choose('guarantee', 'Garantia', GUARANTEES.map(g => [g, g || 'Não informada'])))
  const prazo = cell(k.input('term', 'Prazo', { unit: 'meses', placeholder: shared.term }))
  const carencia = (unit = 'meses', cap) => cell(k.input('grace', 'Carência', { unit, placeholder: shared.grace }), cap)
  const usedCdi = ['CDI usado na conta', calc(`${pct(cdi)} a.a.`, `cenário ${scenario.toLowerCase()}`)]
  const more = {
    valor: cell(k.amount('value', 'Valor próprio', shared.value)),
    amortizacao: ['giro-pre', 'giro-cdi', 'outra', 'bndes'].includes(m) ? cell(k.choose('system', 'Amortização própria', [['', 'Igual à do topo'], ...SYSTEM_OPTIONS])) : null,
    garantiaValor: cell(k.amount('guaranteeValue', 'Valor da garantia', 'opcional')),
    feriados: cdiMode || (m === 'conta-garantida' && col.cCount === 'business') ? cell(k.area('holidays', 'Feriados do calendário contratado')) : null,
  }
  if (['giro-pre', 'giro-cdi', 'outra'].includes(m)) return { more,
    common: {
      indexador: m === 'outra' ? cell(k.choose('rateType', 'Indexador', [['fixed', 'Prefixado'], ['cdi', 'CDI + spread']])) : fixed(cdiMode ? 'CDI + spread' : 'Prefixado'),
      taxa: cell(<>{k.input('rate', cdiMode ? 'Spread' : 'Taxa de juros')}{k.choose('unit', 'Unidade da taxa', [['am', '% a.m.'], ['aa', '% a.a.']])}</>, cdiMode ? 'spread sobre o CDI' : null),
      prazo, carencia: carencia(), tac: cell(k.amount('fees', 'TAC e fee na liberação')), outros: cell(k.amount('monthlyFees', 'Outros, em cada pagamento')), iof: iofPj, garantia,
    },
    extra: m === 'giro-cdi' ? [['Percentual do CDI', cell(k.input('cdiPercent', 'Percentual do CDI', { unit: '% do CDI' }))], usedCdi]
      : m === 'outra' ? [['Nome da modalidade', cell(k.input('name', 'Nome da modalidade', { numeric: false, placeholder: 'Ex.: Cédula de crédito' }))],
        ...(cdiMode ? [['Percentual do CDI', cell(k.input('cdiPercent', 'Percentual do CDI', { unit: '% do CDI' }))], usedCdi] : []),
        ['CET informado pelo banco', cell(k.input('declaredCet', 'CET informado pelo banco', { unit: '% a.a.' }), 'opcional')]] : [],
  }
  if (m === 'bndes') {
    const porte = PORTES.find(p => p.id === col.bPorte)
    return { more,
      common: {
        indexador: cell(k.choose('bLine', 'Indexador', [['tfb', 'TFB (prefixada)'], ['tfc', 'TFC (prefixada)'], ['tlp', 'TLPCAP (IPCA capitalizado)']]), 'linha do BNDES'),
        taxa: calc(ok ? `${pct(r.finalRate)} a.a.` : '—', 'taxa final, das linhas do BNDES'),
        prazo, carencia: carencia('meses', 'juros pagos na carência'), tac: cell(k.amount('bTac', 'TAC')), outros: null,
        iof: cell(<>{k.choose('bIof', 'IOF', [['zero', 'Alíquota zero (Finame)'], ['pj', 'Pessoa jurídica geral'], ['simples', 'Simples/MEI']])}{col.bIof === 'simples' && k.check('eligible', 'Confirmo a opção pelo Simples/MEI')}</>),
        garantia,
      },
      extra: [
        ['Custo financeiro', cell(k.input('bCost', 'Custo financeiro', { unit: '% a.a.' }))],
        ['Porte da empresa', cell(k.choose('bPorte', 'Porte da empresa', PORTES.map(p => [p.id, p.label])), porte && `taxa do BNDES ${pct(porte.taxa)} a.a.`)],
        ['Spread do agente', cell(k.input('bAgent', 'Spread do agente', { unit: '% a.a.' }))],
        ['Participação do BNDES', cell(k.input('bPart', 'Participação do BNDES', { unit: '%' }))],
        ['Composição da taxa', cell(k.choose('bComp', 'Composição da taxa', COMPOSICOES.map(c => [c.id, c.label])))],
        ['Periodicidade', cell(k.choose('bPeriod', 'Periodicidade', PERIODICIDADES.map(p => [String(p.id), p.label])))],
        ...(col.bLine === 'tlp' ? [['IPCA projetado', cell(k.input('bIpca', 'IPCA projetado', { unit: '% a.a.' }))]] : []),
        ['Garantia FGI', cell(k.input('bFgi', 'Garantia FGI', { unit: '% garantido' }), `${FGI.percentualMin}% a ${FGI.percentualMax}%, múltiplos de ${FGI.percentualMultiplo}; vazio, sem FGI`)],
        ['Encargo do FGI (ECG)', col.bFgi.trim() ? cell(k.check('bFgiInc', 'Incorporar ao financiamento'), col.bFgiInc ? 'somado ao valor financiado' : 'pago na liberação') : fixed('—', 'só com FGI')],
      ],
    }
  }
  if (m === '4131') {
    const moeda = MOEDAS.find(x => x.id === col.xCurrency) ?? MOEDAS[0]
    return { more,
      common: {
        indexador: fixed('Moeda + taxa all-in', 'travado em reais pelo NDF'),
        taxa: cell(k.input('xRate', 'Taxa all-in', { unit: '% a.a.' }), `em ${moeda.nome}, all-in`),
        prazo, carencia: carencia('pagamentos'), tac: cell(k.input('xFlat', 'Tarifa flat', { unit: '%' }), 'tarifa flat'), outros: null,
        iof: calc(ok ? pct(r.x4131.iofRate) : '—', 'IOF-câmbio, automático pelo prazo médio'), garantia,
      },
      extra: [
        ['Moeda', cell(k.choose('xCurrency', 'Moeda', MOEDAS.map(x => [x.id, x.Nome])))],
        ['Câmbio de entrada', cell(k.input('xFx', 'Câmbio de entrada', { unit: `R$ por ${moeda.sym}` }))],
        [`Valor em ${moeda.nome}`, calc(ok ? `${moeda.sym} ${r.x4131.principal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—', 'valor do topo dividido pelo câmbio')],
        ['Pagamentos', cell(k.choose('xFreq', 'Pagamentos', FREQS.map(f => [f.id, f.label])))],
        ['Amortização do principal', cell(k.choose('xAmort', 'Amortização do principal', AMORTS.map(a => [a.id, a.label])), col.xAmort === 'parcelas' ? 'parcelas iguais de principal; o Price do topo não vale para o 4131' : 'principal no vencimento')],
        ['IR na fonte sobre os juros', cell(k.choose('xGross', 'IR na fonte sobre os juros', [['nao', 'Já incluído na taxa'], ['sim', 'Somar à taxa (gross-up)']]))],
        ['Alíquota do IR', cell(k.choose('xIrrf', 'Alíquota do IR', IRRF_OPTIONS.map(o => [o.id, o.label]), { disabled: col.xGross !== 'sim' }), col.xGross === 'sim' ? null : 'vale só quando o IR é somado à taxa')],
        ['Fiança ou SBLC', cell(k.input('xGuar', 'Fiança ou SBLC', { unit: '% a.a.' }))],
        ['DI pré do prazo', cell(k.input('xDi', 'DI pré do prazo', { unit: '% a.a.' }))],
        [moeda.juro, cell(k.input('xCupom', moeda.juro, { unit: '% a.a.' }))],
        ['Acréscimo do banco no NDF', cell(k.input('xNdf', 'Acréscimo do banco no NDF', { unit: '%' }))],
      ],
    }
  }
  if (m === 'finimp') return { more,
    common: {
      indexador: fixed(`${col.fCurrency} · taxa anual simples`, 'base 360'), taxa: cell(k.input('fRate', 'Taxa anual simples', { unit: '% a.a.' })),
      prazo: cell(k.choose('fDays', 'Prazo', [['auto', 'Igual ao topo (meses × 30)'], ...FINIMP_TERMS.map(d => [String(d), `${d} dias`])]), 'pagamento único'),
      carencia: null, tac: cell(k.amount('fTac', 'TAC')), outros: null, iof: fixed('Sem IOF', 'como na calculadora FINIMP'), garantia,
    },
    extra: [
      ['Moeda', cell(k.choose('fCurrency', 'Moeda', FINIMP_CURRENCY_LIST.map(c => [c, c])))],
      ...(col.fCurrency !== 'BRL' ? [['Câmbio', cell(k.input('fFx', 'Câmbio', { unit: 'R$ por unidade' }))]] : []),
      ['Flat', cell(k.input('fFlat', 'Flat', { unit: '% do principal' }))],
    ],
  }
  if (m === 'conta-garantida') return { more,
    common: {
      indexador: fixed('Taxa do banco', 'sem indexador'), taxa: cell(k.input('cRate', 'Taxa', { unit: '% a.m.' })),
      prazo: cell(k.input('cDays', 'Dias de utilização', { unit: 'dias de uso', placeholder: String((Number.parseInt(shared.term, 10) || 0) * 30) })),
      carencia: null, tac: fixed('Não modeladas', 'tarifas fora desta modalidade'), outros: null, iof: iofPj, garantia,
    },
    extra: [
      ['Base da taxa', cell(k.choose('cBase', 'Base da taxa', [['30', '30 dias'], ['360', '360 dias'], ['365', '365 dias'], ['252', '252 dias']]))],
      ['Conversão diária', cell(k.choose('cConv', 'Conversão diária', [['proportional', 'Proporcional'], ['equivalent', 'Equivalente']]))],
      ['Contagem de dias', cell(k.choose('cCount', 'Contagem de dias', [['calendar', 'Corridos'], ['business', 'Úteis']]))],
    ],
  }
  // Desconto de duplicata.
  return { more,
    common: {
      indexador: cell(k.choose('dConv', 'Indexador', [['commercial30', 'Por fora (comercial)'], ['rational30', 'Por dentro (racional)']])), taxa: cell(k.input('dRate', 'Taxa de desconto', { unit: '% a.m.' })),
      prazo: cell(k.input('dDays', 'Prazo médio dos títulos', { unit: 'dias, prazo médio' })), carencia: null, tac: cell(k.amount('dTac', 'TAC')), outros: null, iof: iofPj, garantia,
    },
    extra: [
      ['Tarifa dos títulos', cell(k.choose('dFeeMode', 'Tarifa dos títulos', [['total', 'Total por operação (R$)'], ['unit', 'Unitária × quantidade (R$)'], ['percent', 'Percentual do nominal (%)']]))],
      ['Valor da tarifa dos títulos', cell(k.input('dFee', 'Valor da tarifa dos títulos'))],
      ['Quantidade de títulos', cell(k.input('dTitles', 'Quantidade de títulos'))],
    ],
  }
}

const Td = ({ c }) => c ? <td>{c.node}{c.cap && <span className="credit-mx-cap">{c.cap}</span>}</td> : <td className="credit-mx-na">não se aplica</td>

// A matriz. `children` são os cabeçalhos de coluna (ColumnHead), na ordem das colunas.
export function ModalityMatrix({ columns, results, shared, setColumn, fixarColuna, onAdd, canAdd, cdi, scenario, children }) {
  const heads = [children].flat()
  const specs = columns.map((col, i) => {
    const update = (key, value) => setColumn(i)({ ...col, [key]: value })
    // Formato ao sair do campo: grava só o texto, sem desfazer a confirmação do resultado.
    const fixar = (key, value) => fixarColuna(i)({ ...col, [key]: value })
    return columnSpec(col, i, results[i], shared, fieldKit(col, i, update, fixar, columns.length === 1 ? 'operação' : `coluna ${i + 1}`), cdi, scenario)
  })
  // "Mais condições" fica fechado; abre sozinho quando o erro de uma coluna é na garantia, para o campo não ficar escondido.
  const [moreOpen, setMoreOpen] = useState(false)
  const guaranteeError = results.some(r => r && !r.ok && /garantia/i.test(r.error ?? ''))
  useEffect(() => { if (guaranteeError) setMoreOpen(true) }, [guaranteeError])
  const span = columns.length + (canAdd ? 1 : 0)
  const add = canAdd ? <td className="credit-mx-addcol" aria-hidden="true" /> : null
  const section = (title, note, className = '') => <tr className={`credit-mx-sec ${className}`}><th scope="colgroup">{title}</th><td colSpan={span}>{note}</td></tr>
  // Blocos próprios: na ordem em que a modalidade aparece nas colunas; uma linha por rótulo, mesmo com a modalidade repetida.
  const blocks = []
  columns.forEach((col, i) => {
    let block = blocks.find(b => b.modality === col.modality)
    if (!block) blocks.push(block = { modality: col.modality, labels: [] })
    for (const [label] of specs[i].extra) if (!block.labels.includes(label)) block.labels.push(label)
  })
  const { best, cost, cet } = selos(results)
  const multi = columns.length > 1
  const res = (label, small, get, className = '') => <tr className={`credit-mx-res ${className}`}><th scope="row">{label}{small && <small>{small}</small>}</th>
    {results.map((r, i) => <td key={i}>{r?.ok ? get(r, i) : <span className="credit-mx-cap">—</span>}</td>)}{add}</tr>
  const moreRows = [['valor', 'Valor próprio', 'vazio segue o topo'], ['amortizacao', 'Amortização própria'], ['garantiaValor', 'Valor da garantia', 'cobertura nominal'], ['feriados', 'Feriados do calendário contratado', 'AAAA-MM-DD']]
    .filter(([key]) => specs.some(s => s.more[key]))
  const modalityName = id => MODALITIES.find(x => x.id === id)?.label ?? id
  return <div className="credit-scroll credit-mx-scroll" tabIndex="0" role="region" aria-label="Comparação das modalidades">
    <table className="credit-mx">
      <caption>Condições em linhas · modalidades em colunas</caption>
      <thead><tr><th scope="col">Condição</th>{heads.map((h, i) => <th scope="col" key={i}>{h}</th>)}
        {canAdd && <th scope="col" className="credit-mx-addcol"><button type="button" className="credit-mx-add" onClick={onAdd}>+ Modalidade</button></th>}</tr></thead>
      <tbody>
        {section(multi ? 'Linhas comuns' : 'Condições', 'padrão do Capital de Giro')}
        {COMMON.map(([key, label, small]) => <tr key={key}><th scope="row">{label}{small && <small>{small}</small>}</th>{specs.map((s, i) => <Td key={i} c={s.common[key]} />)}{add}</tr>)}
        {blocks.filter(b => b.labels.length).map(b => [
          section(EXTRA_TITLE[b.modality], `aparecem porque há ${modalityName(b.modality)} na ${multi ? 'comparação' : 'cotação'}`, 'credit-mx-extra'),
          ...b.labels.map(label => <tr key={`${b.modality}-${label}`} className="credit-mx-extra-row"><th scope="row">{label}</th>
            {columns.map((col, i) => col.modality === b.modality ? (c => c ? <Td key={i} c={c[1]} /> : <td key={i} className="credit-mx-na">—</td>)(specs[i].extra.find(([l]) => l === label)) : <Td key={i} c={null} />)}{add}</tr>),
        ])}
        <tr className="credit-mx-sec credit-mx-more"><th scope="colgroup" colSpan={span + 1}><button type="button" aria-expanded={moreOpen} onClick={() => setMoreOpen(o => !o)}>{moreOpen ? '−' : '+'} Mais condições (opcional)</button></th></tr>
        {moreRows.map(([key, label, small]) => <tr key={key} hidden={!moreOpen}><th scope="row">{label}{small && <small>{small}</small>}</th>{specs.map((s, i) => <Td key={i} c={s.more[key]} />)}{add}</tr>)}
        {section('Custo final para o cliente', 'estimado, com os dados acima')}
        {res('Quanto entra no caixa', null, r => <><b>{brl(r.net)}</b><span className="credit-mx-cap">{r.value - r.net > 0.005 ? `${brl(r.value - r.net)} descontados na liberação` : 'sem desconto na liberação'}</span></>)}
        {res('Parcela', 'média, quando ela varia', r => { const p = parcela(r, cdi); return <><b>{brl(p.value)}</b><span className="credit-mx-cap">{p.label === 'Parcela' ? p.note : `${p.label.toLowerCase()}, ${p.note}`}</span></> })}
        {res('Quanto paga no total', null, r => <b>{brl(r.total)}</b>)}
        {res('Quanto custa em reais', 'pago no total menos o valor contratado', (r, i) => <><b>{brl(r.cost)}</b>{multi && cost(i) && <span className="credit-mx-pill">{cost(i)}</span>}</>, 'credit-mx-cost')}
        {res('CET', null, (r, i) => <><b>{r.cet === null ? 'Não mensurável' : `${pct(r.cet * 100)} a.a.`}</b>{multi && cet(r, i) && <span className="credit-mx-pill">{cet(r, i)}</span>}{cetNote(r) && <span className="credit-mx-cap">{cetNote(r)}</span>}</>)}
      </tbody>
    </table>
    {multi && best.mixed && <p className="credit-hint">O selo de menor CET compara só operações do mesmo tipo de taxa; o 4131 com NDF entra com os prefixados. Entre tipos diferentes, vale o custo em reais.</p>}
  </div>
}

// Resultado da comparação (pedido de Fernando, 01/12/2026): o menor custo em destaque e, ao lado, o custo de cada uma das outras,
// com o total pago e a parcela (a média, quando ela varia). Custo em reais = pago no total menos o valor contratado.
export function CustoFinal({ results, cdi }) {
  const { best, cet } = selos(results)
  const w = best.lowestCost
  if (w === null) return null
  const name = i => `${i + 1}. ${results[i].label}`
  const win = results[w]
  const est = r => r.x4131 ? `estimado com DI de ${pct(r.x4131.di)} e ${(MOEDAS.find(x => x.id === r.x4131.currency) ?? MOEDAS[0]).juro.toLowerCase()} de ${pct(r.x4131.cupom)}` : ''
  const parc = r => { const p = parcela(r, cdi); return <div><dt>{p.label}</dt><dd>{brl(p.value)}<small>{p.note}</small></dd></div> }
  return <section className="credit-final" aria-label="Custo final para o cliente">
    <article className="credit-final-win">
      <span className="credit-mx-pill">Menor custo</span>
      <h4>{name(w)}</h4>
      <p className="credit-final-cost"><b>{brl(win.cost)}</b><span>custo em reais{win.estimated && est(win) ? `, ${est(win)}` : ''}</span></p>
      <dl>
        {parc(win)}
        <div><dt>Paga no total</dt><dd>{brl(win.total)}</dd></div>
        <div><dt>Entra no caixa</dt><dd>{brl(win.net)}</dd></div>
        <div><dt>{win.cetLabel === 'CET' ? 'CET' : win.cetLabel}</dt><dd>{win.cet === null ? 'Não mensurável' : `${pct(win.cet * 100)} a.a.`}{cet(win, w) && <small>{cet(win, w)}</small>}</dd></div>
      </dl>
    </article>
    <div className="credit-final-others">{results.map((r, i) => i === w ? null : <article key={i} className="credit-final-other">
      <h4>{name(i)}</h4>
      <p className="credit-final-cost"><b>{brl(r.cost)}</b><span>{brl(r.cost - win.cost)} a mais que {win.label}</span></p>
      <dl>{parc(r)}<div><dt>Paga no total</dt><dd>{brl(r.total)}</dd></div></dl>
    </article>)}</div>
    <p className="credit-final-note">Custo em reais = o que o cliente paga no total (parcelas mais IOF, tarifas e encargos descontados na liberação) menos o valor contratado. É a única medida que vale para comparar prefixado, pós-CDI e 4131 juntos.</p>
  </section>
}
