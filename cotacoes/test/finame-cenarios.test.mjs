// Grade de cenários do BNDES Finame (11/12/2026): vários prazos, carências e custos financeiros de uma vez,
// lado a lado. Cada cenário é uma chamada do motor (simular / simularPos) com a mesma base da operação e os
// seus próprios prazo, carência e custo; aqui fica provado que a grade compara, escolhe e valida sem mudar a conta.
import test from 'node:test'
import assert from 'node:assert/strict'
import { periodos30Datas, simular, taxaFinal, vencimentoDia15 } from '../src/finameMateriais.js'
import { simularPos } from '../src/finamePosFixado.js'
import { finameCet, finameFundingOptionsDo, finameSimulationParams, isFinamePos } from '../src/finameFunding.js'
import { adicionarCenario, calcularCenarios, carregarCenarios, cenarioDaDemanda, cenarioParaDemanda, escolherCenario,
  estadoInicialCenarios, custoFixoDoCenario, melhorCet, primeiraParcela, produtoDoCenario, removerCenario, salvarCenarios,
  taxaBndesDoCenario } from '../src/finameCenarios.js'
import { finameGradeTexto } from '../src/bndesEml.js'

// Base da operação (mockup aprovado): R$ 1.000.000,00, 100%, liberação 11/12/2026, MPME, trimestral,
// BNDES 1,25%, spread 3,00%, TAC R$ 2.600,00, FGI desligado, SAC. Cotações fixas do painel.
const LIBERACAO = new Date(2026, 11, 11)
const TAXAS = { tfc: 10.50, tfb: 11.20, tlp: 5.00, lcd: 1.00, tfbd: 6.00, cf: 8, pre5: 12.00, pre3: 11.00 }
const TRAJETORIAS = {
  tlp: [4.5, 4.0, 3.8, 3.5, 3.5].map((valor, i) => ({ ano: 2026 + i, valor })),
  lcd: [15, 13.5, 12, 11, 10.5].map((valor, i) => ({ ano: 2026 + i, valor })),
  tfbd: [5.4, 5.5, 5.6, 5.7, 5.8].map((valor, i) => ({ ano: 2026 + i, valor })),
}
const OPCOES_MATERIAIS = [...finameFundingOptionsDo('materiais').map(option => option.id), 'cf']
const contexto = (extra = {}) => ({ produto: 'materiais', porte: 'mpme', periodicidade: 3, opcoes: OPCOES_MATERIAIS, ...extra })

// Mesmo simularPara do componente, com as cotações fixas: taxa manual do cenário ou a cotação; Brasil Soberano
// com o perfil do programa (taxa do BNDES 1,5%) e o custo fixo (8% demais / 3% AIT).
const simularCom = ({ fgiPct = null, taxaBndes = 1.25, taxaAgente = 3, produto = 'materiais' } = {}) => (cenario, indice) => {
  const prazo = Number(cenario.prazo)
  const carencia = Number(cenario.carencia)
  const taxa = cenario.taxaManual != null ? Number(String(cenario.taxaManual).replace(',', '.')) : (custoFixoDoCenario(cenario) ?? TAXAS[cenario.custo])
  const taxaBndesC = taxaBndesDoCenario(cenario, produto, 'mpme', taxaBndes)
  const produtoC = produtoDoCenario(cenario, produto)
  const periodos = periodos30Datas(LIBERACAO, vencimentoDia15(LIBERACAO, prazo, {}, ['BR'], LIBERACAO))
  const fgi = fgiPct == null ? null : { percentual: fgiPct, incorporar: false, periodos }
  const params = finameSimulationParams({ valor: 1000000, participacao: 100, prazo, carencia, custo: cenario.custo,
    custoFinanceiro: taxa, ipca: 0, taxaBndes: taxaBndesC, taxaAgente, periodicidade: 3, dataLiberacao: LIBERACAO,
    feriados: {}, calendarios: ['BR'], dataFormalizacao: LIBERACAO, produto: produtoC, tac: 2600, fgi })
  const result = isFinamePos(cenario.custo)
    ? simularPos({ custo: cenario.custo, valor: params.valor, participacao: 100, prazo, carencia, taxaFixa: taxa,
      taxaBndes: taxaBndesC, taxaAgente, trajetoria: TRAJETORIAS[cenario.custo], cambioInicial: 5.4, periodicidade: 3,
      composicao: 'capitalizada', tac: params.tac, fgi: params.fgi, dataLiberacao: LIBERACAO, feriados: {},
      calendarios: ['BR'], dataFormalizacao: LIBERACAO, produto: produtoC })
    : simular({ ...params, custo: cenario.custo, custoFinanceiro: taxa })
  return result.ok ? { ok: true, result, cet: finameCet(result, LIBERACAO, {}, ['BR']) } : { ok: false, error: result.erros?.[0] }
}
const calcular = (cenarios, extra = {}) => calcularCenarios({ cenarios, contexto: contexto(extra), simularCenario: simularCom(extra) })
const cenario = (patch = {}) => ({ prazo: '48', carencia: '3', custo: 'tfc', taxaManual: null, serieTfc: 'geral', setor: 'demais', ...patch })

