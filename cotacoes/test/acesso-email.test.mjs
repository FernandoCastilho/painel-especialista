// Tela de entrada por e-mail: regras do navegador e o script do Google (simulado, sem rede).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { criarScript } from './helpers/scriptAcesso.mjs'
import { chamar, codigoValido, emailValido, exigirAcesso, guardarAcesso, lerAcesso, limparAcesso, mensagemErroAcesso, MSG_FIM_SEMANA, normalizarEmail, sessaoEncerrada, confirmarDia, diaConfirmado, DURACAO_SESSAO_S } from '../src/acessoEmail.js'

test('e-mail válido: aceita endereços comuns e recusa os malformados', () => {
  for (const ok of ['a@b.co', 'nome.sobrenome@empresa.test', ' Fulano+x@Empresa.TEST ']) assert.equal(emailValido(ok), true, ok)
  for (const ruim of ['', 'semarroba', 'a@b', 'a@@b.com', 'a b@c.com', '@b.com', 'a@.com', 'a@b.c', 'a@b.com,c@d.com', `${'a'.repeat(250)}@b.com`, null, undefined]) assert.equal(emailValido(ruim), false, String(ruim))
  assert.equal(normalizarEmail('  Ana@X.COM '), 'ana@x.com')
})

test('site e script usam os mesmos 30 dias e a mesma folga', () => {
  const script = readFileSync(new URL('../../docs/cadastro-email/cadastro.gs', import.meta.url), 'utf8')
  assert.equal(DURACAO_SESSAO_S, 30 * 24 * 3600)
  assert.match(script, /var DURACAO_SESSAO_S = 30 \* 24 \* 3600/)
  assert.match(script, /expiraEm - agora > DURACAO_SESSAO_S \+ 5 \* 60/)
})

test('confirmação do dia: vale para o mesmo e-mail até a meia-noite de Brasília e sai com a sessão', () => {
  const mem = new Map()
  const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) }
  const tarde = Date.parse('2026-06-15T18:00:00Z')
  assert.equal(diaConfirmado('ana@empresa.test', st, tarde), false)
  confirmarDia(' Ana@Empresa.test', st, tarde)
  assert.equal(diaConfirmado('ana@empresa.test', st, Date.parse('2026-06-16T02:59:59Z')), true, '23:59:59 de Brasília')
  assert.equal(diaConfirmado('ana@empresa.test', st, Date.parse('2026-06-16T03:00:00Z')), false, 'dia seguinte pergunta de novo')
  assert.equal(diaConfirmado('bia@empresa.test', st, tarde), false, 'outra pessoa não herda a confirmação')
  limparAcesso(st)
  assert.equal(diaConfirmado('ana@empresa.test', st, tarde), false)
  assert.equal(diaConfirmado('ana@empresa.test', { getItem() { throw new Error('bloqueado') } }, tarde), false)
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

// ---- Script do Google, rodado com peças simuladas (test/helpers/scriptAcesso.mjs) ----
const codigoDoEmail = (emails) => emails.at(-1).body.match(/é (\d{6})\./)[1]

test('script: GET desligado por padrão e compatibilidade temporária explícita', () => {
  const dados = { acao: 'pedir', email: 'ana@empresa.test' }
  const script = criarScript()
  assert.equal(script.chamarScript(dados, { get: true }).ok, false)
  assert.equal(script.chamarScript(dados, { queryString: 'acao=pedir' }).ok, false)
  assert.equal(script.chamarScript(dados, { tipo: 'text/plain' }).ok, false)
  assert.equal(script.emails.length, 0)
  assert.deepEqual(script.chamarScript({ acao: 'capacidade' }), { ok: true, transporte: 'post' })
  assert.equal(criarScript({ permitirGet: true }).chamarScript(dados, { get: true }).ok, true)
})

