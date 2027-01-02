import { useEffect, useRef, useState } from 'react'
import './AcessoPorEmail.css'
import { capturarChaveAparelho, codigoValido, confirmarCodigo, confirmarDia, diaConfirmado, emailValido, exigirAcesso, guardarAcesso, lerAcesso, limparAcesso, mensagemErroAcesso, normalizarEmail, pedirCodigo, registrarVisita, sessaoEncerrada, sessaoValidaOffline, validarAcesso } from './acessoEmail.js'

const ESPERA_REENVIO = 60
const DURACAO_ONDA = 1250

function movimentoReduzido() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

function centroDaTela() {
  try { return { x: window.innerWidth / 2, y: window.innerHeight / 2 } } catch { return { x: 0, y: 0 } }
}

// Porta de entrada: pede o e-mail, envia um código de 6 dígitos para ele e só libera o painel com o código certo.
// Exceção do administrador: endereço pessoal (fora do código público) + chave secreta
// instalada nos aparelhos dele devolvem a sessão na hora, sem código; só o e-mail não
// entra (cai no código) e a equipe continua sempre com código.
// Sessão lembrada só abre o painel depois que o servidor confirma o acesso.
// Enquanto a conferência não volta, a tela mostra que está conferindo. Sem rede, prazo
// esgotado ou recusa, o painel permanece fechado, com opção de tentar de novo ou pedir código.
// Uma vez por dia, a sessão lembrada pergunta antes "Continuar como <e-mail>" (decisão de Fernando em
// 30/12/2026): um toque, sem digitar. Trocar de pessoa apaga a sessão e volta ao código por e-mail.
// Os cartões da Lousa abrem o painel por dentro (registrarVisitaAtiva = false): não perguntam,
// não marcam o dia, não registram linha, não apagam a sessão guardada nem deixam entrar por ali.
// Cada acesso vira uma linha na planilha (data e hora, e-mail, tipo de entrada):
// entrada com código e entrada direta já registram no servidor ao entrar; abertura
// com sessão lembrada registra aqui, uma vez por abertura, depois da conferência.
// Sem rede na abertura, a linha entra quando a conferência passar (conexão de volta).
// Com o código aceito, a entrada é comemorada com o deslize que estoura em onda pela tela (pedido de
// Fernando em 18/12/2026, protótipo aprovado). Na sessão lembrada, sem deslize, a mesma onda acontece
// ao final da conferência com acesso liberado (pedido de Fernando em 19/12/2026), uma vez só por
// abertura; acesso negado/expirado ou erro de conferência não tem onda. É só apresentação: a
// verificação não muda, o deslize não é barreira (teclado completa e há "Entrar direto"), movimento
// reduzido entra direto e qualquer falha do efeito entra mesmo assim.
export default function AcessoPorEmail({ children, registrarVisitaAtiva = true }) {
  capturarChaveAparelho() // link privado de instalação da chave: guarda no aparelho e limpa o endereço
  const [exigir] = useState(() => exigirAcesso())
  const [acesso, setAcesso] = useState(() => {
    if (!exigir) return null
    const salvo = lerAcesso()
    if (salvo && !sessaoValidaOffline(salvo)) { if (registrarVisitaAtiva) limparAcesso(); return null }
    return salvo
  })
  const [perguntarDia, setPerguntarDia] = useState(() => registrarVisitaAtiva && !!acesso && !diaConfirmado(acesso.email))
  // O painel só abre depois da confirmação do servidor. Sessão guardada espera essa resposta.
  const [validado, setValidado] = useState(null)
  const [conferido, setConferido] = useState(null) // token já confirmado pelo servidor nesta abertura
  const [validacaoErro, setValidacaoErro] = useState('')
  const [tentativa, setTentativa] = useState(0)
  const [etapa, setEtapa] = useState('email') // 'email' | 'codigo'
  const [email, setEmail] = useState('')
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const envioEmCurso = useRef(false)
  const [espera, setEspera] = useState(0)
  const [pendente, setPendente] = useState(null) // acesso já aceito, aguardando o deslize ou a onda
  const [onda, setOnda] = useState(null) // { x, y } do estouro, em px da tela
  const [tremor, setTremor] = useState(0)
  const codigoRef = useRef(null)
  const ondaSessaoRef = useRef(false) // a onda da sessão lembrada dispara uma vez só por abertura
  const acessoRegistradoRef = useRef(null) // token cuja abertura já virou linha na planilha
  const aberturaRef = useRef(null) // identifica esta abertura: nova tentativa de registro não repete a linha

  // Conferência obrigatória: o painel só abre com resposta positiva do servidor.
  useEffect(() => {
    if (!exigir || !acesso || perguntarDia || conferido === acesso.token) return undefined
    let ativo = true
    setValidacaoErro('')
    validarAcesso(acesso).then(r => {
      if (!ativo) return
      if (r.ok) {
        setConferido(acesso.token)
        // Sessão lembrada liberada: mesma onda do deslize, sem deslize, a partir do centro da tela.
        if (movimentoReduzido() || ondaSessaoRef.current) setValidado(acesso)
        else { ondaSessaoRef.current = true; setPendente(acesso); setOnda(centroDaTela()) }
      }
      else if (sessaoEncerrada(r)) {
        if (registrarVisitaAtiva) limparAcesso(); setEmail(acesso.email); setEtapa('email'); setAcesso(null); setValidado(null); setPendente(null); setOnda(null); setErro(r.erro || 'Sessão vencida. Entre de novo.')
      }
      else setValidacaoErro(mensagemErroAcesso(r) || 'Não foi possível conferir seu acesso. Confira a conexão e tente de novo.')
    })
    return () => { ativo = false }
  }, [registrarVisitaAtiva, exigir, acesso, perguntarDia, conferido, tentativa])

  // A conexão voltou: confere a sessão lembrada na hora, sem esperar o minuto da nova tentativa.
  useEffect(() => {
    if (!exigir || !acesso || conferido === acesso.token) return undefined
    const aoVoltar = () => setTentativa(t => t + 1)
    window.addEventListener('online', aoVoltar)
    return () => window.removeEventListener('online', aoVoltar)
  }, [exigir, acesso, conferido])

  useEffect(() => {
    if (!registrarVisitaAtiva || !exigir || !acesso || conferido !== acesso.token) return
    if (acessoRegistradoRef.current === acesso.token) return
    acessoRegistradoRef.current = acesso.token
    let novaTentativa
    aberturaRef.current ||= globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`
    registrarVisita({ ...acesso, abertura: aberturaRef.current }).then((r) => {
      if (r.ok) return
      if (r.erro === 'fim_de_semana') { setConferido(null); setValidado(null); setValidacaoErro(mensagemErroAcesso(r)); return } // virou o fim de semana: fecha sem apagar a sessão
      if (sessaoEncerrada(r)) { limparAcesso(); setAcesso(null); setValidado(null); return } // o servidor não reconhece mais este acesso
      // Falha de rede/script: libera para registrar de novo em 1 minuto, sem perder a linha.
      acessoRegistradoRef.current = null
      novaTentativa = setTimeout(() => setTentativa(t => t + 1), 60000)
    })
    return () => clearTimeout(novaTentativa)
  }, [registrarVisitaAtiva, exigir, acesso, conferido, tentativa])

  useEffect(() => {
    if (espera <= 0) return undefined
    const t = setTimeout(() => setEspera((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [espera])

  // A onda é só o véu: passado o tempo dela, o painel fica de vez, aconteça o que acontecer na animação.
  useEffect(() => {
    if (!onda || !pendente) return undefined
    const t = setTimeout(() => concluirEntrada(pendente), DURACAO_ONDA + 150)
    return () => clearTimeout(t)
  }, [onda, pendente])

  function concluirEntrada(novo) {
    setValidado(novo)
    setAcesso(novo)
    setPendente(null)
    setOnda(null)
  }

  function entrar(novo) {
    // Entrada com código/direta já virou linha no servidor; não registrar de novo como sessão lembrada.
    acessoRegistradoRef.current = novo.token
    guardarAcesso(novo)
    confirmarDia(novo.email) // quem acabou de entrar já confirmou o dia
    if (movimentoReduzido()) { concluirEntrada(novo); return }
    setPendente(novo)
  }

  if (!exigir) return children

  if (onda && pendente) {
    const estilo = { '--onda-x': `${onda.x}px`, '--onda-y': `${onda.y}px` }
    return (
      <>
        <div className="acesso-revelacao" style={estilo}>{children}</div>
        <div className="acesso-onda" style={estilo} aria-hidden="true">
          <span className="acesso-onda-veu" />
          <span className="acesso-onda-anel" />
          <span className="acesso-onda-anel acesso-onda-anel--rastro1" />
          <span className="acesso-onda-anel acesso-onda-anel--rastro2" />
        </div>
        <p className="acesso-sr" role="status">Acesso confirmado. Entrando no painel.</p>
      </>
    )
  }

  if (acesso && validado === acesso) return children

  if (pendente) {
    return (
      <main className="acesso-email">
        <section className="acesso-card" aria-labelledby="acesso-titulo">
          <h1 id="acesso-titulo">PME · Painel Especializado no Mercado</h1>
          <p role="status">Código aceito. Deslize para entrar.</p>
          <DeslizeExplode onCompleto={(ponto) => setOnda(ponto)} />
          <div className="acesso-links">
            <button type="button" className="acesso-link" onClick={() => concluirEntrada(pendente)}>Entrar direto</button>
          </div>
        </section>
      </main>
    )
  }

  if (acesso && perguntarDia) return (
    <main className="acesso-email">
      <section className="acesso-card" aria-labelledby="acesso-titulo">
        <h1 id="acesso-titulo">PME · Painel Especializado no Mercado</h1>
        <p>Confirme quem está usando o painel hoje.</p>
        <button type="button" className="btn acesso-continuar" autoFocus onClick={() => { confirmarDia(acesso.email); setPerguntarDia(false) }}>Continuar como <b>{acesso.email}</b></button>
        <div className="acesso-links">
          <button type="button" className="acesso-link" onClick={() => { limparAcesso(); setPerguntarDia(false); setAcesso(null) }}>Trocar de pessoa</button>
        </div>
      </section>
    </main>
  )

  if (acesso) return <main className="acesso-email"><section className="acesso-card" aria-label="Conferência de acesso">
    <h1>PME · Painel Especializado no Mercado</h1>
    <p role="status">{validacaoErro || 'Conferindo seu acesso…'}</p>
    {validacaoErro && <button type="button" className="btn" onClick={() => setTentativa(t => t + 1)}>Tentar novamente</button>}
    {validacaoErro && registrarVisitaAtiva && <div className="acesso-links"><button type="button" className="acesso-link" onClick={() => { limparAcesso(); setEmail(acesso.email); setEtapa('email'); setValidacaoErro(''); setAcesso(null) }}>Entrar com código por e-mail</button></div>}
  </section></main>

  if (!registrarVisitaAtiva) return <main className="acesso-email"><section className="acesso-card" aria-label="Entrada necessária">
    <p role="status">Para ver este cartão, entre de novo pelo Painel e depois reabra o quadro.</p>
    <div className="acesso-links"><a className="acesso-link acesso-abrir" href="./" target="_blank" rel="noopener">Abrir o Painel</a></div>
  </section></main>

  const enviarCodigo = async (e) => {
    e?.preventDefault()
    if (ocupado || envioEmCurso.current) return
    if (!emailValido(email)) { setErro('Digite um e-mail válido.'); return }
    setOcupado(true); setErro('')
    envioEmCurso.current = true
    let r
    try { r = await pedirCodigo(email) }
    catch { r = { ok: false, erro: 'Não foi possível falar com o servidor agora. Tente de novo.', rede: true } }
    finally { envioEmCurso.current = false; setOcupado(false) }
    if (!r.ok) { setErro(mensagemErroAcesso(r) || 'Não foi possível enviar o código.'); return }
    // Só o endereço pessoal do administrador com a chave do aparelho volta com sessão pronta;
    // para a equipe, pedir nunca libera: só confirmar o código enviado ao e-mail entra.
    if (r.token) { entrar({ email: normalizarEmail(email), token: r.token }); return }
    setEmail(normalizarEmail(email)); setCodigo(''); setEtapa('codigo'); setEspera(ESPERA_REENVIO)
  }

  const confirmar = async (e) => {
    e.preventDefault()
    if (ocupado) return
    if (!codigoValido(codigo)) { setErro('O código tem 6 números.'); return }
    setOcupado(true); setErro('')
    let r
    try { r = await confirmarCodigo(email, codigo) }
    catch { r = { ok: false, erro: 'Não foi possível falar com o servidor agora. Tente de novo.', rede: true } }
    finally { setOcupado(false) }
    if (!r.ok || !r.token) {
      setErro(mensagemErroAcesso(r) || 'Código incorreto.')
      setTremor((t) => t + 1)
      codigoRef.current?.focus()
      codigoRef.current?.select()
      return
    }
    entrar({ email, token: r.token })
  }

  return (
    <main className="acesso-email">
      <form key={tremor} className={`acesso-card${tremor ? ' acesso-treme' : ''}`} onSubmit={etapa === 'email' ? enviarCodigo : confirmar} noValidate aria-labelledby="acesso-titulo">
        <h1 id="acesso-titulo">PME · Painel Especializado no Mercado</h1>
        {etapa === 'email' ? (
          <>
            <p>Para entrar, digite seu e-mail. Vamos enviar um código de confirmação para ele.</p>
            <label htmlFor="acesso-email">E-mail</label>
            <input id="acesso-email" type="email" inputMode="email" autoComplete="email" autoFocus required value={email} onChange={(e) => { setEmail(e.target.value); setErro('') }} />
            <button type="submit" className="btn" disabled={ocupado}>{ocupado ? 'Enviando…' : 'Enviar código'}</button>
          </>
        ) : (
          <>
            <p>Enviamos um código de 6 números para <b>{email}</b>. Veja também a caixa de spam.</p>
            <label htmlFor="acesso-codigo">Código</label>
            <input ref={codigoRef} id="acesso-codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus required value={codigo} onChange={(e) => { setCodigo(e.target.value.replace(/\D/g, '')); setErro('') }} />
            <button type="submit" className="btn" disabled={ocupado}>{ocupado ? 'Conferindo…' : 'Entrar'}</button>
            <div className="acesso-links">
              <button type="button" className="acesso-link" disabled={ocupado || espera > 0} onClick={enviarCodigo}>{espera > 0 ? `Enviar de novo em ${espera}s` : 'Enviar de novo'}</button>
              <button type="button" className="acesso-link" onClick={() => { setEtapa('email'); setErro('') }}>Usar outro e-mail</button>
            </div>
          </>
        )}
        <p className="acesso-erro" role="alert">{erro}</p>
        <p className="acesso-aviso">Usamos seu e-mail apenas para registrar e conferir quem acessa o painel. Não enviamos propaganda nem repassamos a terceiros.</p>
      </form>
    </main>
  )
}

// Trilho de vidro âmbar: arrastar a bolinha até o fim estoura a onda; soltar antes volta com mola.
// Teclado: setas deslizam, Enter ou End completam, Home volta. Implementação própria, sem biblioteca.
function DeslizeExplode({ onCompleto }) {
  const trilhoRef = useRef(null)
  const arrasto = useRef(null)
  const [fracao, setFracao] = useState(0)
  const [arrastando, setArrastando] = useState(false)
  const [estourando, setEstourando] = useState(false)

  const completar = () => {
    if (estourando) return
    setFracao(1)
    setEstourando(true)
    let ponto = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
    try {
      const r = trilhoRef.current.getBoundingClientRect()
      ponto = { x: r.right - 28, y: r.top + r.height / 2 }
    } catch { /* centro da tela serve */ }
    setTimeout(() => onCompleto(ponto), 220)
  }

  const fracaoDoPonteiro = (clientX) => {
    const r = trilhoRef.current.getBoundingClientRect()
    const util = r.width - 56
    return Math.min(1, Math.max(0, (clientX - r.left - 28) / util))
  }

  const aoDescer = (e) => {
    if (estourando) return
    arrasto.current = e.pointerId
    setArrastando(true)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setFracao(fracaoDoPonteiro(e.clientX))
  }
  const aoMover = (e) => {
    if (!arrastando || arrasto.current !== e.pointerId) return
    const f = fracaoDoPonteiro(e.clientX)
    setFracao(f)
    if (f >= 0.98) { setArrastando(false); completar() }
  }
  const aoSoltar = (e) => {
    if (arrasto.current !== e.pointerId) return
    arrasto.current = null
    setArrastando(false)
    if (fracao >= 0.9) completar()
    else setFracao(0)
  }
  const aoTeclar = (e) => {
    if (estourando) return
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'End') { e.preventDefault(); completar() }
    else if (e.key === 'Home') { e.preventDefault(); setFracao(0) }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      const f = Math.min(1, fracao + 0.1)
      setFracao(f)
      if (f >= 1) completar()
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setFracao(Math.max(0, fracao - 0.1)) }
  }

  return (
    <div
      ref={trilhoRef}
      className={`acesso-deslize${arrastando ? ' is-arrastando' : ''}${estourando ? ' is-estourando' : ''}`}
      role="slider"
      tabIndex={0}
      autoFocus
      aria-label="Deslize para entrar no painel"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(fracao * 100)}
      aria-valuetext={estourando ? 'Entrando' : `${Math.round(fracao * 100)}% do caminho`}
      onPointerDown={aoDescer}
      onPointerMove={aoMover}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
      onKeyDown={aoTeclar}
    >
      <span className="acesso-deslize-preenchimento" style={{ width: `calc(28px + ${fracao} * (100% - 56px))` }} aria-hidden="true" />
      <span className="acesso-deslize-rotulo" aria-hidden="true">Slide to Explode</span>
      <span
        className="acesso-deslize-bolinha"
        style={{ left: `calc(4px + ${fracao} * (100% - 56px))` }}
        aria-hidden="true"
      >›</span>
    </div>
  )
}
