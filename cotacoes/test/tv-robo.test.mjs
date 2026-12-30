import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { TV_TETO_VOLTA_MS, comNovaTentativa, conferirLiberacao, interpretarPaginaAoVivo, juntar, lerRespostaDoPlayer } from '../scripts/fetch-tv.mjs'
import { TV_CANAIS, TV_RELEITURA_MS, TV_RELEITURA_RAPIDA_MS, TV_VALIDADE_MS, tvDadosUrl, tvFonte, tvProximaLeituraMs } from '../src/tvCanais.js'

const pagina = (canonica, player) => `<html><head><link rel="canonical" href="${canonica}"></head><body>
<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};var meta = {"x":"}"};</script></body></html>`
const player = (extra = {}) => ({
  playabilityStatus: { status: 'OK', playableInEmbed: true, ...extra.status },
  videoDetails: { videoId: 'abcDEF12345', title: 'CNN Brasil ao vivo: "Agora" {especial}', isLive: true, ...extra.video },
})
const cnn = TV_CANAIS[0]

test('robô: lê o objeto do player mesmo com chaves e aspas dentro dos textos', () => {
  const r = lerRespostaDoPlayer(pagina('https://www.youtube.com/watch?v=abcDEF12345', player()))
  assert.equal(r.videoDetails.title, 'CNN Brasil ao vivo: "Agora" {especial}')
  assert.equal(lerRespostaDoPlayer('<html>sem player</html>'), null)
})

test('robô: classifica a página do canal ao vivo', () => {
  const watch = 'https://www.youtube.com/watch?v=abcDEF12345'
  assert.deepEqual(interpretarPaginaAoVivo(pagina(watch, player())), { estado: 'ao-vivo', videoId: 'abcDEF12345', titulo: 'CNN Brasil ao vivo: "Agora" {especial}' })
  assert.equal(interpretarPaginaAoVivo(pagina(watch, player({ status: { playableInEmbed: false } }))).estado, 'nao-libera')
  // Transmissão marcada para mais tarde ou já encerrada: não é ao vivo.
  assert.equal(interpretarPaginaAoVivo(pagina(watch, player({ video: { isLive: false } }))).estado, 'sem-live')
  // Sem live, o YouTube mostra a página do canal.
  assert.equal(interpretarPaginaAoVivo(pagina('https://www.youtube.com/channel/UCvdwhh_fDyWccR42-rReZLw', {})).estado, 'sem-live')
  // Bloqueio de robô ou página estranha: não dá para saber, nunca vira "sem live".
  assert.equal(interpretarPaginaAoVivo(pagina('undefined', { playabilityStatus: { status: 'LOGIN_REQUIRED' } })).estado, 'falhou')
  assert.equal(interpretarPaginaAoVivo('<html><link rel="canonical" href="https://consent.youtube.com/"></html>').estado, 'falhou')
  assert.equal(interpretarPaginaAoVivo('').estado, 'falhou')
})

test('robô: canal que falhou mantém o último dado bom, com a data dele', () => {
  const anterior = { canais: { 'cnn-brasil': { estado: 'ao-vivo', videoId: 'velho123456', conferido: '2026-11-28T09:00:00.000Z' } } }
  const r = juntar(anterior, { 'cnn-brasil': { estado: 'falhou' }, bloomberg: { estado: 'ao-vivo', videoId: 'novo1234567' } }, '2026-11-28T10:00:00.000Z')
  assert.deepEqual(r.canais['cnn-brasil'], anterior.canais['cnn-brasil'])
  assert.deepEqual(r.canais.bloomberg, { estado: 'ao-vivo', videoId: 'novo1234567', conferido: '2026-11-28T10:00:00.000Z' })
})

test('Painel: toca o vídeo do robô enquanto o dado é recente; sem dado, usa o endereço do canal', () => {
  const agora = Date.parse('2026-11-28T10:00:00Z')
  const dados = estado => ({ canais: { 'cnn-brasil': { estado, videoId: 'abcDEF12345', conferido: '2026-11-28T09:30:00Z' } } })
  const video = tvFonte(cnn, dados('ao-vivo'), agora)
  assert.equal(video.tipo, 'video')
  assert.match(video.url, /^https:\/\/www\.youtube\.com\/embed\/abcDEF12345\?.*mute=1/)
  assert.deepEqual(tvFonte(cnn, dados('sem-live'), agora), { tipo: 'sem-live' })
  assert.deepEqual(tvFonte(cnn, dados('nao-libera'), agora), { tipo: 'nao-libera' })
  assert.equal(tvFonte(cnn, null, agora).tipo, 'canal')
  assert.match(tvFonte(cnn, null, agora).url, /live_stream\?channel=UCvdwhh_fDyWccR42-rReZLw/)
  // Velho demais: volta ao endereço do canal.
  assert.equal(tvFonte(cnn, dados('ao-vivo'), Date.parse('2026-11-28T09:30:00Z') + TV_VALIDADE_MS + 1).tipo, 'canal')
  // Identificação estranha nunca entra no endereço.
  assert.equal(tvFonte(cnn, { canais: { 'cnn-brasil': { estado: 'ao-vivo', videoId: 'x"/><script', conferido: '2026-11-28T09:30:00Z' } } }, agora).tipo, 'canal')
})

