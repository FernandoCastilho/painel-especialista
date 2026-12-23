import test from 'node:test'
import assert from 'node:assert/strict'
import { simular, REGRAS_BK } from '../src/finameMateriais.js'
import { creditEmlConteudo } from '../src/creditEml.js'
import { NECESSIDADES } from '../src/arvoreCredito.js'
import { MODALITIES, evaluateColumn, initialShared, newColumn } from '../src/creditModalities.js'
import {
  CAMPOS, CHAVE, MAIS_COMUNS, MAX_GUARDADAS, alternarLinha, calcularJornada, calcularLinha, camposDaLinha, erroDaEtapa, erroDoApelido, folhaDaJornada, guardar, gravar, lerGravado,
  linhasEscolhidas, ressalvas, mudar, mudarTaxa, nomeNecessidade, novaJornada, perguntasDaEmpresa, referencias, sanear, temConta, valoresDaLinha,
} from '../src/jornadaCredito.js'

const HOJE = '2026-12-23'
const caso = extra => ({ ...novaJornada(), necessidade: 'gap-caixa', valor: '1.000.000,00', prazo: '24', receita: '50.000.000,00', uf: 'SP', ...extra })
const com = (j, linha, taxas) => Object.entries(taxas).reduce((a, [k, v]) => mudarTaxa(a, linha, k, v, HOJE), j)
const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }

