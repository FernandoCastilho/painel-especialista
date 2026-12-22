// Tela de entrada por e-mail: regras do navegador e o script do Google (simulado, sem rede).
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createHash, createHmac } from 'node:crypto'
import { chamar, codigoValido, emailValido, exigirAcesso, guardarAcesso, lerAcesso, limparAcesso, normalizarEmail, sessaoEncerrada } from '../src/acessoEmail.js'

test('e-mail válido: aceita endereços comuns e recusa os malformados', () => {
  for (const ok of ['a@b.co', 'nome.sobrenome@empresa.com.br', ' Fulano+x@Empresa.COM.br ']) assert.equal(emailValido(ok), true, ok)
  for (const ruim of ['', 'semarroba', 'a@b', 'a@@b.com', 'a b@c.com', '@b.com', 'a@.com', 'a@b.c', 'a@b.com,c@d.com', `${'a'.repeat(250)}@b.com`, null, undefined]) assert.equal(emailValido(ruim), false, String(ruim))
  assert.equal(normalizarEmail('  Ana@X.COM '), 'ana@x.com')
})

test('código: exatamente 6 números', () => {
  assert.equal(codigoValido('012345'), true)
  for (const ruim of ['12345', '1234567', 'abcdef', '12 345', '']) assert.equal(codigoValido(ruim), false)
})

test('tela só liga no endereço publicado, com o endereço do script e fora de navegador automatizado', () => {
  const u = 'https://script.google.com/x/exec'
  const h = 'fernandocastilho.github.io'
  assert.equal(exigirAcesso({ url: '', hostname: h, webdriver: false }), false)
  assert.equal(exigirAcesso({ url: u, hostname: h, webdriver: true }), false)
  assert.equal(exigirAcesso({ url: u, hostname: '127.0.0.1', webdriver: false }), false, 'testes e prévia locais abrem direto')
  assert.equal(exigirAcesso({ url: u, hostname: h, webdriver: false }), true)
})

test('acesso guardado: lê, grava, limpa e ignora lixo', () => {
  const mem = new Map()
  const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) }
  assert.equal(lerAcesso(st), null)
  guardarAcesso({ email: 'A@b.com', token: 't' }, st)
  assert.deepEqual(lerAcesso(st), { email: 'a@b.com', token: 't' })
  mem.set('painel-acesso', '{"email":"nao-e-email","token":"t"}')
  assert.equal(lerAcesso(st), null)
  mem.set('painel-acesso', 'não é json')
  assert.equal(lerAcesso(st), null)
  guardarAcesso({ email: 'a@b.com', token: 't' }, st); limparAcesso(st)
  assert.equal(lerAcesso(st), null)
})

test('chamada ao script: envia dados só no corpo e trata falha de rede', async () => {
  let pedido
  const ok = await chamar('confirmar', { email: 'a@b.com', codigo: '123456' }, { url: 'https://s/exec', fetchFn: async (url, opcoes) => { pedido = { url, opcoes }; return { json: async () => ({ ok: true }) } } })
  assert.equal(ok.ok, true)
  assert.equal(pedido.url, 'https://s/exec')
  assert.equal(pedido.opcoes.method, 'POST')
  assert.equal(pedido.opcoes.referrerPolicy, 'no-referrer')
  assert.deepEqual(Object.fromEntries(pedido.opcoes.body), { acao: 'confirmar', email: 'a@b.com', codigo: '123456' })
  const falha = await chamar('pedir', {}, { url: 'https://s/exec', fetchFn: async () => { throw new Error('rede') } })
  assert.equal(falha.ok, false)
  assert.equal(falha.rede, true)
})

