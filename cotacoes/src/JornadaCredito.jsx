// Da necessidade à proposta (rascunho de 23/12/2026): seis telas, uma pergunta de cada vez.
// Só apresentação: regras em arvoreCredito.js, contas em creditModalities.js, ligação e gravação em jornadaCredito.js.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import CalcBack from './CalcBack.jsx'
import Help from './CalculatorHelp.jsx'
import MoneyInput from './MoneyInput.jsx'
import FluxoPagamentos from './FluxoPagamentos.jsx'
import { brl, cetNote, day, pct } from './CreditMatrix.jsx'
import { NECESSIDADES, OPERACOES, CRITERIOS_4131, CONSULTA, MARCAS, PORTE_ROTULO, porteBndes } from './arvoreCredito.js'
import { MAX_COLUMNS } from './creditModalities.js'
import { cgToday } from './contaGarantida.js'
import { creditEml } from './creditEml.js'
import { baixarEml } from './emlOutlook.js'
import { AVISO_SIMULACAO, useModoCliente } from './modoCliente.js'
import { useDataFile } from './useDataFile.js'
import {
  BLOCOS, ETAPAS, GARANTIAS, MAIS_COMUNS, MAX_GUARDADAS, ORIGENS, REGIMES, RITMOS, TIPOS, alternarLinha, calcularJornada, camposDaLinha, entradaDaFolha, erroDaEtapa,
  erroDoApelido, folhaDaJornada, gravar, guardar, lerGravado, linhasEscolhidas, mudar, mudarTaxa, nomeCurto, nomeNecessidade, novaJornada, perguntasDaEmpresa,
  referenciaDoCampo, referencias, ressalvas, temConta, valoresDaLinha,
} from './jornadaCredito.js'
import './CalculatorStandard.css'
import './JornadaCredito.css'

const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ')
const marca = f => (f.marca === 'of' ? '' : ` (${MARCAS[f.marca].toLowerCase()})`)
const rotulo = (lista, id) => lista.find(([v]) => v === id)?.[1]

function Campo({ id, label, erro, dica, children }) {
  return <div className="cx-field jc-campo">
    <label htmlFor={id}>{label}</label>
    {children}
    {dica && <small id={`${id}-d`} className="cx-hint">{dica}</small>}
    {erro && <small id={`${id}-e`} className="jc-erro" role="alert">{erro}</small>}
  </div>
}
const ligar = (id, erro) => (erro ? { 'aria-invalid': true, 'aria-describedby': `${id}-e` } : {})

// Botões de marcar: um só (radio) ou vários (checkbox), sempre com 44 px de altura.
function Opcoes({ legenda, nome, opcoes, valor, onChange, varias = false }) {
  return <fieldset className="jc-opcoes"><legend>{legenda}</legend>
    {opcoes.map(([id, texto]) => {
      const marcado = varias ? valor.includes(id) : valor === id
      return <label key={id} className={marcado ? 'jc-marcado' : undefined}>
        <input type={varias ? 'checkbox' : 'radio'} name={nome} checked={marcado} onChange={() => onChange(varias ? (marcado ? valor.filter(x => x !== id) : [...valor, id]) : id)} />{texto}
      </label>
    })}
  </fieldset>
}
const Marcar = ({ checked, onChange, children }) => <label className={`jc-check${checked ? ' jc-marcado' : ''}`}><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{children}</label>

