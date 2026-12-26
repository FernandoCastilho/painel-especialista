// Folha da proposta para o cliente, na Necessidade do Cliente: proposta de valor primeiro, números depois. Só apresentação: nenhum número é calculado aqui, só lido do resultado pronto.
// Sem selo, ordem de preferência ou recomendação de linha (regra de Fernando, 19/12/2026).
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import FluxoPagamentos from './FluxoPagamentos.jsx'
import { brl, cetNote, day, parcela, pct } from './CreditMatrix.jsx'
import { CONSULTA, MARCAS, OPERACOES } from './arvoreCredito.js'
import { AVISO_SIMULACAO } from './modoCliente.js'
import { ressalvas } from './creditReferencias.js'
import './PropostaFolha.css'

export const marca = f => (f.marca === 'of' ? '' : ` (${MARCAS[f.marca].toLowerCase()})`)

// O cuidado de cada linha em uma frase, com o que a Árvore de Crédito já diz dela. Linha fora da lista usa o primeiro aviso da Árvore.
const CUIDADO = {
  giro: 'Há IOF, descontado do valor que entra no caixa.',
  'giro-cdi': 'A parcela acompanha o CDI: se ele subir, a parcela sobe. Há IOF, descontado do valor que entra no caixa.',
  4131: 'A dívida é em moeda estrangeira. A proteção cambial precisa cobrir o prazo e os valores; sem ela, a parcela varia com a moeda.',
  finame: 'Vale só para máquina ou equipamento novo, nacional e credenciado no BNDES.',
  'finame-materiais': 'Só reembolsa notas dos 12 meses anteriores, de itens da lista do BNDES.',
  bndes: 'O item financiado e a empresa precisam se enquadrar na linha do BNDES.',
  'bndes-giro': 'Há IOF, descontado do valor que entra no caixa. A linha atende empresa com receita de até R$ 300 milhões por ano.',
  finimp: 'O valor em reais varia com a moeda se o câmbio não for travado. Impostos de importação e despesas locais costumam ficar de fora.',
  'conta-garantida': 'Fica cara quando o saldo fica parado, e a renovação do limite não é garantida.',
  desconto: 'Só vale para venda já faturada.',
  outra: 'Confirme finalidade, garantias e encargos no contrato.',
}
const cuidadoDaLinha = op => CUIDADO[op.cuidado ?? op.id] ?? op.avisosPerfil[0] ?? 'Condições a confirmar.'

// Operação da Necessidade do Cliente no formato de linha da folha. O texto vem da Árvore; no BNDES, o cuidado segue a linha escolhida na coluna.
export function itemDaOperacao(r, i, varias, regime) {
  // Prazo da própria linha, pelo último vencimento: o do topo pode ser outro.
  const prazoMeses = Math.round((new Date(r.lastDate) - new Date(r.start)) / 86400000 / 30.4)
  const id = r.modality.startsWith('giro') ? 'giro' : r.modality, op = OPERACOES[id]
  const base = op ? { ...op, avisosPerfil: op.avisos?.({ regime, prazoMeses, garantias: [], usoConta: [], respostas: {} }) ?? [] }
    : { resumo: r.modality === 'bndes' ? 'Financiamento com recurso do BNDES, por meio do banco.' : 'Condições conforme a proposta informada.', fontes: [], avisosPerfil: [] }
  const label = varias ? `${i + 1}. ${r.label}` : r.label
  return { estado: 'ok', r: { ...r, label }, op: { ...base, id: `op-${i}`, cuidado: r.modality === 'giro-cdi' ? r.modality : r.giro ? 'bndes-giro' : id, nome: label } }
}