test('Painel: o arquivo do robô fica na branch tv, ao lado da data', () => {
  assert.equal(tvDadosUrl('https://raw.githubusercontent.com/dono/repo/data'), 'https://raw.githubusercontent.com/dono/repo/tv/tv.json')
  assert.equal(tvDadosUrl('http://127.0.0.1:8768/'), 'http://127.0.0.1:8768/tv.json')
  assert.equal(tvDadosUrl(undefined), null)
})

test('robô agendado publica só fora de pull request e só a branch tv', () => {
  const y = readFileSync(new URL('../../.github/workflows/tv-ao-vivo.yml', import.meta.url), 'utf8')
  assert.match(y, /- cron: '/)
  assert.match(y, /push:\n\s+branches: \[main\]/, 'mudança de canal publicada roda na hora')
  assert.match(y, /if: github\.event_name != 'pull_request'/)
  assert.match(y, /git push -q -f "\$PUSH_URL" tv\b/)
  assert.doesNotMatch(y, /HEAD:data|\s data\s*$/m)
})

test('robô não depende da agenda do GitHub: confere de 10 em 10 min e dispara a próxima execução (29/11/2026)', () => {
  const y = readFileSync(new URL('../../.github/workflows/tv-ao-vivo.yml', import.meta.url), 'utf8')
  assert.match(y, /sleep 600/)
  assert.match(y, /gh workflow run tv-ao-vivo\.yml/)
  assert.match(y, /if: github\.event_name != 'pull_request' && !cancelled\(\)/)
  assert.match(y, /cancel-in-progress: true/, 'uma execução publicando por vez')
  assert.match(y, /actions: write/)
  const fim = Number(y.match(/\+ (\d+) \* 60 \)\)/)[1]), limite = Number(y.match(/\|\| (\d+) \}\}/)[1])
  assert.ok(fim + 15 < limite, 'a última volta termina antes do limite do trabalho, para a próxima ser disparada')
})

test('robô: com o player recusado (pedido de login), usa a marcação da transmissão e confere a liberação à parte', async () => {
  const agora = Date.parse('2026-11-28T10:00:00Z')
  const marc = (inicio, fim = '') => `<span itemprop="publication" itemscope itemtype="http://schema.org/BroadcastEvent"><meta itemprop="isLiveBroadcast" content="True"><meta itemprop="startDate" content="${inicio}">${fim ? `<meta itemprop="endDate" content="${fim}">` : ''}</span>`
  const bloqueada = extra => `<link rel="canonical" href="https://www.youtube.com/watch?v=abcDEF12345"><meta name="title" content="Bloomberg Business News Live">${extra}
<script>var ytInitialPlayerResponse = {"playabilityStatus":{"status":"LOGIN_REQUIRED","reason":"Sign in"}};</script>`
  assert.deepEqual(interpretarPaginaAoVivo(bloqueada(marc('2026-11-28T08:00:00+00:00')), agora), { estado: 'ao-vivo', videoId: 'abcDEF12345', titulo: 'Bloomberg Business News Live', liberacao: 'conferir' })
  assert.equal(interpretarPaginaAoVivo(bloqueada(marc('2026-11-28T12:00:00+00:00')), agora).estado, 'sem-live', 'marcada para mais tarde')
  assert.equal(interpretarPaginaAoVivo(bloqueada(marc('2026-11-28T07:00:00+00:00', '2026-11-28T08:00:00+00:00')), agora).estado, 'sem-live', 'já acabou')
  assert.equal(interpretarPaginaAoVivo(bloqueada(''), agora).estado, 'falhou', 'sem marcação não dá para saber')
  const resposta = status => async () => ({ status, ok: status >= 200 && status < 300 })
  assert.equal(await conferirLiberacao('abcDEF12345', resposta(200)), true)
  assert.equal(await conferirLiberacao('abcDEF12345', resposta(401)), false)
  await assert.rejects(conferirLiberacao('abcDEF12345', resposta(500)))
})