// ---- Script do Google, rodado com peças simuladas ----
function criarScript({ bloqueados = [], diretos = [], permitirGet = false } = {}) {
  const cache = new Map()
  const props = new Map()
  props.set('DOMINIOS_AUTORIZADOS', 'empresa.com.br,banco.example')
  if (permitirGet) props.set('PERMITIR_GET_LEGADO', 'true')
  const emails = []
  let cota = 100
  // Abas simuladas: cada uma guarda as linhas (a primeira é o título).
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
    },
    JSON, Math, String, Number, Date, Error,
  }
  vm.createContext(ambiente)
  vm.runInContext(readFileSync(new URL('../../docs/cadastro-email/cadastro.gs', import.meta.url), 'utf8'), ambiente)
  const chamarScript = (parameter, options = {}) => {
    if (options.get) return JSON.parse(ambiente.doGet({ parameter }).texto)
    const postData = { type: options.tipo ?? 'application/x-www-form-urlencoded; charset=UTF-8' }
    return JSON.parse(ambiente.doPost({ parameter, postData, queryString: options.queryString }).texto)
  }
  const linhasDe = (nome) => (abas.get(nome)?.rows ?? []).slice(1)
  const tokenComVencimento = (email, expiraEm) => expiraEm + '.' + Buffer.from(createHmac('sha256', props.get('SEGREDO')).update(email + '|' + expiraEm).digest()).toString('base64url').replace(/=+$/, '')
  return { chamarScript, emails, bloq, linhasDe, tokenComVencimento, get linhas() { return linhasDe('Acessos') }, setCota: (n) => { cota = n }, setEmailPessoal: (e) => props.set('EMAIL_PESSOAL_AUTORIZADO', e), setChaveAparelho: (chave) => props.set('CHAVE_APARELHOS_HASHES', chave ? createHash('sha256').update(chave).digest('hex') : '') }
}
const codigoDoEmail = (emails) => emails.at(-1).body.match(/é (\d{6})\./)[1]

test('script: GET desligado por padrão e compatibilidade temporária explícita', () => {
  const dados = { acao: 'pedir', email: 'ana@empresa.com.br' }
  const script = criarScript()
  assert.equal(script.chamarScript(dados, { get: true }).ok, false)
  assert.equal(script.chamarScript(dados, { queryString: 'acao=pedir' }).ok, false)
  assert.equal(script.chamarScript(dados, { tipo: 'text/plain' }).ok, false)
  assert.equal(script.emails.length, 0)
  assert.deepEqual(script.chamarScript({ acao: 'capacidade' }), { ok: true, transporte: 'post' })
  assert.equal(criarScript({ permitirGet: true }).chamarScript(dados, { get: true }).ok, true)
})

test('script: endereços começados por sinal de fórmula são gravados como texto', () => {
  const email = '=ana@empresa.com.br'
  const script = criarScript()
  assert.equal(script.chamarScript({ acao: 'pedir', email }).ok, true)
  assert.equal(script.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(script.emails) }).ok, true)
  assert.deepEqual(script.linhas.map(row => row[1]), ["'=ana@empresa.com.br", "'=ana@empresa.com.br"])
  assert.equal(script.linhasDe('Liberados')[0][0], "'=ana@empresa.com.br")
})

test('script: fluxo completo — pede, erra, confirma, recebe assinatura e registra', () => {
  const s = criarScript()
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'Ana@Empresa.com.br' }).ok, true)
  assert.equal(s.emails.length, 1)
  assert.equal(s.emails[0].to, 'ana@empresa.com.br')
  const cod = codigoDoEmail(s.emails)
  const errado = cod === '000000' ? '111111' : '000000'
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.com.br', codigo: errado }).ok, false)
  assert.equal(s.linhas.length, 1, 'código errado não registra além da solicitação')
  const r = s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.com.br', codigo: cod })
  assert.equal(r.ok, true)
  assert.ok(r.token)
  assert.equal(s.linhas.length, 2)
  assert.equal(s.linhas[0][1], 'ana@empresa.com.br')
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.com.br', codigo: cod }).ok, false, 'código só vale uma vez')
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.com.br', token: r.token }).ok, true)
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.com.br', token: r.token }).ok, true, 'segunda abertura no mesmo dia também registra')
  const lembradas = s.linhas.filter((l) => l[2] === 'sessão lembrada')
  assert.equal(lembradas.length, 2, 'cada acesso com sessão lembrada é uma linha')
  assert.ok(lembradas.every((l) => l[0] instanceof Date && l[1] === 'ana@empresa.com.br'), 'linha com data/hora e e-mail')
  assert.equal(s.chamarScript({ acao: 'visita', email: 'outro@empresa.com.br', token: r.token }).ok, false, 'assinatura de outro e-mail não vale')
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.com.br', token: 'falso' }).ok, false)
})

test('script: recusa e-mail inválido, trava tentativas e limita pedidos', () => {
  const s = criarScript()
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'invalido' }).ok, false)
  assert.equal(s.emails.length, 0)
  s.chamarScript({ acao: 'pedir', email: 'b@banco.example' })
  const cod = codigoDoEmail(s.emails)
  const errado = cod === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) s.chamarScript({ acao: 'confirmar', email: 'b@banco.example', codigo: errado })
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'b@banco.example', codigo: cod }).ok, false, 'após 5 erros o código acerta mas já foi travado')
  for (let i = 0; i < 4; i++) s.chamarScript({ acao: 'pedir', email: 'b@banco.example' })
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'b@banco.example' }).ok, false, 'sexto pedido na hora é barrado')
})

