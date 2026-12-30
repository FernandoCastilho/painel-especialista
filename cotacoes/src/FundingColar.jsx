import { useRef, useState } from 'react'
import { cgToday } from './contaGarantida.js'
import DateBR from './DateBR.jsx'
import { formatarAoSair } from './numeroBr.js'
import { PRAZOS_DIGITADOS, fundingDigitado, lerFunding, num, lerValidade, validadePadrao } from './cdcFunding.js'
import './Cdc.css'

const dmy = iso => iso.split('-').reverse().join('/')

// "!" discreto ao lado do "?": caixa para colar a tabela de funding copiada do Excel. Fica salva neste navegador até a validade.
export default function FundingColar({ tabela, validoAte, onTabela, idPrefix = 'cdc-funding', acaoExtra, onAbrir }) {
  const dialogo = useRef(null)
  const atalho = useRef(null)
  const [texto, setTexto] = useState('')
  const [manual, setManual] = useState({ aa: {}, am: {} })
  const [erro, setErro] = useState('')
  const [validade, setValidade] = useState('')
  const digitou = [...Object.values(manual.aa), ...Object.values(manual.am)].some(v => String(v).trim())
  const digitar = (col, p, v) => setManual(old => ({ ...old, [col]: { ...old[col], [p]: v } }))
  const abrir = () => { onAbrir?.(); setErro(''); dialogo.current?.showModal() }
  const fechar = () => dialogo.current?.close()
  // Um ou o outro: a tabela colada ou o custo digitado por prazo.
  const usar = () => {
    if (texto.trim() && digitou) { setErro('Use a tabela colada ou o custo digitado, não os dois. Apague um deles.'); return }
    const lido = texto.trim() ? lerFunding(texto, cgToday()) : fundingDigitado(manual, cgToday())
    if (!lido.ok) { setErro(lido.error); return }
    // Validade em branco na tabela colada: vale até o fim da última vigência dela (ex.: "26/11 até 02/12" → 02/12).
    const val = lerValidade(validade || validadePadrao(lido.tabela), cgToday())
    if (!val.ok) { setErro(val.error); return }
    onTabela(lido.tabela, val.validoAte); limpar(); fechar()
  }
  const limpar = () => { setTexto(''); setManual({ aa: {}, am: {} }); setValidade(''); setErro('') }
  const apagar = () => { onTabela(null, null); limpar() }
  return <span className="fi-help cdc-funding">
    <button ref={atalho} type="button" onClick={abrir} aria-haspopup="dialog" aria-controls={idPrefix + '-dialog'} aria-label="Tabela de funding: colar ou atualizar" title="Tabela de funding">!</button>
    <dialog id={idPrefix + '-dialog'} ref={dialogo} className="fi-help-dialog cdc-funding-dialog" aria-labelledby={idPrefix + '-title'} onCancel={e => { e.preventDefault(); fechar() }}>
      <h3 id={idPrefix + '-title'}>Tabela de funding</h3>
      <p>No Excel, selecione a tabela FUNDING (dos prazos até as taxas), copie e cole aqui, ou digite o custo embaixo. Fica salvo neste navegador até a data de validade; no dia seguinte, apaga sozinho. Cada computador ou celular guarda o seu.</p>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={8} aria-label="Colar a tabela de funding" placeholder={'6\t13,68%\t13,80%\t1,07%\t1,08%\n9\t13,96%\t14,12%\t1,09%\t1,11%'} />
      <fieldset className="cdc-funding-manual">
        <legend>Ou digite o custo por prazo, ao ano ou ao mês (preencha só os que quiser)</legend>
        <div className="cdc-funding-grade" role="group">
          <span /><span>% a.a.</span><span>% a.m.</span>
          {PRAZOS_DIGITADOS.map(p => <div key={p} className="cdc-funding-linha"><span>{p} meses</span>
            <input inputMode="decimal" value={manual.aa[p] ?? ''} onChange={e => digitar('aa', p, e.target.value)} onBlur={formatarAoSair(num, v => digitar('aa', p, v))} aria-label={`Custo ao ano em ${p} meses`} disabled={!!String(manual.am[p] ?? '').trim()} />
            <input inputMode="decimal" value={manual.am[p] ?? ''} onChange={e => digitar('am', p, e.target.value)} onBlur={formatarAoSair(num, v => digitar('am', p, v))} aria-label={`Custo ao mês em ${p} meses`} disabled={!!String(manual.aa[p] ?? '').trim()} />
          </div>)}
        </div>
      </fieldset>
      <label className="cdc-funding-validade">Válido até
        <DateBR opcional value={validade} min={cgToday()} onChange={setValidade} aria-describedby={idPrefix + '-validade-nota'} />
        <small id={idPrefix + '-validade-nota'}>Vale até o fim desse dia. Na tabela colada, em branco usa o fim da última vigência.</small>
      </label>
      {erro && <small className="giro-error" role="alert">{erro}</small>}
      {tabela && <p className="cdc-funding-status">Tabela salva: {tabela.map(v => v.label).join(' · ')} · {Object.keys(tabela[0].taxas).length} prazos{validoAte ? ` · cadastro válido até ${dmy(validoAte)}` : ''}.</p>}
      <div className="cdc-funding-acoes">
        <button type="button" onClick={usar} disabled={!texto.trim() && !digitou}>Usar esta tabela</button>
        {tabela && <button type="button" className="giro-link" onClick={apagar}>Apagar tabela</button>}
        <button type="button" className="fi-help-close" onClick={fechar}>Fechar</button>
      </div>
      {acaoExtra && <div className="cdc-funding-extra">{acaoExtra(fechar, atalho)}</div>}
    </dialog>
  </span>
}
