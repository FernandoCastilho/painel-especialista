// Script do Google (Apps Script) que recebe os pedidos da tela de entrada do painel.
// Cola-se dentro da planilha: Extensões > Apps Script. Passo a passo em LEIAME.md.
// Envia o código de 6 números para e-mails institucionais autorizados, confere o código,
// anota quem entrou na aba "Liberados" e registra CADA acesso na aba "Acessos":
// uma linha por acesso, com data e hora, e-mail e tipo de entrada
// ('entrada com código', 'entrada direta' do pessoal ou 'sessão lembrada').
// Pedido de código grava 'solicitacao' (tentativa, não é acesso).
// Para barrar alguém, ponha o e-mail na aba "Bloqueados" (vale também para o pessoal).
// Exceção expressa do administrador (22/12/2026): o único endereço pessoal exato guardado
// fora do repositório (EMAIL_PESSOAL_AUTORIZADO) entra sem código SOMENTE com a chave secreta
// instalada nos aparelhos dele (hash SHA-256 em CHAVE_APARELHOS_HASHES, fora do código público).
// Só o e-mail não entra: sem chave válida, cai no código por e-mail como a equipe.
// A antiga aba "Entrada direta" não é lida; pode ser apagada.

// Deixe vazio se o script foi colado dentro da planilha (Extensões > Apps Script).
// Preencha com o código da planilha (o trecho entre /d/ e /edit no endereço dela) se o script for um projeto separado.
var ID_PLANILHA = ''

var LIMITE_PEDIDOS_POR_HORA = 5   // por e-mail
var LIMITE_TENTATIVAS = 5         // por código
var VALIDADE_CODIGO_S = 600       // 10 minutos
var FUSO_SESSAO = 'America/Sao_Paulo' // a sessão vale até a virada do dia civil neste fuso
var MSG_BLOQUEADO = 'Este e-mail está bloqueado. Fale com o administrador.'
var MSG_DOMINIO = 'Este e-mail não tem acesso ao painel.'
var PROPRIEDADE_EMAIL_PESSOAL = 'EMAIL_PESSOAL_AUTORIZADO'
var PROPRIEDADE_DOMINIOS = 'DOMINIOS_AUTORIZADOS'
var PROPRIEDADE_CHAVE_HASHES = 'CHAVE_APARELHOS_HASHES' // hashes SHA-256 (hex, separados por vírgula) das chaves dos aparelhos do administrador

// Lista só nas propriedades do script, fora do repositório. Sem as duas preenchidas, ninguém entra.
// Domínio comparado por igualdade depois do @, não por sufixo. Pessoal: um endereço exato.
function emailPessoal_(email) {
  var pessoal = normalizar_(PropertiesService.getScriptProperties().getProperty(PROPRIEDADE_EMAIL_PESSOAL))
  return !!pessoal && normalizar_(email) === pessoal
}
function chaveAparelhoValida_(chaveBruta) {
  var chave = String(chaveBruta || '')
  if (chave.length < 32 || chave.length > 200) return false
  var hashes = String(PropertiesService.getScriptProperties().getProperty(PROPRIEDADE_CHAVE_HASHES) || '').split(',').map(function (h) { return h.trim().toLowerCase() }).filter(Boolean)
  if (!hashes.length) return false
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, chave, Utilities.Charset.UTF_8)
  var hex = digest.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2) }).join('')
  return hashes.indexOf(hex) >= 0
}
function emailAutorizado_(email) {
  email = normalizar_(email)
  if (!emailValido_(email)) return false
  var props = PropertiesService.getScriptProperties()
  var pessoal = normalizar_(props.getProperty(PROPRIEDADE_EMAIL_PESSOAL))
  var dominios = String(props.getProperty(PROPRIEDADE_DOMINIOS) || '').split(',').map(normalizar_).filter(Boolean)
  if (!pessoal && !dominios.length) return false
  if (pessoal && email === pessoal) return true
  var dominio = email.slice(email.lastIndexOf('@') + 1)
  return dominios.indexOf(dominio) >= 0
}

