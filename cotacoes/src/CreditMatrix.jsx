import { useEffect, useRef } from 'react'
import { nbr5891 } from './format.js'
import MoneyInput from './MoneyInput.jsx'
import CalculatorHelp from './CalculatorHelp.jsx'
import { cetExplica } from './CetExemplo.jsx'
import { exemploDaLinha } from './cetExemplos.js'
import { parseDecimal } from './emprestimo.js'
import { comSinal, formatarAoSair, lerNumeroSimples } from './numeroBr.js'
import { referenciaDoCampo, referencias } from './creditReferencias.js'
import { FINIMP_TERMS } from './finimpComparison.js'
import { MODALITIES, SYSTEM_OPTIONS, FINIMP_CURRENCY_LIST, PORTES, USOS_BNDES, usoBndes, taxaBndesDaColuna, COMPOSICOES, PERIODICIDADES, FGI, FGI_PEAC, FREQS, MOEDAS, AMORTS, faltaNaColuna, taxasDe, trocarModalidade } from './creditModalities.js'

// Cartões da Necessidade do Cliente (pedido de Fernando, 23/12/2026; antes, uma tabela com 46 campos à vista): um cartão por linha,
// com o que vem da cotação do banco, o resultado na hora e o resto em Ajustes finos. Só apresentação: as contas são as de creditModalities.js.