export function Tabela({ resultados }) {
  const ok = resultados.filter(x => x.estado === 'ok')
  if (!ok.length) return null
  const linhas = [['Valor contratado', r => brl(r.value)], ['Total a pagar', r => brl(r.total), 'jc-total'], ['1ª parcela', r => brl(r.firstPayment)], ['Valor líquido', r => brl(r.net)], ['Custo total', r => brl(r.cost)],
    ['CET estimado', r => (r.cet == null ? 'Não mensurável' : `${pct(r.cet * 100)} a.a.`)], ['Pagamentos', r => r.systemLabel], ['Último vencimento', r => day(r.lastDate)]]
  return <div className="jc-rolagem" tabIndex={0} role="region" aria-label="Tabela de comparação"><table className="jc-tabela">
    <thead><tr><th scope="col">Condição</th>{ok.map(({ op, r }) => <th key={op.id} scope="col">{r.label}</th>)}</tr></thead>
    <tbody>{linhas.map(([nome, ler, classe]) => <tr key={nome} className={classe}><th scope="row">{nome}</th>{ok.map(({ op, r }) => <td key={op.id} data-linha={r.label}>{ler(r)}</td>)}</tr>)}</tbody>
  </table></div>
}
const linhasDoFluxo = r => r.rows.filter(p => p.payment > 0).map((p, k) => ({ number: p.number ?? k + 1, date: p.date, payment: p.payment, interest: p.interest ?? 0, amortization: p.payment - (p.interest ?? 0), juros: !(p.amortization > 0), fixed: false }))
export function Fluxo({ r, inicio }) {
  const rows = useMemo(() => linhasDoFluxo(r), [r])
  return <><FluxoPagamentos rows={rows} inicio={inicio} />{r.modality === '4131' && <p className="jc-simulacao">Neste gráfico, o ajuste do câmbio travado no NDF aparece dentro da amortização.</p>}</>
}
// Junto da tabela, só o que muda a leitura do CET e da carência; as demais ressalvas ficam em lista, por linha.
export const Notas = ({ resultados }) => { const n = resultados.filter(x => x.estado === 'ok').map(x => [x, [cetNote(x.r), x.r.graceNote].filter(Boolean).join(' · ')]).filter(([, t]) => t); return n.length > 0 && <ul className="jc-avisos">{n.map(([x, t]) => <li key={x.op.id}><b>{x.r.label}:</b> {t}</li>)}</ul> }
// Na folha do cliente saem as menções às telas, e o aviso continua inteiro.
const paraCliente = t => t.replace(/[;,] (?:como )?na calculadora [^.;]+/g, '').replace(/Confira o prazo médio na calculadora \d+: até/, 'Com prazo médio até')
  .replace(' do topo', '').replace(' Compare com uma linha em reais.', '').replace('Regra conferida nos textos de lei; falta validação de tributarista.', 'A confirmar com tributarista.')
export const Ressalvas = ({ item }) => { const l = ressalvas(item).filter(t => t !== item.r.graceNote).map(paraCliente); return l.length > 0 && <ul>{l.map(t => <li key={t}>{t}</li>)}</ul> }

// O que muda no caixa: só leitura do fluxo pronto, com data em cada número.
function NoCaixa({ r, cdi }) {
  const p = parcela(r, cdi)
  return <dl className="jc-caixa">
    <div><dt>Entra no caixa</dt><dd>{brl(r.net)}<small>em {day(r.start)}</small></dd></div>
    <div><dt>{r.rows.length === 1 ? 'Paga no vencimento' : p.label}</dt><dd>{brl(p.value)}<small>{p.note}</small></dd></div>
    {r.rows.length > 1 && <div><dt>Começa a pagar</dt><dd>{day(r.rows[0].date)}<small>1º pagamento de {brl(r.firstPayment)}</small></dd></div>}
    <div><dt>Termina</dt><dd>{day(r.lastDate)}<small>{r.systemLabel}</small></dd></div>
  </dl>
}

export const passosPreenchidos = d => [['Documentos', d.documentos], ['Prazo', d.prazo], ['Responsável', d.responsavel]].map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)