test('script: endereços começados por sinal de fórmula são gravados como texto', () => {
  const email = '=ana@empresa.test'
  const script = criarScript()
  assert.equal(script.chamarScript({ acao: 'pedir', email }).ok, true)
  assert.equal(script.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(script.emails) }).ok, true)
  assert.deepEqual(script.linhas.map(row => row[1]), ["'=ana@empresa.test", "'=ana@empresa.test"])
  assert.equal(script.linhasDe('Liberados')[0][0], "'=ana@empresa.test")
})

test('script: fluxo completo — pede, erra, confirma, recebe assinatura e registra', () => {
  const s = criarScript()
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'Ana@Empresa.TEST' }).ok, true)
  assert.equal(s.emails.length, 1)
  assert.equal(s.emails[0].to, 'ana@empresa.test')
  const cod = codigoDoEmail(s.emails)
  const errado = cod === '000000' ? '111111' : '000000'
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.test', codigo: errado }).ok, false)
  assert.equal(s.linhas.length, 1, 'código errado não registra além da solicitação')
  const r = s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.test', codigo: cod })
  assert.equal(r.ok, true)
  assert.ok(r.token)
  assert.equal(s.linhas.length, 2)
  assert.equal(s.linhas[0][1], 'ana@empresa.test')
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.test', codigo: cod }).ok, false, 'código só vale uma vez')
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.test', token: r.token }).ok, true)
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.test', token: r.token }).ok, true, 'segunda abertura no mesmo dia também registra')
  const lembradas = s.linhas.filter((l) => l[2] === 'sessão lembrada')
  assert.equal(lembradas.length, 2, 'cada acesso com sessão lembrada é uma linha')
  assert.ok(lembradas.every((l) => l[0] instanceof Date && l[1] === 'ana@empresa.test'), 'linha com data/hora e e-mail')
  assert.equal(s.chamarScript({ acao: 'visita', email: 'outro@empresa.test', token: r.token }).ok, false, 'assinatura de outro e-mail não vale')
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.test', token: 'falso' }).ok, false)
})

test('script: recusa e-mail inválido, trava tentativas e limita pedidos', () => {
  const s = criarScript()
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'invalido' }).ok, false)
  assert.equal(s.emails.length, 0)
  s.chamarScript({ acao: 'pedir', email: 'b@banco.test' })
  const cod = codigoDoEmail(s.emails)
  const errado = cod === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) s.chamarScript({ acao: 'confirmar', email: 'b@banco.test', codigo: errado })
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'b@banco.test', codigo: cod }).ok, false, 'após 5 erros o código acerta mas já foi travado')
  for (let i = 0; i < 4; i++) s.chamarScript({ acao: 'pedir', email: 'b@banco.test' })
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'b@banco.test' }).ok, false, 'sexto pedido na hora é barrado')
})

test('script: sem cota diária de e-mails avisa e não envia', () => {
  const s = criarScript()
  s.setCota(0)
  const r = s.chamarScript({ acao: 'pedir', email: 'd@banco.test' })
  assert.equal(r.ok, false)
  assert.equal(s.emails.length, 0)
})

test('script: e-mail autorizado recebe código e, ao confirmar, entra sozinho na aba Liberados (sem repetir)', () => {
  const s = criarScript()
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'Novo@BANCO.TEST' }).ok, true)
  assert.equal(s.emails.length, 1)
  assert.equal(s.linhasDe('Liberados').length, 0, 'só pedir o código não libera')
  const t = s.chamarScript({ acao: 'confirmar', email: 'novo@banco.test', codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true)
  assert.equal(s.linhasDe('Liberados').length, 1)
  assert.equal(s.linhasDe('Liberados')[0][0], 'novo@banco.test')
  assert.ok(s.linhasDe('Liberados')[0][1] instanceof Date)
  s.chamarScript({ acao: 'pedir', email: 'novo@banco.test' })
  assert.equal(s.chamarScript({ acao: 'confirmar', email: 'novo@banco.test', codigo: codigoDoEmail(s.emails) }).ok, true)
  assert.equal(s.linhasDe('Liberados').length, 1, 'segunda confirmação não duplica')
  assert.equal(s.linhas.filter((l) => l[2] === 'entrada com código').length, 2, 'cada confirmação fica registrada em Acessos')
})

