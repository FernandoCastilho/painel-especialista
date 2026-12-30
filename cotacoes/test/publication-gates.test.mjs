import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { b3CalendarStatus, b3CollectionDecision } from '../scripts/data-schedules.mjs'
import { normalizeSectorNews } from '../src/sectorNews.js'
const pages = await readFile(new URL('../../.github/workflows/pages.yml', import.meta.url), 'utf8')
const ci = await readFile(new URL('../../.github/workflows/cotacoes-ci.yml', import.meta.url), 'utf8')
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor

test('code releases require reusable actual CI; hourly schedules avoid the browser suite', () => {
  assert.match(ci, /on:\n {2}workflow_call:/)
  assert.match(pages, /verify-source:\n[\s\S]*?if: github\.ref == 'refs\/heads\/main' && github\.event_name != 'schedule'\n {4}uses: \.\/\.github\/workflows\/cotacoes-ci.yml/)
  assert.match(pages, /deploy:\n {4}needs: \[approve-source, institutional-news\]\n {4}if: \$\{\{ always\(\) && !cancelled\(\) && github\.ref == 'refs\/heads\/main' && needs\.approve-source\.outputs\.pular != 'true' \}\}/)
  const gate = pages.indexOf('name: Exigir verificações antes de publicar código')
  assert.ok(gate > 0 && gate < pages.indexOf('uses: actions/checkout@v4'))
  assert.match(pages, /if: github.event_name != 'schedule' && needs.verify-source.result != 'success'/)
  for (const gate of ['npm run lint', 'npm test', 'npm run build', 'node scripts/smoke-']) assert.ok(ci.includes(gate))
  assert.ok(pages.indexOf('id: deployment') < pages.indexOf('name: Conferir a interface no endereço publicado'))
})