test('script: sem cota diária de e-mails avisa e não envia', () => {
  const s = criarScript()
  s.setCota(0)
  const r = s.chamarScript({ acao: 'pedir', email: 'd@banco.example' })
  assert.equal(r.ok, false)
  assert.equal(s.emails.length, 0)
})

test('script: e-mail autorizado recebe código e, ao confirmar, entra sozinho na aba Liberados (sem repetir)', () => {
  const s = criarScript()
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'Novo@BANCO.EXAMPLE' }).ok, true)
  assert.equal(s.emails.length, 1)
  assert.equal(s.linhasDe('Liberados').length, 0, 'só pedir o código não libera')
  const t = s.chamarScript({ acao: 'confirmar', email: 'novo@banco.example', codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true)
  assert.equal(s.linhasDe('Liberados').length, 1)
  assert.equal(s.linhasDe('Liberados')[0][0], 'novo@banco.example')
  assert.ok(s.linhasDe('Liberados')[0][1] instanceof Date)
  s.chamarScript({ acao: 'pedir', email: 'novo@banco.example' })
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'novo@banco.example', codigo: codigoDoEmail(s.emails) }).ok, true)
  assert.equal(s.linhasDe('Liberados').length, 1, 'segunda confirmação não duplica')
  assert.equal(s.linhas.filter((l) => l[2] === 'entrada com código').length, 2, 'cada confirmação fica registrada em Acessos')
})

test('script: e-mail bloqueado não recebe código; quem é bloqueado depois perde o acesso', () => {
  const s = criarScript({ bloqueados: ['Estranho@banco.example'] })
  const r = s.chamarScript({ acao: 'pedir', email: 'estranho@banco.example' })
  assert.equal(r.ok, false)
  assert.match(r.erro, /bloqueado/)
  assert.equal(s.emails.length, 0, 'nenhum código enviado')
  s.chamarScript({ acao: 'pedir', email: 'ana@empresa.com.br' })
  const t = s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.com.br', codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true)
  s.bloq.appendRow(['ana@empresa.com.br'])
  const antes = s.linhas.length
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.com.br', token: t.token }).ok, false)
  assert.equal(s.linhas.length, antes)
})

test('script: não há entrada sem código — a antiga aba Entrada direta é ignorada', () => {
  const s = criarScript({ diretos: ['Colega@Instituicao2-Instituição.com.br'] })
  const r = s.chamarScript({ acao: 'pedir', email: 'colega@empresa.com.br' })
  assert.equal(r.ok, true)
  assert.equal(r.token, undefined, 'pedir nunca devolve acesso')
  assert.equal(s.emails.length, 1, 'o código é enviado como para qualquer e-mail')
  assert.equal(s.linhasDe('Liberados').length, 0, 'só pedir não libera')
  assert.equal(s.linhas.filter((l) => l[2] === 'entrada direta').length, 0)
  const t = s.chamarScript({ acao: 'confirmar', email: 'colega@empresa.com.br', codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true, 'confirmando o código, entra')
  assert.ok(t.token)
  assert.equal(s.chamarScript({ acao: 'visita', email: 'colega@empresa.com.br', token: t.token }).ok, true)
  s.bloq.appendRow(['colega@empresa.com.br'])
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'colega@empresa.com.br' }).ok, false, 'bloqueio continua valendo')
})