test('as necessidades dos botões existem e aparecem sem o código interno', () => {
  for (const id of MAIS_COMUNS) assert.ok(NECESSIDADES.some(n => n.id === id), id)
  for (const n of NECESSIDADES) assert.doesNotMatch(nomeNecessidade(n), /\(N\d/)
})

test('todo campo pedido existe na coluna do Comparador e taxa de exemplo nunca entra sozinha', () => {
  for (const [modalidade, campos] of Object.entries(CAMPOS)) {
    assert.ok(MODALITIES.some(m => m.id === modalidade), modalidade)
    for (const c of campos) assert.ok(c.id in newColumn(modalidade), `${modalidade}.${c.id}`)
  }
  for (const id of ['giro', 'finame', 'finame-materiais', '4131', 'finimp', 'conta-garantida', 'desconto']) {
    const valores = valoresDaLinha(id)
    assert.ok(camposDaLinha(id).some(c => c.vazio))
    for (const c of camposDaLinha(id).filter(x => x.vazio)) assert.equal(valores[c.id], '')
    assert.equal(calcularLinha(caso(), id, HOJE).estado, 'falta', id)
  }
})

test('os números são exatamente os do Comparador', () => {
  const comum = { ...initialShared(HOJE, '1.000.000,00'), term: '24', grace: '0', system: 'price' }
  const iguais = (linha, taxas, coluna, ctx = {}) => {
    const meu = calcularLinha(com(caso(), linha, taxas), linha, HOJE)
    assert.equal(meu.estado, 'ok', meu.erro ?? String(meu.faltam))
    const ref = evaluateColumn(coluna, comum, ctx)
    for (const k of ['total', 'cost', 'net', 'cet', 'firstPayment', 'iof', 'lastDate']) assert.equal(meu.r[k], ref[k], `${linha}.${k}`)
    assert.deepEqual(meu.r.rows, ref.rows)
  }
  iguais('giro', { rate: '1,80' }, { ...newColumn('giro-pre'), rate: '1,80', system: 'price' })
  iguais('finame', { bCost: '11,20', bAgent: '4,00' }, { ...newColumn('bndes'), bCost: '11,20', bAgent: '4,00', bIof: 'zero', system: 'sac', bPorte: 'mpme' }, { produto: 'bk-maquinas' })
  iguais('finame-materiais', { bCost: '11,20', bAgent: '4,00' }, { ...newColumn('bndes'), bCost: '11,20', bAgent: '4,00', bIof: 'zero', system: 'sac', bPorte: 'mpme' })
})

test('BNDES sem faturamento não supõe porte; linha sem conta não ganha número', () => {
  const r = calcularLinha(com(caso({ receita: '' }), 'finame', { bCost: '11,00', bAgent: '4,00' }), 'finame', HOJE)
  assert.deepEqual([r.estado, r.faltam], ['falta', ['Faturamento anual (tela 3)']])
  assert.equal(temConta('cpr'), false)
  assert.equal(calcularLinha(caso(), 'cpr', HOJE).estado, 'sem-conta')
})

test('trocar necessidade, valor ou prazo zera as confirmações, como na Árvore', () => {
  const j = caso({ triagem: { caixa: 'sim', alavancagem: 'sim', repagamento: 'sim' }, respostas: { deficitCurto: 'sim' } })
  assert.deepEqual(mudar(j, 'prazo', '36').triagem, { caixa: 'sim', alavancagem: 'sim', repagamento: '' })
  assert.equal(mudar(j, 'prazo', '24'), j)
  const outra = mudar(j, 'necessidade', 'maquina-importada')
  assert.deepEqual([outra.triagem, outra.respostas, outra.selecionadas], [{}, {}, null])
})

test('cada tela só avança com o necessário', () => {
  assert.equal(erroDaEtapa(novaJornada(), 0).campo, 'necessidade')
  assert.equal(erroDaEtapa(caso({ valor: '' }), 1).campo, 'valor')
  assert.equal(erroDaEtapa(caso({ prazo: 'x' }), 1).campo, 'prazo')
  assert.equal(erroDaEtapa(caso({ carencia: '24' }), 1).campo, 'carencia')
  assert.equal(erroDaEtapa(caso(), 1), null)
  assert.equal(erroDaEtapa(caso({ selecionadas: [] }), 3).campo, 'linhas')
})

test('em toda necessidade há resultado coerente e as perguntas seguem a folha', () => {
  for (const n of NECESSIDADES) {
    const j = caso({ necessidade: n.id }), folha = folhaDaJornada(j), p = perguntasDaEmpresa(j)
    assert.equal(p.triagem, folha.ordem.includes('4131'), n.id)
    assert.equal(calcularJornada(j, HOJE).length, folha.frenteCliente.length, n.id)
    assert.ok(linhasEscolhidas(j).every(op => !op.soPreparo), n.id)
  }
})

test('marcar e desmarcar linhas; linha que saiu da folha sai da comparação', () => {
  const j = caso(), [primeira] = linhasEscolhidas(j)
  const sem = alternarLinha(j, primeira.id)
  assert.ok(!linhasEscolhidas(sem).some(op => op.id === primeira.id))
  assert.ok(linhasEscolhidas(alternarLinha(sem, primeira.id)).some(op => op.id === primeira.id))
  assert.deepEqual(linhasEscolhidas({ ...j, selecionadas: ['4131'] }), [])
})

test('referências só com dado real', () => {
  assert.deepEqual(referencias(caso(), {}), { cambio: {} })
  assert.equal(referencias(caso(), { quotes: { USD: { bid: 5.1234, timestamp: Date.UTC(2026, 11, 23, 15) } } }).cambio.USD.valor, '5,1234')
})

test('gravação: só apelido, sem dado sensível, sem nome da capa, e nunca apaga sozinha', () => {
  assert.ok(erroDoApelido('')); assert.ok(erroDoApelido('12.345.678/0001-95')); assert.ok(erroDoApelido('a@b.com.br'))
  assert.equal(erroDoApelido('Padaria azul'), null)
  const s = memoria(), j = com(caso({ apelido: 'Padaria azul', }), 'giro', { rate: '1,80' })
  assert.equal(gravar({ atual: j, guardadas: guardar([], j, HOJE) }, s), true)
  assert.deepEqual(lerGravado(s).atual, j)
  assert.deepEqual(lerGravado(s).guardadas[0], { em: HOJE, jornada: j })
  assert.equal(guardar([{ em: HOJE, jornada: j }], { ...j, apelido: 'padaria AZUL ' }, HOJE).length, 1)
  assert.equal(guardar(Array.from({ length: MAX_GUARDADAS }, (_, i) => ({ em: HOJE, jornada: caso({ apelido: `s${i}` }) })), j, HOJE), null)
  assert.equal(gravar({}, { setItem() { throw new Error('cheio') } }), false)
  s.setItem(CHAVE, '{quebrado'); assert.deepEqual(lerGravado(s), { atual: novaJornada(), guardadas: [] })
  const sujo = sanear({ necessidade: 'x', apelido: '123.456.789-09', capa: 'Nome', valor: '<b>', selecionadas: ['x', 'giro'], taxas: { giro: { rate: 3, x: 'y' } }, blocos: 'z' })
  assert.deepEqual([sujo.necessidade, sujo.apelido, sujo.capa, sujo.valor, sujo.selecionadas, sujo.taxas], ['', '', undefined, '', ['giro'], { giro: {} }])
})

test('Finame de máquina usa prazo e taxa do próprio produto, iguais aos da calculadora do Finame', () => {
  const j = com(caso({ necessidade: 'maquina-nacional', prazo: '120', uf: 'BA' }), 'finame', { bCost: '11,20', bAgent: '4,00' })
  const meu = calcularLinha(j, 'finame', HOJE)
  assert.equal(meu.estado, 'ok', meu.erro)
  const sim = simular({ valor: 1e6, prazo: 120, carencia: 0, custo: 'tfb', custoFinanceiro: 11.2, taxaBndes: REGRAS_BK.taxaBndes['mpme-nne'], taxaAgente: 4, sistema: 'sac', composicao: 'capitalizada', dataLiberacao: new Date(`${HOJE}T12:00:00Z`), produto: 'bk-maquinas' })
  assert.ok(sim.ok)
  assert.equal(meu.r.finalRate, sim.taxa)
  assert.ok(Math.abs(meu.r.total - sim.parcelas.reduce((t, p) => t + p.parcela, 0)) < 0.01)
  assert.equal(calcularLinha({ ...j, prazo: '121' }, 'finame', HOJE).estado, 'erro')
})

test('Finame de máquina: a taxa do BNDES segue a região, também na grande empresa, e o aviso acompanha', () => {
  const linha = extra => calcularLinha(com(caso({ necessidade: 'maquina-nacional', prazo: '60', carencia: '6', ...extra }), 'finame', { bCost: '11,87', bAgent: '3,00' }), 'finame', HOJE)
  const final = taxa => ((1.1187 * (1 + taxa / 100) * 1.03) - 1) * 100
  for (const [receita, uf, taxa] of [['400.000.000,00', 'BA', 0.75], ['400.000.000,00', 'SP', 0.95], ['30.000.000,00', 'BA', 0.75], ['30.000.000,00', '', 0.95]]) {
    const { r } = linha({ receita, uf })
    assert.ok(Math.abs(r.finalRate - final(taxa)) < 1e-9, `${receita} ${uf}`)
    assert.match(r.notes[0], new RegExp(`^Taxa do BNDES de ${String(taxa).replace('.', ',')}%.*Caminhão e ônibus`))
    assert.equal(r.notes[0].includes('estado não informado'), uf === '')
    assert.match(r.graceNote, /juros pagos todo mês/)
  }
})

test('sem número onde o valor ou a regra não serve: reembolso no alongamento e Giro BNDES', () => {
  const j = caso({ necessidade: 'alongar-divida', notasFiname: true })
  assert.equal(calcularLinha(j, 'finame-materiais', HOJE).estado, 'sem-conta')
  assert.equal(calcularLinha(j, 'giro-bndes', HOJE).estado, 'sem-conta')
})

test('ressalvas acompanham o número na tela e no e-mail', () => {
  const j = com(caso({ necessidade: 'materia-prima-importada', prazo: '6', importa: true, selecionadas: ['finimp'] }), 'finimp', { fRate: '6,00', fFx: '5,20' })
  const [x] = calcularJornada(j, HOJE)
  assert.equal(x.estado, 'ok', x.erro)
  assert.match(ressalvas(x).join(' '), /c[âa]mbio/i)
  const giro = calcularLinha(com(caso({ carencia: '6' }), 'giro', { rate: '1,80' }), 'giro', HOJE)
  assert.match(ressalvas({ ...giro, op: { avisosPerfil: [] } }).join(' '), /Carência capitalizada/)
  assert.match(creditEmlConteudo({ results: [x.r], contexto: { observacoes: ['Aviso de teste'] } }).html, /Aviso de teste/)
})

test('moeda trocada limpa as taxas dela; data das taxas é por linha; faturamento inválido avisa', () => {
  let j = com(caso(), 'finimp', { fRate: '6,00', fFx: '5,20' })
  j = mudarTaxa({ ...j, taxasEm: { giro: '2026-12-01', finimp: '2026-12-01' } }, 'finimp', 'fCurrency', 'EUR', HOJE)
  assert.deepEqual([j.taxas.finimp.fRate, j.taxas.finimp.fFx, j.taxasEm], ['', '', { giro: '2026-12-01', finimp: HOJE }])
  assert.equal(erroDaEtapa(caso({ receita: '400,000,000' }), 2).campo, 'receita')
  assert.equal(erroDaEtapa(caso({ receita: '' }), 2), null)
})

test('CNPJ digitado como apelido não chega à gravação, em nenhum formato', () => {
  for (const apelido of ['12.345.678/0001-95', '12345678/0001-95', '12.ABC.345/01DE-35', '(15) 99999 9999']) {
    const s = memoria()
    gravar({ atual: caso({ apelido }), guardadas: [] }, s)
    assert.ok(erroDoApelido(apelido)); assert.ok(!s.getItem(CHAVE).includes(apelido), apelido)
  }
})