test('os seis grupos de navegador usam o pacote local da revisão, inclusive nas reexecuções parciais', () => {
  const job = id => ci.split('\n  ' + id + ':\n')[1].split(/\n {2}[\w-]+:\n/)[0]
  const build = 'VITE_DATA_BASE=http://127.0.0.1:8768 npm run build'
  const producer = job('build-qa')
  assert.equal(ci.split(build).length - 1, 1)
  assert.ok(producer.includes(build))
  assert.match(producer, /actions\/upload-artifact@v4[\s\S]*name: &nome-pacote-qa pacote-qa-local-\$\{\{ github\.sha \}\}\n/)
  assert.match(producer, /overwrite: true/)
  assert.match(producer, /path: cotacoes\/dist/)
  const groups = ['smoke-secoes', 'smoke-calculadoras', 'smoke-navegacao', 'bndes-workspace', 'sector-graph', 'intraday-state']
  for (const group of groups) {
    const steps = job(group)
    assert.match(steps, /needs: [^\n]*build-qa/, group)
    assert.match(steps, /- [&*]baixar-pacote-qa/, group)
  }
  assert.match(job('smoke-secoes'), /&baixar-pacote-qa[\s\S]*?actions\/download-artifact@v4\n\s+with:\n\s+name: \*nome-pacote-qa\n\s+path: cotacoes\/dist\n/)
  assert.match(job('bndes-workspace'), /needs: \[test-build, build-qa, detectar-trava\]/)
  assert.match(job('test-build'), /weekly-package\.mjs[\s\S]*run: npm run build[\s\S]*weekly-data\.mjs/)
  assert.match(pages, /run: npm run build\n\s+env:\n\s+VITE_DATA_BASE: https:\/\/raw\.githubusercontent\.com\//)
})

test('actual failure notification distinguishes before, uncertain and after deployment', async () => {
  const section = pages.split('name: Avisar falha do deploy')[1].split('      - name:')[0]
  const script = section.split('          script: |\n')[1].split('\n').map(line => line.replace(/^ {12}/, '')).join('\n')
  for (const [outcome, expected] of [['skipped', /antes da publicação/], ['failure', /estado no ar precisa ser conferido/], ['success', /nova versão pode estar no ar/]]) {
    let issue
    const github = { paginate: async () => [], rest: { git: { getRef: async () => ({ data: { object: { sha: 'atual' } } }) }, issues: { create: async input => { issue = input } } } }
    const context = { serverUrl: 'https://github.com', repo: { owner: 'fixture', repo: 'fixture' }, runId: 123, eventName: 'push', sha: 'atual' }
    await new AsyncFunction('github', 'context', 'process', 'core', script)(github, context, { env: { DEPLOYMENT_OUTCOME: outcome } }, { warning() {} }) // sem segredo do Teams: só registra o aviso
    assert.match(issue.body, expected)
    assert.doesNotMatch(issue.body, /continua com os dados anteriores/)
  }
})

const passo = nome => pages.split(`name: ${nome}`)[1].split('      - name:')[0]
const roteiro = secao => secao.split('          script: |\n')[1].split('\n').map(line => line.replace(/^ {12}/, '')).join('\n')
const contexto = { serverUrl: 'https://github.com', repo: { owner: 'fixture', repo: 'fixture' }, runId: 123, eventName: 'push', sha: 'minha' }

test('aviso de falha: versão substituída antes de publicar não abre aviso; falha real e dúvida abrem', async () => {
  const secao = passo('Avisar falha do deploy')
  assert.match(secao, /if: failure\(\)/)
  const abriu = async (outcome, getRef) => {
    let criados = 0
    const github = { paginate: async () => [], rest: { git: { getRef }, issues: { create: async () => { criados++ } } } }
    await new AsyncFunction('github', 'context', 'process', 'core', roteiro(secao))(github, contexto, { env: { DEPLOYMENT_OUTCOME: outcome } }, { warning() {}, notice() {} })
    return criados === 1
  }
  const main = sha => async () => ({ data: { object: { sha } } })
  for (const outcome of ['skipped', '']) {
    assert.equal(await abriu(outcome, main('outra')), false, 'a main andou: sem aviso')
    assert.equal(await abriu(outcome, main('minha')), true, 'falha da versão atual: avisa')
    assert.equal(await abriu(outcome, async () => { throw new Error('rede') }), true, 'sem saber a main: avisa')
  }
  for (const outcome of ['success', 'failure']) assert.equal(await abriu(outcome, main('outra')), true, 'chegou a publicar: avisa sempre')
})

test('aviso de falha fecha sozinho só depois de uma publicação boa e só o aviso certo', async () => {
  const secao = passo('Fechar o aviso de falha depois de uma publicação boa')
  assert.match(secao, /if: success\(\)/)
  assert.ok(pages.indexOf('name: Fechar o aviso de falha') > pages.indexOf('name: Conferir a interface no endereço publicado'))
  const fechou = async data => {
    const chamadas = []
    const github = { paginate: async () => data, rest: { issues: { createComment: async i => chamadas.push(['comentário', i.issue_number]), update: async i => chamadas.push([i.state, i.issue_number]) } } }
    await new AsyncFunction('github', 'context', roteiro(secao))(github, contexto)
    return chamadas
  }
  const title = 'Deploy da página de cotações falhou'
  const user = { login: 'github-actions[bot]' }
  assert.match(roteiro(secao), /github\.paginate\(github\.rest\.issues\.listForRepo/)
  assert.deepEqual(await fechou([{ number: 1, title: 'Outro aviso', user }, { number: 2, title, user, pull_request: {} }, { number: 3, title, user: { login: 'outra-pessoa' } }, { number: 878, title, user }]), [['comentário', 878], ['closed', 878]])
  assert.deepEqual(await fechou([{ number: 3, title, user: { login: 'outra-pessoa' } }]), [], 'tarefa de outra pessoa com o mesmo título fica aberta')
  assert.deepEqual(await fechou([{ number: 1, title: 'Outro aviso' }]), [])
})

test('aviso de falha atualiza o que já existe em qualquer página, mesmo sem o arquivo auxiliar, e ignora o de outro autor', async () => {
  const secao = passo('Avisar falha do deploy')
  const title = 'Deploy da página de cotações falhou'
  const rodar = async (issues, requerer) => {
    const chamadas = []
    const github = { paginate: async () => issues, rest: { git: { getRef: async () => ({ data: { object: { sha: 'minha' } } }) }, issues: { create: async () => chamadas.push('criou'), createComment: async i => chamadas.push(`comentou ${i.issue_number}`) } } }
    let teams = 0
    await new AsyncFunction('github', 'context', 'process', 'core', 'require', roteiro(secao))(github, contexto, { env: { DEPLOYMENT_OUTCOME: 'skipped' } }, { warning(m) { if (/Teams/.test(m)) teams++ }, notice() {} }, requerer)
    assert.equal(teams, 1, 'o aviso ao Teams é sempre tentado')
    return chamadas
  }
  const semArquivo = () => { throw new Error('Cannot find module') }
  const comArquivo = () => ({ comentarSeMudou: async ({ github, issueNumber }) => github.rest.issues.createComment({ issue_number: issueNumber }) })
  const muitos = Array.from({ length: 150 }, (_, n) => ({ number: n + 1, title: 'Outro aviso', user: { login: 'github-actions[bot]' } }))
  const certo = { number: 878, title, user: { login: 'github-actions[bot]' } }
  for (const requerer of [semArquivo, comArquivo]) assert.deepEqual(await rodar([...muitos, certo], requerer), ['comentou 878'])
  assert.deepEqual(await rodar([{ ...certo, number: 3, user: { login: 'outra-pessoa' } }], semArquivo), ['criou'])
})

test('unsupported B3 year stays blocked and verified year identifies its official source', () => {
  assert.equal(b3CalendarStatus(2026).verified, true)
  assert.match(b3CalendarStatus(2026).source, /^https:\/\/www.b3.com.br\//)
  assert.deepEqual(b3CalendarStatus(2028), { verified: false, year: 2028, source: null, reason: 'calendário B3 do ano não verificado' })
  assert.equal(b3CollectionDecision('2028-01-04T15:00:00Z').run, false)
})

test('institutional snapshot cannot claim that automatic live collection is enabled', () => {
  const snapshot = normalizeSectorNews({ schemaVersion: 1, generatedAt: '2026-11-08T10:00:00Z', topics: {}, sourceStates: {}, collectionPolicy: { automaticScheduleEnabled: true } }, Date.parse('2026-11-08T11:00:00Z'))
  assert.equal(snapshot.collection.automaticCollectionEnabled, false)
  assert.equal(snapshot.collection.mode, 'offline-revalidation')
  assert.match(snapshot.collection.notice, /desativada/)
})

test('scheduled deployment executes exact-SHA approval guard before checkout and refuses unapproved code', async () => {
  const marker = 'name: Exigir código já aprovado nas agendas de dados'
  assert.ok(pages.indexOf(marker) < pages.indexOf('uses: actions/checkout@v4'))
  const section = pages.split(marker)[1].split('\n  institutional-news:')[0]
  assert.match(section, /if: github.event_name == 'schedule'/)
  const script = section.split('          script: |\n')[1].split('\n').map(line => line.replace(/^ {12}/, '')).join('\n')
  const approved = { id: 20, head_sha: 'approved-sha', head_branch: 'claude/obsidian-plugin-analysis-bagjz3', status: 'completed', conclusion: 'success', event: 'push' }
  const complete = ['test-build', 'smoke', 'bndes-workspace'].map(id => ({ name: `verify-source / ${id}`, conclusion: 'success' }))
  const scenarios = [
    { runs: [], jobs: [], allowed: false },
    { runs: [{ ...approved, conclusion: 'failure' }], jobs: complete, allowed: false },
    { runs: [{ ...approved, head_sha: 'older-sha' }], jobs: complete, allowed: false },
    { runs: [{ ...approved, event: 'schedule' }], jobs: complete, allowed: false },
    { runs: [approved], jobs: complete.slice(0, 2), allowed: false },
    { runs: [approved], jobs: complete.map(job => ({ ...job, conclusion: 'skipped' })), allowed: false },
    { runs: [approved], jobs: complete, allowed: true },
  ]
  for (const scenario of scenarios) {
    let failed = false, confirmed = false
    const listWorkflowRuns = Symbol('runs'), listJobsForWorkflowRun = Symbol('jobs')
    const github = { rest: { actions: { listWorkflowRuns, listJobsForWorkflowRun } }, paginate: async (method, params) => {
      if (method === listWorkflowRuns) {
        assert.equal(params.branch, 'claude/obsidian-plugin-analysis-bagjz3')
        assert.equal(params.head_sha, 'approved-sha')
        assert.equal(params.workflow_id, 'pages.yml')
        return scenario.runs
      }
      assert.equal(method, listJobsForWorkflowRun)
      assert.equal(params.filter, 'latest')
      return scenario.jobs
    } }
    const core = { setFailed: () => { failed = true }, info: () => { confirmed = true } }
    await new AsyncFunction('github', 'context', 'core', script)(github, { repo: { owner: 'fixture', repo: 'fixture' }, sha: 'approved-sha', ref: 'refs/heads/claude/obsidian-plugin-analysis-bagjz3', runId: 30 }, core)
    assert.equal(confirmed, scenario.allowed, JSON.stringify(scenario))
    assert.equal(failed, !scenario.allowed, JSON.stringify(scenario))
  }
  await assert.rejects(new AsyncFunction('github', 'context', 'core', script)({ rest: { actions: {} }, paginate: async () => { throw Error('API unavailable') } }, { repo: {}, sha: 'approved-sha', ref: 'refs/heads/claude/obsidian-plugin-analysis-bagjz3' }, {}), /API unavailable/)
})


test('institutional live collection waits for exact source approval and cannot grant write to Pages', () => {
  const approve = pages.split('  approve-source:\n')[1].split('\n  institutional-news:')[0]
  const collect = pages.split('  institutional-news:\n')[1].split('\n  deploy:')[0]
  const deploy = pages.split('  deploy:\n')[1]
  const global = pages.split('permissions:\n')[1].split('\njobs:')[0]
  assert.match(approve, /needs: verify-source/)
  assert.match(approve, /if: \$\{\{ always\(\) && !cancelled\(\) && github\.ref == 'refs\/heads\/main' \}\}/)
  assert.match(collect, /needs: approve-source/)
  assert.match(collect, /needs.approve-source.result == 'success'/)
  assert.match(collect, /needs.approve-source.outputs.pular != 'true'/)
  for (const agenda of ["github.event.schedule != '0 11,18 * * 1-5'", "github.event.schedule != '30 11 * * 1,2'"]) assert.ok(collect.includes(agenda))
  assert.match(collect, /uses: \.\/\.github\/workflows\/institutional-news.yml/)
  assert.match(collect, /contents: write/)
  assert.match(global, /contents: read/)
  assert.doesNotMatch(deploy, /contents: write/)
  assert.match(deploy, /if: needs.approve-source.result != 'success'/)
  assert.ok(deploy.indexOf('name: Bloquear publicação sem aprovação do código') < deploy.indexOf('uses: actions/checkout@v4'))
  assert.match(deploy, /run: node scripts\/sector-news-live.mjs --snapshot/)
  assert.doesNotMatch(deploy, /fetch-sector-news.mjs --offline/)
  assert.match(deploy, /GITHUB_TOKEN: \$\{\{ secrets.GITHUB_TOKEN \}\}/)
})

test('a fila vale só para a publicação: agenda não cancela publicação de código em espera (17 e 18/11/2026)', async () => {
  // Fila no nível da execução inteira deixava a agenda seguinte tomar o lugar da publicação de código que esperava.
  assert.doesNotMatch(pages.split('\njobs:')[0], /^concurrency:/m)
  const deploy = pages.split('  deploy:\n')[1]
  assert.match(deploy, /^ {4}concurrency:\n {6}group: pages\n {6}queue: max[^\n]*\n {6}cancel-in-progress: false/m)
  assert.equal((pages.match(/concurrency:/g) || []).length, 1)
  const approve = pages.split('  approve-source:\n')[1].split('\n  institutional-news:')[0]
  assert.match(approve, /outputs:\n {6}pular: \$\{\{ steps\.fila\.outputs\.pular \}\}/)
  const marker = 'name: Agenda espera a publicação de código em andamento'
  assert.ok(approve.indexOf(marker) > 0 && approve.indexOf(marker) < approve.indexOf('name: Exigir código já aprovado nas agendas de dados'))
  const section = approve.split(marker)[1].split('      - name:')[0]
  assert.match(section, /id: fila\n {8}if: github.event_name == 'schedule'/)
  assert.match(approve, /name: Exigir código já aprovado nas agendas de dados\n {8}if: github.event_name == 'schedule' && steps.fila.outputs.pular != 'true'/)
  const script = section.split('          script: |\n')[1].split('\n').map(line => line.replace(/^ {12}/, '')).join('\n')
  const run = (id, event, status) => ({ id, event, status })
  for (const [runs, pular] of [
    [[], 'false'],
    [[run(30, 'schedule', 'in_progress')], 'false'], // a própria execução não conta
    [[run(29, 'schedule', 'in_progress'), run(28, 'push', 'completed')], 'false'],
    [[run(27, 'push', 'in_progress')], 'true'],
    [[run(27, 'push', 'queued')], 'true'],
    [[run(27, 'push', 'waiting')], 'true'],
    [[run(26, 'workflow_dispatch', 'in_progress')], 'true'],
  ]) {
    const outputs = {}
    const github = { rest: { actions: { listWorkflowRuns: async params => {
      assert.equal(params.workflow_id, 'pages.yml')
      assert.equal(params.branch, 'claude/obsidian-plugin-analysis-bagjz3')
      return { data: { workflow_runs: runs } }
    } } } }
    const core = { setOutput: (k, v) => { outputs[k] = v }, notice() {} }
    await new AsyncFunction('github', 'context', 'core', script)(github, { repo: { owner: 'fixture', repo: 'fixture' }, ref: 'refs/heads/claude/obsidian-plugin-analysis-bagjz3', runId: 30 }, core)
    assert.equal(outputs.pular, pular, JSON.stringify(runs))
  }
})