test('começa com 1 cenário, o comportamento atual, e o "+" inclui cenários novos copiando o último', () => {
  const estado = estadoInicialCenarios(cenarioDaDemanda({ prazo: '48', carencia: '3', custo: 'tfc' }))
  assert.deepEqual(estado.cenarios, [cenario()])
  assert.equal(estado.escolhido, 0)
  const dois = adicionarCenario(estado)
  const tres = adicionarCenario(dois)
  assert.equal(tres.cenarios.length, 3)
  assert.deepEqual(tres.cenarios[2], tres.cenarios[1])
})

test('N cenários: cada coluna calcula com o seu prazo e custo, e os totais diferem', () => {
  const itens = calcular([cenario(), cenario({ prazo: '60', carencia: '6', custo: 'tfb' }), cenario({ prazo: '84', carencia: '12' })])
  assert.equal(itens.length, 3)
  assert.ok(itens.every(item => item.ok), itens.map(item => item.error).join('; '))
  // Uma parcela por mês do prazo, carência incluída; 1ª parcela é a maior no SAC.
  assert.deepEqual(itens.map(item => item.result.parcelas.length), [48, 60, 84])
  assert.equal(primeiraParcela(itens[0]), itens[0].result.primeiraParcela)
  assert.ok(primeiraParcela(itens[0]) > itens[0].result.ultimaParcela)
  // Totais diferentes: prazo maior e custo maior custam mais.
  assert.ok(itens[1].result.total > itens[0].result.total)
  assert.ok(itens[2].result.total > itens[1].result.total)
  assert.ok(itens.every(item => Number.isFinite(item.cet?.anual)), 'CET estimado em todas as colunas')
})

test('melhor CET: TFC 10,50% vence TFB 11,20% no mesmo prazo; null quando nada calcula', () => {
  const itens = calcular([cenario(), cenario({ custo: 'tfb' })])
  assert.ok(itens[0].cet.anual < itens[1].cet.anual)
  assert.equal(melhorCet(itens), 0)
  assert.equal(melhorCet([{ ok: false }, { ok: false }]), null)
})

test('carregar cenário na visão única: prazo, carência, custo e taxa da coluna vão para a demanda', () => {
  const estado = { cenarios: [cenario(), cenario({ prazo: '60', carencia: '6', custo: 'tfb', taxaManual: '11,20' })], escolhido: 0, cliente: { nome: '', empresa: '', email: '' } }
  const escolhido = escolherCenario(estado, 1)
  assert.equal(escolhido.escolhido, 1)
  assert.deepEqual(cenarioParaDemanda(escolhido.cenarios[1]), { prazo: '60', carencia: '6', custo: 'tfb', taxaManual: '11,20', serieTfc: 'geral', setor: 'demais' })
  assert.deepEqual(cenarioDaDemanda({ prazo: '48', carencia: '3', custo: 'tfc' }), cenario())
})

