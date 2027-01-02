// Entrada por e-mail com código de confirmação. A lista de quem entrou fica numa planilha do Google do Fernando
// (script em docs/cadastro-email/cadastro.gs). Sem endereço do script configurado, a tela não aparece.
// A tela só libera o painel depois que o servidor confirma a sessão. Sem essa confirmação,
// falha de rede ou prazo esgotado, o painel permanece fechado.
import { ACESSO_URL } from './acessoConfig.js'
import { SITE_HOST } from './acessos.js'

export const CHAVE = 'painel-acesso'
const FORMATO = /^[^\s@<>()[\],;:"\\]+@[^\s@<>()[\],;:"\\]+\.[^\s@<>()[\],;:"\\]{2,}$/

export const normalizarEmail = (v) => String(v ?? '').trim().toLowerCase()
export const emailValido = (v) => { const e = normalizarEmail(v); return e.length <= 254 && FORMATO.test(e) }
export const codigoValido = (v) => /^\d{6}$/.test(String(v ?? '').trim())

// A tela só vale no endereço publicado do painel, com o script configurado e fora de navegador automatizado.
// No computador do desenvolvedor, nas prévias e nos testes automáticos o painel abre direto.
export const exigirAcesso = ({ url = ACESSO_URL, hostname = typeof location !== 'undefined' ? location.hostname : '', webdriver = typeof navigator !== 'undefined' && navigator.webdriver } = {}) => !!url && hostname === SITE_HOST && !webdriver

export function lerAcesso(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const v = JSON.parse(storage?.getItem(CHAVE) ?? 'null')
    return v && emailValido(v.email) && typeof v.token === 'string' && v.token ? { email: normalizarEmail(v.email), token: v.token } : null
  } catch { return null }
}
export function guardarAcesso(acesso, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { storage?.setItem(CHAVE, JSON.stringify(acesso)) } catch { /* sem armazenamento: pede de novo na próxima visita */ }
}
export function limparAcesso(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { storage?.removeItem(CHAVE); storage?.removeItem(CHAVE_DIA) } catch { /* nada a limpar */ }
}

// Sessão assinada vale 30 dias corridos desde o código, sem renovar (decisão de Fernando em 30/12/2026).
// O vencimento vai dentro do token ("<vencimento>.<assinatura>"). Isso só indica se a sessão
// já venceu; a assinatura só o servidor confere. O painel abre depois dessa conferência.
export const FUSO_SESSAO = 'America/Sao_Paulo'
export const PRAZO_ACESSO_MS = 15000
export const DURACAO_SESSAO_S = 30 * 24 * 3600

// Uma vez por dia (de Brasília) a sessão guardada pergunta "Continuar como <e-mail>". O dia fica em
// chave separada da sessão e junto do e-mail: trocar de pessoa volta a perguntar.
export const CHAVE_DIA = 'painel-acesso-dia'
const marcaDoDia = (email, agoraMs) => `${new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_SESSAO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(agoraMs))} ${normalizarEmail(email)}`
export function diaConfirmado(email, storage = typeof localStorage !== 'undefined' ? localStorage : null, agoraMs = Date.now()) {
  try { return storage?.getItem(CHAVE_DIA) === marcaDoDia(email, agoraMs) } catch { return false }
}
export function confirmarDia(email, storage = typeof localStorage !== 'undefined' ? localStorage : null, agoraMs = Date.now()) {
  try { storage?.setItem(CHAVE_DIA, marcaDoDia(email, agoraMs)) } catch { /* sem armazenamento: pergunta de novo na próxima abertura */ }
}

export function vencimentoToken(token) {
  const partes = String(token ?? '').split('.')
  if (partes.length !== 2 || !/^\d+$/.test(partes[0]) || !/^[A-Za-z0-9_-]{43}$/.test(partes[1])) return null
  return Number(partes[0])
}
// Formato e prazo do token, sem conferir a assinatura. Não libera o painel: a tela só abre
// depois da resposta positiva do servidor. Aceita qualquer vencimento até 30 dias mais 5 minutos
// (folga de relógio), então serve ao script novo e aos anteriores, de prazo menor.
// Vencida, malformada ou longe demais já se sabe inválida, sem consultar o servidor.
export const TETO_SESSAO_S = DURACAO_SESSAO_S + 5 * 60
export function sessaoValidaOffline(acesso, agoraS = Math.floor(Date.now() / 1000)) {
  const expiraEm = vencimentoToken(acesso?.token)
  return expiraEm !== null && expiraEm > agoraS && expiraEm - agoraS <= TETO_SESSAO_S
}

