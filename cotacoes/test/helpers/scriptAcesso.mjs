// Script da tela de entrada (docs/cadastro-email/cadastro.gs) rodado com as peças do Google simuladas, sem rede.
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createHash, createHmac } from 'node:crypto'

function formatDateFuso(date, tz, pattern) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map((p) => [p.type, p.value]))
  return pattern
    .replace('yyyy', partes.year)
    .replace('MM', partes.month)
    .replace('dd', partes.day)
    .replace('HH', partes.hour)
    .replace('mm', partes.minute)
    .replace('ss', partes.second)
}

export function criarScript({ bloqueados = [], diretos = [], permitirGet = false, semLista = false } = {}) {
  const cache = new Map()
  const props = new Map()
  if (!semLista) {
    props.set('DOMINIOS_AUTORIZADOS', 'empresa.test,banco.test')
    props.set('EMAIL_PESSOAL_AUTORIZADO', 'pessoal@exemplo.test')
  }
  if (permitirGet) props.set('PERMITIR_GET_LEGADO', 'true')
  const emails = []
  let cota = 100
  // Relógio fixo num dia útil (quarta 30/12/2026, meio-dia de Brasília): a trava de fim de
  // semana do script não pode quebrar a suíte quando ela roda no sábado ou no domingo.
  let agoraMs = Date.parse('2026-12-30T15:00:00Z')
  function Relogio(...args) {
    if (!(this instanceof Relogio)) return new Date(...(args.length ? args : agoraMs != null ? [agoraMs] : [])).toString()
    if (args.length) return new Date(...args)
    return new Date(agoraMs != null ? agoraMs : Date.now())
  }
  Relogio.now = () => (agoraMs != null ? agoraMs : Date.now())
  Relogio.parse = Date.parse
  Relogio.UTC = Date.UTC
  Relogio.prototype = Date.prototype
  const abas = new Map()
  const novaAba = (nome) => {
    const rows = []
    const aba = { rows, getLastRow: () => rows.length, appendRow: (r) => rows.push(r), getRange: (l, c, n) => ({ getValues: () => rows.slice(l - 1, l - 1 + n).map((r) => [r[c - 1]]) }) }
    abas.set(nome, aba)
    return aba
  }
  const dir = novaAba('Entrada direta'); dir.appendRow(['E-mail sem código']); diretos.forEach((e) => dir.appendRow([e]))
  const bloq = novaAba('Bloqueados'); bloq.appendRow(['E-mail bloqueado']); bloqueados.forEach((e) => bloq.appendRow([e]))
  const ambiente = {
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => ({ texto: t }) }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
    MailApp: { getRemainingDailyQuota: () => cota, sendEmail: (m) => { emails.push(m) } },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => abas.get(n) ?? null, insertSheet: (n) => novaAba(n) }) },
    Utilities: {
      getUuid: () => Math.random().toString(16).slice(2),
      computeHmacSha256Signature: (msg, chave) => [...createHmac('sha256', chave).update(msg).digest()],
      DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
      computeDigest: (_alg, texto) => [...createHash('sha256').update(String(texto)).digest()].map((b) => (b > 127 ? b - 256 : b)),
      base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64url'),
      formatDate: (date, tz, pattern) => formatDateFuso(date, tz, pattern),
    },
    JSON, Math, String, Number, Date: Relogio, Error,
  }
  vm.createContext(ambiente)
  vm.runInContext(readFileSync(new URL('../../../docs/cadastro-email/cadastro.gs', import.meta.url), 'utf8'), ambiente)
  const chamarScript = (parameter, options = {}) => {
    if (options.get) return JSON.parse(ambiente.doGet({ parameter }).texto)
    const postData = { type: options.tipo ?? 'application/x-www-form-urlencoded; charset=UTF-8' }
    return JSON.parse(ambiente.doPost({ parameter, postData, queryString: options.queryString }).texto)
  }
  const linhasDe = (nome) => (abas.get(nome)?.rows ?? []).slice(1)
  const tokenComVencimento = (email, expiraEm) => expiraEm + '.' + Buffer.from(createHmac('sha256', props.get('SEGREDO')).update(email + '|' + expiraEm).digest()).toString('base64url').replace(/=+$/, '')
  return {
    chamarScript, emails, bloq, linhasDe, tokenComVencimento,
    get linhas() { return linhasDe('Acessos') },
    setCota: (n) => { cota = n },
    setEmailPessoal: (e) => { if (e) props.set('EMAIL_PESSOAL_AUTORIZADO', e); else props.delete('EMAIL_PESSOAL_AUTORIZADO') },
    setDominios: (d) => { if (d) props.set('DOMINIOS_AUTORIZADOS', d); else props.delete('DOMINIOS_AUTORIZADOS') },
    setChaveAparelho: (chave) => props.set('CHAVE_APARELHOS_HASHES', chave ? createHash('sha256').update(chave).digest('hex') : ''),
    setAgora: (ms) => { agoraMs = ms },
    agoraMs: () => agoraMs,
  }
}