test('tirar cenário: mínimo 1, e o escolhido acompanha a remoção', () => {
  const um = estadoInicialCenarios(cenarioDaDemanda({ prazo: '48', carencia: '3', custo: 'tfc' }))
  assert.equal(removerCenario(um, 0), um, 'com um só cenário, nada muda')
  const tres = { cenarios: [cenario(), cenario({ prazo: '60' }), cenario({ prazo: '84' })], escolhido: 2, cliente: { nome: '', empresa: '', email: '' } }
  const semMeio = removerCenario(tres, 1)
  assert.equal(semMeio.cenarios.length, 2)
  assert.equal(semMeio.escolhido, 1, 'o escolhido era o 3º e virou o 2º')
  const semEscolhido = removerCenario(tres, 2)
  assert.equal(semEscolhido.escolhido, 1, 'tirou o escolhido: fica o último que sobrou')
  assert.equal(removerCenario(tres, 9), tres, 'índice fora da grade não muda nada')
})

test('limites por linha e por custo: prazo, carência e Pré 3 validados antes do motor', () => {
  const erros = itens => itens.map(item => item.error)
  assert.match(erros(calcular([cenario({ prazo: '85' })]))[0], /Prazo de 1 a 84 meses/)
  assert.match(erros(calcular([cenario({ prazo: '121', custo: 'tfb' })], { produto: 'bk-maquinas', opcoes: finameFundingOptionsDo('bk-maquinas').map(o => o.id) }))[0], /Prazo de 1 a 120 meses/)
  assert.match(erros(calcular([cenario({ prazo: '61', custo: 'cf' })]))[0], /Prazo de 1 a 60 meses/)
  assert.match(erros(calcular([cenario({ carencia: '13' })]))[0], /Carência de 0 a 12 meses/)
  assert.ok(calcular([cenario({ carencia: '13', custo: 'tlp' })])[0].ok, 'pós-fixado vai até 24 de carência')
  assert.match(erros(calcular([cenario({ prazo: '48', carencia: '48' })]))[0], /menor que o prazo/)
  assert.match(erros(calcular([cenario({ custo: 'pre3' })], { produto: 'bk-maquinas', porte: 'grande', opcoes: finameFundingOptionsDo('bk-maquinas').map(o => o.id) }))[0], /Pré 3 vale só para micro, pequenas e médias empresas/)
  const veiculos = { produto: 'veiculos-onibus', opcoes: finameFundingOptionsDo('veiculos-onibus').map(o => o.id) }
  assert.match(erros(calcular([cenario({ prazo: '60', serieTfc: 'C25' })], veiculos))[0], /C25 e C26/)
  assert.ok(calcular([cenario({ prazo: '120', serieTfc: 'C25' })], veiculos)[0].ok, 'C25 vale com prazo acima de 60 meses')
})

test('Brasil Soberano: custo fixo 8% demais / 3% AIT, com a taxa do BNDES do programa (1,5%)', () => {
  const [demais, ait] = calcular([cenario({ custo: 'cf' }), cenario({ custo: 'cf', setor: 'ait' })])
  assert.ok(demais.ok && ait.ok, [demais.error, ait.error].join('; '))
  // Taxa final composta: (1 + custo) × (1 + BNDES 1,5%) × (1 + spread 3%) − 1.
  assert.ok(Math.abs(demais.result.taxa - taxaFinal(8, 1.5, 3)) < 0.01, `taxa demais: ${demais.result.taxa}`)
  assert.ok(Math.abs(ait.result.taxa - taxaFinal(3, 1.5, 3)) < 0.01, `taxa AIT: ${ait.result.taxa}`)
  assert.ok(demais.result.taxa > ait.result.taxa)
  assert.ok(demais.cet.anual > ait.cet.anual, 'menor custo fixo, menor CET')
})