// Próxima meia-noite em America/Sao_Paulo, em segundos. Às 23:59:59 a sessão ainda vale;
// às 00:00:00 do dia seguinte ela vence.
function vencimentoSessao_(agoraMs) {
  agoraMs = agoraMs || Date.now()
  var dia = Utilities.formatDate(new Date(agoraMs), FUSO_SESSAO, 'yyyy-MM-dd').split('-')
  var proximo = new Date(Date.UTC(Number(dia[0]), Number(dia[1]) - 1, Number(dia[2]) + 1))
  var alvo = proximo.getUTCFullYear() + '-' + ('0' + (proximo.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + proximo.getUTCDate()).slice(-2)
  return Math.floor(instanteNoFuso_(alvo, '00:00:00', FUSO_SESSAO) / 1000)
}
function instanteNoFuso_(dia, hora, fuso) {
  var p = dia.split('-')
  var h = hora.split(':')
  var guess = Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]), Number(h[0]), Number(h[1]), Number(h[2] || 0))
  var visto = Utilities.formatDate(new Date(guess), fuso, 'yyyy-MM-dd HH:mm:ss')
  var v = visto.split(/[- :]/)
  var vistoUtc = Date.UTC(Number(v[0]), Number(v[1]) - 1, Number(v[2]), Number(v[3]), Number(v[4]), Number(v[5]))
  return guess + (guess - vistoUtc)
}

function doGet(e) {
  // Usado só durante a troca coordenada da versão do site.
  if (PropertiesService.getScriptProperties().getProperty('PERMITIR_GET_LEGADO') === 'true') {
    return atender_((e && e.parameter) || {})
  }
  return resposta_({ ok: false, erro: 'Use o formulário atualizado do painel.' })
}

function doPost(e) {
  var tipo = String(e && e.postData && e.postData.type || '').split(';')[0].trim().toLowerCase()
  if (tipo !== 'application/x-www-form-urlencoded' || e.queryString) {
    return resposta_({ ok: false, erro: 'Formato de solicitação inválido.' })
  }
  return atender_((e && e.parameter) || {})
}

function atender_(p) {
  try {
    if (p.acao === 'capacidade') return resposta_({ ok: true, transporte: 'post' })
    if (p.acao === 'pedir') return resposta_(pedir_(p.email, p.pedido, p.chaveAparelho))
    if (p.acao === 'confirmar') return resposta_(confirmar_(p.email, p.codigo))
    if (p.acao === 'validar') return resposta_(validar_(p.email, p.token))
    if (p.acao === 'visita') return resposta_(visita_(p.email, p.token))
    return resposta_({ ok: false, erro: 'Pedido desconhecido.' })
  } catch (err) {
    return resposta_({ ok: false, erro: 'Erro no servidor. Tente de novo em instantes.' })
  }
}

function resposta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}

function normalizar_(v) { return String(v || '').trim().toLowerCase() }
function emailValido_(e) {
  return e.length > 0 && e.length <= 254 && /^[^\s@<>()\[\],;:"\\]+@[^\s@<>()\[\],;:"\\]+\.[^\s@<>()\[\],;:"\\]{2,}$/.test(e)
}

// Solicitação é uma tentativa declarada, não prova de identidade ou acesso autenticado.
// O identificador evita repetir a mesma submissão; novas submissões têm novos IDs.
function pedir_(emailBruto, pedidoBruto, chaveAparelho) {
  var email = normalizar_(emailBruto)
  if (!emailValido_(email)) return { ok: false, erro: 'E-mail inválido.' }
  if (!emailAutorizado_(email)) return { ok: false, erro: MSG_DOMINIO }
  if (bloqueado_(email)) return { ok: false, erro: MSG_BLOQUEADO }
  var pedido = String(pedidoBruto || '')
  if (pedido && !/^[a-zA-Z0-9_-]{16,80}$/.test(pedido)) return { ok: false, erro: 'Pedido inválido.' }
  var lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    var cache = CacheService.getScriptCache()
    var chave = pedido ? 'pedido:' + assinatura_(email) + ':' + pedido : ''
    var anterior = chave && cache.get(chave)
    if (anterior) return JSON.parse(anterior)
    // Salva a deduplicação antes do envio: falha inesperada não duplica o registro.
    if (chave) cache.put(chave, JSON.stringify({ ok: false, erro: 'Pedido já recebido. Aguarde ou faça uma nova solicitação.' }), 600)
    var resposta
    if (emailPessoal_(email) && chaveAparelhoValida_(chaveAparelho)) {
      resposta = entradaDireta_(email)
    } else {
      registrar_('solicitacao', email)
      resposta = enviarPedido_(email)
    }
    if (chave) cache.put(chave, JSON.stringify(resposta), 600)
    return resposta
  } finally {
    lock.releaseLock()
  }
}

