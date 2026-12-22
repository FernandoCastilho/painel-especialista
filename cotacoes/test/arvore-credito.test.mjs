import test from 'node:test'
import { withCalcBack } from './helpers/calcBack.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { transform } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as ac from '../src/arvoreCredito.js'
import { CALCULATOR_CATALOG } from '../src/calculatorGroups.js'

const require = createRequire(import.meta.url)
const ids = (lista) => lista.map((o) => o.id)
// Triagem da 4131 confirmada (vale em todas as necessidades desde 21/11/2026).
const OK4131 = { alongamento: { caixa: true, alavancagem: true, repagamento: true } }

test('as oito folhas confirmadas por Fernando seguem a ordem combinada em 18/11/2026', () => {
  const ordem = Object.fromEntries(ac.NECESSIDADES.slice(0, 8).map((n) => [n.id, n.ordem.slice(0, 3)]))
  assert.ok(ac.NECESSIDADES.slice(0, 8).every((n) => n.confirmada))
  assert.deepEqual(ordem, {
    'gap-caixa': ['4131', 'finame-materiais', 'cpr'],
    'maquina-importada': ['4131', 'finimp', 'cpr'],
    'maquina-nacional': ['finame', '4131', 'giro'],
    'materia-prima-importada': ['finimp', '4131', 'giro'],
    exportacao: ['acc-ace', 'exim-pre', 'nce'],
    dividendos: ['4131', 'giro', 'giro-bndes'],
    'compra-empresa': ['4131', 'giro', 'nota-comercial'],
    'estoque-nacional': ['finame-materiais', '4131', 'cpr'],
  })
  for (const n of ac.NECESSIDADES) for (const id of n.ordem) assert.ok(ac.OPERACOES[id], `${n.id}: ${id}`)
})

test('mostra no máximo três e explica o que saiu', () => {
  const f = ac.montarFolha({ ...OK4131, necessidade: 'gap-caixa', valor: 2_000_000, prazoMeses: 6, garantias: ['duplicatas'], cnae: '4744001' })
  assert.deepEqual(ids(f.frente), ['4131', 'conta-garantida', 'desconto'])
  assert.deepEqual(ids(f.outras), ['giro-bndes'])
  assert.deepEqual(ids(f.sairam), ['finame-materiais', 'cpr', 'giro'])
  assert.match(f.sairam[0].motivo, /notas de compra/)
  assert.match(f.sairam[1].motivo, /CNAE/)
})

test('gap de caixa: prazo acima de 12 meses tira Conta Garantida e desconto; notas e CNAE trazem Finame e CPR', () => {
  const f = ac.montarFolha({ ...OK4131, necessidade: 'gap-caixa', valor: 3_000_000, prazoMeses: 36, receitaAnual: 40_000_000, garantias: ['duplicatas'], cnae: '1011201', notasFiname: true, notasCpr: true })
  assert.deepEqual(ids(f.frente), ['4131', 'finame-materiais', 'cpr'])
  assert.ok(f.sairam.some((o) => o.id === 'conta-garantida' && /12 meses/.test(o.motivo)))
  assert.ok(f.sairam.some((o) => o.id === 'desconto'))
})

test('CPR: microempresa sai da folha com motivo neutro, sem expor política interna', () => {
  const f = ac.montarFolha({ necessidade: 'estoque-nacional', receitaAnual: 300_000, cnae: '0115600', notasCpr: true })
  const cpr = f.sairam.find((o) => o.id === 'cpr')
  assert.match(cpr.motivo, /confirme se a instituição opera CPR/)
  assert.doesNotMatch(JSON.stringify(f), /regra do banco|prática do banco|banco trabalha com 11/)
  assert.equal(cpr.fontes.find((x) => /CNAE/.test(x.nome)).marca, 'nc')
  assert.equal(ac.porteBndes(360_000), 'micro')
  assert.equal(ac.porteBndes(360_001), 'pequena')
  assert.equal(ac.porteBndes(300_000_001), 'grande')
  assert.equal(ac.cnaeCpr('20.13-4-01'), true)
  assert.equal(ac.cnaeCpr('4744-0/01'), false)
})