test('pós-fixados com Focus compartilhada: TLP e LCD calculam, com CET estimado e CET da parte fixa', () => {
  const itens = calcular([cenario({ custo: 'tlp' }), cenario({ custo: 'lcd' })])
  assert.ok(itens.every(item => item.ok), itens.map(item => item.error).join('; '))
  assert.ok(itens.every(item => Number.isFinite(item.cet?.anual)), 'CET estimado nas duas colunas')
  assert.ok(itens.every(item => item.result.cetFixo !== undefined), 'CET da parte fixa (Res. CMN 4.881/2020, art. 5º)')
  assert.ok(itens.every(item => item.result.indice), 'índice projetado do Focus na coluna')
  assert.equal(typeof melhorCet(itens), 'number', 'o selo segue o CET estimado')
})

test('FGI: sem garantia não há ECG; com garantia o ECG entra no total e varia com o prazo', () => {
  const sem = calcular([cenario()])[0]
  assert.equal(sem.result.fgi, null)
  const [curto, longo] = calcular([cenario(), cenario({ prazo: '84' })], { fgiPct: 80 })
  assert.ok(curto.ok && longo.ok, [curto.error, longo.error].join('; '))
  assert.ok(curto.result.fgi.ecg > 0 && longo.result.fgi.ecg > 0)
  assert.notEqual(curto.result.fgi.ecg, longo.result.fgi.ecg, 'o ECG muda com o prazo (P em períodos de 30 dias)')
  // O total com FGI é o total sem FGI mais o ECG à vista, centavo a centavo.
  assert.equal(Math.round((curto.result.total - sem.result.total) * 100), Math.round(curto.result.fgi.ecg * 100))
  assert.equal(Math.round((longo.result.total - calcular([cenario({ prazo: '84' })])[0].result.total) * 100), Math.round(longo.result.fgi.ecg * 100))
})

test('IOF sempre zero e sem seletor: nenhuma coluna paga IOF e o cenário não tem campo de IOF', () => {
  const itens = calcular([cenario(), cenario({ custo: 'tlp' }), cenario({ custo: 'cf' })])
  assert.ok(itens.every(item => item.ok), itens.map(item => item.error).join('; '))
  assert.ok(itens.every(item => item.result.iof === 0), 'IOF zero em todas as colunas')
  assert.ok(itens.every(item => !('iof' in item.cenario)), 'o cenário não tem campo de IOF')
})

test('grade em texto: linhas por atributo, colunas lado a lado, marcadores de menor CET e recomendado', () => {
  const itens = calcular([cenario(), cenario({ custo: 'tfb' })])
  const lista = itens.filter(item => item.ok).map(item => ({ ...item.result, numero: item.numero,
    prazo: Number(item.cenario.prazo), carencia: Number(item.cenario.carencia), custo: item.cenario.custo,
    custoFinanceiro: TAXAS[item.cenario.custo], cet: item.cet?.anual }))
  const linhas = finameGradeTexto(lista, 1, melhorCet(itens))
  assert.ok(linhas.some(l => l.startsWith('Prazo: 48 meses | 48 meses')))
  assert.ok(linhas.some(l => l.startsWith('Custo financeiro: TFC 10,50% a.a. | TFB 11,20% a.a.')))
  assert.ok(linhas.some(l => l.includes('Cenário 1: menor CET') && l.includes('Cenário 2: recomendado')))
  const comFgi = calcular([cenario()], { fgiPct: 80 })[0]
  const linhasFgi = finameGradeTexto([{ ...comFgi.result, numero: 1, prazo: 48, carencia: 3, custo: 'tfc', custoFinanceiro: 10.50, cet: comFgi.cet?.anual }], 0, 0)
  assert.ok(linhasFgi.some(l => l.startsWith('ECG à vista:')), 'a linha ECG só aparece com FGI ligado')
})

test('sem armazenamento na sessão, carregar devolve null e salvar não quebra', () => {
  assert.equal(typeof globalThis.sessionStorage, 'undefined')
  assert.equal(carregarCenarios(), null)
  salvarCenarios(estadoInicialCenarios(cenarioDaDemanda({ prazo: '48', carencia: '3', custo: 'tfc' })))
  assert.equal(carregarCenarios(), null)
})