test('script: e-mail bloqueado não recebe código; quem é bloqueado depois perde o acesso', () => {
  const s = criarScript({ bloqueados: ['Estranho@banco.test'] })
  const r = s.chamarScript({ acao: 'pedir', email: 'estranho@banco.test' })
  assert.equal(r.ok, false)
  assert.match(r.erro, /bloqueado/)
  assert.equal(s.emails.length, 0, 'nenhum código enviado')
  s.chamarScript({ acao: 'pedir', email: 'ana@empresa.test' })
  const t = s.chamarScript({ acao: 'confirmar', email: 'ana@empresa.test', codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true)
  s.bloq.appendRow(['ana@empresa.test'])
  const antes = s.linhas.length
  assert.equal(s.chamarScript({ acao: 'visita', email: 'ana@empresa.test', token: t.token }).ok, false)
  assert.equal(s.linhas.length, antes)
})

test('script: não há entrada sem código — a antiga aba Entrada direta é ignorada', () => {
  const s = criarScript({ diretos: ['Colega@Instituicao2-Instituição.com.br'] })
  const r = s.chamarScript({ acao: 'pedir', email: 'colega@empresa.test' })
  assert.equal(r.ok, true)
  assert.equal(r.token, undefined, 'pedir nunca devolve acesso')
  assert.equal(s.emails.length, 1, 'o código é enviado como para qualquer e-mail')
  assert.equal(s.linhasDe('Liberados').length, 0, 'só pedir não libera')
  assert.equal(s.linhas.filter((l) => l[2] === 'entrada direta').length, 0)
  const t = s.chamarScript({ acao: 'confirmar', email: 'colega@empresa.test', codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true, 'confirmando o código, entra')
  assert.ok(t.token)
  assert.equal(s.chamarScript({ acao: 'visita', email: 'colega@empresa.test', token: t.token }).ok, true)
  s.bloq.appendRow(['colega@empresa.test'])
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'colega@empresa.test' }).ok, false, 'bloqueio continua valendo')
})

test('script: sessão vale 30 dias para todos; vencida, adulterada ou antiga pede entrada de novo', () => {
  const s = criarScript()
  const email = 'ana@empresa.test'
  s.chamarScript({ acao: 'pedir', email })
  const t = s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
  assert.equal(t.ok, true)
  const agora = Math.floor(s.agoraMs() / 1000)
  assert.ok(Math.abs(t.expiraEm - agora - DURACAO_SESSAO_S) < 5, 'vence em 30 dias corridos')
  assert.equal(Number(t.token.split('.')[0]), t.expiraEm, 'vencimento vai dentro do token')
  assert.equal(s.chamarScript({ acao: 'validar', email, token: t.token }).ok, true)
  const seteDias = s.tokenComVencimento(email, agora + 7 * 24 * 3600)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: seteDias }).ok, true, 'sessão de 7 dias já emitida vale até vencer')
  const vencido = s.tokenComVencimento(email, agora - 60)
  const r = s.chamarScript({ acao: 'validar', email, token: vencido })
  assert.equal(r.ok, false); assert.equal(r.revogado, true); assert.match(r.erro, /sessão venceu/)
  assert.equal(s.chamarScript({ acao: 'visita', email, token: vencido }).ok, false, 'visita com sessão vencida não registra')
  const adulterado = (t.expiraEm + 86400) + '.' + t.token.split('.')[1]
  assert.equal(s.chamarScript({ acao: 'validar', email, token: adulterado }).revogado, true, 'mudar a data quebra a assinatura')
  const longeDemais = s.tokenComVencimento(email, agora + DURACAO_SESSAO_S + 6 * 60)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: longeDemais }).revogado, true, 'teto de validade mesmo assinado')
  assert.equal(s.chamarScript({ acao: 'validar', email, token: 'assinatura-antiga-sem-vencimento' }).revogado, true, 'token antigo não vale')
  // Login por código segue funcionando depois do vencimento.
  s.chamarScript({ acao: 'pedir', email })
  const novo = s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
  assert.equal(novo.ok, true)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: novo.token }).ok, true)
})