function Necessidade({ j, set, erro, cliente, guardadas, onAbrir, onApagar, onGuardar, aviso }) {
  const [todas, setTodas] = useState(() => Boolean(j.necessidade) && !MAIS_COMUNS.includes(j.necessidade))
  const [erroApelido, setErroApelido] = useState('')
  const lista = todas ? NECESSIDADES : MAIS_COMUNS.map(id => NECESSIDADES.find(n => n.id === id))
  return <>
    <div className="jc-necessidades" role="group" aria-label="Necessidades" aria-describedby={erro ? 'jc-nec-e' : undefined}>
      {lista.map(n => <button key={n.id} type="button" aria-pressed={j.necessidade === n.id} onClick={() => set('necessidade', n.id)}>{nomeNecessidade(n)}</button>)}
    </div>
    {erro && <p id="jc-nec-e" className="jc-erro" role="alert">{erro.texto}</p>}
    <button type="button" className="jc-link" aria-expanded={todas} onClick={() => setTodas(!todas)}>{todas ? 'Ver só as mais comuns' : `Ver todas (${NECESSIDADES.length})`}</button>
    {!cliente && <section className="jc-guardar" aria-label="Simulações guardadas">
      <Campo id="jc-apelido" label="Apelido da simulação (opcional)" erro={erroApelido} dica="Só um apelido, sem nome ou CNPJ. Fica guardado apenas neste aparelho.">
        <span className="jc-linha"><input id="jc-apelido" autoComplete="off" maxLength={40} value={j.apelido} onChange={e => { setErroApelido(''); set('apelido', e.target.value) }} {...ligar('jc-apelido', erroApelido)} />
          <button type="button" onClick={() => { const e = erroDoApelido(j.apelido); setErroApelido(e ?? ''); if (!e) onGuardar() }}>Guardar</button></span>
      </Campo>
      <p role="status" className="cx-hint">{aviso}</p>
      {guardadas.length > 0 && <ul className="jc-guardadas">{guardadas.map(g => <li key={g.jornada.apelido}>
        <button type="button" onClick={() => onAbrir(g)}><b>{g.jornada.apelido}</b><small>{g.em && day(g.em)}</small></button>
        <button type="button" aria-label={`Apagar ${g.jornada.apelido}`} onClick={() => onApagar(g)}>Apagar</button></li>)}</ul>}
    </section>}
  </>
}

function Pedido({ j, set, erro, cliente }) {
  const de = campo => (erro?.campo === campo ? erro.texto : '')
  return <>
    <div className="jc-form">
      <Campo id="jc-valor" label="Valor" erro={de('valor')}><MoneyInput id="jc-valor" value={j.valor} onChange={v => set('valor', v)} {...ligar('jc-valor', de('valor'))} /></Campo>
      <Campo id="jc-prazo" label="Prazo total (meses)" erro={de('prazo')}><input id="jc-prazo" inputMode="numeric" autoComplete="off" value={j.prazo} onChange={e => set('prazo', e.target.value)} {...ligar('jc-prazo', de('prazo'))} /></Campo>
      <Campo id="jc-carencia" label="Carência (meses)" erro={de('carencia')}><input id="jc-carencia" inputMode="numeric" autoComplete="off" value={j.carencia} onChange={e => set('carencia', e.target.value)} {...ligar('jc-carencia', de('carencia'))} /></Campo>
    </div>
    {!cliente && <><Opcoes legenda="De onde vem o pagamento?" nome="jc-origem" opcoes={ORIGENS} valor={j.origem} onChange={v => set('origem', v)} />
    <Opcoes legenda="A necessidade é" nome="jc-ritmo" opcoes={RITMOS} valor={j.ritmo} onChange={v => set('ritmo', v)} />
    <p className="cx-hint">Estas duas respostas são anotação sua: não mudam as linhas e não vão para o cliente.</p></>}
  </>
}

