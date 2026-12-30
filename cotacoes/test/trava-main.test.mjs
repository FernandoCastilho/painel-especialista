import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

// Trava da main (docs/publicacao-e-calendario.md): a regra do GitHub, o teste que ela exige e o botão Travar painel
// precisam concordar no nome. Se um mudar sozinho, nenhuma proposta entra ou o botão de emergência para.
const ler = caminho => readFileSync(new URL('../../' + caminho, import.meta.url), 'utf8')
const ci = ler('.github/workflows/cotacoes-ci.yml')
const travar = ler('.github/workflows/travar-painel.yml')
const regra = JSON.parse(ler('docs/trava-main.json'))
const job = id => ci.split(`\n  ${id}:\n`)[1].split(/\n {2}[\w-]+:\n/)[0]

test('a trava exige um teste que existe na CI, vale para todos e só alcança a main', () => {
  const [exigido, ...outros] = regra.rules.find(r => r.type === 'required_status_checks').parameters.required_status_checks
  assert.equal(outros.length, 0)
  assert.match(job(exigido.context), /\n {4}if: always\(\)\n/)
  assert.match(travar, new RegExp(`check-runs" -f name=${exigido.context} -f head_sha="\\$sha" -f conclusion=success`))
  assert.deepEqual(regra.conditions.ref_name, { include: ['~DEFAULT_BRANCH'], exclude: [] })
  assert.deepEqual(regra.bypass_actors, [])
  // Sem filtro de arquivo: proposta que não roda os testes ficaria esperando para sempre.
  assert.match(ci, /\n {2}pull_request:\npermissions:/)
})

test('o nome do ramo precisa dizer a plataforma', () => {
  const bloco = job('identificacao').split('        run: |\n')[1]
  const aceita = ramo => spawnSync('bash', ['-e'], { input: bloco, encoding: 'utf8', env: { ...process.env, RAMO: ramo } }).status === 0
  for (const ramo of ['claude/a', 'chatgpt/a', 'codex/a', 'muse/a', 'hermes/a', 'fernando/a', 'revert-920-claude/a', 'FernandoCastilho-patch-1']) assert.ok(aceita(ramo), ramo)
  for (const ramo of ['tema-claro-1224', 'fix/a', 'claude/', 'claude', 'x-claude/a', 'Muse/a', '$(exit 0)', 'claude-a']) assert.ok(!aceita(ramo), ramo)
})

test('pode-juntar só aprova com tudo aprovado', () => {
  const script = job('pode-juntar').split("node --input-type=module - <<'JS'\n")[1].split('\n          JS')[0]
  const ids = job('pode-juntar').match(/needs: \[(.+)\]/)[1].split(', ')
  const roda = (mudancas = {}, evento = 'pull_request', travado = 'false') => {
    const results = Object.fromEntries(ids.map(id => [id, { result: mudancas[id] ?? 'success', outputs: {} }]))
    results['detectar-trava'].outputs.travado = travado
    return spawnSync(process.execPath, ['--input-type=module', '-'], { input: script, encoding: 'utf8', env: { ...process.env, EVENTO: evento, CI_RESULTS: JSON.stringify(results) } }).status === 0
  }
  assert.ok(roda())
  for (const id of ids) for (const estado of ['failure', 'cancelled', 'skipped']) assert.ok(!roda({ [id]: estado }), `${id} ${estado}`)
  // Publicação: não há proposta, então a identificação é pulada.
  assert.ok(roda({ identificacao: 'skipped' }, 'push'))
  const pulados = { 'bndes-workspace': 'skipped', 'sector-graph': 'skipped', 'intraday-state': 'skipped' }
  assert.ok(roda(pulados, 'pull_request', 'true'))
  assert.ok(!roda({ ...pulados, smoke: 'failure' }, 'pull_request', 'true'))
})