test('script: cada nova solicitação gera uma linha antes do OTP, inclusive cadastrado e ex-direto', () => {
  const s = criarScript({ diretos: ['direto@banco.test'] })
  for (const email of ['novo@banco.test', 'direto@banco.test']) {
    for (let i = 0; i < 3; i++) {
      const pedido = `pedido_valido_${email[0]}_${i}`
      const r = s.chamarScript({ acao: 'pedir', email, pedido })
      assert.equal(r.ok, true)
      assert.deepEqual(s.chamarScript({ acao: 'pedir', email, pedido }), r)
      if (email === 'novo@banco.test' && i === 0) s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
    }
    assert.equal(s.linhas.filter(l => l[1] === email && l[2] === 'solicitacao').length, 3)
  }
  assert.equal(s.emails.length, 6, 'código para os dois; repetição do mesmo ID não reenvia')
  assert.equal(s.linhasDe('Liberados').length, 1, 'só quem confirmou o código libera')
})

test('script: inválido e bloqueado não contam; cota esgotada é tentativa, não sucesso', () => {
  const s = criarScript({ bloqueados: ['bloqueado@banco.test'] })
  for (const email of ['invalido', 'bloqueado@banco.test']) s.chamarScript({ acao: 'pedir', email })
  assert.equal(s.linhas.length, 0)
  s.setCota(0)
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'valido@banco.test' }).ok, false)
  assert.equal(s.linhas.length, 1)
  assert.equal(s.linhas[0][2], 'solicitacao')
  assert.equal(s.emails.length, 0)
})

test('script: validar sessão não grava acesso, e Bloqueados prevalece sem esperar outro dia', () => {
 const s=criarScript({diretos:['direto@banco.test']})
 s.chamarScript({acao:'pedir',email:'direto@banco.test'})
 const acesso=s.chamarScript({acao:'confirmar',email:'direto@banco.test',codigo:codigoDoEmail(s.emails)})
 const antes=s.linhas.length
 for(let i=0;i<3;i++) assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.test',token:acesso.token}).ok,true)
 assert.equal(s.linhas.length,antes)
 s.bloq.appendRow([' DIRETO@BANCO.TEST '])
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.test',token:acesso.token}).ok,false)
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.test',token:acesso.token}).revogado,true)
 assert.equal(s.linhas.length,antes)
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.test',token:'invalido'}).ok,false)
 assert.equal(s.chamarScript({acao:'validar',email:'direto@banco.test',token:'invalido'}).revogado,true)
})

test('script: só entram o e-mail pessoal e os domínios das propriedades; lista vazia não libera ninguém', () => {
  const s = criarScript({ diretos: ['externo@example.test'] })
  for (const email of [
    'externo@example.test',
    'a@fake-empresa.test',
    'a@empresa.test.br',
    'a@sub.empresa.test',
    'a@banco.test.br',
    'a@banco.test.example.test',
    'a@sub.banco.test',
    'outro@exemplo.test',
    'pessoal+alias@exemplo.test',
  ]) {
    const pedido = s.chamarScript({ acao: 'pedir', email })
    assert.equal(pedido.ok, false, email)
    assert.equal(pedido.erro, 'Este e-mail não tem acesso ao painel.')
    assert.equal(s.chamarScript({ acao: 'confirmar', email, codigo: '123456' }).ok, false)
    assert.equal(s.chamarScript({ acao: 'validar', email, token: 'antigo' }).revogado, true)
    assert.equal(s.chamarScript({ acao: 'visita', email, token: 'antigo' }).revogado, true)
  }
  assert.equal(s.chamarScript({ acao: 'pedir', email: '  Ana@Empresa.TEST ' }).ok, true)
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'bia@banco.test' }).ok, true)
  assert.equal(s.emails.length, 2)
  const vazio = criarScript({ semLista: true })
  assert.equal(vazio.chamarScript({ acao: 'pedir', email: 'ana@empresa.test' }).ok, false)
  assert.equal(vazio.chamarScript({ acao: 'pedir', email: 'pessoal@exemplo.test' }).erro, 'Este e-mail não tem acesso ao painel.')
  assert.equal(vazio.emails.length, 0)
})

