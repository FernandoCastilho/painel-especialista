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
  try { storage?.removeItem(CHAVE) } catch { /* nada a limpar */ }
}

// Sessão assinada vale até a virada do dia civil em America/Sao_Paulo (mesmo vencimento do script).
// O vencimento vai dentro do token ("<vencimento>.<assinatura>"). Isso só indica se a sessão
// já venceu; a assinatura só o servidor confere. O painel abre depois dessa conferência.
export const FUSO_SESSAO = 'America/Sao_Paulo'
export const PRAZO_ACESSO_MS = 15000
const partesNoFuso = (ms, fuso = FUSO_SESSAO) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((p) => [p.type, p.value]))
function instanteNoFuso(dia, hora, fuso = FUSO_SESSAO) {
  const [ano, mes, data] = dia.split('-').map(Number)
  const [hh, mm, ss] = hora.split(':').map(Number)
  const guess = Date.UTC(ano, mes - 1, data, hh, mm, ss)
  const visto = partesNoFuso(guess, fuso)
  const vistoUtc = Date.UTC(Number(visto.year), Number(visto.month) - 1, Number(visto.day), Number(visto.hour), Number(visto.minute), Number(visto.second))
  return guess + (guess - vistoUtc)
}
// Próxima meia-noite de Brasília, em segundos. Às 23:59:59 a sessão ainda vale.
export function vencimentoSessaoS(agoraMs = Date.now()) {
  const hoje = partesNoFuso(agoraMs)
  const proximo = new Date(Date.UTC(Number(hoje.year), Number(hoje.month) - 1, Number(hoje.day) + 1))
  const dia = `${proximo.getUTCFullYear()}-${String(proximo.getUTCMonth() + 1).padStart(2, '0')}-${String(proximo.getUTCDate()).padStart(2, '0')}`
  return Math.floor(instanteNoFuso(dia, '00:00:00') / 1000)
}
export function vencimentoToken(token) {
  const partes = String(token ?? '').split('.')
  if (partes.length !== 2 || !/^\d+$/.test(partes[0]) || !/^[A-Za-z0-9_-]{43}$/.test(partes[1])) return null
  return Number(partes[0])
}
// Formato e prazo do token, sem conferir a assinatura. Não libera o painel: a tela só abre
// depois da resposta positiva do servidor. Aceita os dois vencimentos em uso: a próxima
// meia-noite de Brasília (script novo) e até 1 dia mais 5 minutos (script anterior ainda
// valendo no Google em 29/12/2026, que a regra da meia-noite exata apagava a cada abertura).
// Vencida, malformada ou longe demais já se sabe inválida, sem consultar o servidor.
export const TETO_SESSAO_S = 24 * 3600 + 5 * 60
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