test('regime tributário: aviso do NDF no Presumido e no Simples, não no Real', () => {
  const aviso = (regime) => ac.montarFolha({ ...OK4131, necessidade: 'compra-empresa', regime, prazoMeses: 48 }).frente[0].avisosPerfil.join(' ')
  assert.match(aviso('presumido'), /Lucro Presumido, o ganho no NDF é tributado/)
  assert.match(aviso('simples'), /Simples Nacional, o ganho no NDF/)
  assert.doesNotMatch(aviso('real'), /ganho no NDF é tributado/)
  assert.match(aviso('real'), /prazo médio/)
  const curto = ac.montarFolha({ ...OK4131, necessidade: 'materia-prima-importada', prazoMeses: 6 }).frente.find((o) => o.id === '4131')
  assert.match(curto.avisosPerfil.join(' '), /3,5% de IOF de câmbio/)
})

test('exportação: sem marcar, a necessidade já indica que exporta; debênture só para S.A.', () => {
  const exp = ac.montarFolha({ necessidade: 'exportacao' })
  assert.deepEqual(ids(exp.frente), ['acc-ace', 'exim-pre', 'nce'])
  const ltda = ac.montarFolha({ necessidade: 'compra-empresa', tipo: 'ltda' })
  assert.ok(ltda.sairam.some((o) => o.id === 'debenture' && /S\.A\./.test(o.motivo)))
  const sa = ac.montarFolha({ ...OK4131, necessidade: 'compra-empresa', tipo: 'sa', receitaAnual: 100_000_000 })
  assert.match(sa.outras.find((o) => o.id === 'debenture').avisosPerfil.join(' '), /FÁCIL/)
})

test('dividendos: giro do BNDES entra com o aviso de finalidade combinado', () => {
  const f = ac.montarFolha({ necessidade: 'dividendos', receitaAnual: 50_000_000, valor: 5_000_000 })
  const giroBndes = f.frente.find((o) => o.id === 'giro-bndes')
  assert.match(giroBndes.avisosPerfil.join(' '), /banco repassador pode pedir informações/)
  const grande = ac.montarFolha({ necessidade: 'dividendos', receitaAnual: 400_000_000 })
  assert.ok(grande.sairam.some((o) => o.id === 'giro-bndes'))
})

test('observações do perfil: fundo regional, MG por município e cliente que exporta e importa', () => {
  assert.match(ac.montarFolha({ necessidade: 'gap-caixa', uf: 'ce' }).observacoes.join(' '), /FNE/)
  assert.match(ac.montarFolha({ necessidade: 'gap-caixa', uf: 'MG' }).observacoes.join(' '), /por município/)
  assert.match(ac.montarFolha({ necessidade: 'maquina-importada', exporta: true }).observacoes.join(' '), /exporta e importa/)
  assert.equal(ac.montarFolha({ necessidade: 'inexistente' }), null)
})

test('nenhum texto da folha traz dado do banco (custo de captação, retorno, rating)', () => {
  const texto = JSON.stringify(ac.OPERACOES, (k, v) => (typeof v === 'function' ? v.toString() : v))
  assert.doesNotMatch(texto, /capta[cç][aã]o do banco|rentabilidade|spread do banco|rating interno/i)
})

const TABELA = `Faturamento e endividamento
Competência\tFaturamento (R$ mil)\tEndividamento (R$ mil)
Dez/25\t3.900\t5.200
Jan/26\t1.800\t5.400
Fev/26\t1.500\t5.600
Mar/26\t1.700\t5.500
Abr/26\t2.400\t5.300
Mai/26\t2.600\t5.100
Jun/26\t2.500\t5.000
Jul/26\t2.700\t4.900
Ago/26\t2.900\t5.000
Set/26\t3.100\t5.100
Out/26\t3.600\t5.300
Nov/26\t3.800\t5.400`