export const brl = v => Number.isFinite(v) ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'
// Duas casas decimais em todas as calculadoras (decisão de Fernando, 23/11/2026).
export const pct = v => Number.isFinite(v) ? `${nbr5891(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : 'Não mensurável'
export const day = d => d.split('-').reverse().join('/')
const GUARANTEES = ['', 'Aval', 'Recebíveis', 'Alienação fiduciária', 'Fundo garantidor (FGI)', 'Outra garantia']
export const isCdi = c => c.modality === 'giro-cdi' || (c.modality === 'outra' && c.rateType === 'cdi')

// Leitor de cada campo: o mesmo que a conta usa, para o formato ao sair do campo nunca mudar o número.
const LEITOR = { bIpca: comSinal(parseDecimal), xCupom: comSinal(parseDecimal), fFx: lerNumeroSimples,
  ...Object.fromEntries(['rate', 'cdiPercent', 'declaredCet', 'bAgent', 'bCost', 'bPart', 'bFgi', 'fFlat', 'fRate', 'cRate', 'dRate', 'dFee', 'xFx', 'xRate', 'xFlat', 'xGuar', 'xDi', 'xNdf', 'xIrrf'].map(key => [key, parseDecimal])) }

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
  if (r.modality === '4131') return 'Custo efetivo com NDF, na mesma base das outras linhas. Estimado pelo DI e cupom até o NDF ser fechado.'
  if (!r.floating) return ''
  if (r.modality === 'bndes') return `CET sem o IPCA (regra do BC). ${r.projectedLabel}: ${pct(r.projectedCost * 100)} a.a., que não é CET.`
  const projected = r.projectedCost === null ? 'não mensurável' : `${pct(r.projectedCost * 100)} a.a.`
  if (['conta-garantida', 'desconto'].includes(r.modality)) return `${r.cetLabel}. ${r.projectedLabel}: ${projected}`
  return `CET só da parte fixa (regra do BC). Custo com o CDI projetado: ${projected}, que não é CET.`
}

// Sem selo nem classificação entre operações (regra de Fernando, 19/12/2026, a mesma das grades do BNDES e do FINIMP):
// custo e CET aparecem lado a lado, na ordem das colunas, e nenhuma operação é apontada como a melhor.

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

// Cabeçalho de cada cartão: modalidade, ajuda e o botão de tirar a linha.
export function ColumnHead({ index, col, set, onRemove, canRemove, individual }) {
  const m = col.modality
  const modality = MODALITIES.find(x => x.id === m)
  const name = individual ? 'Operação' : `Linha ${index + 1}`
  return <div className={`credit-mx-head credit-card-${m}`}>
    <span className="credit-card-icon"><ModalityIcon id={m} /></span>
    <label htmlFor={`credit-c${index + 1}-modality`}><span>{name}</span>
      <select id={`credit-c${index + 1}-modality`} value={m} onChange={e => set(trocarModalidade(col, e.target.value))}>{MODALITIES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
    <CalculatorHelp title={modality?.label ?? 'Modalidade'}><p>{modality?.hint}</p><p>As taxas começam em branco: digite as da proposta do banco. As demais condições ficam em Ajustes finos.</p><p>Prazo, carência e valor vazios seguem a demanda do cliente, no topo.</p></CalculatorHelp>
    <button type="button" className="credit-mx-remove" onClick={onRemove} disabled={!canRemove} aria-label={`Tirar a ${name.toLowerCase()}`} title={canRemove ? 'Tirar esta linha' : 'Fica pelo menos uma operação'}>×</button>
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

// Condições comuns, na ordem do Capital de Giro (ordem definida por Fernando: as oito).
const COMMON = [
  ['indexador', 'Indexador'], ['taxa', 'Taxa de juros'], ['prazo', 'Prazo'], ['carencia', 'Carência'],
  ['tac', 'TAC e fee na liberação'], ['outros', 'Outros, em cada pagamento'], ['iof', 'IOF'], ['garantia', 'Garantia'],
]
// Condições próprias da linha, sempre em Ajustes finos.
const MORE = [['valor', 'Valor próprio'], ['amortizacao', 'Amortização própria'], ['garantiaValor', 'Valor da garantia'], ['feriados', 'Feriados do calendário contratado']]

// `principais`: comuns que ficam à vista. Em `extra`, o terceiro item é o campo da cotação que também fica à vista.
function columnSpec(col, i, r, shared, k, cdi, scenario) {
  const m = col.modality
  const ok = r?.ok
  const principais = ['finimp', 'conta-garantida', 'desconto'].includes(m) ? ['taxa', 'prazo'] : ['taxa']
  const cdiMode = isCdi(col)
  const iofPj = fixed('Cobra IOF')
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
  if (['giro-pre', 'giro-cdi', 'outra'].includes(m)) {
    const cdiRows = [['Percentual do CDI', cell(k.input('cdiPercent', 'Percentual do CDI', { unit: '% do CDI' }))], usedCdi]
    let extra = []
    if (m === 'giro-cdi') extra = cdiRows
    if (m === 'outra') extra = [
      ['Nome da modalidade', cell(k.input('name', 'Nome da modalidade', { numeric: false, placeholder: 'Ex.: Cédula de crédito' }))],
      ...(cdiMode ? cdiRows : []),
      ['CET informado pelo banco', cell(k.input('declaredCet', 'CET informado pelo banco', { unit: '% a.a.' }), 'opcional')],
    ]
    return { more, principais, extra,
      common: {
        indexador: m === 'outra' ? cell(k.choose('rateType', 'Indexador', [['fixed', 'Prefixado'], ['cdi', 'CDI + spread']])) : fixed(cdiMode ? 'CDI + spread' : 'Prefixado'),
        taxa: cell(m === 'outra' ? <>{k.input('rate', cdiMode ? 'Spread' : 'Taxa de juros')}{k.choose('unit', 'Unidade da taxa', [['am', '% a.m.'], ['aa', '% a.a.']])}</> : k.input('rate', cdiMode ? 'Spread ao mês' : 'Taxa de juros ao mês', { unit: '% a.m.' }), cdiMode ? 'spread sobre o CDI' : null),
        prazo, carencia: carencia(), tac: cell(k.amount('fees', 'TAC e fee na liberação')), outros: cell(k.amount('monthlyFees', 'Outros, em cada pagamento')), iof: iofPj, garantia,
      },
    }
  }
  if (m === 'bndes') {
    const giro = usoBndes(col).id === 'giro'
    return { more, principais,
      common: {
        indexador: cell(k.choose('bLine', 'Indexador', [['tfb', 'TFB (prefixada)'], ['tfc', 'TFC (prefixada)'], ['tlp', 'TLPCAP (IPCA capitalizado)']]), 'custo financeiro do BNDES'),
        taxa: calc(ok ? `${pct(r.finalRate)} a.a.` : '—', 'taxa final: custo financeiro + BNDES + agente'),
        prazo, carencia: carencia('meses', 'juros pagos na carência'), tac: cell(k.amount('bTac', 'TAC')), outros: null,
        iof: giro ? iofPj : fixed('Não cobra IOF', 'recursos da FINAME'),
        garantia,
      },
      extra: [
        ['Linha do BNDES', cell(k.choose('bUso', 'Linha do BNDES', USOS_BNDES.map(x => [x.id, x.label])), giro ? 'capital de giro, receita de até R$ 300 milhões por ano' : 'compra de materiais, com recursos da FINAME'), 'bUso'],
        ['Custo financeiro', cell(k.input('bCost', 'Custo financeiro', { unit: '% a.a.' })), 'bCost'],
        ['Porte da empresa', cell(k.choose('bPorte', 'Porte da empresa', PORTES.map(p => [p.id, p.label])), `taxa do BNDES ${pct(taxaBndesDaColuna(col))} a.a.`)],
        ['Spread do agente', cell(k.input('bAgent', 'Spread do agente', { unit: '% a.a.' })), 'bAgent'],
        ['Participação do BNDES', cell(k.input('bPart', 'Participação do BNDES', { unit: '%' }))],
        ['Composição da taxa', cell(k.choose('bComp', 'Composição da taxa', COMPOSICOES.map(c => [c.id, c.label])))],
        ['Periodicidade', cell(k.choose('bPeriod', 'Periodicidade', PERIODICIDADES.map(p => [String(p.id), p.label])))],
        ...(col.bLine === 'tlp' ? [['IPCA projetado', cell(k.input('bIpca', 'IPCA projetado', { unit: '% a.a.' }))]] : []),
        ['Tipo de FGI', cell(k.choose('bFgiTipo', 'Tipo de FGI', [['tradicional', 'FGI Tradicional'], ['peac', 'FGI PEAC']]))],
        ['Garantia FGI', col.bFgiTipo === 'peac'
          ? cell(k.choose('bFgi', 'Garantia FGI', [['', 'Sem FGI'], [String(FGI_PEAC.percentual), `${FGI_PEAC.percentual}% garantido`]]), `no PEAC é sempre ${FGI_PEAC.percentual}%; prazo de ${FGI_PEAC.prazoMin} a ${FGI_PEAC.prazoMax} meses`)
          : cell(k.input('bFgi', 'Garantia FGI', { unit: '% garantido' }), `${FGI.percentualMin}% a ${FGI.percentualMax}%, múltiplos de ${FGI.percentualMultiplo}; vazio, sem FGI`)],
        ['Encargo do FGI (ECG)', !col.bFgi.trim() ? fixed('—', 'só com FGI') : col.bFgiTipo === 'peac' ? fixed('Pago na liberação', r?.fgiNota || 'desconto pelo ano da liberação') : cell(k.check('bFgiInc', 'Incorporar ao financiamento'), col.bFgiInc ? 'somado ao valor financiado' : 'pago na liberação')],
      ],
    }
  }
  if (m === '4131') {
    const moeda = MOEDAS.find(x => x.id === col.xCurrency) ?? MOEDAS[0]
    return { more, principais,
      common: {
        indexador: fixed('Moeda + taxa all-in', 'travado em reais pelo NDF'),
        taxa: cell(k.input('xRate', 'Taxa all-in', { unit: '% a.a.' }), `em ${moeda.nome}, all-in`),
        prazo, carencia: carencia('pagamentos'), tac: cell(k.input('xFlat', 'Tarifa flat', { unit: '%' }), 'tarifa flat'), outros: null,
        iof: ok ? fixed(r.x4131.iofRate > 0 ? 'Cobra IOF' : 'Não cobra IOF', 'IOF-câmbio') : fixed('IOF-câmbio automático', 'depende do prazo médio'), garantia,
      },
      extra: [
        ['Moeda', cell(k.choose('xCurrency', 'Moeda', MOEDAS.map(x => [x.id, x.Nome]))), 'xCurrency'],
        ['Câmbio de entrada', cell(k.input('xFx', 'Câmbio de entrada', { unit: `R$ por ${moeda.sym}` })), 'xFx'],
        [`Valor em ${moeda.nome}`, calc(ok ? `${moeda.sym} ${r.x4131.principal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—', 'valor do topo dividido pelo câmbio')],
        ['Pagamentos', cell(k.choose('xFreq', 'Pagamentos', FREQS.map(f => [f.id, f.label])))],
        ['Amortização do principal', cell(k.choose('xAmort', 'Amortização do principal', AMORTS.map(a => [a.id, a.label])), col.xAmort === 'parcelas' ? 'parcelas iguais de principal; o Price do topo não vale para o 4131' : 'principal no vencimento')],
        ['IR na fonte sobre os juros', cell(k.choose('xGross', 'IR na fonte sobre os juros', [['nao', 'Já incluído na taxa'], ['sim', 'Somar à taxa (gross-up)']]))],
        ['Alíquota do IR', cell(k.input('xIrrf', 'Alíquota do IR', { unit: '%', disabled: col.xGross !== 'sim' }), col.xGross === 'sim' ? '15% regra geral · 25% tributação favorecida · tratado, digite a alíquota' : 'vale só quando o IR é somado à taxa')],
        ['Fiança ou SBLC', cell(k.input('xGuar', 'Fiança ou SBLC', { unit: '% a.a.' }))],
        ['DI pré do prazo', cell(k.input('xDi', 'DI pré do prazo', { unit: '% a.a.' })), 'xDi'],
        [moeda.juro, cell(k.input('xCupom', moeda.juro, { unit: '% a.a.' })), 'xCupom'],
        ['Acréscimo do banco no NDF', cell(k.input('xNdf', 'Acréscimo do banco no NDF', { unit: '%' }))],
      ],
    }
  }
  if (m === 'finimp') return { more, principais,
    common: {
      indexador: fixed(`${col.fCurrency} · taxa anual simples`, 'base 360'), taxa: cell(k.input('fRate', 'Taxa anual simples', { unit: '% a.a.' })),
      prazo: cell(k.choose('fDays', 'Prazo', [['auto', 'Igual ao topo (meses × 30)'], ...FINIMP_TERMS.map(d => [String(d), `${d} dias`])]), 'pagamento único'),
      carencia: null, tac: cell(k.amount('fTac', 'TAC')), outros: null, iof: fixed('Não cobra IOF'), garantia,
    },
    extra: [
      ['Moeda', cell(k.choose('fCurrency', 'Moeda', FINIMP_CURRENCY_LIST.map(c => [c, c]))), 'fCurrency'],
      ...(col.fCurrency !== 'BRL' ? [['Câmbio', cell(k.input('fFx', 'Câmbio', { unit: `R$ por ${col.fCurrency}` })), 'fFx']] : []),
      ['Flat', cell(k.input('fFlat', 'Flat', { unit: '% do principal' }))],
    ],
  }
  if (m === 'conta-garantida') return { more, principais,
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
  return { more, principais,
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

const idDe = node => node?.props?.id ?? [node?.props?.children].flat().map(n => (n && typeof n === 'object' ? idDe(n) : null)).find(Boolean)
const Campo = ({ label, c, linha, children }) => <div className={linha ? 'credit-campo credit-campo--linha' : 'credit-campo'}>
  {idDe(c.node) ? <label htmlFor={idDe(c.node)}>{label}</label> : <span>{label}</span>}{c.node}{c.cap && <small className="credit-mx-cap">{c.cap}</small>}{children}</div>

// O custo em partes que somam: no 4131, o ajuste do câmbio travado é a parte que não é juro, IOF nem tarifa.
const partesDoCusto = r => [['juros', r.interest], ['IOF', r.iof], ['tarifas', r.fees], ['ajuste do câmbio no NDF', r.ndfAdjust]].filter(([, v]) => Math.abs(v ?? 0) > 0.005)

const rotuloCet = r => <dt>{r.cetLabel}<CalculatorHelp title={r.cetLabel}>{cetExplica(exemploDaLinha(r), { nome: r.modality === '4131' ? 'Custo efetivo' : undefined })}</CalculatorHelp></dt>

function ResultadoDoCartao({ r, cdi }) {
  const p = parcela(r, cdi), partes = partesDoCusto(r)
  return <><dl>
    <div><dt>Entra no caixa</dt><dd>{brl(r.net)}</dd></div>
    <div><dt>{p.label}</dt><dd>{brl(p.value)}<small>{p.note}</small></dd></div>
    <div><dt>Paga no total</dt><dd>{brl(r.total)}</dd></div>
    <div className="credit-custo"><dt>Custo em reais</dt><dd>{brl(r.cost)}{partes.length > 1 && <small>{partes.map(([nome, v]) => `${nome} ${brl(v)}`).join(' + ')}</small>}</dd></div>
    <div>{rotuloCet(r)}<dd>{r.cet === null ? 'Não mensurável' : `${pct(r.cet * 100)} a.a.`}</dd></div>
  </dl>{cetNote(r) && <p className="credit-mx-cap">{cetNote(r)}</p>}</>
}

function Cartao({ col, i, r, shared, set, fixarColuna, cdi, scenario, bndes, quotes, hoje, nome, head }) {
  // Ao trocar para o PEAC, a cobertura já preenchida passa a 80%, a única que ele aceita.
  const update = (key, value) => set({ ...col, [key]: value, ...(key === 'bFgiTipo' && value === 'peac' && col.bFgi.trim() ? { bFgi: String(FGI_PEAC.percentual) } : {}) })
  // Formato ao sair do campo: grava só o texto, sem desfazer a confirmação do resultado.
  const fixar = (key, value) => fixarColuna({ ...col, [key]: value })
  const spec = columnSpec(col, i, r, shared, fieldKit(col, i, update, fixar, nome), cdi, scenario)
  const falta = faltaNaColuna(col), erro = !falta.length && !r?.ok ? r?.error ?? '—' : null
  const refs = referencias({ prazo: col.term.trim() || shared.term }, { bndes, quotes })
  // A TFB só serve de referência para a linha TFB.
  const referencia = key => (key === 'bCost' && col.bLine !== 'tfb' ? null : referenciaDoCampo(refs, key, col))
  const comuns = COMMON.filter(([key]) => spec.common[key]).map(([key, label]) => [label, spec.common[key], key])
  const adicionais = MORE.filter(([key]) => spec.more[key]).map(([key, label]) => [label, spec.more[key]])
  // A gaveta abre sozinha quando a conta acusa erro, para o campo a corrigir não ficar escondido.
  const gaveta = useRef(null)
  useEffect(() => { if (erro && gaveta.current) gaveta.current.open = true }, [erro])
  return <article className="credit-card" aria-label={nome}>
    {head}
    <div className="credit-campos">
      {spec.extra.filter(x => x[2]).map(([label, c, key]) => { const ref = referencia(key); return <Campo key={label} label={label} c={c} linha={key === 'bUso'}>
        {ref && col[key] !== ref.valor && <button type="button" className="credit-link" onClick={() => update(key, ref.valor)}>Usar {ref.valor} ({ref.fonte})</button>}</Campo> })}
      {comuns.filter(x => spec.principais.includes(x[2])).map(([label, c]) => <Campo key={label} label={label} c={c} />)}
      {!falta.length && taxasDe(col) < hoje && <p className="credit-falta">Taxas digitadas em {day(taxasDe(col))}: confira antes de usar.</p>}
    </div>
    <div className="credit-card-res">
      {falta.length > 0 ? <p className="credit-falta">Falta preencher: {falta.join(', ')}.</p>
        : erro ? <p className="credit-card-error credit-alert" role="status">{erro}</p> : <ResultadoDoCartao r={r} cdi={cdi} />}
    </div>
    <details className="credit-ajustes" ref={gaveta}><summary>Ajustes finos</summary>
      <div className="credit-campos">
        {comuns.filter(x => !spec.principais.includes(x[2])).map(([label, c]) => <Campo key={label} label={label} c={c} />)}
        {spec.extra.filter(x => !x[2]).map(([label, c]) => <Campo key={label} label={label} c={c} />)}
        {adicionais.map(([label, c]) => <Campo key={label} label={label} c={c} />)}
      </div>
    </details>
  </article>
}

// Os cartões. `children` são os cabeçalhos (ColumnHead), na ordem das linhas.
export function ModalityCards({ columns, results, setColumn, fixarColuna, onAdd, canAdd, children, ...resto }) {
  const heads = [children].flat()
  return <>
    <div className="credit-cards">{columns.map((col, i) => <Cartao key={i} {...resto} col={col} i={i} r={results[i]} set={setColumn(i)} fixarColuna={fixarColuna(i)}
      nome={columns.length === 1 ? 'operação' : `linha ${i + 1}`} head={heads[i]} />)}</div>
    {canAdd && <button type="button" className="credit-mx-add" onClick={onAdd}>+ Modalidade</button>}
  </>
}

// Resultado no slide do modo Apresentar: um cartão por operação, todos iguais e na ordem das colunas, sem destaque para nenhuma.
// Custo em reais = pago nos vencimentos menos o que entra no caixa.
export function CustoFinal({ results, numeros, cdi }) {
  if (!results.length) return null
  const name = i => `${numeros[i]}. ${results[i].label}`
  const est = r => r.x4131 ? `estimado com DI de ${pct(r.x4131.di)} e ${(MOEDAS.find(x => x.id === r.x4131.currency) ?? MOEDAS[0]).juro.toLowerCase()} de ${pct(r.x4131.cupom)}` : ''
  const parc = r => { const p = parcela(r, cdi); return <div><dt>{p.label}</dt><dd>{brl(p.value)}<small>{p.note}</small></dd></div> }
  return <section className="credit-final" aria-label="Custo final para o cliente">
    {results.map((r, i) => <article key={i} className="credit-final-card">
      <h4>{name(i)}</h4>
      <p className="credit-final-cost"><b>{brl(r.cost)}</b><span>custo em reais{r.estimated && est(r) ? `, ${est(r)}` : ''}</span></p>
      <dl>
        {parc(r)}
        <div><dt>Paga no total</dt><dd>{brl(r.total)}</dd></div>
        <div><dt>Entra no caixa</dt><dd>{brl(r.net)}</dd></div>
        <div>{rotuloCet(r)}<dd>{r.cet === null ? 'Não mensurável' : `${pct(r.cet * 100)} a.a.`}{r.estimated ? <small>estimado</small> : null}</dd></div>
      </dl>
    </article>)}
    <p className="credit-final-note">Custo em reais = o que o cliente paga nos vencimentos menos o que entra no caixa (o valor contratado, tirados IOF, tarifas e encargos descontados na liberação). As operações aparecem na ordem dos cartões, sem classificação: prazo, indexador, garantia e risco também entram na decisão.</p>
  </section>
}