test('script: e-mail pessoal só entra sem código com a chave do aparelho; só e-mail, alias e equipe não', () => {
  const s = criarScript()
  const email = 'pessoal@exemplo.test'
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'outro@exemplo.test' }).ok, false)
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'pessoal+alias@exemplo.test' }).ok, false)
  const chave = 'chave-de-teste-com-mais-de-32-caracteres'
  s.setChaveAparelho(chave)
  const semChave = s.chamarScript({ acao: 'pedir', email: ' Pessoal@Exemplo.TEST ' })
  assert.equal(semChave.ok, true); assert.equal(semChave.token, undefined, 'só o e-mail não entra: cai no código')
  assert.equal(s.emails.length, 1)
  const errada = s.chamarScript({ acao: 'pedir', email, chaveAparelho: 'chave-errada-com-mais-de-32-caracteres!' })
  assert.equal(errada.token, undefined, 'chave errada não entra direto')
  const r = s.chamarScript({ acao: 'pedir', email, chaveAparelho: chave })
  assert.equal(r.ok, true)
  assert.equal(r.direto, true)
  assert.ok(r.token, 'sessão pronta, sem código')
  assert.equal(s.emails.length, 2, 'entrada direta não envia e-mail novo')
  assert.ok(Math.abs(r.expiraEm - s.agoraMs() / 1000 - DURACAO_SESSAO_S) < 5, 'sessão do pessoal também vale 30 dias')
  assert.equal(s.chamarScript({ acao: 'validar', email, token: r.token }).ok, true)
  assert.equal(s.linhas.filter((l) => l[2] === 'entrada direta').length, 1)
  // Equipe continua com código: pedir não devolve sessão.
  const equipe = s.chamarScript({ acao: 'pedir', email: 'ana@empresa.test' })
  assert.equal(equipe.ok, true)
  assert.equal(equipe.token, undefined)
  assert.equal(s.emails.length, 3)
  // Bloqueado barra até o pessoal. A lista fixa não depende mais da propriedade antiga.
  s.bloq.appendRow([email])
  assert.equal(s.chamarScript({ acao: 'pedir', email }).ok, false)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: r.token }).revogado, true)
})