test('tabela de faturamento: totais, meses fracos e fortes, dívida e pedido em meses', () => {
  const r = ac.analisarFaturamento(TABELA, { valorPedido: 2_600_000, dividaCurta: 2_700_000 })
  assert.equal(r.ok, true)
  assert.equal(r.fator, 1000)
  assert.equal(r.total12, 32_500_000)
  assert.ok(Math.abs(r.media - 32_500_000 / 12) < 1e-6)
  assert.deepEqual(r.fracos, ['jan/26', 'fev/26', 'mar/26'])
  assert.deepEqual(r.fortes, ['dez/25', 'out/26', 'nov/26'])
  assert.equal(r.sazonal, true)
  assert.equal(r.divida, 5_400_000)
  assert.ok(Math.abs(r.dividaEmMeses - 5_400_000 / (32_500_000 / 12)) < 1e-9)
  assert.ok(Math.abs(r.pedidoEmMeses - 2_600_000 / (32_500_000 / 12)) < 1e-9)
  assert.equal(r.curtoPrazoPct, 0.5)
  assert.equal(r.receitaAnualizada, 32_500_000)
  const semUnidade = ac.analisarFaturamento('Jan/26 100 200')
  assert.equal(semUnidade.ok, false)
  assert.equal(semUnidade.precisaUnidade, true)
  assert.equal(ac.analisarFaturamento('Jan/26 100 200', { unidade: 'R$' }).total12, 100)
})

test('CNPJ: dígitos verificadores, formato e leitura da resposta pública', () => {
  assert.equal(ac.cnpjValido('00.000.000/0001-91'), true)
  assert.equal(ac.cnpjValido('00.000.000/0001-92'), false)
  assert.equal(ac.cnpjValido('11111111111111'), false)
  assert.equal(ac.formatarCnpj('00000000000191'), '00.000.000/0001-91')
  // Resposta fictícia no formato documentado da BrasilAPI (não houve consulta real nesta sessão).
  const d = ac.lerDadosCnpj({ razao_social: 'EMPRESA EXEMPLO S.A.', municipio: 'SOROCABA', uf: 'sp', cnae_fiscal: 2813500, cnae_fiscal_descricao: 'Fabricação de válvulas', codigo_natureza_juridica: 2054, natureza_juridica: 'Sociedade Anônima Fechada', opcao_pelo_simples: false, regime_tributario: [{ ano: 2023, forma_de_tributacao: 'LUCRO PRESUMIDO' }, { ano: 2025, forma_de_tributacao: 'LUCRO REAL' }] })
  assert.equal(d.tipo, 'sa')
  assert.equal(d.regime, 'real')
  assert.equal(d.anoRegime, 2025)
  assert.equal(d.uf, 'SP')
  assert.equal(d.cnae, '2813500')
  assert.equal(ac.tipoPorNatureza(2062), 'ltda')
  assert.equal(ac.regimePorDados({ opcao_pelo_simples: true }), 'simples')
  assert.equal(ac.regimePorDados({}), '')
})

test('consulta de CNPJ: só envia CNPJ válido, só ao serviço público, e trata falhas', async () => {
  const chamadas = []
  const ok = await ac.consultarCnpj('00000000000191', { fetchFn: async (url) => { chamadas.push(url); return { ok: true, status: 200, json: async () => ({ razao_social: 'X', uf: 'DF' }) } } })
  assert.equal(ok.ok, true)
  assert.deepEqual(chamadas, ['https://brasilapi.com.br/api/cnpj/v1/00000000000191'])
  const invalido = await ac.consultarCnpj('123', { fetchFn: () => { throw new Error('não devia chamar') } })
  assert.match(invalido.erro, /inválido/)
  assert.match((await ac.consultarCnpj('00000000000191', { fetchFn: async () => ({ ok: false, status: 404 }) })).erro, /não encontrado/)
  assert.match((await ac.consultarCnpj('00000000000191', { fetchFn: async () => ({ ok: false, status: 429 }) })).erro, /código 429/)
  assert.match((await ac.consultarCnpj('00000000000191', { fetchFn: async () => { throw new Error('rede') } })).erro, /à mão/)
})

