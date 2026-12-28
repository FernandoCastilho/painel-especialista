// Memória do BNDES entre visitas (27/12/2026): aba, aparelho, datas, privacidade e limpeza.
import test from 'node:test'
import assert from 'node:assert/strict'
import { BNDES_VISITA_KEY, apagarVisita, guardarNaAba, guardarVisita, lerVisita, ondeEsta, retomarDatas } from '../src/bndesMemoria.js'
import { BNDES_GIRO_CENARIOS_KEY, FINAME_CENARIOS_KEY, carregarCenarios, salvarCenarios } from '../src/finameCenarios.js'
import { TLP_CENARIOS_KEY } from '../src/bndesProjecaoCenarios.js'

function guarda() {
  const loja = {}
  for (const [nome, fn] of Object.entries({ getItem: k => Object.hasOwn(loja, k) ? loja[k] : null, setItem: (k, v) => { loja[k] = String(v) }, removeItem: k => { delete loja[k] } }))
    Object.defineProperty(loja, nome, { value: fn, configurable: true })
  return loja
}
function navegador(t) {
  for (const nome of ['localStorage', 'sessionStorage']) {
    const antes = Object.getOwnPropertyDescriptor(globalThis, nome)
    Object.defineProperty(globalThis, nome, { configurable: true, writable: true, value: guarda() })
    t.after(() => antes ? Object.defineProperty(globalThis, nome, antes) : delete globalThis[nome])
  }
  return { novaAba() { globalThis.sessionStorage = guarda() } }
}
const cenario = extra => ({ prazo: '48', carencia: '3', custo: 'tfc', taxaManual: null, serieTfc: 'geral', setor: 'demais', ...extra })
const visita = extra => ({ produto: 'veiculos-onibus', dia: '2026-12-26', definida: '2026-12-26',
  form: { valorText: '2.500.000,00', partText: '100', bndesText: '1,25', agenteText: '3,00', tacText: '2.600,00', fgiText: '80', praca: 'BR', porte: 'mpme', liberacaoText: '2026-12-26', formalizacaoText: '' }, ...extra })
const finame = { cenarios: [cenario({ prazo: '120' }), cenario({ custo: 'tfb', carencia: '6', taxaManual: '10,5' })], escolhido: 1 }
const giro = { cenarios: [cenario({ custo: 'tfb', prazo: '24' })], escolhido: 0 }

test('fechar a aba e abrir de novo traz linha, valores e cada cenário', t => {
  const n = navegador(t), antes = visita()
  assert.equal(ondeEsta(lerVisita()), null, 'nada para lembrar, nada anunciado como salvo')
  salvarCenarios(finame)
  assert.equal(guardarVisita(antes), 'aparelho')
  n.novaAba()
  assert.deepEqual(lerVisita(), antes)
  assert.deepEqual(carregarCenarios(), finame)
  assert.equal(ondeEsta(lerVisita()), 'aparelho')
})

test('os cenários do Finame e os do BNDES Giro voltam, qualquer que seja a última linha usada', t => {
  const n = navegador(t)
  // "linha" diz em qual linha a taxa foi digitada: a tela só a mantém na mesma.
  const finameV = { ...finame, linha: 'veiculos-onibus' }
  salvarCenarios(finameV)
  guardarVisita(visita())
  salvarCenarios(giro, BNDES_GIRO_CENARIOS_KEY)
  guardarVisita(visita({ produto: 'bndes-giro' }))
  n.novaAba()
  assert.equal(lerVisita().produto, 'bndes-giro')
  assert.deepEqual([carregarCenarios(), carregarCenarios(BNDES_GIRO_CENARIOS_KEY)], [finameV, giro])
})

test('o slide só mostra a simulação que está na aba e não traz a de outra visita', t => {
  const n = navegador(t), materiais = visita({ produto: 'materiais' })
  salvarCenarios(finame)
  guardarVisita(materiais)
  assert.deepEqual(lerVisita({ slide: true }), materiais)
  n.novaAba()
  assert.equal(lerVisita({ slide: true }), null)
  assert.deepEqual(Object.keys(globalThis.sessionStorage), [], 'o slide não escreve na aba')
})

test('com duas abas, mexer no BNDES Giro em uma não devolve cenários velhos do Finame mudados na outra', t => {
  const n = navegador(t)
  salvarCenarios(finame)
  guardarVisita(visita())
  const abaB = globalThis.sessionStorage
  n.novaAba(); lerVisita()
  const novo = { cenarios: [cenario({ prazo: '72' })], escolhido: 0 }
  salvarCenarios(novo)
  guardarVisita(visita())
  globalThis.sessionStorage = abaB
  salvarCenarios(giro, BNDES_GIRO_CENARIOS_KEY)
  guardarVisita(visita({ produto: 'bndes-giro' }))
  n.novaAba(); lerVisita()
  assert.deepEqual([carregarCenarios(), carregarCenarios(BNDES_GIRO_CENARIOS_KEY)], [novo, giro])
})

test('cada aba recarrega a própria simulação, e abrir uma aba não regrava o aparelho', t => {
  const n = navegador(t)
  guardarVisita(visita())
  const abaA = globalThis.sessionStorage
  n.novaAba()
  const outra = visita({ produto: 'bndes-giro' })
  guardarVisita(outra)
  globalThis.sessionStorage = abaA
  assert.equal(lerVisita().produto, 'veiculos-onibus')
  guardarNaAba(lerVisita())
  n.novaAba()
  assert.equal(lerVisita().produto, 'bndes-giro')
})