// Entrada sem código só do endereço pessoal exato COM a chave secreta do aparelho
// (propriedades fora do código público; só o e-mail nunca basta).
// Mesmo limite por hora dos pedidos de código, para não virar fábrica de sessões nem de linhas.
function entradaDireta_(email) {
  var cache = CacheService.getScriptCache()
  var chaveQtd = 'qtd:' + email
  var qtd = Number(cache.get(chaveQtd) || 0)
  if (qtd >= LIMITE_PEDIDOS_POR_HORA) return { ok: false, erro: 'Muitos pedidos para este e-mail. Tente de novo em 1 hora.' }
  cache.put(chaveQtd, String(qtd + 1), 3600)
  liberar_(email)
  registrar_('entrada direta', email)
  var sessao = emitirToken_(email)
  return { ok: true, direto: true, token: sessao.token, expiraEm: sessao.expiraEm }
}

// Código de 6 dígitos com entropia do Apps Script. SHA-256 de UUIDs; rejeita a faixa
// que não divide 1.000.000 por igual, para não enviesar o resto da divisão.
function codigoAcesso_() {
  var limite = 4294000000 // 1000000 * 4294; 2^32 = 4294967296
  for (var tentativa = 0; tentativa < 32; tentativa++) {
    var fonte = Utilities.getUuid() + '|' + Utilities.getUuid() + '|' + tentativa
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, fonte, Utilities.Charset.UTF_8)
    var n = ((digest[0] & 0xff) * 16777216) + ((digest[1] & 0xff) * 65536) + ((digest[2] & 0xff) * 256) + (digest[3] & 0xff)
    if (n < limite) return ('000000' + (n % 1000000)).slice(-6)
  }
  throw new Error('Não foi possível gerar o código.')
}

function enviarPedido_(email) {
  var cache = CacheService.getScriptCache()
    var chaveQtd = 'qtd:' + email
    var qtd = Number(cache.get(chaveQtd) || 0)
    if (qtd >= LIMITE_PEDIDOS_POR_HORA) return { ok: false, erro: 'Muitos pedidos para este e-mail. Tente de novo em 1 hora.' }
    if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, erro: 'Limite diário de envios atingido. Tente amanhã.' }
    var codigo = codigoAcesso_()
    cache.put('cod:' + email, JSON.stringify({ c: codigo, t: 0 }), VALIDADE_CODIGO_S)
    cache.put(chaveQtd, String(qtd + 1), 3600)
    try {
      MailApp.sendEmail({
        to: email,
        subject: 'Seu código de acesso ao PEME',
        body: 'Seu código de acesso é ' + codigo + '.\n\nEle vale por 10 minutos. Se você não pediu, ignore esta mensagem.',
        name: 'PEME',
      })
    } catch (errEnvio) {
      return { ok: false, erro: 'Não foi possível enviar para este e-mail. Confira o endereço.' }
    }
    return { ok: true }
}

function confirmar_(emailBruto, codigoBruto) {
  var email = normalizar_(emailBruto)
  var codigo = String(codigoBruto || '').trim()
  if (!emailValido_(email) || !/^\d{6}$/.test(codigo)) return { ok: false, erro: 'Código incorreto.' }
  if (!emailAutorizado_(email)) return { ok: false, erro: MSG_DOMINIO }
  if (bloqueado_(email)) return { ok: false, erro: MSG_BLOQUEADO }
  var lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    var cache = CacheService.getScriptCache()
    var guardado = cache.get('cod:' + email)
    if (!guardado) return { ok: false, erro: 'Código vencido. Peça um novo.' }
    var d = JSON.parse(guardado)
    if (d.t >= LIMITE_TENTATIVAS) { cache.remove('cod:' + email); return { ok: false, erro: 'Muitas tentativas. Peça um novo código.' } }
    if (d.c !== codigo) {
      d.t += 1
      cache.put('cod:' + email, JSON.stringify(d), VALIDADE_CODIGO_S)
      return { ok: false, erro: 'Código incorreto.' }
    }
    cache.remove('cod:' + email)
    liberar_(email)
    registrar_('entrada com código', email)
    var sessao = emitirToken_(email)
    return { ok: true, token: sessao.token, expiraEm: sessao.expiraEm }
  } finally {
    lock.releaseLock()
  }
}