test('script: código de 6 dígitos fica só no corpo; o assunto não leva o número', () => {
  const s = criarScript()
  assert.equal(s.chamarScript({ acao: 'pedir', email: 'ana@empresa.test' }).ok, true)
  assert.equal(s.emails[0].subject, 'Seu código de acesso ao PEME')
  assert.doesNotMatch(s.emails[0].subject, /\d{6}/)
  assert.match(s.emails[0].body, /é \d{6}\./)
  const fonte = readFileSync(new URL('../../docs/cadastro-email/cadastro.gs', import.meta.url), 'utf8')
  assert.doesNotMatch(fonte, /Math\.random/)
  assert.match(fonte, /Utilities\.getUuid\(\)/)
  assert.match(fonte, /computeDigest\(Utilities\.DigestAlgorithm\.SHA_256/)
  assert.match(fonte, /n < limite/)
})

test('pedir e confirmar código usam o mesmo prazo de 15 segundos da validação', async () => {
  const { pedirCodigo, confirmarCodigo, registrarVisita, PRAZO_ACESSO_MS } = await import('../src/acessoEmail.js')
  assert.equal(PRAZO_ACESSO_MS, 15000)
  let signal
  const pedir = await pedirCodigo('ana@empresa.test', { url: 'https://fixture.invalid', timeoutMs: 10, fetchFn: async (_, opts) => { signal = opts.signal; return new Promise(() => {}) } })
  assert.equal(pedir.ok, false)
  assert.equal(pedir.rede, true)
  assert.match(pedir.erro, /demorou|Tente de novo/)
  assert.equal(signal.aborted, true)
  const confirmar = await confirmarCodigo('ana@empresa.test', '123456', { url: 'https://fixture.invalid', timeoutMs: 10, fetchFn: async () => new Promise(() => {}) })
  assert.equal(confirmar.ok, false)
  assert.equal(confirmar.rede, true)
  assert.match(confirmar.erro, /demorou|Tente de novo/)
  let signalVisita
  const visita = await registrarVisita({ email: 'ana@empresa.test', token: 'fixture' }, { url: 'https://fixture.invalid', timeoutMs: 10, fetchFn: async (_, opts) => { signalVisita = opts.signal; return new Promise(() => {}) } })
  assert.equal(visita.ok, false)
  assert.equal(visita.rede, true)
  assert.equal(signalVisita.aborted, true)
  const fonte = readFileSync(new URL('../src/acessoEmail.js', import.meta.url), 'utf8')
  assert.match(fonte, /timeoutMs: PRAZO_ACESSO_MS/)
  assert.match(fonte, /registrarVisita = \(acesso, opts\) => chamar\('visita', acesso, \{ timeoutMs: PRAZO_ACESSO_MS/)
  const tela = readFileSync(new URL('../src/AcessoPorEmail.jsx', import.meta.url), 'utf8')
  assert.match(tela, /finally \{ envioEmCurso\.current = false; setOcupado\(false\) \}/)
  assert.match(tela, /finally \{ setOcupado\(false\) \}/)
  assert.doesNotMatch(tela, /emailPermitido/)
  assert.match(tela, /Digite um e-mail válido/)
})

test('script: 30 dias corridos desde o código, sem renovar; bloqueio vale na abertura seguinte', () => {
  const s = criarScript()
  const email = 'ana@empresa.test'
  const inicio = Date.parse('2026-06-15T18:00:00Z')
  const dia = 24 * 3600 * 1000
  s.setAgora(inicio)
  s.chamarScript({ acao: 'pedir', email })
  const t = s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
  assert.equal(t.expiraEm, (inicio + 30 * dia) / 1000)
  s.setAgora(inicio + 29 * dia)
  const visita = s.chamarScript({ acao: 'visita', email, token: t.token })
  assert.deepEqual(visita, { ok: true }, 'abrir não devolve sessão nova')
  s.setAgora(inicio + 30 * dia - 1000)
  assert.equal(s.chamarScript({ acao: 'validar', email, token: t.token }).ok, true)
  s.setAgora(inicio + 30 * dia)
  const depois = s.chamarScript({ acao: 'validar', email, token: t.token })
  assert.equal(depois.revogado, true)
  assert.match(depois.erro, /sessão venceu/)
  s.setAgora(inicio + 10 * dia)
  s.bloq.appendRow([email])
  assert.equal(s.chamarScript({ acao: 'validar', email, token: t.token }).revogado, true)
})

test('script: a mesma abertura não repete a linha; aberturas diferentes e site antigo registram', () => {
  const s = criarScript()
  const email = 'ana@empresa.test'
  s.chamarScript({ acao: 'pedir', email })
  const { token } = s.chamarScript({ acao: 'confirmar', email, codigo: codigoDoEmail(s.emails) })
  const total = () => s.linhas.filter((l) => l[2] === 'sessão lembrada').length
  const visita = (abertura) => s.chamarScript({ acao: 'visita', email, token, ...(abertura ? { abertura } : {}) })
  for (let i = 0; i < 2; i++) assert.equal(visita('abertura-de-teste-1').ok, true)
  assert.equal(total(), 1)
  visita('abertura-de-teste-2'); assert.equal(total(), 2)
  visita(); visita(); assert.equal(total(), 4, 'site antigo, sem identificador')
  assert.equal(visita('ruim').ok, false); assert.equal(total(), 4)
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
  assert.match(tela, /sessaoEncerrada\(r\)\) \{[\s\S]*?if \(registrarVisitaAtiva\) limparAcesso\(\); setEmail\(acesso\.email\); setEtapa\('email'\); setAcesso\(null\)/)
  assert.match(tela, /Entrar com código por e-mail/)
})

test('script: fim de semana só o pessoal entra; equipe sem código, sem sessão e sem perder a sessão', () => {
  const s = criarScript()
  const equipe = 'ana@empresa.test'
  const pessoal = 'pessoal@exemplo.test'
  const chave = 'chave-de-teste-com-mais-de-32-caracteres'
  s.setChaveAparelho(chave)
  // Sexta 01/01/2027, 23h59 de Brasília (já sábado em UTC): a equipe ainda entra.
  s.setAgora(Date.parse('2027-01-02T02:59:00Z'))
  assert.equal(s.chamarScript({ acao: 'pedir', email: equipe }).ok, true)
  const entrada = s.chamarScript({ acao: 'confirmar', email: equipe, codigo: codigoDoEmail(s.emails) })
  assert.equal(entrada.ok, true)
  // Sábado 00h00 de Brasília: pedir, confirmar, validar e visita da equipe são recusados.
  s.setAgora(Date.parse('2027-01-02T03:00:00Z'))
  const emailsAntes = s.emails.length
  const linhasAntes = s.linhas.length
  for (const dados of [
    { acao: 'pedir', email: equipe },
    { acao: 'confirmar', email: equipe, codigo: '123456' },
    { acao: 'validar', email: equipe, token: entrada.token },
    { acao: 'visita', email: equipe, token: entrada.token },
  ]) {
    const r = s.chamarScript(dados)
    assert.equal(r.ok, false, dados.acao)
    assert.equal(r.erro, 'fim_de_semana', dados.acao)
    assert.match(r.mensagem, /segunda-feira/, dados.acao)
    assert.equal(r.revogado, undefined, 'fim de semana não revoga a sessão')
  }
  assert.equal(s.emails.length, emailsAntes, 'nenhum código enviado no fim de semana')
  assert.equal(s.linhas.length, linhasAntes, 'nenhuma linha registrada no fim de semana')
  // O pessoal entra no sábado: com código e direto com a chave do aparelho.
  assert.equal(s.chamarScript({ acao: 'pedir', email: pessoal }).ok, true)
  const pessoalCodigo = s.chamarScript({ acao: 'confirmar', email: pessoal, codigo: codigoDoEmail(s.emails) })
  assert.equal(pessoalCodigo.ok, true)
  const pessoalDireto = s.chamarScript({ acao: 'pedir', email: pessoal, chaveAparelho: chave })
  assert.equal(pessoalDireto.ok, true)
  assert.equal(pessoalDireto.direto, true)
  assert.equal(s.chamarScript({ acao: 'validar', email: pessoal, token: pessoalDireto.token }).ok, true)
  // Domingo 23h59 de Brasília ainda barra; segunda 00h00 libera e a sessão antiga volta a valer.
  s.setAgora(Date.parse('2027-01-04T02:59:00Z'))
  assert.equal(s.chamarScript({ acao: 'validar', email: equipe, token: entrada.token }).erro, 'fim_de_semana')
  s.setAgora(Date.parse('2027-01-04T03:00:00Z'))
  assert.equal(s.chamarScript({ acao: 'validar', email: equipe, token: entrada.token }).ok, true, 'sessão guardada volta na segunda')
  assert.equal(s.chamarScript({ acao: 'visita', email: equipe, token: entrada.token }).ok, true)
  assert.equal(s.chamarScript({ acao: 'pedir', email: equipe }).ok, true, 'segunda volta a enviar código')
})

test('fim de semana na tela: mensagem de segunda-feira e sessão preservada', () => {
  const r = { ok: false, erro: 'fim_de_semana', mensagem: MSG_FIM_SEMANA }
  assert.equal(sessaoEncerrada(r), false, 'não apaga a sessão guardada')
  assert.equal(mensagemErroAcesso(r), MSG_FIM_SEMANA)
  assert.match(mensagemErroAcesso({ ok: false, erro: 'fim_de_semana' }), /segunda-feira/)
  assert.equal(mensagemErroAcesso({ ok: false, erro: 'Código incorreto.' }), 'Código incorreto.')
})