test('script: sessão vale 1 dia para todos; vencida, adulterada ou antiga pede entrada de novo', () => {
  const s = criarScript()
  const email = 'ana@empresa.com.br'
  s.chamarScript({ acao: 'pedir', email })
  const t = s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true)
  const agora = Math.floor(Date.now() / 1000)
  assert.ok(Math.abs(t.expiraEm - (agora + 1 * 24 * 3600)) <= 5, 'vencimento em 1 dia')
  assert.equal(Number(t.token.split('.')[0]), t.expiraEm, 'vencimento vai dentro do token')
  assert.equal(s.chamarScript({ acao: 'validar', email, token: t.token }).ok, true)
  const seteDias = s.tokenComVencimento(email, agora + 7 * 24 * 3600)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: seteDias }).revogado, true, 'sessão antiga de 7 dias cai na troca')
  const vencido = s.tokenComVencimento(email, agora - 60)
  const r = s.chamarScript({ acao: 'validar', email, token: vencido })
  assert.equal(r.ok, false); assert.equal(r.revogado, true); assert.match(r.erro, /sessão venceu/)
  assert.equal(s.chamarScript({ acao: 'visita', email, token: vencido }).ok, false, 'visita com sessão vencida não registra')
  const adulterado = (t.expiraEm + 86400) + '.' + t.token.split('.')[1]
  assert.equal(s.chamarScript({ acao: 'validar', email, token: adulterado }).revogado, true, 'mudar a data quebra a assinatura')
  const longeDemais = s.tokenComVencimento(email, agora + 30 * 24 * 3600)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: longeDemais }).revogado, true, 'teto de validade mesmo assinado')
  assert.equal(s.chamarScript({ acao: 'validar', email, token: 'assinatura-antiga-sem-vencimento' }).revogado, true, 'token antigo não vale')
  // Login por código segue funcionando depois do vencimento.
  s.chamarScript({ acao: 'pedir', email })
  const novo = s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
  assert.equal(novo.ok, true)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: novo.token }).ok, true)
})



test('script: cada nova solicitação gera uma linha antes do OTP, inclusive cadastrado e ex-direto', () => {
  const s = criarScript({ diretos: ['direto@banco.example'] })
  for (const email of ['novo@banco.example', 'direto@banco.example']) {
    for (let i = 0; i < 3; i++) {
      const pedido = `pedido_valido_${email[0]}_${i}`
      const r = s.chamarScript({ acao: 'pedir', email, pedido })
      assert.equal(r.ok, true)
      assert.deepEqual(s.chamarScript({ acao: 'pedir', email, pedido }), r)
      if (email === 'novo@banco.example' && i === 0) s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
    }
    assert.equal(s.linhas.filter(l => l[1] === email && l[2] === 'solicitacao').length, 3)
  }
  assert.equal(s.emails.length, 6, 'código para os dois; repetição do mesmo ID não reenvia')
  assert.equal(s.linhasDe('Liberados').length, 1, 'só quem confirmou o código libera')
})

test('script: inválido e bloqueado não contam; cota esgotada é tentativa, não sucesso', () => {
  const s = criarScript({ bloqueados: ['bloqueado@banco.example'] })
  for (const email of ['invalido', 'bloqueado@banco.example']) s.chamarScript({ acao: 'pedir', email })
  assert.equal(s.linhas.length, 0)
  s.setCota(0)
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'valido@banco.example' }).ok, false)
  assert.equal(s.linhas.length, 1)
  assert.equal(s.linhas[0][2], 'solicitacao')
  assert.equal(s.emails.length, 0)
})

test('script: validar sessão não grava acesso, e Bloqueados prevalece sem esperar outro dia', () => {
 const s=criarScript({diretos:['direto@banco.example']})
 s.chamarScript({acao:'pedir',email:'direto@banco.example'})
 const acesso=s.chamarScript({acao:'confirmar',email:'direto@banco.example',codigo:codigoDoEmail(s.emails)})
 const antes=s.linhas.length
 for(let i=0;i<3;i++) assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.example',token:acesso.token}).ok,true)
 assert.equal(s.linhas.length,antes)
 s.bloq.appendRow([' DIRETO@BANCO.EXAMPLE '])
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.example',token:acesso.token}).ok,false)
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.example',token:acesso.token}).revogado,true)
 assert.equal(s.linhas.length,antes)
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.example',token:'invalido'}).ok,false)
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.example',token:'invalido'}).revogado,true)
})

test('script: domínio tem correspondência exata e substitui liberações antigas de fora', () => {
  const s = criarScript({ diretos: ['externo@example.test'] })
  for (const email of ['externo@example.test', 'a@banco.example.example.test', 'a@sub.banco.example', 'a@empresa-errada.com.br', 'a@empresa.com.br.example.test']) {
    assert.match(s.chamarScript({ acao: 'pedir', email }).erro, /institucional/)
    assert.equal(s.chamarScript({ acao: 'confirmar', email, codigo: '123456' }).ok, false)
    assert.equal(s.chamarScript({ acao: 'validar', email, token: 'antigo' }).revogado, true)
    assert.equal(s.chamarScript({ acao: 'visita', email, token: 'antigo' }).revogado, true)
  }
  assert.equal(s.emails.length, 0)
  assert.equal(s.linhas.length, 0)
  assert.equal(s.linhasDe('Liberados').length, 0)
})

