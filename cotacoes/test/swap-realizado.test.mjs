import { spawnPython } from './helpers/python.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { leiloesDoMes } from '../src/swapMes.js'

test('Brasília muda o mês às 03h UTC; nem publicação nem vencimento substituem realização', () => {
  const leilao = { leilao: '272/2026', dataLeilao: '2026-09-09', vencimento: '2026-12-01', comunicadoAbertura: '45898', comunicadoResultado: '45900' }
  const dec = { ...leilao, leilao: '371/2026', dataLeilao: '2026-12-01' }
  const sem = { fase: 'anuncio', publicadoEm: '2026-12-01T02:00:00Z', dataLeilao: '2026-12-01' }
  const dados = [leilao, dec, sem, { ...dec, dataLeilao: '2026-12-02' }]
  assert.deepEqual(leiloesDoMes(dados, Date.parse('2026-12-01T02:59:00Z')), [])
  assert.deepEqual(leiloesDoMes(dados, Date.parse('2026-12-01T03:00:00Z')), [dec])
  assert.deepEqual(leiloesDoMes(null), [])
})

test('une abertura e propostas aceitas pelo número; anúncio futuro, abertura só, cancelamento e zero ficam fora', () => {
  const script = fileURLToPath(new URL('../scripts/swap-realizado.py', import.meta.url))
  const base = fileURLToPath(new URL('../scripts/fetch-swap-bcb.py', import.meta.url))
  const py = `
import runpy,sys
from datetime import datetime
atualizar=runpy.run_path(sys.argv[1])["atualizar"]
normal=runpy.run_path(sys.argv[2])["html_key"]
now=datetime.fromisoformat("2026-12-03T12:00:00-03:00")
def e(id, fase):
    return {"id": str(id), "fase": fase, "publicadoEm": "2026-12-01T11:47:00-03:00"}
def doc(id, texto, **kw):
    return {"conteudo": [{"Tipo": "Comunicado", "Numero": id, "Cancelado": False, "Revogado": False, "Data": "2026-12-01T14:46:00Z", "Assunto": "Swap", "Texto": texto, **kw}]}
def abertura(n): return f"Aviso de Abertura do Leilão de Swap Cambial {n}/2026. Informa a realização, nesta data, do leilão."
docs={
    "1":doc(1,abertura(371)), "2":doc(2,abertura(372)),
    "3":doc(3,"Resultado do Leilão de Swap 371/2026. Foram aceitas 4 propostas. Resultado do Leilão de Swap 372/2026. Não foi aceita nenhuma proposta."),
    "4":doc(4,abertura(373),Cancelado=True), "5":doc(5,abertura(373),Data="2026-12-04T12:00:00Z"),
    "6":doc(6,"Cancelamento do leilão de swap cambial 371/2026."),
    "7":doc(7,"Resultado do Leilão de Swap 372/2026. Foi aceita 1 proposta."),
    "9":doc(9,"Ficam canceladas as operações supracitadas.",Assunto="Cancelamento dos leilões de swap 371/2026 e 372/2026",Data="2026-12-19T10:01:00-03:00"),
    "10":doc(10,abertura(373)),
    "11":doc(11,"Resultado do Leilão de Swap 373/2026. Foi aceita 1 proposta."),
    "8":doc(8,"Resultado do Leilão de Swap 371/2026. Não foi aceita nenhuma proposta.",Assunto="Retifica o resultado de leilão de swap",Data="2026-12-19T10:00:00-03:00"),
}
assert atualizar
def atual(rows, old={}, t=now):
    r={"eventos":rows}; atualizar(r,old,t,docs.__getitem__,normal); return r
assert atual([e(1,"anuncio"),e(3,"resultado")])["leiloesRealizadosMes"] == []
assert atual([e(1,"abertura")])["leiloesRealizadosMes"] == []
assert atual([e(4,"abertura"),e(5,"abertura"),e(3,"resultado")])["leiloesRealizadosMes"] == []
r=atual([e(1,"abertura"),e(2,"abertura"),e(3,"resultado")])
assert r["leiloesRealizadosMes"] == [{"leilao":"371/2026","dataLeilao":"2026-12-01","comunicadoAbertura":"1","comunicadoResultado":"3"}]
assert atual([],r,datetime.fromisoformat("2026-12-18T10:00:00-03:00"))["leiloesRealizadosMes"] == r["leiloesRealizadosMes"]
assert atual([e(6,"atualizacao")],r)["leiloesRealizadosMes"] == []
r_duplo=atual([e(7,"resultado")],r)
assert len(r_duplo["leiloesRealizadosMes"]) == 2
r_ret=atual([e(8,"atualizacao")],r_duplo,datetime.fromisoformat("2026-12-19T11:00:00-03:00"))
assert [x["leilao"] for x in r_ret["leiloesRealizadosMes"]] == ["372/2026"]
r_triplo=atual([e(10,"abertura"),e(11,"resultado")],r_duplo)
assert len(r_triplo["leiloesRealizadosMes"]) == 3
r_mult=atual([e(9,"atualizacao")],r_triplo,datetime.fromisoformat("2026-12-19T11:00:00-03:00"))
assert [x["leilao"] for x in r_mult["leiloesRealizadosMes"]] == ["373/2026"]

assert atual([],r,datetime.fromisoformat("2027-01-01T00:00:00-03:00"))["leiloesRealizadosMes"] == []
`
  const p = spawnPython(['-B','-c',py,script,base], { encoding: 'utf8' })
  assert.equal(p.status, 0, p.stderr)
})