test('a data que era do dia acompanha o dia; a escolhida fica, com o aviso de vencida', () => {
  const hoje = '2027-01-04'
  assert.deepEqual(retomarDatas(visita(), hoje), { liberacao: hoje, definida: hoje, dia: '2026-12-26', lembrado: '2026-12-26', mudou: true, guardada: '' })
  const escolhida = visita({ definida: '2026-12-20' })
  assert.deepEqual(retomarDatas(escolhida, hoje), { liberacao: '2026-12-26', definida: '2026-12-20', dia: '2026-12-26', lembrado: '2026-12-26', mudou: false, guardada: '2026-12-26' })
  const formalizada = visita()
  formalizada.form.formalizacaoText = '2026-12-20'
  assert.equal(retomarDatas(formalizada, hoje).liberacao, '2026-12-26')
  const futura = visita()
  futura.form.liberacaoText = '2027-02-10'
  assert.equal(retomarDatas(futura, hoje).liberacao, '2027-02-10')
  // Quem só abriu a tela começa em hoje, sem aviso.
  assert.deepEqual(retomarDatas(visita({ dia: '' }), hoje), { liberacao: hoje, definida: hoje, dia: '', lembrado: '', mudou: false, guardada: '' })
  assert.equal(retomarDatas(null, hoje).liberacao, hoje)
  assert.equal(retomarDatas(visita(), '2026-12-26').lembrado, '')
  // Alterada hoje com a data de ontem (tela aberta na virada do dia): a data muda, e o aviso aparece.
  const virada = retomarDatas(visita({ dia: hoje, definida: '2026-12-26' }), hoje)
  assert.deepEqual([virada.liberacao, virada.lembrado, virada.mudou], [hoje, '', true])
})

test('cópia de antes de 27/12: valores voltam, a data não muda sozinha e a cópia antiga sai na primeira alteração', t => {
  navegador(t)
  globalThis.localStorage.setItem('painel-finame-form-materiais', JSON.stringify({ valorText: '777.000,00', liberacaoText: '2026-12-16' }))
  globalThis.localStorage.setItem('painel-finame-form-bndes-giro', '{}')
  const antiga = lerVisita()
  assert.equal(antiga.produto, 'materiais')
  assert.equal(antiga.form.valorText, '777.000,00')
  assert.deepEqual(retomarDatas(antiga, '2027-01-04'), { liberacao: '2026-12-16', definida: '', dia: '', lembrado: '', mudou: false, guardada: '2026-12-16' })
  guardarVisita(visita())
  assert.deepEqual(Object.keys(globalThis.localStorage), [BNDES_VISITA_KEY])
})

test('texto livre não vai para o aparelho; na aba ele continua', t => {
  const n = navegador(t), com = visita()
  com.form.agenteText = 'Padaria do João'
  salvarCenarios({ ...finame, cenarios: [cenario({ taxaManual: 'João' }), finame.cenarios[1]] })
  guardarVisita(com)
  assert.doesNotMatch(JSON.stringify(globalThis.localStorage), /João/)
  assert.match(JSON.stringify(globalThis.sessionStorage), /João/)
  n.novaAba()
  const volta = lerVisita()
  assert.equal(volta.form.agenteText, '')
  // A taxa que não é número volta vazia, para ser corrigida; não vira a taxa do Painel sem avisar.
  assert.deepEqual(carregarCenarios().cenarios.map(c => c.taxaManual), ['', '10,5'])
})

test('Nova visita apaga a aba e o aparelho e não toca no resto', t => {
  navegador(t)
  guardarVisita(visita())
  for (const chave of [FINAME_CENARIOS_KEY, BNDES_GIRO_CENARIOS_KEY, TLP_CENARIOS_KEY]) globalThis.sessionStorage.setItem(chave, '{}')
  globalThis.localStorage.setItem('painel-finame-form-materiais', '{}')
  globalThis.localStorage.setItem('giro.book.v3', '{}')
  apagarVisita()
  assert.deepEqual(Object.keys(globalThis.sessionStorage), [])
  assert.deepEqual(Object.keys(globalThis.localStorage), ['giro.book.v3'])
  assert.equal(lerVisita(), null)
})

test('sem espaço, a simulação antiga não volta como se fosse a última; sem armazenamento, nada quebra', t => {
  const n = navegador(t)
  guardarVisita(visita())
  Object.defineProperty(globalThis.localStorage, 'setItem', { value: () => { throw new Error('cheio') } })
  assert.equal(guardarVisita(visita({ dia: '2026-12-27' })), 'aba')
  n.novaAba()
  assert.equal(lerVisita(), null)
  globalThis.localStorage = globalThis.sessionStorage = null
  assert.equal(guardarVisita(visita()), '')
  assert.equal(lerVisita(), null)
  apagarVisita()
})

test('dado estragado não impede a tela de abrir, e cenário com campo vazio volta para ser corrigido', t => {
  navegador(t)
  for (const ruim of ['{', '[]', '7', '{"form":3,"grades":{"painel-finame-cenarios":{"cenarios":[null,7,{}]}},"dia":{},"produto":5}']) {
    globalThis.localStorage.setItem(BNDES_VISITA_KEY, ruim)
    const lida = lerVisita()
    assert.ok(lida === null || (carregarCenarios() === null && lida.dia === '' && lida.produto === ''))
    assert.equal(retomarDatas(lida, '2027-01-04').liberacao, '2027-01-04')
  }
  salvarCenarios({ cenarios: [cenario({ prazo: '' }), cenario({ prazo: '200' }), cenario({ prazo: '1e9' })], escolhido: 9 })
  assert.deepEqual(carregarCenarios(), { cenarios: [cenario({ prazo: '' }), cenario({ prazo: '200' })], escolhido: 0 })
})