// `tem(bloco)` diz o que entra; `dados` são os textos de useDadosDaProposta; `resultados`, as linhas no formato { op, estado, r }.
export function Folha({ titulo, pedido, resultados, dados, inicio, hoje, conferi, cdi, cambio = {}, premissas = [], tem = () => true }) {
  const ok = resultados.filter(x => x.estado === 'ok'), passos = passosPreenchidos(dados)
  const fontes = [...new Map(resultados.flatMap(x => x.op.fontes).map(f => [f.nome, f])).values()]
  const valor = tem('valor')
  return <article className="jc-doc">
    <header><h2>{titulo}</h2>{dados.capa.trim() && <p className="jc-capa">{dados.capa.trim()}</p>}<p>{day(hoje)}{dados.contato.trim() && ` · ${dados.contato.trim()}`}</p></header>
    <p className="jc-simulacao">{AVISO_SIMULACAO} Não é oferta nem aprovação de crédito.{ok.length > 0 && !conferi && ' Encargos ainda não conferidos: números preliminares.'}</p>
    {valor && <section><h3>O objetivo</h3>{dados.objetivo.trim() && <p className="jc-objetivo">{dados.objetivo.trim()}</p>}<p className="jc-pedido">{pedido}</p></section>}
    {valor && ok.length > 0 && <section><h3>O que muda no caixa</h3><div className="jc-valor">{ok.map(({ op, r }) => <div key={op.id} className="jc-valor-linha"><h4>{r.label}</h4><NoCaixa r={r} cdi={cdi} /></div>)}</div></section>}
    {valor && <section><h3>Para que serve cada linha e o cuidado que ela pede</h3><div className="jc-valor">{resultados.map(({ op, estado }) => <div key={op.id} className="jc-valor-linha">
      <h4>{op.nome}</h4><p>{op.resumo}</p>{op.cobre && <p><b>Cobre:</b> {op.cobre}</p>}<p><b>Cuidado:</b> {cuidadoDaLinha(op)}</p>{estado !== 'ok' && <p>Condições sob consulta.</p>}</div>)}</div></section>}
    {valor && passos.length > 0 && <section><h3>Próximos passos</h3><dl className="jc-passos">{passos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>}
    {tem('comparacao') && ok.length > 0 && <section className="jc-numeros"><h3>{ok.length > 1 ? 'Comparação das linhas' : 'Condições e custos'}</h3><Tabela resultados={resultados} /><Notas resultados={resultados} /></section>}
    {tem('fluxo') && ok.map(({ op, r }) => <section key={op.id} className="jc-doc-fluxo"><h3>{r.label}</h3><Fluxo r={r} inicio={inicio} /></section>)}
    {tem('cambio') && Object.keys(cambio).length > 0 && <section><h3>Câmbio do dia</h3><ul className="jc-avisos">{Object.entries(cambio).map(([m, c]) => <li key={m}>{m === 'USD' ? 'Dólar' : 'Euro'}: R$ {c.valor} (compra, {c.fonte})</li>)}</ul></section>}
    {(tem('premissas') || (ok.length > 0 && (valor || tem('comparacao') || tem('fluxo')))) && <section><h3>Premissas, fontes e data</h3><ul className="jc-avisos">
      {premissas.map(t => <li key={t}>{t}</li>)}
      {ok.map(x => <li key={x.op.id}><b>{x.r.label}:</b> {x.r.rateLabel}{x.r.iof >= 0 && ` · IOF de ${brl(x.r.iof)}`}{x.r.graceNote && ` · ${x.r.graceNote}`}<Ressalvas item={x} /></li>)}
      {fontes.length > 0 && <li>Regras das linhas consultadas em {CONSULTA}: {fontes.map(f => f.nome + marca(f)).join(' · ')}.</li>}
      <li>Prazos, taxas e enquadramento dependem de análise.</li></ul></section>}
  </article>
}

export function Previa({ onClose, children }) {
  const dialogo = useRef(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    const el = dialogo.current, antes = document.body.style.overflow, foco = document.activeElement
    el.showModal(); document.body.style.overflow = 'hidden'; document.body.classList.add('jc-imprimindo')
    window.addEventListener('hashchange', onClose)
    return () => { window.removeEventListener('hashchange', onClose); document.body.classList.remove('jc-imprimindo'); document.body.style.overflow = antes; el.close(); if (foco?.isConnected) foco.focus() }
  }, [onClose])
  const imprimir = () => { setErro(''); try { window.print() } catch { setErro('Não foi possível abrir a impressão. Use Imprimir no navegador e Salvar como PDF.') } }
  return createPortal(<dialog ref={dialogo} className="cx bw jc-previa" aria-label="Proposta em tela cheia" onCancel={e => { e.preventDefault(); onClose() }}>
    <div className="jc-controles"><button type="button" onClick={onClose}>Fechar</button><button type="button" className="jc-principal" onClick={imprimir}>Salvar em PDF</button>{erro && <p role="alert">{erro}</p>}</div>
    {children}
  </dialog>, document.body)
}

// Textos da proposta. Só o contato de quem apresenta fica guardado neste aparelho; nome, objetivo e próximos passos podem
// falar do cliente e somem ao fechar a página.
const CONTATO = 'painel-proposta-contato'
const EM_BRANCO = { capa: '', objetivo: '', documentos: '', prazo: '', responsavel: '' }
const lerContato = () => { try { return globalThis.localStorage?.getItem(CONTATO)?.slice(0, 120) ?? '' } catch { return '' } }
export function useDadosDaProposta() {
  const [dados, setDados] = useState(() => ({ ...EM_BRANCO, contato: lerContato() }))
  const mudar = (campo, valor) => {
    setDados(d => ({ ...d, [campo]: valor }))
    if (campo === 'contato') try { globalThis.localStorage?.setItem(CONTATO, valor) } catch { /* navegador sem armazenamento */ }
  }
  return [dados, mudar, () => setDados(d => ({ ...EM_BRANCO, contato: d.contato }))]
}
export function CamposDaProposta({ prefixo, dados, onChange }) {
  const campo = (id, rotulo, exemplo, { max = 120, longo = false } = {}) => {
    const props = { id: `${prefixo}-${id}`, autoComplete: 'off', maxLength: max, placeholder: exemplo, value: dados[id], onChange: e => onChange(id, e.target.value) }
    return <div className={`jc-campo${longo ? ' jc-largo' : ''}`}><label htmlFor={props.id}>{rotulo}</label>{longo ? <textarea rows={3} {...props} /> : <input {...props} />}</div>
  }
  return <div className="jc-form jc-textos">
    {campo('objetivo', 'O objetivo, nas palavras do cliente', 'Ex.: ampliar a produção sem apertar o caixa no primeiro semestre', { max: 400, longo: true })}
    {campo('capa', 'Nome na capa', 'opcional')}
    {campo('contato', 'Seu contato', 'nome, telefone ou e-mail')}
    {campo('documentos', 'Próximos passos: documentos', 'o que o cliente precisa enviar')}
    {campo('prazo', 'Próximos passos: prazo', 'Ex.: retorno até sexta-feira')}
    {campo('responsavel', 'Próximos passos: responsável', 'quem faz o quê')}
    <p className="cx-hint jc-largo">Só o seu contato fica guardado, neste aparelho. Os outros textos somem ao fechar a página.</p>
  </div>
}