function validar_(emailBruto, token) {
  var email = normalizar_(emailBruto)
  if (!emailAutorizado_(email)) return { ok: false, revogado: true, erro: MSG_DOMINIO }
  var estado = estadoToken_(email, token)
  if (estado === 'vencido') return { ok: false, revogado: true, erro: 'Sua sessão venceu. Entre de novo.' }
  if (!emailValido_(email) || estado !== 'valido') return { ok: false, revogado: true, erro: 'Acesso não reconhecido.' }
  if (bloqueado_(email)) return { ok: false, revogado: true, erro: MSG_BLOQUEADO }
  return { ok: true }
}

// Cada abertura com sessão lembrada vira uma linha própria (sem teto de uma por dia).
// A trava evita linha duplicada se duas aberturas chegarem ao mesmo tempo.
function visita_(emailBruto, token) {
  var email = normalizar_(emailBruto)
  var validacao = validar_(email, token)
  if (!validacao.ok) return validacao
  var lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    registrar_('sessão lembrada', email)
    return { ok: true }
  } finally {
    lock.releaseLock()
  }
}

// Aba "Liberados": quem já confirmou o código entra aqui sozinho (e-mail na coluna A, data na coluna B).
// Serve de cadastro de quem acessa; não é preciso aprovar ninguém.
function liberar_(email) {
  var aba = aba_('Liberados', ['E-mail liberado', 'Liberado em'])
  if (contem_(aba, email)) return
  aba.appendRow([emailTexto_(email), new Date()])
}

// Aba "Bloqueados": um e-mail por linha na coluna A (a linha 1 é o título). Quem estiver aqui
// não recebe código e é barrado na próxima abertura do painel. Para desbloquear, apague a linha.
function bloqueado_(email) {
  return contem_(aba_('Bloqueados', ['E-mail bloqueado']), email)
}

function contem_(aba, email) {
  var n = aba.getLastRow()
  if (n < 2) return false
  var valores = aba.getRange(2, 1, n - 1, 1).getValues()
  for (var i = 0; i < valores.length; i++) if (normalizar_(valores[i][0]) === email) return true
  return false
}

function aba_(nome, titulo) {
  var planilha = planilha_()
  var aba = planilha.getSheetByName(nome)
  if (!aba) { aba = planilha.insertSheet(nome); aba.appendRow(titulo) }
  return aba
}

// Prova de que o e-mail foi confirmado: assinatura com uma chave secreta guardada só neste script.
// O token carrega o vencimento (segundos desde 1970) assinado junto: "<vencimento>.<assinatura>".
// Token antigo, sem vencimento, não vale mais: a pessoa entra de novo com o código e recebe um novo.
function emitirToken_(email) {
  var expiraEm = vencimentoSessao_()
  return { token: expiraEm + '.' + assinatura_(email + '|' + expiraEm), expiraEm: expiraEm }
}

function estadoToken_(email, token) {
  var partes = String(token || '').split('.')
  if (partes.length !== 2 || !/^\d+$/.test(partes[0])) return 'invalido'
  if (String(token) !== partes[0] + '.' + assinatura_(email + '|' + partes[0])) return 'invalido'
  var agora = Math.floor(Date.now() / 1000)
  var expiraEm = Number(partes[0])
  if (expiraEm <= agora) return 'vencido'
  // Só vale o vencimento da virada do dia civil em America/Sao_Paulo.
  if (expiraEm !== vencimentoSessao_()) return 'invalido'
  return 'valido'
}

function assinatura_(texto) {
  var props = PropertiesService.getScriptProperties()
  var segredo = props.getProperty('SEGREDO')
  if (!segredo) { segredo = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SEGREDO', segredo) }
  var bytes = Utilities.computeHmacSha256Signature(texto, segredo)
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '')
}

function registrar_(tipo, email) {
  aba_('Acessos', ['Data e hora', 'E-mail', 'Tipo']).appendRow([new Date(), emailTexto_(email), tipo])
}

function emailTexto_(email) {
  // O Sheets interpretaria um endereço começado por "=" como fórmula.
  return email.startsWith('=') ? "'" + email : email
}

function planilha_() {
  return ID_PLANILHA ? SpreadsheetApp.openById(ID_PLANILHA) : SpreadsheetApp.getActiveSpreadsheet()
}