test('script: e-mail pessoal só entra sem código com a chave do aparelho; só e-mail, alias e equipe não', () => {
  const s = criarScript()
  const email = 'pessoal@example.test'
  assert.equal(s.chamarScript({ acao: 'pedir', email }).ok, false)
  s.setEmailPessoal(' PESSOAL@EXAMPLE.TEST ')
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'pessoal+alias@example.test' }).ok, false)
  const chave = 'chave-de-teste-com-mais-de-32-caracteres'
  s.setChaveAparelho(chave)
  const semChave = s.chamarScript({ acao: 'pedir', email })
  assert.equal(semChave.ok, true); assert.equal(semChave.token, undefined, 'só o e-mail não entra: cai no código')
  assert.equal(s.emails.length, 1)
  const errada = s.chamarScript({ acao: 'pedir', email, chaveAparelho: 'chave-errada-com-mais-de-32-caracteres!' })
  assert.equal(errada.token, undefined, 'chave errada não entra direto')
  const r = s.chamarScript({ acao: 'pedir', email, chaveAparelho: chave })
  assert.equal(r.ok, true)
  assert.equal(r.direto, true)
  assert.ok(r.token, 'sessão pronta, sem código')
  assert.equal(s.emails.length, 2, 'entrada direta não envia e-mail novo')
  const agora = Math.floor(Date.now() / 1000)
  assert.ok(Math.abs(r.expiraEm - (agora + 1 * 24 * 3600)) <= 5, 'sessão de 1 dia também para ele')
  assert.equal(s.chamarScript({ acao: 'validar', email, token: r.token }).ok, true)
  assert.equal(s.linhas.filter((l) => l[2] === 'entrada direta').length, 1)
  // Equipe continua com código: pedir não devolve sessão.
  const equipe = s.chamarScript({ acao: 'pedir', email: 'ana@empresa.com.br' })
  assert.equal(equipe.ok, true)
  assert.equal(equipe.token, undefined)
  assert.equal(s.emails.length, 3)
  // Bloqueado barra até o pessoal, e remover a propriedade revoga a sessão dele.
  s.bloq.appendRow([email])
  assert.equal(s.chamarScript({ acao: 'pedir', email }).ok, false)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: r.token }).revogado, true)
  s.setEmailPessoal('')
  assert.equal(s.chamarScript({ acao: 'validar', email, token: r.token }).revogado, true)
})

test('timeout limita validação pendente e permite uma nova chamada', async () => {
 const {validarAcesso}=await import('../src/acessoEmail.js')
 let signal
 const r=await validarAcesso({email:'teste@example.com',token:'fixture'},{url:'https://fixture.invalid',timeoutMs:10,fetchFn:async(_,opts)=>{signal=opts.signal;return new Promise(()=>{})}})
 assert.equal(r.ok,false);assert.equal(r.rede,true);assert.equal(signal.aborted,true)
 const retry=await validarAcesso({}, {url:'https://fixture.invalid',timeoutMs:10,fetchFn:async()=>({json:async()=>({ok:true})})})
 assert.equal(retry.ok,true)
})
test('timeout cobre também corpo JSON pendente; HTTP inválido não autoriza', async () => {
 const {validarAcesso}=await import('../src/acessoEmail.js')
 const r=await validarAcesso({}, {url:'https://fixture.invalid',timeoutMs:10,fetchFn:async()=>({json:()=>new Promise(()=>{})})})
 assert.equal(r.rede,true)
 const http=await validarAcesso({}, {url:'https://fixture.invalid',fetchFn:async()=>({ok:false,json:async()=>({ok:true})})})
 assert.equal(http.ok,false);assert.equal(http.rede,true)
})

test('sessão vencida sem marca revogado encerra e volta para entrada por código (regressão 21/12/2026)', () => {
  assert.equal(sessaoEncerrada({ ok: false, erro: 'Sessão vencida. Entre de novo.' }), true)
  assert.equal(sessaoEncerrada({ ok: false, revogado: true, erro: 'x' }), true)
  assert.equal(sessaoEncerrada({ ok: false, rede: true, erro: 'Sessão vencida. Entre de novo.' }), false, 'falha de rede não apaga sessão')
  assert.equal(sessaoEncerrada({ ok: true }), false)
  const tela = readFileSync(new URL('../src/AcessoPorEmail.jsx', import.meta.url), 'utf8')
  assert.match(tela, /sessaoEncerrada\(r\)\) \{[\s\S]*?limparAcesso\(\); setEmail\(acesso\.email\); setEtapa\('email'\); setAcesso\(null\)/)
  assert.match(tela, /Entrar com código por e-mail/)
})