function Empresa({ j, set, setJ, erro }) {
  const p = perguntasDaEmpresa(j)
  const porte = porteBndes(entradaDaFolha(j).receitaAnual)
  const pergunta = (id, texto, opcoes, valor, onChange) => <Campo key={id} id={id} label={texto}><select id={id} value={valor} onChange={e => onChange(e.target.value)}>{opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select></Campo>
  return <>
    <p className="cx-hint">Responda o que souber. Nenhum campo pede nome ou CNPJ.</p>
    <div className="jc-form">
      <Campo id="jc-receita" label="Faturamento anual" erro={erro?.texto} dica={porte ? `Porte no BNDES: ${PORTE_ROTULO[porte]}.` : 'Define o porte nas linhas do BNDES.'}><MoneyInput id="jc-receita" value={j.receita} onChange={v => set('receita', v)} {...ligar('jc-receita', erro)} /></Campo>
      {pergunta('jc-uf', 'Estado', [['', 'Não informado'], ...UFS.map(u => [u, u])], j.uf, v => set('uf', v))}
      {p.tipo && pergunta('jc-tipo', 'Tipo da empresa', [['', 'Não informado'], ...TIPOS], j.tipo, v => set('tipo', v))}
      {p.cpr && <Campo id="jc-cnae" label="CNAE principal (para a CPR)"><input id="jc-cnae" inputMode="numeric" autoComplete="off" maxLength={12} value={j.cnae} onChange={e => set('cnae', e.target.value)} /></Campo>}
    </div>
    <Opcoes legenda="Regime tributário" nome="jc-regime" opcoes={REGIMES} valor={j.regime} onChange={v => set('regime', v)} />
    <fieldset className="jc-opcoes"><legend>A empresa</legend>
      <Marcar checked={j.exporta} onChange={v => set('exporta', v)}>Exporta</Marcar>
      <Marcar checked={j.importa} onChange={v => set('importa', v)}>Importa</Marcar>
      {p.maquina && <Marcar checked={j.maquinaCredenciada} onChange={v => set('maquinaCredenciada', v)}>Máquina credenciada no Finame</Marcar>}
      {p.materiais && <Marcar checked={j.notasFiname} onChange={v => set('notasFiname', v)}>Tem notas de compra dos últimos 12 meses elegíveis ao Finame Materiais</Marcar>}
      {p.cpr && <Marcar checked={j.notasCpr} onChange={v => set('notasCpr', v)}>Notas fiscais validadas para a CPR</Marcar>}
    </fieldset>
    <Opcoes varias legenda="Garantias possíveis" nome="jc-garantias" opcoes={GARANTIAS} valor={j.garantias} onChange={v => set('garantias', v)} />
    {(p.necessidade.length > 0 || p.ciclo) && <section className="jc-grupo"><h4>Sobre esta necessidade</h4><div className="jc-form">
      {p.necessidade.map(q => pergunta(`jc-p-${q.id}`, q.texto, q.opcoes, j.respostas[q.id] ?? '', v => setJ({ ...j, respostas: { ...j.respostas, [q.id]: v } })))}
      {p.ciclo && [['pmr', 'Dias para receber'], ['pme', 'Dias de estoque'], ['pmp', 'Dias para pagar fornecedor']].map(([k, r]) => <Campo key={k} id={`jc-${k}`} label={r}><input id={`jc-${k}`} inputMode="numeric" value={j.ciclo[k]} onChange={e => setJ({ ...j, ciclo: { ...j.ciclo, [k]: e.target.value } })} /></Campo>)}
    </div></section>}
    {p.triagem && <section className="jc-grupo"><h4>Para considerar a 4131</h4><p className="cx-hint">Sem os três “Sim”, a 4131 fica de fora. Mudou valor ou prazo, confirme de novo a capacidade de pagamento.</p><div className="jc-form">
      {CRITERIOS_4131.map(([id, texto]) => pergunta(`jc-t-${id}`, texto, [['', 'Não comprovado'], ['sim', 'Sim'], ['nao', 'Não']], j.triagem[id] ?? '', v => setJ({ ...j, triagem: { ...j.triagem, [id]: v } })))}
    </div></section>}
  </>
}

function Linha({ op, necessidade, marcada, cheia, onMarcar, cliente }) {
  const confirmar = [...op.avisosPerfil, ...(cliente ? [] : op.avisosPreparo ?? [])]
  return <li className="jc-card">
    <h4>{op.nome}</h4><p>{op.resumo}</p>
    <p className="cx-hint"><b>Cobre:</b> {op.cobre}</p>
    {confirmar.length > 0 && <details><summary>O que confirmar ({confirmar.length})</summary><ul>{confirmar.map(a => <li key={a}>{a}</li>)}</ul></details>}
    <p className="cx-hint">Base: {op.fontes.map((f, i) => <span key={f.nome}>{i > 0 && ' · '}<a href={f.url} target="_blank" rel="noreferrer">{f.nome}</a>{marca(f)}</span>)} · conferido em {CONSULTA}</p>
    {!temConta(op.id, necessidade) && <p className="jc-semconta">Sem cálculo no painel ainda: entra na proposta sem números.</p>}
    {op.soPreparo ? <p className="cx-hint">Só na preparação: não vai ao cliente.</p>
      : <label className={`jc-check${marcada ? ' jc-marcado' : ''}`}><input type="checkbox" checked={marcada} disabled={!marcada && cheia} onChange={onMarcar} />Levar para a comparação</label>}
  </li>
}

function Linhas({ j, setJ, folha, erro, cliente }) {
  const ids = linhasEscolhidas(j, folha).map(op => op.id)
  const frente = cliente ? folha.frenteCliente : [...folha.frente, ...folha.frenteCliente.filter(op => !folha.frente.some(f => f.id === op.id))]
  const outras = folha.outras.filter(op => !frente.some(f => f.id === op.id))
  const cards = lista => <ul className="jc-cards">{lista.map(op => <Linha key={op.id} op={op} necessidade={j.necessidade} cliente={cliente} marcada={ids.includes(op.id)} cheia={ids.length >= MAX_COLUMNS} onMarcar={() => setJ(alternarLinha(j, op.id))} />)}</ul>
  const avisos = [...(cliente ? [] : folha.avisosNecessidade), ...folha.observacoes]
  return <>
    {!cliente && !folha.necessidade.confirmada && <p className="cx-hint">Ordem proposta, ainda não revisada.</p>}
    {frente.length ? cards(frente) : <p>Nenhuma linha com os dados informados. Veja abaixo o motivo de cada uma.</p>}
    {folha.complementares?.length > 0 && <><h4>Alívio indireto de caixa</h4>{cards(folha.complementares)}</>}
    {erro && <p className="jc-erro" role="alert">{erro.texto}</p>}
    <p className="cx-hint" role="status">{ids.length} de até {MAX_COLUMNS} linhas na comparação.</p>
    {avisos.length > 0 && <ul className="jc-avisos">{avisos.map(a => <li key={a}>{a}</li>)}</ul>}
    {!cliente && outras.length > 0 && <details className="jc-mais"><summary>Outras que também servem ({outras.length})</summary>{cards(outras)}</details>}
    {!cliente && folha.sairam.length > 0 && <details className="jc-mais"><summary>Ficaram de fora ({folha.sairam.length})</summary><ul className="jc-avisos">{folha.sairam.map(op => <li key={op.id}><b>{OPERACOES[op.id].nome}:</b> {op.motivo}</li>)}</ul></details>}
  </>
}

function Tabela({ resultados }) {
  const ok = resultados.filter(x => x.estado === 'ok')
  if (!ok.length) return null
  const linhas = [['Total a pagar', r => brl(r.total), 'jc-total'], ['1ª parcela', r => brl(r.firstPayment)], ['Valor líquido', r => brl(r.net)], ['Custo total', r => brl(r.cost)],
    ['CET estimado', r => (r.cet == null ? 'Não mensurável' : `${pct(r.cet * 100)} a.a.`)], ['Pagamentos', r => r.systemLabel], ['Último vencimento', r => day(r.lastDate)]]
  return <div className="jc-rolagem" tabIndex={0} role="region" aria-label="Tabela de comparação"><table className="jc-tabela">
    <thead><tr><th scope="col">Condição</th>{ok.map(({ op, r }) => <th key={op.id} scope="col">{r.label}</th>)}</tr></thead>
    <tbody>{linhas.map(([nome, ler, classe]) => <tr key={nome} className={classe}><th scope="row">{nome}</th>{ok.map(({ op, r }) => <td key={op.id} data-linha={r.label}>{ler(r)}</td>)}</tr>)}</tbody>
  </table></div>
}
const linhasDoFluxo = r => r.rows.filter(p => p.payment > 0).map((p, k) => ({ number: p.number ?? k + 1, date: p.date, payment: p.payment, interest: p.interest ?? 0, amortization: p.payment - (p.interest ?? 0), juros: !(p.amortization > 0), fixed: false }))
function Fluxo({ r, hoje }) {
  const rows = useMemo(() => linhasDoFluxo(r), [r])
  return <FluxoPagamentos rows={rows} inicio={hoje} />
}
// Junto da tabela, só o que muda a leitura do CET e da carência; as demais ressalvas ficam em lista, por linha.
const Notas = ({ resultados }) => { const n = resultados.filter(x => x.estado === 'ok').map(x => [x, [cetNote(x.r), x.r.graceNote].filter(Boolean).join(' · ')]).filter(([, t]) => t); return n.length > 0 && <ul className="jc-avisos">{n.map(([x, t]) => <li key={x.op.id}><b>{x.r.label}:</b> {t}</li>)}</ul> }
const Ressalvas = ({ item }) => { const l = ressalvas(item).filter(t => t !== item.r.graceNote); return l.length > 0 && <ul>{l.map(t => <li key={t}>{t}</li>)}</ul> }

function Taxas({ j, setJ, item, refs, hoje }) {
  const em = j.taxasEm[item.op.id]
  const { op, estado } = item
  const campos = camposDaLinha(op.id), valores = valoresDaLinha(op.id, j.taxas[op.id])
  const mudarCampo = (c, v) => setJ(mudarTaxa(j, op.id, c.id, v, hoje))
  return <fieldset className="jc-taxas"><legend>{op.nome}</legend>
    {estado === 'sem-conta' ? <p className="cx-hint">Sem cálculo no painel ainda. A linha segue na proposta, sem números.</p> : <>
      {em && em !== hoje && <p className="jc-falta">Taxas digitadas em {day(em)}: confira antes de usar.</p>}
      <div className="jc-form">{campos.map(c => {
        const id = `jc-${op.id}-${c.id}`, ref = referenciaDoCampo(refs, c.id, valores)
        const props = { id, value: valores[c.id], autoComplete: 'off' }
        return <Campo key={c.id} id={id} label={`${c.rotulo}${c.unidade && !c.moeda ? ` (${c.unidade})` : ''}`} dica={c.dica}>
          {c.opcoes ? <select id={id} value={valores[c.id]} onChange={e => mudarCampo(c, e.target.value)}>{c.opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
            : c.moeda ? <MoneyInput {...props} onChange={v => mudarCampo(c, v)} /> : <input {...props} inputMode={c.sinal ? 'text' : 'decimal'} onChange={e => mudarCampo(c, e.target.value)} />}
          {ref && valores[c.id] !== ref.valor && <button type="button" className="jc-ref" onClick={() => mudarCampo(c, ref.valor)}>Usar {ref.valor} ({ref.fonte})</button>}
        </Campo>
      })}</div>
      {estado === 'falta' && <p className="jc-falta">Falta: {item.faltam.join(', ')}.</p>}
      {estado === 'erro' && <p className="jc-erro" role="alert">{item.erro}</p>}
    </>}
  </fieldset>
}

function Comparacao({ j, setJ, resultados, refs, hoje, conferi, onConferi }) {
  const ok = resultados.filter(x => x.estado === 'ok')
  const [aberto, setAberto] = useState('')
  const atual = ok.find(x => x.op.id === aberto) ?? ok[0]
  return <>
    <p className="cx-hint">Digite as taxas da cotação. Nenhuma taxa de exemplo é usada.</p>
    {resultados.map(item => <Taxas key={item.op.id} j={j} setJ={setJ} item={item} refs={refs} hoje={hoje} />)}
    {ok.length > 0 && <section className="jc-resultado" aria-label="Resultado da comparação"><h4>Mesmo valor, lado a lado</h4>
      <Tabela resultados={resultados} /><Notas resultados={resultados} />
      <details><summary>Ressalvas de cada linha</summary><ul className="jc-avisos">{ok.map(x => <li key={x.op.id}><b>{x.r.label}</b><Ressalvas item={x} /></li>)}</ul></details>
      {ok.length > 1 && <Campo id="jc-fluxo" label="Fluxo exibido"><select id="jc-fluxo" value={atual.op.id} onChange={e => setAberto(e.target.value)}>{ok.map(x => <option key={x.op.id} value={x.op.id}>{x.r.label}</option>)}</select></Campo>}
      <Fluxo r={atual.r} hoje={hoje} />
      {atual.r.modality === '4131' && <p className="cx-hint">Neste gráfico, o ajuste do câmbio travado no NDF aparece dentro da amortização.</p>}
      <Marcar checked={conferi} onChange={onConferi}>Conferi todos os encargos e as convenções desta simulação</Marcar>
    </section>}
  </>
}

// A mesma folha serve para a tela cheia e para o PDF. O nome da capa só existe aqui e some ao fechar a página.
function Folha({ j, folha, resultados, refs, hoje, capa, conferi }) {
  const tem = id => j.blocos.includes(id), ok = resultados.filter(x => x.estado === 'ok')
  return <article className="jc-doc">
    <header><h2>Possibilidades de crédito</h2>{capa.trim() && <p className="jc-capa">{capa.trim()}</p>}<p>{day(hoje)}</p></header>
    <p className="jc-simulacao">{AVISO_SIMULACAO} Não é oferta nem aprovação de crédito.{ok.length > 0 && !conferi && ' Encargos ainda não conferidos: números preliminares.'}</p>
    {tem('condicoes') && <section><h3>Necessidade e condições</h3><p className="jc-pedido">{nomeNecessidade(folha.necessidade)} · {brl(entradaDaFolha(j).valor)} · {j.prazo} meses{Number(j.carencia) > 0 && ` · carência de ${j.carencia} ${Number(j.carencia) === 1 ? 'mês' : 'meses'}`}</p>
      <ul className="jc-avisos">{resultados.map(({ op, estado }) => <li key={op.id}><b>{op.nome}.</b> {op.resumo}{estado !== 'ok' && ` Condições sob consulta. ${op.avisosPerfil.join(' ')}`}</li>)}</ul></section>}
    {tem('comparacao') && ok.length > 0 && <section><h3>Comparação das linhas</h3><Tabela resultados={resultados} /><Notas resultados={resultados} /></section>}
    {tem('fluxo') && ok.map(({ op, r }) => <section key={op.id} className="jc-doc-fluxo"><h3>{r.label}</h3><Fluxo r={r} hoje={hoje} />{r.modality === '4131' && <p className="jc-simulacao">Neste gráfico, o ajuste do câmbio travado no NDF aparece dentro da amortização.</p>}</section>)}
    {tem('cambio') && Object.keys(refs.cambio).length > 0 && <section><h3>Câmbio do dia</h3><ul className="jc-avisos">{Object.entries(refs.cambio).map(([m, c]) => <li key={m}>{m === 'USD' ? 'Dólar' : 'Euro'}: R$ {c.valor} (compra, {c.fonte})</li>)}</ul></section>}
    {(tem('premissas') || (ok.length > 0 && (tem('comparacao') || tem('fluxo')))) && <section><h3>Premissas, fontes e data</h3><ul className="jc-avisos">
      <li>Linhas comparadas pelo mesmo valor contratado, com liberação em {day(hoje)}.</li>
      {ok.map(x => <li key={x.op.id}><b>{x.r.label}:</b> {x.r.rateLabel}{x.r.iof >= 0 && ` · IOF de ${brl(x.r.iof)}`}{x.r.graceNote && ` · ${x.r.graceNote}`}<Ressalvas item={x} /></li>)}
      <li>CET estimado do fluxo informado, não CET certificado do contrato. IOF pela regra geral de pessoa jurídica, onde se aplica.{j.regime === 'simples' && entradaDaFolha(j).valor <= 30000 && ' Empresa do Simples pode ter IOF menor até R$ 30 mil; aqui vale a regra geral.'}</li>
      <li>Regras das linhas consultadas em {CONSULTA}: {[...new Map(resultados.flatMap(x => x.op.fontes).map(f => [f.nome, f])).values()].map(f => f.nome + marca(f)).join(' · ')}.</li>
      <li>Prazos, taxas e enquadramento dependem de análise.</li></ul></section>}
  </article>
}

function Previa({ onClose, children }) {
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

function Proposta({ j, set, resultados, conferi, capa, setCapa, onApresentar }) {
  const ok = resultados.filter(x => x.estado === 'ok').map(x => x.r)
  const pendentes = resultados.filter(x => ['falta', 'erro'].includes(x.estado))
  const [estado, setEstado] = useState('')
  const travado = ok.length > 0 && !conferi
  const email = () => {
    try { const { nome, conteudo } = creditEml({ results: ok, contexto: { complete: conferi, observacoes: resultados.filter(x => x.estado === 'ok').map(x => `${x.r.label}: ${ressalvas(x).join(' ')}`) } }); baixarEml(nome, conteudo); setEstado('Arquivo do e-mail gerado. Abra no Outlook, confira e envie você mesmo.') } catch { setEstado('Não foi possível gerar o arquivo do e-mail. Tente de novo.') }
  }
  return <>
    <Opcoes varias legenda="O que entra na proposta" nome="jc-blocos" opcoes={BLOCOS} valor={j.blocos} onChange={v => set('blocos', v)} />
    {ok.length > 0 && !j.blocos.includes('premissas') && (j.blocos.includes('comparacao') || j.blocos.includes('fluxo')) && <p className="cx-hint">Com números na folha, as premissas e ressalvas entram junto.</p>}
    <Campo id="jc-capa" label="Nome na capa (opcional)" dica="Não é guardado. Some ao fechar a página."><input id="jc-capa" autoComplete="off" maxLength={80} value={capa} onChange={e => setCapa(e.target.value)} /></Campo>
    {pendentes.length > 0 && <p className="jc-falta">Sem números, por falta de dados: {pendentes.map(x => nomeCurto(x.op.id)).join(', ')}.</p>}
    {travado && <p className="jc-falta">Volte à comparação e marque que conferiu os encargos para liberar a proposta.</p>}
    <div className="jc-saidas">
      <button type="button" className="jc-principal" disabled={travado || !j.blocos.length} onClick={onApresentar}>Apresentar ou salvar em PDF</button>
      <button type="button" disabled={travado || !ok.length} onClick={email}>Baixar e-mail do Outlook</button>
    </div>
    <p className="cx-hint">O e-mail leva sempre a comparação e o cronograma de cada linha, sem o nome da capa. O painel não envia nada.</p>
    <p role="status">{estado}</p>
  </>
}

export default function JornadaCredito({ onBack, quotes }) {
  const [modoCliente] = useModoCliente()
  const [gravado] = useState(() => lerGravado())
  const [j, setJ] = useState(gravado.atual)
  const [guardadas, setGuardadas] = useState(gravado.guardadas)
  const [etapa, setEtapa] = useState(0)
  const [erro, setErro] = useState(null)
  const [aviso, setAviso] = useState('')
  const [desfazer, setDesfazer] = useState(null)
  const [semGravar, setSemGravar] = useState(false)
  const [capa, setCapa] = useState('')
  const [assinatura, setAssinatura] = useState(null)
  const [previa, setPrevia] = useState(false)
  const titulo = useRef(null), moveu = useRef(false)
  const bndes = useDataFile('bndes.json')
  const hoje = cgToday()

  useEffect(() => { setSemGravar(!gravar({ atual: j, guardadas })) }, [j, guardadas])
  useEffect(() => { if (moveu.current) { titulo.current?.focus({ preventScroll: true }); titulo.current?.scrollIntoView?.({ block: 'start' }) } }, [etapa])

  const folha = useMemo(() => folhaDaJornada(j), [j])
  const resultados = useMemo(() => (folha ? calcularJornada(j, hoje) : []), [j, folha, hoje])
  const refs = referencias(j, { bndes: bndes.data, quotes })
  // A conferência vale para estes números; mudou qualquer dado da conta, pede de novo.
  const atual = JSON.stringify([hoje, j.valor, j.prazo, j.carencia, j.receita, j.uf, j.taxas, resultados.map(x => x.op.id)])
  const conferi = assinatura === atual
  const mudarTudo = novo => { setErro(null); setDesfazer(null); setJ(novo) }
  const set = (campo, valor) => { setErro(null); setDesfazer(null); setJ(a => mudar(a, campo, valor)) }
  const ir = n => { moveu.current = true; setErro(null); setEtapa(n) }
  const avancar = () => { const e = erroDaEtapa(j, etapa); if (e) { setErro(e); document.getElementById(`jc-${e.campo}`)?.focus() } else ir(etapa + 1) }
  // Salto pela barra: só até a primeira tela com pendência.
  const alcance = [0, 1, 2, 3, 4].find(n => erroDaEtapa(j, n)) ?? 5
  const trocar = (jornada, texto) => { setDesfazer({ texto, j, guardadas, etapa }); setAssinatura(null); setCapa(''); setJ(jornada); ir(0) }
  const guardarAtual = () => {
    const lista = guardar(guardadas, j, hoje)
    if (!lista) return setAviso(`Há ${MAX_GUARDADAS} simulações guardadas. Apague uma para guardar outra.`)
    setDesfazer(null); setGuardadas(lista); setAviso(gravar({ atual: j, guardadas: lista }) ? `“${j.apelido.trim()}” guardada neste aparelho.` : '')
  }
  const apagar = g => { setDesfazer({ texto: `“${g.jornada.apelido}” apagada.`, j, guardadas, etapa }); setGuardadas(guardadas.filter(x => x !== g)); setAviso('') }

  const telas = [
    () => <Necessidade j={j} set={set} erro={erro} cliente={modoCliente} guardadas={guardadas} aviso={aviso} onGuardar={guardarAtual} onApagar={apagar} onAbrir={g => trocar(g.jornada, `“${g.jornada.apelido}” aberta.`)} />,
    () => <Pedido j={j} set={set} erro={erro} cliente={modoCliente} />,
    () => <Empresa j={j} set={set} setJ={mudarTudo} erro={erro} />,
    () => <Linhas j={j} setJ={mudarTudo} folha={folha} erro={erro} cliente={modoCliente} />,
    () => <Comparacao j={j} setJ={mudarTudo} resultados={resultados} refs={refs} hoje={hoje} conferi={conferi} onConferi={v => setAssinatura(v ? atual : null)} />,
    () => <Proposta j={j} set={set} resultados={resultados} conferi={conferi} capa={capa} setCapa={setCapa} onApresentar={() => setPrevia(true)} />,
  ]
  const contexto = [folha && nomeNecessidade(folha.necessidade), j.valor && `R$ ${j.valor}`, j.prazo && `${j.prazo} meses`, rotulo(REGIMES, j.regime)].filter(Boolean)

  return <section className="cx bw calc-standard calc-workspace jc" aria-labelledby="jc-h">
    <div className="bw-heading calc-workspace-heading"><div className="calc-title-row"><CalcBack onBack={onBack} /><h2 id="jc-h" className="cx-title"><span>Da necessidade à proposta</span></h2></div>
      <Help title="Da necessidade à proposta: como usar"><p>Seis telas: a necessidade, o pedido, a empresa, as linhas que cabem, a comparação e a proposta.</p><p>As linhas saem das regras da Árvore de Crédito e as contas são as do comparador Necessidade do Cliente.</p><p>O que você digita fica só neste aparelho. O nome da capa não é guardado.</p></Help></div>
    <p className={modoCliente ? 'cx-simulacao' : 'cx-construcao'} role="note">{modoCliente ? AVISO_SIMULACAO : <><strong>Em construção!</strong> Os cálculos podem conter erros. Use somente para estudo.</>}</p>
    {semGravar && <p className="jc-falta" role="alert">Este navegador não deixou guardar. A simulação se perde ao fechar a página.</p>}
    {desfazer && <p className="jc-desfazer" role="status">{desfazer.texto} <button type="button" onClick={() => { setJ(desfazer.j); setGuardadas(desfazer.guardadas); ir(desfazer.etapa); setDesfazer(null) }}>Desfazer</button></p>}
    <nav aria-label="Etapas"><ol className="jc-etapas">{ETAPAS.map((nome, i) => <li key={nome}><button type="button" aria-current={i === etapa ? 'step' : undefined} disabled={i > alcance} aria-label={`${i + 1}. ${nome}`} onClick={() => ir(i)}>{i + 1}</button></li>)}</ol></nav>
    <article className="desk-panel cx-panel jc-tela">
      <p className="jc-passo">Tela {etapa + 1} de {ETAPAS.length}</p>
      <h3 ref={titulo} tabIndex={-1}>{ETAPAS[etapa]}</h3>
      {etapa > 0 && contexto.length > 0 && <p className="jc-contexto">{contexto.join(' · ')}</p>}
      {telas[etapa]()}
      <div className="jc-rodape">
        {etapa > 0 && <button type="button" onClick={() => ir(etapa - 1)}>Voltar</button>}
        {etapa < 5 && <button type="button" className="jc-principal" onClick={avancar}>{['Continuar', 'Continuar', 'Ver linhas que cabem', 'Comparar', 'Montar proposta'][etapa]}</button>}
        {(etapa === 5 || (etapa === 0 && j.necessidade)) && <button type="button" onClick={() => trocar(novaJornada(), 'Simulação limpa.')}>Começar outra</button>}
      </div>
    </article>
    {previa && <Previa onClose={() => setPrevia(false)}><Folha j={j} folha={folha} resultados={resultados} refs={refs} hoje={hoje} capa={capa} conferi={conferi} /></Previa>}
  </section>
}