test('robô: com o player recusado, lê o vídeo e o selo "assistindo agora" dos dados da página (como o YouTube responde ao GitHub)', () => {
  const dados = aoVivo => ({ currentVideoEndpoint: { watchEndpoint: { videoId: 'y104PDJ5KUs' } }, contents: { twoColumnWatchNextResults: { results: { results: { contents: [
    { videoPrimaryInfoRenderer: { title: { runs: [{ text: 'AO VIVO: CNN NEWSROOM - 28/11/2026' }] }, viewCount: { videoViewCountRenderer: { isLive: aoVivo } } } },
  ] } } } } })
  const html = aoVivo => `<link rel="canonical" href="undefined"><script>var ytInitialPlayerResponse = {"playabilityStatus":{"status":"LOGIN_REQUIRED"}};</script>
<script>var ytInitialData = ${JSON.stringify(dados(aoVivo))};</script>`
  assert.deepEqual(interpretarPaginaAoVivo(html(true)), { estado: 'ao-vivo', videoId: 'y104PDJ5KUs', titulo: 'AO VIVO: CNN NEWSROOM - 28/11/2026', liberacao: 'conferir' })
  assert.equal(interpretarPaginaAoVivo(html(false)).estado, 'sem-live')
})

test('robô: canal que falhou tenta de novo na mesma volta; resultado válido não repete', async () => {
  const esperas = []
  const dormir = async ms => { esperas.push(ms) }
  let chamadas = 0
  const r = await comNovaTentativa(async () => (++chamadas < 3 ? { estado: 'falhou', motivo: 'HTTP 503' } : { estado: 'ao-vivo', videoId: 'abcDEF12345' }), { dormir })
  assert.equal(r.estado, 'ao-vivo')
  assert.equal(chamadas, 3)
  assert.deepEqual(esperas, [5000, 10000])
  chamadas = 0
  assert.equal((await comNovaTentativa(async () => { chamadas++; return { estado: 'sem-live' } }, { dormir })).estado, 'sem-live')
  assert.equal(chamadas, 1, 'sem-live é resultado válido, não falha')
  chamadas = 0
  const sempre = await comNovaTentativa(async () => { chamadas++; throw new Error('rede fora') }, { dormir })
  assert.deepEqual(sempre, { estado: 'falhou', motivo: 'rede fora' })
  assert.equal(chamadas, 3, 'para no teto de tentativas e mantém o dado anterior')
})

test('Painel: dado vencido ou ausente relê em 1 min até o robô voltar; dado recente, em 10 min', () => {
  // Caso de 30/12/2026: último dado das 19h52 da véspera, TV aberta às 8h26 com "vídeo indisponível".
  const vencido = { canais: { 'cnn-brasil': { estado: 'ao-vivo', videoId: 'abcDEF12345', conferido: '2026-12-29T22:52:22.461Z' } } }
  assert.equal(tvProximaLeituraMs(vencido, Date.parse('2026-12-30T11:26:00Z')), TV_RELEITURA_RAPIDA_MS)
  assert.equal(tvProximaLeituraMs(null, Date.parse('2026-12-30T11:26:00Z')), TV_RELEITURA_RAPIDA_MS)
  const recente = { canais: { 'cnn-brasil': { estado: 'ao-vivo', videoId: 'abcDEF12345', conferido: '2026-12-30T11:20:00Z' } } }
  assert.equal(tvProximaLeituraMs(recente, Date.parse('2026-12-30T11:26:00Z')), TV_RELEITURA_MS)
})

test('robô: teto de tempo da volta para as novas tentativas sem passar do limite da conferência', async () => {
  assert.ok(TV_TETO_VOLTA_MS < 5 * 60 * 1000, 'teto abaixo dos 5 min da conferência')
  let chamadas = 0, relogio = 0
  const dormir = async ms => { relogio += ms }
  // Cada tentativa consome 120 s de rede: depois da 2ª o teto de 240 s já passou e não há 3ª.
  const r = await comNovaTentativa(async () => { chamadas++; relogio += 120000; return { estado: 'falhou', motivo: 'rede fora' } },
    { dormir, ate: TV_TETO_VOLTA_MS, agora: () => relogio })
  assert.equal(r.estado, 'falhou')
  assert.equal(chamadas, 2)
  assert.ok(relogio <= TV_TETO_VOLTA_MS + 120000, 'só a tentativa já em curso pode passar do teto')
  // Teto já vencido antes de começar: a primeira tentativa do canal ainda acontece, sem repetir.
  chamadas = 0
  const r2 = await comNovaTentativa(async () => { chamadas++; return { estado: 'falhou' } }, { dormir, ate: 0, agora: () => 0 })
  assert.equal(r2.estado, 'falhou')
  assert.equal(chamadas, 1)
})