async function carregarTela() {
  const raw = (await readFile(new URL('../src/ArvoreCredito.jsx', import.meta.url), 'utf8')).replace(/^import ['"].+\.css['"]\s*$/gm, '')
  const { code } = await transform(raw, { loader: 'jsx', format: 'cjs', jsx: 'automatic' })
  const mod = { exports: {} }
  const req = (n) => (n === './arvoreCredito.js' ? ac : n === './CalculatorHelp.jsx' ? { __esModule: true, default: ({ children }) => createElement('aside', null, children) } : n === './ExpandablePanel.jsx' ? { __esModule: true, default: ({ title, children }) => createElement('div', { 'data-title': title }, children) } : n === './MoneyInput.jsx' ? { __esModule: true, default: (p) => createElement('input', { id: p.id, value: p.value, readOnly: true }) } : n === './modoCliente.js' ? { AVISO_SIMULACAO: 'Simulação para estudo.', useModoCliente: () => [false, () => {}] } : n === './moneyInput.js' ? { parseMoneyInput: (t) => ({ ok: true, value: Number(String(t).replace(/\D/g, '')) || 0 }) } : require(n))
  runInNewContext(code, { module: mod, exports: mod.exports, require: withCalcBack(req) })
  return mod.exports
}

test('a tela abre com os três passos, o aviso de envio do CNPJ e o padrão das calculadoras', async () => {
  const tela = await carregarTela()
  const html = renderToStaticMarkup(createElement(tela.default, { onBack: () => {} }))
  assert.match(html, /1\. Quem é o cliente/)
  assert.match(html, /2\. O que ele precisa/)
  assert.match(html, /3\. Faturamento e endividamento/)
  // Consulta de CNPJ desligada (decisão de Fernando, 18/11/2026): nenhum botão de consulta e aviso de que nada sai da tela.
  assert.equal(ac.CONSULTA_CNPJ_ATIVA, false)
  assert.doesNotMatch(html, /Consultar dados públicos/)
  assert.match(html, /consulta automática pelo CNPJ está desligada/)
  assert.match(html, /id="ac-nome"/)
  // Atalho para o comprovante oficial da Receita, em outra aba (Fernando, 18/11/2026).
  assert.match(html, /href="https:\/\/solucoes\.receita\.fazenda\.gov\.br\/servicos\/cnpjreva\/cnpjreva_solicitacao\.asp" target="_blank" rel="noreferrer"/)
  assert.match(html, /O CNPJ vai só para a Receita/)
  assert.match(html, /Folhas confirmadas/)
  assert.match(html, /Propostas, a revisar/)
  const fonte = await readFile(new URL('../src/ArvoreCredito.jsx', import.meta.url), 'utf8')
  assert.match(fonte, /import '\.\/CalculatorStandard.css'/)
  assert.match(fonte, /className="cx bw calc-standard/)
  assert.doesNotMatch(fonte, /localStorage|sessionStorage/)
  // Fora do menu e da busca (decisão de Fernando, 18/11/2026): só o endereço e o atalho do terminal abrem a tela.
  assert.equal(CALCULATOR_CATALOG.some(calc => calc.id === 'arvore-credito'), false)
  const busca = await readFile(new URL('../src/searchCatalog.js', import.meta.url), 'utf8')
  assert.doesNotMatch(busca, /arvore-credito/)
  const indice = await readFile(new URL('../scripts/build-search-index.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(indice, /ArvoreCredito/)
  const terminal = await readFile(new URL('../src/terminal.js', import.meta.url), 'utf8')
  assert.match(terminal, /ARVORE: \['calculadora', 'arvore-credito'\]/)
})

const todosCriterios = { caixa: true, alavancagem: true, repagamento: true }
const alongar = (entrada = {}) => ac.montarFolha({ ...entrada, necessidade: 'alongar-divida' })

test('alongamento: só permite comparar a 4131 após as três confirmações explícitas', () => {
  const candidatos = (f) => [...f.frente, ...f.outras, ...f.complementares]
  const elegivel = alongar({ alongamento: todosCriterios })
  assert.equal(elegivel.frente[0].id, 'giro')
  assert.match(candidatos(elegivel).find((item) => item.id === '4131').avisosPerfil.join(' '), /proteção cambial.*cenário adverso/)
  assert.ok(!elegivel.sairam.some((item) => item.id === '4131'))
  const casos = [undefined, {}, { caixa: false, alavancagem: false, repagamento: false }]
  for (const id of Object.keys(todosCriterios)) {
    for (const valor of [false, undefined, 'true', 1]) casos.push({ ...todosCriterios, [id]: valor })
  }
  for (const alongamento of casos) {
    const f = alongar({ alongamento })
    assert.ok(!candidatos(f).some((item) => item.id === '4131'), JSON.stringify(alongamento))
    assert.match(f.sairam.find((item) => item.id === '4131').motivo, /três pontos confirmados/)
  }
})

test('alongamento: Finame só para reembolso elegível, separado da quitação direta', () => {
  for (const notasFiname of [undefined, false, 'true', 1]) {
    const f = alongar({ notasFiname })
    assert.deepEqual(f.complementares, [])
    assert.match(f.sairam.find((item) => item.id === 'finame-materiais').motivo, /notas de compra elegíveis/)
  }
  const f = alongar({ notasFiname: true })
  assert.ok(![...f.frente, ...f.outras].some((item) => item.id === 'finame-materiais'))
  assert.deepEqual(ids(f.complementares), ['finame-materiais'])
  assert.match(f.complementares[0].resumo, /não quita diretamente a dívida/)
  assert.match(f.complementares[0].foraDeCobertura, /Quitação direta de dívida/)
  assert.deepEqual(ids(alongar({ notasFiname: true, valor: 20_000_001 }).complementares), ['finame-materiais'], 'o saldo da dívida não informa se a despesa cabe no limite')
  assert.ok(!f.frente.some((item) => item.id === '4131'))
  assert.ok(ac.montarFolha({ necessidade: 'estoque-nacional', notasFiname: true }).frente.some((item) => item.id === 'finame-materiais'))
})

test('alongamento: só a opção complementar elegível abre a calculadora Finame Materiais', () => {
  const diretas = (f) => [...f.frente, ...f.outras]
  for (const notasFiname of [false, true]) {
    const f = alongar({ notasFiname, receitaAnual: 40_000_000 })
    assert.equal(diretas(f).find((op) => op.id === 'giro-bndes').calculadora, null)
    assert.ok(!diretas(f).some((op) => op.calculadora === 'finame-materiais'))
    assert.deepEqual(f.complementares.map((op) => op.calculadora), notasFiname ? ['finame-materiais'] : [])
  }
  const dividendos = ac.montarFolha({ necessidade: 'dividendos', receitaAnual: 40_000_000 })
  assert.equal(diretas(dividendos).find((op) => op.id === 'giro-bndes').calculadora, 'finame-materiais')
})

const SENTIDO = { sentido: 'recebe-fora' }
test('21/11/2026: triagem da 4131 vale em todas as necessidades, com proteção total ou parcial', () => {
  for (const n of ac.NECESSIDADES.filter((x) => x.ordem.includes('4131'))) {
    const sem = ac.montarFolha({ necessidade: n.id, exporta: true, importa: true, respostas: SENTIDO })
    assert.ok(!sem.frente.some((o) => o.id === '4131') && !sem.outras.some((o) => o.id === '4131'), n.id)
    assert.match(sem.sairam.find((o) => o.id === '4131').motivo, /três pontos confirmados/, n.id)
    const com = ac.montarFolha({ ...OK4131, necessidade: n.id, exporta: true, importa: true, respostas: SENTIDO })
    const op = [...com.frente, ...com.outras].find((o) => o.id === '4131')
    assert.ok(op, n.id)
    assert.match(op.avisosPreparo.join(' '), /Proteção parcial/, n.id)
    assert.doesNotMatch(op.avisosPerfil.join(' '), /Fernando|percentual mínimo/, n.id)
  }
  assert.equal(ac.OPERACOES['4131'].nome, 'Empréstimo externo (4131) com proteção cambial')
  assert.match(ac.OPERACOES['4131'].resumo, /total ou parcial/)
})

test('21/11 a 01/12/2026: situações do Obsidian revisadas; alongamento e N19 seguem em proposta e a N12 saiu', () => {
  const codigo = (n) => n.nome.match(/\((N[\d/N]+)\)$/)?.[1]
  assert.deepEqual(ac.NECESSIDADES.filter((n) => !n.confirmada).map(codigo), ['N19', 'N02/N18'])
  assert.deepEqual(ac.NECESSIDADES.filter((n) => n.confirmada).map(codigo).filter(Boolean), ['N09', 'N10', 'N11', 'N13', 'N14', 'N15', 'N16', 'N17', 'N20'])
  assert.equal(ac.necessidadePorId('obra-ampliacao'), null)
  assert.equal(ac.necessidadePorId('locacao-ou-compra'), null)
  for (const n of ac.NECESSIDADES) for (const id of n.ordem) assert.ok(ac.OPERACOES[id], `${n.id}: ${id}`)
})

test('21/11/2026: ciclo de caixa usa a mesma conta da Conta Garantida', () => {
  assert.equal(ac.cicloDeCaixa({ pmr: NaN, pme: 45, pmp: 30 }), null)
  assert.deepEqual(ac.cicloDeCaixa({ pmr: 60, pme: 45, pmp: 30 }), { dias: 75 })
  // 3.000.000/30×60 + 2.000.000/30×45 − 1.800.000/30×30 = 6.000.000 + 3.000.000 − 1.800.000
  assert.deepEqual(ac.cicloDeCaixa({ pmr: 60, pme: 45, pmp: 30, vendas: 3_000_000, custo: 2_000_000, compras: 1_800_000 }), { dias: 75, ncg: 7_200_000 })
  assert.equal(ac.cicloDeCaixa({ pmr: 10, pme: 0, pmp: 90 }).dias, -80)
})

const folha = (necessidade, entrada = {}) => ac.montarFolha({ necessidade, ...entrada })
const todas = (f) => ids([...f.frente, ...f.outras])

test('23 a 25/11/2026: perguntas da Conta Garantida mudam a ordem onde ela está na folha', () => {
  const base = { prazoMeses: 6, garantias: ['duplicatas'] }
  assert.deepEqual(ac.usoContaGarantida({}), [])
  assert.deepEqual(ac.usoContaGarantida({ cgSazonal: 'sim' }), ['sazonal'])
  assert.deepEqual(ac.usoContaGarantida({ cgSazonal: 'sim', cgAtraso: 'nao', cgRecorrente: 'sim' }), ['recorrente', 'sem-caixa-no-atraso'])
  assert.deepEqual(ac.usoContaGarantida({ cgSazonal: 'sim', cgRecorrente: 'sim' }), ['recorrente'])
  // Achado do Auditor (01/12/2026): recorrente e atraso juntos somam os efeitos.
  const ambos = folha('gap-caixa', { prazoMeses: 6, garantias: ['duplicatas'], respostas: { cgRecorrente: 'sim', cgSazonal: 'sim', cgAtraso: 'nao' } })
  assert.equal(ambos.frente[0].id, 'giro')
  assert.deepEqual(ids(ambos.outras), ['conta-garantida', 'desconto'])
  assert.match(ambos.avisosNecessidade.join(' '), /IOF das reutilizações[\s\S]*carência ajustada/)
  assert.deepEqual(ids(folha('gap-caixa', base).frente), ['conta-garantida', 'desconto', 'giro-bndes'], 'sem resposta, nada muda')
  // Uso recorrente: giro parcelado primeiro (mesmo com prazo curto), Conta Garantida e desconto em outras opções, aviso do IOF.
  const rec = folha('gap-caixa', { ...base, respostas: { cgRecorrente: 'sim' } })
  assert.equal(rec.frente[0].id, 'giro')
  assert.ok(!rec.frente.some((o) => ['conta-garantida', 'desconto'].includes(o.id)))
  assert.deepEqual(ids(rec.outras), ['conta-garantida', 'desconto'])
  assert.match(rec.avisosNecessidade.join(' '), /IOF das reutilizações/)
  // Sazonal: a Conta Garantida continua como reforço, com aviso.
  const saz = folha('gap-caixa', { ...base, respostas: { cgSazonal: 'sim', cgAtraso: 'sim' } })
  assert.deepEqual(ids(saz.frente), ['conta-garantida', 'desconto', 'giro-bndes'])
  assert.match(saz.avisosNecessidade.join(' '), /reforço sazonal/)
  // Sazonal sem caixa se o comprador atrasar: giro com carência primeiro, desconto continua na frente.
  const atr = folha('gap-caixa', { ...base, respostas: { cgSazonal: 'sim', cgAtraso: 'nao' } })
  assert.deepEqual(ids(atr.frente), ['giro', 'desconto', 'giro-bndes'])
  assert.deepEqual(ids(atr.outras), ['conta-garantida'])
  assert.match(atr.avisosNecessidade.join(' '), /carência ajustada ao fluxo/)
  // Necessidade sem Conta Garantida: respostas não mexem em nada.
  assert.deepEqual(folha('dividendos', { respostas: { cgRecorrente: 'sim' } }).avisosNecessidade, [])
  // Avisos da necessidade orientam o especialista e ficam fora das observações mostradas ao cliente.
  assert.doesNotMatch(rec.observacoes.join(' '), /IOF das reutilizações/)
})

test('26/11/2026: o cartão do capital de giro lembra o fluxo projetado antes da primeira parcela', () => {
  const giro = folha('compra-empresa').frente.find((o) => o.id === 'giro')
  assert.match(giro.avisosPreparo.join(' '), /fluxo de caixa projetado.*mês da venda.*outros compradores/)
  assert.doesNotMatch(giro.avisosPerfil.join(' '), /fluxo de caixa projetado/)
})

test('N09 e N10 (30/11/2026): financiamento só entra se também faltar prazo ou caixa', () => {
  assert.deepEqual(ids(folha('garantia-fornecedor').frente), ['carta-credito'])
  assert.match(folha('garantia-fornecedor').sairam.find((o) => o.id === 'finimp').motivo, /prazo para pagar/)
  assert.deepEqual(ids(folha('garantia-fornecedor', { respostas: { faltaPrazo: 'sim' } }).frente), ['carta-credito', 'finimp'])
  assert.deepEqual(ids(folha('garantia-contrato').frente), ['fianca'])
  assert.match(folha('garantia-contrato').sairam.find((o) => o.id === 'giro').motivo, /falta(r)? caixa/)
  assert.deepEqual(ids(folha('garantia-contrato', { respostas: { faltaCaixa: 'sim' } }).frente), ['fianca', 'giro'])
})

test('N11 (01/12/2026): BNDES Automático, Finame e 4131; giro e nota comercial só em outras opções', () => {
  const f = folha('planta-etapas', OK4131)
  assert.deepEqual(ids(f.frente), ['bndes-automatico', 'finame', '4131'])
  assert.deepEqual(ids(f.outras), ['giro', 'nota-comercial'])
  // Sem a triagem da 4131, giro e nota comercial não sobem para a frente.
  assert.deepEqual(ids(folha('planta-etapas').frente), ['bndes-automatico', 'finame'])
  assert.match(f.avisosNecessidade.join(' '), /etapa do projeto/)
})

test('N13, N14, N16 e N17: ordens e avisos confirmados', () => {
  assert.deepEqual(ids(folha('maquina-urgente', { prazoMeses: 6 }).frente), ['conta-garantida', 'giro'])
  assert.match(folha('maquina-urgente').avisosNecessidade.join(' '), /fonte de pagamento independente/)
  assert.ok(folha('maquina-urgente', { prazoMeses: 18 }).sairam.some((o) => o.id === 'conta-garantida'), 'prazo acima de 12 meses tira a Conta Garantida')
  assert.match(folha('safra').avisosNecessidade.join(' '), /crédito rural/)
  assert.match(folha('carteira-concentrada').avisosNecessidade.join(' '), /sem atraso e sem disputa/)
  assert.deepEqual(ac.necessidadePorId('insumo-importado-recorrente').ordem, ac.necessidadePorId('materia-prima-importada').ordem)
})

test('N15 (24/11/2026): ciclo acima de 90 dias põe o giro primeiro', () => {
  const base = { prazoMeses: 3, garantias: ['duplicatas'] }
  assert.deepEqual(ids(folha('desconto-fornecedor', base).frente), ['conta-garantida', 'desconto', 'giro'])
  assert.match(folha('desconto-fornecedor', base).avisosNecessidade[0], /Informe os prazos médios/)
  assert.deepEqual(ids(folha('desconto-fornecedor', { ...base, cicloDias: 90 }).frente), ['conta-garantida', 'desconto', 'giro'])
  const longo = folha('desconto-fornecedor', { ...base, cicloDias: 91 })
  assert.deepEqual(ids(longo.frente), ['giro', 'conta-garantida', 'desconto'])
  assert.match(longo.avisosNecessidade[0], /91 dias: descasamento longo/)
})

test('N19 (26/11/2026): a ordem depende do sentido da moeda; sem receita externa não há 4131', () => {
  assert.deepEqual(todas(folha('moedas-diferentes', OK4131)), ['giro'])
  assert.match(folha('moedas-diferentes').avisosNecessidade[0], /Escolha o sentido/)
  const reais = folha('moedas-diferentes', { ...OK4131, respostas: { sentido: 'recebe-reais' } })
  assert.deepEqual(todas(reais), ['giro'])
  assert.ok(!reais.sairam.some((o) => o.id === '4131'))
  assert.match(reais.avisosNecessidade[0], /parte que continuar exposta/)
  const fora = folha('moedas-diferentes', { ...OK4131, exporta: true, respostas: { sentido: 'recebe-fora' } })
  assert.deepEqual(ids(fora.frente), ['acc-ace', '4131', 'giro'])
  assert.match(fora.avisosNecessidade[0], /proteção natural/)
})

test('N20 (27/11/2026): só a garantia internacional, sem carta de crédito', () => {
  const f = folha('garantia-exterior', { importa: true })
  assert.deepEqual(todas(f), ['garantia-internacional'])
  assert.deepEqual(f.sairam, [])
  assert.match(f.frente[0].avisosPerfil.join(' '), /idioma, jurisdição, moeda, prazo/)
})

test('N03 (07/12/2026): déficit curto põe a Conta Garantida primeiro; Limite da Conta só para sobra de até 5 dias sem atraso', () => {
  const base = { prazoMeses: 1, garantias: ['duplicatas'] }
  assert.deepEqual(ids(folha('gap-caixa', base).frente), ['conta-garantida', 'desconto', 'giro-bndes'], 'sem resposta, nada muda')
  assert.deepEqual(folha('gap-caixa', base).avisosNecessidade, [])
  const curto = folha('gap-caixa', { ...base, respostas: { deficitCurto: 'sim' } })
  assert.equal(curto.frente[0].id, 'conta-garantida')
  assert.match(curto.avisosNecessidade.join(' '), /negocie prazo com o fornecedor[\s\S]*depende de aprovação[\s\S]*duas vezes/)
  assert.match(curto.sairam.find((o) => o.id === 'limite-conta').motivo, /até 5 dias/)
  const ponte = folha('gap-caixa', { ...base, respostas: { deficitCurto: 'sim', sobraCinco: 'sim', entradaAtrasa: 'nao' } })
  assert.deepEqual(ids(ponte.frente), ['conta-garantida', 'limite-conta', 'desconto'])
  const lc = ponte.frente[1]
  assert.equal(lc.soPreparo, true, 'franquia de dias é condição do banco: fica fora da visão do cliente')
  assert.deepEqual(ids(ponte.frenteCliente), ['conta-garantida', 'desconto', 'giro-bndes'], 'o cliente continua vendo até três opções')
  assert.match(lc.avisosPerfil.join(' '), /somam no ciclo[\s\S]*todo o período usado/)
  assert.match(lc.impostos, /primeiro dia/)
  assert.equal(lc.parcela, 'Sem parcela: liquida com a entrada.')
  assert.match(lc.origem, /prática relatada por Fernando/)
  // Achado do Auditor (09/12/2026): com necessidade permanente, o Limite da Conta não é ponte e os lembretes somem.
  for (const extra of [{ prazoMeses: 24 }, { respostas: { cgRecorrente: 'sim' } }, { respostas: { cgSazonal: 'sim', cgAtraso: 'nao' } }]) {
    const f = folha('gap-caixa', { ...base, ...extra, respostas: { deficitCurto: 'sim', sobraCinco: 'sim', entradaAtrasa: 'nao', ...extra.respostas } })
    assert.ok(!f.frente.some((o) => o.id === 'limite-conta'), JSON.stringify(extra))
    assert.match(f.sairam.find((o) => o.id === 'limite-conta').motivo, /não é ponte/)
    assert.doesNotMatch(f.avisosNecessidade.join(' '), /negocie prazo/)
  }
  const atrasa = folha('gap-caixa', { ...base, respostas: { deficitCurto: 'sim', sobraCinco: 'sim', entradaAtrasa: 'sim' } })
  assert.match(atrasa.sairam.find((o) => o.id === 'limite-conta').motivo, /prazo que absorva o atraso/)
  // Perguntas condicionais: só aparecem quando a condição vale.
  const perguntas = ac.necessidadePorId('gap-caixa').perguntas
  assert.deepEqual(perguntas.filter((p) => !p.se || p.se({})).map((p) => p.id), ['deficitCurto'])
  assert.equal(perguntas.filter((p) => !p.se || p.se({ deficitCurto: 'sim' })).length, 3)
  assert.equal(ac.PERGUNTAS_CG.find((p) => p.id === 'cgAtraso').se({ cgSazonal: 'sim' }), true)
})