test('replay offline recupera BCB 46405/6/7 mesmo ausentes do Atom; JSON inválido não altera avisos legados', () => {
  const script = fileURLToPath(new URL('../scripts/swap-realizado.py', import.meta.url))
  const base = fileURLToPath(new URL('../scripts/fetch-swap-bcb.py', import.meta.url))
  const py = `
import copy,runpy,sys
from datetime import datetime
swap=runpy.run_path(sys.argv[1])
normal=runpy.run_path(sys.argv[2])["html_key"]
agora=datetime.fromisoformat("2026-12-03T09:00:00-03:00")
def doc(numero, data, assunto, texto):
    return {"conteudo":[{"Tipo":"Comunicado","Numero":numero,"Data":data,"Assunto":assunto,"Texto":texto,"Cancelado":False,"Revogado":False}]}
def abertura(n):
    return f"<b>Aviso de Abertura do Leilão de Swap Cambial {n}/2026</b>. O DEPIN informa a realização, nesta data, do leilão abaixo discriminado."
docs={
    "46405":doc(46405,"2026-12-01T14:30:14Z","Realização de leilão de Swap Cambial",abertura(371)),
    "46406":doc(46406,"2026-12-01T14:30:16Z","Realização de leilão de Swap Cambial",abertura(372)),
    "46407":doc(46407,"2026-12-01T14:47:09Z","Resultado de leilões de swap","Resultado do Leilão de Swap 371/2026. Foram aceitas 4 propostas. Resultado do Leilão de Swap 372/2026. Foram aceitas 5 propostas."),
    "46410":doc(46410,"2026-12-01T18:50:00Z","Oferta pública de swap","Anúncio para 02/12/2026."),
    "50001":[], "50002":{"conteudo":[None]},
}
original={"schemaVersion":1,"eventos":[{"id":"50001","fase":"resultado","publicadoEm":"2026-12-01T15:00:00Z"},{"id":"50002","fase":"abertura","publicadoEm":"2026-12-01T15:00:00Z"}],"cursor":["atom"],"janelaNaoConciliadaEm":None}
snap=copy.deepcopy(original)
swap["atualizar"](snap,{},agora,docs.__getitem__,normal)
assert not snap["leiloesRealizadosMes"]
assert {k:snap[k] for k in original} == original
for invalidos in (["46410"], ["46405"], ["50001"], ["50002"]):
    try:
        swap["recuperar"](snap,{},agora,docs.__getitem__,normal,invalidos)
    except ValueError:
        pass
    else:
        raise AssertionError(invalidos)
swap["recuperar"](snap,{},agora,docs.__getitem__,normal,["46405","46406","46407"])
assert {k:snap[k] for k in original} == original
assert sorted(x["leilao"] for x in snap["leiloesRealizadosMes"]) == ["371/2026","372/2026"]
assert all(x["dataLeilao"] == "2026-12-01" and x["comunicadoResultado"] == "46407" for x in snap["leiloesRealizadosMes"])
`
  const p = spawnPython(['-B','-c',py,script,base], { encoding: 'utf8' })
  assert.equal(p.status, 0, p.stderr)
})

test('entrada manual do workflow é validada antes de git/rede e repassada em argv', async () => {
  const { readFile } = await import('node:fs/promises')
  const yaml = await readFile(new URL('../../.github/workflows/swap-bcb.yml', import.meta.url), 'utf8')
  assert.ok(yaml.includes('SWAP_EVIDENCIA_IDS: $' + '{{ inputs.evidencia_ids }}'))
  const bloco = yaml.split('        run: |\n')[1]
  assert.doesNotMatch(bloco, /\$\{\{\s*inputs\./)
  assert.ok(bloco.includes(' --snapshot "$DST/swap-bcb.json" "${args[@]}"'))
  // Roda o trecho exato até a fronteira anterior ao git; nenhum acesso externo.
  const validacao = bloco.split('          export DST=')[0].replace(/^ {10}/gm, '')
  const run = (input, evento = 'workflow_dispatch', ref = 'refs/heads/padrao') => spawnSync('bash', ['-c',
    validacao + '\nif (( ${#args[@]} )); then printf "%s\\n" "${args[@]}"; fi',
  ], { encoding: 'utf8', env: { PATH: process.env.PATH, SWAP_EVIDENCIA_IDS: input, SWAP_DEFAULT_BRANCH: 'padrao', GITHUB_EVENT_NAME: evento, GITHUB_REF: ref } })
  assert.equal(run('', 'schedule').stdout, '')
  assert.equal(run('', 'schedule').status, 0)
  const ok = run('46405 46406 46407')
  assert.equal(ok.status, 0)
  assert.deepEqual(ok.stdout.trim().split('\n'), ['--recuperar-evidencia','46405','--recuperar-evidencia','46406','--recuperar-evidencia','46407'])
  assert.equal(run('46405 46406 46407 46408').status, 0)
  for (const val of ['1 2 3 4 5','12345678','46405;true','$(true)','46405\n46406','46405  46406',' 46405','46405 ']) {
    assert.equal(run(val).status, 2, JSON.stringify(val))
  }
  assert.equal(run('46405','schedule').status, 2)
  assert.equal(run('46405','workflow_dispatch','refs/heads/candidato').status, 2)
})