// Envia os dados de entrada apenas no corpo da requisição.
// Devolve { ok, ... } ou { ok: false, erro, rede: true } quando não foi possível falar com o script.
export async function chamar(acao, params, { url = ACESSO_URL, fetchFn = globalThis.fetch, timeoutMs = 0 } = {}) {
  const controller = timeoutMs > 0 ? new AbortController() : null
  let timer
  try {
    const body = new URLSearchParams({ acao, ...params })
    const request = (async () => {
      const r = await fetchFn(url, { method: 'POST', body, cache: 'no-store', referrerPolicy: 'no-referrer', ...(controller ? { signal: controller.signal } : {}) })
      if (r.ok === false) throw new Error('HTTP')
      return r.json()
    })()
    const d = controller ? await Promise.race([request, new Promise((_, reject) => {
      timer = setTimeout(() => { reject(new Error('timeout')); controller.abort() }, timeoutMs)
    })]) : await request
    return d && typeof d === 'object' ? d : { ok: false, erro: 'Resposta inesperada.', rede: true }
  } catch (err) {
    const prazo = err && err.message === 'timeout'
    return { ok: false, erro: prazo ? 'O servidor demorou para responder. Tente de novo.' : 'Não foi possível falar com o servidor agora. Tente de novo.', rede: true }
  } finally { clearTimeout(timer) }
}
// Chave secreta dos aparelhos do administrador: instalada uma vez por link privado
// (#chave=...), guardada só no aparelho e removida do endereço na hora. Nunca vai ao
// repositório; o servidor guarda só o hash. Sem ela, o e-mail pessoal pede código normal.
export const CHAVE_APARELHO = 'painel-chave-aparelho'
export function capturarChaveAparelho({ hash = typeof location !== 'undefined' ? location.hash : '', storage = typeof localStorage !== 'undefined' ? localStorage : null, limparHash = () => { try { history.replaceState(null, '', location.pathname + location.search) } catch { /* ok */ } } } = {}) {
  const m = String(hash || '').match(/[#&]chave=([^&]+)/)
  if (!m) return false
  try { storage?.setItem(CHAVE_APARELHO, decodeURIComponent(m[1])) } catch { return false }
  limparHash()
  return true
}
export function lerChaveAparelho(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { return storage?.getItem(CHAVE_APARELHO) || '' } catch { return '' }
}
export const pedirCodigo = (email, opts) => chamar('pedir', { email: normalizarEmail(email), pedido: globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2)}`, chaveAparelho: lerChaveAparelho() }, { timeoutMs: PRAZO_ACESSO_MS, ...opts })
export const confirmarCodigo = (email, codigo, opts) => chamar('confirmar', { email: normalizarEmail(email), codigo: String(codigo).trim() }, { timeoutMs: PRAZO_ACESSO_MS, ...opts })
export const registrarVisita = (acesso, opts) => chamar('visita', acesso, { timeoutMs: PRAZO_ACESSO_MS, ...opts })

// Conferência sem registrar visita nem enviar código.
export const validarAcesso = (acesso, opts) => chamar('validar', acesso, { timeoutMs: PRAZO_ACESSO_MS, ...opts })

// Sessão encerrada de verdade: revogado explícito ou aviso de vencimento/não reconhecimento.
// Script antigo respondia "Sessão vencida. Entre de novo." sem a marca revogado, e a tela
// ficava presa no "Tentar novamente" sem campo de código (erro de 21/12/2026). Falha de rede
// não apaga a sessão guardada, mas o painel continua fechado até o servidor confirmar.
export const sessaoEncerrada = (r) => !!r && !r.ok && !r.rede && (r.revogado === true || /sess[aã]o vencida|acesso n[aã]o reconhecido|entre de novo/i.test(String(r.erro ?? '')))

// Fim de semana (sábado e domingo de Brasília) só o administrador entra; o servidor recusa
// os demais com erro 'fim_de_semana' e a mensagem de volta na segunda-feira. Não é sessão
// encerrada: a sessão guardada fica e volta a valer na segunda, dentro dos 30 dias.
export const MSG_FIM_SEMANA = 'No fim de semana o painel fica fechado para a equipe. Volte na segunda-feira.'
export const mensagemErroAcesso = (r) => (r?.erro === 'fim_de_semana' ? (r.mensagem || MSG_FIM_SEMANA) : r?.erro)
