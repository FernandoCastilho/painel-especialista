import assert from 'node:assert/strict'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

test('feed oficial: separa oferta, abertura e resultado e não promove finalidade desconhecida', async () => {
  const received = spawnSync('python3', [fileURLToPath(new URL('../scripts/fetch-swap-bcb.py', import.meta.url)),
    '--fixture', fileURLToPath(new URL('./fixtures/bcb-swap.atom', import.meta.url))], { encoding: 'utf8' })
  assert.equal(received.status, 0, received.stderr)
  const entries = JSON.parse(received.stdout)
  assert.deepEqual(entries.map(({ id, fase, finalidade }) => [id, fase, finalidade]), [
    ['46380', 'anuncio', 'rolagem'],
    ['46377', 'resultado', 'nao-informada'],
    ['46375', 'abertura', 'rolagem'],
  ])
  assert.equal(entries[0].publicadoEm, '2026-11-27T18:30:08-03:00')
  assert.match(entries[0].url, /^https:\/\/www\.bcb\.gov\.br\/estabilidadefinanceira\/exibenormativo\?/)
})

test('não aceita link não oficial e reconhece operação extraordinária quando explicitamente descrita', async () => {
  const script = fileURLToPath(new URL('../scripts/fetch-swap-bcb.py', import.meta.url))
  const body = await readFile(new URL('./fixtures/bcb-swap.atom', import.meta.url), 'utf8')
  const changed = body.replace('www.bcb.gov.br/', 'example.com/').replace('o resultado de leilões de swap', 'o resultado de leilão extraordinário de swap cambial')
  const got = spawnSync('python3', [script, '--fixture', '-'], { encoding: 'utf8', input: changed })
  assert.equal(got.status, 0, got.stderr)
  const entries = JSON.parse(got.stdout)
  assert.equal(entries.find(x => x.id === '46380'), undefined)
  assert.equal(entries.find(x => x.id === '46377').finalidade, 'extraordinaria')
})

test('snapshot retém sete dias, atualiza sem duplicar e sinaliza janela incompleta', () => {
  const fixture = fileURLToPath(new URL('./fixtures/bcb-swap.atom', import.meta.url))
  const script = fileURLToPath(new URL('../scripts/fetch-swap-bcb.py', import.meta.url))
  const program = [
    'import json, pathlib, runpy, sys',
    'from datetime import datetime',
    'm = runpy.run_path(sys.argv[1])',
    'events = m["parse_feed"](pathlib.Path(sys.argv[2]).read_bytes())',
    'stale = {"id": "45000", "publicadoEm": "2026-11-15T12:00:00-03:00"}',
    'previous = {"eventos": [stale, events[0]], "cursor": ["predecessor"]}',
    'current = m["merge_snapshot"](previous, events, ["current"], datetime.fromisoformat("2026-11-28T12:00:00-03:00"))',
    'print(json.dumps(current))',
  ].join('\n')
  const got = spawnSync('python3', ['-B', '-c', program, script, fixture], { encoding: 'utf8' })
  assert.equal(got.status, 0, got.stderr)
  const data = JSON.parse(got.stdout)
  assert.deepEqual(data.eventos.map(e => e.id), ['46380', '46377', '46375'])
  assert.equal(data.janelaNaoConciliadaEm, '2026-11-28T12:00:00-03:00')
})

test('workflow usa uma agenda isolada de dias úteis e permite validação manual', async () => {
  const file = await readFile(new URL('../../.github/workflows/swap-bcb.yml', import.meta.url), 'utf8')
  assert.deepEqual([...file.matchAll(/cron: '([^']+)'/g)].map(x => x[1]), ['*/15 11-23 * * 1-5'])
  assert.match(file, /workflow_dispatch:/)
  assert.match(file, /push origin HEAD:refs\/heads\/swap-data/)
  assert.doesNotMatch(file, /push -f/)
})

test('Resumo distingue informação indisponível, desatualizada, incompleta e sem comunicados recentes', async () => {
  const [app, component] = await Promise.all(
    ['App.jsx', 'AlertaSwap.jsx'].map(file => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8')))
  assert.match(app, /tab === 'resumo' && <AlertaSwap \/>/)
  for (const message of ['Consulta indisponível', 'Consulta desatualizada', 'Nenhum comunicado recente encontrado', 'pode haver comunicados não capturados', 'Rolagem programada']) {
    assert.ok(component.toLowerCase().includes(message.toLowerCase()), message)
  }
  assert.match(component, /America\/Sao_Paulo/)
})

test('modo --snapshot sai com sucesso após baixar, mesclar e gravar o arquivo', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'swap-bcb-test-')), 'swap-bcb.json')
  const fixture = fileURLToPath(new URL('./fixtures/bcb-swap.atom', import.meta.url))
  const script = fileURLToPath(new URL('../scripts/fetch-swap-bcb.py', import.meta.url))
  const program = [
    'import io, pathlib, re, runpy, sys',
    'from datetime import datetime, timezone',
    'm = runpy.run_path(sys.argv[1])',
    'data = pathlib.Path(sys.argv[2]).read_bytes()',
    'data = data.replace(b"<entry>", b"<entry><id>atom-id</id>")',
    'data = re.sub(rb"<updated>[^<]+</updated>", ("<updated>" + datetime.now(timezone.utc).isoformat() + "</updated>").encode(), data)',
    'class Response(io.BytesIO): pass',
    'class Headers:',
    '    def get_content_type(self): return "application/atom+xml"',
    'r = Response(data)',
    'r.headers = Headers()',
    'm["main"].__globals__["urlopen"] = lambda *a, **k: r',
    'sys.argv = ["collector", "--snapshot", sys.argv[3]]',
    'm["main"]()',
  ].join('\n')
  const got = spawnSync('python3', ['-B', '-c', program, script, fixture, file], { encoding: 'utf8' })
  assert.equal(got.status, 0, got.stderr)
  assert.match(got.stdout, /snapshot: 3/)
  const data = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(data.schemaVersion, 1)
  assert.equal(data.eventos.length, 3)
  assert.equal(data.janelaNaoConciliadaEm, null)
})

test('não confunde ausência de rolagem com indicação oficial de operação nova', async () => {
  const script = fileURLToPath(new URL('../scripts/fetch-swap-bcb.py', import.meta.url))
  const body = await readFile(new URL('./fixtures/bcb-swap.atom', import.meta.url), 'utf8')
  const input = body.replace('para fins de rolagem do vencimento de 04/01/2027', 'sem fins de rolagem')
    .replace('Swap Cambial Tradicional para fins de rolagem', 'Swap Cambial Tradicional para fins de rolagem e novas colocações')
  const got = spawnSync('python3', [script, '--fixture', '-'], { encoding: 'utf8', input })
  assert.equal(got.status, 0, got.stderr)
  const entries = JSON.parse(got.stdout)
  assert.equal(entries.find(x => x.id === '46380').finalidade, 'nao-informada')
  assert.equal(entries.find(x => x.id === '46375').finalidade, 'mista')
})
