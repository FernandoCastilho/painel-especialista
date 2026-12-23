// Da necessidade à proposta (23/12/2026): um caminho de seis telas que liga peças que já existem.
// As linhas vêm das regras da Árvore de Crédito (arvoreCredito.js) e os números, do Comparador (creditModalities.js).
// Aqui não há regra de crédito nem conta financeira nova: só o que foi digitado, a ligação entre as peças e a gravação.
import { NECESSIDADES, OPERACOES, CRITERIOS_4131, PERGUNTAS_CG, montarFolha, cicloDeCaixa, necessidadePorId, porteBndes, UF_NORTE_NORDESTE } from './arvoreCredito.js'
import { MAX_COLUMNS, evaluateColumn, initialShared, newColumn } from './creditModalities.js'
import { parseMoneyInput } from './moneyInput.js'
import { lmSchedule } from './linhaMestra.js'
import { temDadoSensivel } from './fredixSeguranca.js'
import { faixaTfb } from './finameMateriais.js'
import { keyOf, pointsOf } from './bndes.js'

export const ETAPAS = ['Para que é o dinheiro?', 'Quanto, quando e como paga?', 'Como é a empresa?', 'Linhas que cabem', 'Comparação', 'Proposta']
// Botões da primeira tela; as demais necessidades ficam em "Ver todas".
export const MAIS_COMUNS = ['gap-caixa', 'maquina-nacional', 'maquina-importada', 'materia-prima-importada', 'exportacao', 'alongar-divida', 'dividendos', 'estoque-nacional']
// Nome sem o código interno (N02, N18…).
export const nomeNecessidade = n => (n?.nome ?? '').replace(/\s*\(N[\d/N]+\)\s*$/, '')

export const ORIGENS = [['vendas', 'Vendas do mês'], ['safra', 'Safra'], ['contrato', 'Contrato'], ['exportacao', 'Exportação'], ['outra', 'Outra']]
export const RITMOS = [['pontual', 'Pontual'], ['sazonal', 'Sazonal'], ['permanente', 'Permanente']]
export const REGIMES = [['real', 'Lucro Real'], ['presumido', 'Lucro Presumido'], ['simples', 'Simples']]
export const TIPOS = [['sa', 'S.A.'], ['ltda', 'Ltda.'], ['cooperativa', 'Cooperativa'], ['outra', 'Outra']]
export const GARANTIAS = [['bem', 'O próprio bem'], ['duplicatas', 'Recebíveis'], ['imovel', 'Imóvel'], ['aplicacao', 'Aplicação'], ['aval', 'Aval dos sócios']]
export const BLOCOS = [['valor', 'Proposta de valor'], ['comparacao', 'Comparação das linhas'], ['fluxo', 'Fluxo de pagamentos'], ['premissas', 'Premissas, fontes e data'], ['cambio', 'Câmbio do dia']]

// Coluna do Comparador para cada linha da Árvore. Linha fora desta lista ainda não tem conta aqui e vai sem número.
// BNDES em SAC, como na calculadora do Finame, cada produto com as próprias regras. Sem número: BNDES Automático (o IOF depende
// do enquadramento) e Giro BNDES (a linha da Árvore e a da grade "BNDES Giro" têm taxas do BNDES diferentes no Norte e Nordeste).
const COLUNA = {
  giro: { modalidade: 'giro-pre', curto: 'Giro' },
  finame: { modalidade: 'bndes', curto: 'Finame', produto: 'bk-maquinas', fixos: { bIof: 'zero', system: 'sac' } },
  'finame-materiais': { modalidade: 'bndes', curto: 'Finame Materiais', fixos: { bIof: 'zero', system: 'sac' } },
  4131: { modalidade: '4131', curto: '4131' },
  finimp: { modalidade: 'finimp', curto: 'FINIMP' },
  'conta-garantida': { modalidade: 'conta-garantida', curto: 'Conta Garantida' },
  desconto: { modalidade: 'desconto', curto: 'Desconto' },
}
// No alongamento, o valor pedido é o da dívida, não o das notas de compra: o reembolso não pode usar esse valor.
export const temConta = (id, necessidade) => Boolean(COLUNA[id]) && !(id === 'finame-materiais' && necessidade === 'alongar-divida')
export const nomeCurto = id => COLUNA[id]?.curto ?? OPERACOES[id]?.nome ?? id

// Campos pedidos por modalidade. `vazio: true` = obrigatório e nasce em branco: taxa de exemplo do Comparador não pode
// passar por taxa da operação. Os demais nascem com o padrão neutro do Comparador (zero ou seguir o prazo do topo).
const campo = (id, rotulo, unidade, extra = {}) => ({ id, rotulo, unidade, ...extra })
export const CAMPOS = {
  'giro-pre': [campo('rate', 'Taxa de juros', '% a.m.', { vazio: true }), campo('fees', 'TAC e fee na liberação', 'R$', { moeda: true }),
    campo('system', 'Amortização', '', { opcoes: [['price', 'Price'], ['sac', 'SAC'], ['bullet', 'Pagamento único']], padrao: 'price' })],
  bndes: [campo('bCost', 'Custo financeiro (TFB)', '% a.a.', { vazio: true }), campo('bAgent', 'Spread do agente', '% a.a.', { vazio: true }), campo('bTac', 'TAC', 'R$', { moeda: true })],
  4131: [campo('xCurrency', 'Moeda', '', { opcoes: [['USD', 'Dólar'], ['EUR', 'Euro']] }), campo('xRate', 'Taxa all-in na moeda', '% a.a.', { vazio: true }), campo('xFx', 'Câmbio de entrada', 'R$', { vazio: true }),
    campo('xDi', 'DI pré do prazo', '% a.a.', { vazio: true }), campo('xCupom', 'Cupom ou juro da moeda', '% a.a.', { vazio: true, sinal: true }),
    campo('xNdf', 'Acréscimo do banco no NDF', '%'), campo('xFlat', 'Tarifa flat', '%'), campo('xGuar', 'Fiança ou SBLC', '% a.a.')],
  finimp: [campo('fCurrency', 'Moeda', '', { opcoes: [['USD', 'Dólar'], ['EUR', 'Euro']] }), campo('fRate', 'Taxa anual simples', '% a.a.', { vazio: true }), campo('fFx', 'Câmbio', 'R$', { vazio: true }), campo('fFlat', 'Flat', '%', { padrao: '0,00' }), campo('fTac', 'TAC', 'R$', { moeda: true }),
    campo('fDays', 'Prazo', '', { opcoes: [['auto', 'Igual ao pedido'], ['90', '90 dias'], ['180', '180 dias'], ['270', '270 dias'], ['360', '360 dias']], padrao: 'auto' })],
  'conta-garantida': [campo('cRate', 'Taxa', '% a.m.', { vazio: true }), campo('cDays', 'Dias de uso', 'dias', { padrao: '', dica: 'vazio segue o prazo' })],
  desconto: [campo('dRate', 'Taxa de desconto', '% a.m.', { vazio: true }), campo('dDays', 'Prazo médio dos títulos', 'dias', { padrao: '', dica: 'vazio segue o prazo' }), campo('dFee', 'Tarifa dos títulos', 'R$', { moeda: true }), campo('dTac', 'TAC', 'R$', { moeda: true })],
}
export const camposDaLinha = id => (temConta(id) ? CAMPOS[COLUNA[id].modalidade] : [])
const padraoDoCampo = (base, c) => (c.vazio ? '' : c.padrao ?? base[c.id])
export const valoresDaLinha = (id, digitado = {}) => {
  if (!temConta(id)) return {}
  const base = newColumn(COLUNA[id].modalidade)
  return Object.fromEntries(CAMPOS[COLUNA[id].modalidade].map(c => [c.id, digitado[c.id] ?? padraoDoCampo(base, c)]))
}

export const novaJornada = () => ({
  apelido: '', necessidade: '', valor: '', prazo: '', carencia: '0', origem: '', ritmo: '',
  receita: '', uf: '', regime: '', tipo: '', cnae: '', exporta: false, importa: false, garantias: [],
  notasFiname: false, notasCpr: false, maquinaCredenciada: true, respostas: {}, triagem: {}, ciclo: { pmr: '', pme: '', pmp: '' },
  selecionadas: null, taxas: {}, taxasEm: {}, blocos: ['valor', 'comparacao', 'fluxo', 'premissas'],
})

// Mudança de campo com os efeitos que a Árvore já tem: trocar a necessidade zera respostas e triagem; mudar valor ou prazo
// pede nova confirmação da capacidade de pagamento da 4131.
export function mudar(j, campoId, valor) {
  if (j[campoId] === valor) return j
  const novo = { ...j, [campoId]: valor }
  if (campoId === 'necessidade') return { ...novo, respostas: {}, triagem: {}, selecionadas: null, notasFiname: false, maquinaCredenciada: true }
  if (campoId === 'valor' || campoId === 'prazo') return { ...novo, triagem: { ...j.triagem, repagamento: '' } }
  return novo
}
// Trocou a moeda, câmbio e taxas da moeda anterior não servem mais.
const DA_MOEDA = { xCurrency: { xFx: '', xRate: '', xCupom: '' }, fCurrency: { fFx: '', fRate: '' } }
export const mudarTaxa = (j, linha, campoId, valor, hoje) => ({
  ...j, taxas: { ...j.taxas, [linha]: { ...j.taxas[linha], ...DA_MOEDA[campoId], [campoId]: valor } }, taxasEm: { ...j.taxasEm, [linha]: hoje },
})

const inteiro = t => (/^\d+$/.test(String(t ?? '').trim()) ? Number(t) : null)
const reais = t => { const p = parseMoneyInput(t, { optional: true }); return p.ok && p.value > 0 ? p.value : 0 }

export function entradaDaFolha(j) {
  const dias = k => (/^\d{1,4}$/.test(j.ciclo[k].trim()) ? Number(j.ciclo[k]) : NaN)
  return {
    necessidade: j.necessidade, valor: reais(j.valor), prazoMeses: inteiro(j.prazo) ?? 0, receitaAnual: reais(j.receita),
    regime: j.regime, tipo: j.tipo, uf: j.uf, cnae: j.cnae, garantias: j.garantias, exporta: j.exporta, importa: j.importa,
    notasFiname: j.notasFiname, notasCpr: j.notasCpr, maquinaCredenciada: j.maquinaCredenciada, respostas: j.respostas,
    cicloDias: cicloDeCaixa({ pmr: dias('pmr'), pme: dias('pme'), pmp: dias('pmp') })?.dias,
    alongamento: Object.fromEntries(CRITERIOS_4131.map(([id]) => [id, j.triagem[id] === 'sim'])),
  }
}
export const folhaDaJornada = j => (j.necessidade ? montarFolha(entradaDaFolha(j)) : null)

// Só as perguntas que mudam o resultado desta necessidade.
export function perguntasDaEmpresa(j) {
  const folha = folhaDaJornada(j)
  if (!folha) return { necessidade: [], triagem: false }
  const tem = id => folha.ordem.includes(id)
  return {
    necessidade: [...(folha.necessidade.perguntas ?? []), ...(tem('conta-garantida') ? PERGUNTAS_CG : [])].filter(p => !p.se || p.se(j.respostas)),
    triagem: tem('4131'), cpr: tem('cpr'), materiais: tem('finame-materiais'), maquina: tem('finame'),
    tipo: tem('debenture') || tem('nota-comercial'), ciclo: j.necessidade === 'desconto-fornecedor',
  }
}

// Erro que impede sair de cada tela; null quando pode avançar.
export function erroDaEtapa(j, etapa) {
  if (etapa === 0 && !necessidadePorId(j.necessidade)) return { campo: 'necessidade', texto: 'Toque em para que é o dinheiro.' }
  if (etapa === 1) {
    if (!reais(j.valor)) return { campo: 'valor', texto: 'Informe o valor.' }
    if (!inteiro(j.prazo)) return { campo: 'prazo', texto: 'Informe o prazo em meses.' }
    const s = lmSchedule({ term: j.prazo, grace: j.carencia, system: 'price' })
    if (!s.ok) return { campo: /carência/i.test(s.error) ? 'carencia' : 'prazo', texto: s.error }
  }
  if (etapa === 2 && j.receita.trim() && !reais(j.receita)) return { campo: 'receita', texto: 'Confira o faturamento. Exemplo: 4.800.000,00.' }
  if (etapa === 3 && !linhasEscolhidas(j).length) return { campo: 'linhas', texto: 'Marque pelo menos uma linha.' }
  return null
}

// Linhas que podem ir ao cliente: as da frente, as outras que servem e o alívio indireto do alongamento.
export function linhasDisponiveis(folha) {
  if (!folha) return []
  return [...folha.frenteCliente, ...folha.frente, ...folha.outras, ...(folha.complementares ?? [])]
    .filter((op, i, l) => !op.soPreparo && l.findIndex(x => x.id === op.id) === i)
}
// Sem escolha feita, valem as da frente. Linha que saiu da folha sai também da comparação.
export function linhasEscolhidas(j, folha = folhaDaJornada(j)) {
  const disponiveis = linhasDisponiveis(folha)
  if (!j.selecionadas) return (folha?.frenteCliente ?? []).slice()
  return disponiveis.filter(op => j.selecionadas.includes(op.id)).slice(0, MAX_COLUMNS)
}
export function alternarLinha(j, id) {
  const atuais = linhasEscolhidas(j).map(op => op.id)
  if (atuais.includes(id)) return { ...j, selecionadas: atuais.filter(x => x !== id) }
  return atuais.length >= MAX_COLUMNS ? j : { ...j, selecionadas: [...atuais, id] }
}

// Porte do BNDES pelo faturamento e pela UF; sem faturamento, não há porte e a conta do BNDES não sai.
export function porteDaJornada(j) {
  const porte = porteBndes(reais(j.receita))
  if (!porte) return null
  return porte === 'grande' ? 'grande' : UF_NORTE_NORDESTE.includes(j.uf) ? 'mpme-nne' : 'mpme'
}

export const comumDaJornada = (j, hoje) => ({ ...initialShared(hoje, j.valor), term: j.prazo, grace: j.carencia || '0', system: 'price', regime: j.regime || 'presumido' })

// Uma linha calculada pela conta do Comparador, ou o que falta digitar.
export function calcularLinha(j, id, hoje) {
  if (!temConta(id, j.necessidade)) return { id, estado: 'sem-conta' }
  const { modalidade, fixos, produto } = COLUNA[id]
  const valores = valoresDaLinha(id, j.taxas[id])
  const faltam = CAMPOS[modalidade].filter(c => c.vazio && !String(valores[c.id]).trim()).map(c => c.rotulo)
  const porte = modalidade === 'bndes' ? porteDaJornada(j) : null
  if (modalidade === 'bndes' && !porte) faltam.push('Faturamento anual (tela 3)')
  if (faltam.length) return { id, estado: 'falta', faltam }
  const coluna = { ...newColumn(modalidade), ...valores, ...fixos, ...(porte && { bPorte: porte }) }
  // Máquina: a taxa do BNDES depende da região do investimento, não do porte. A grande no Norte e Nordeste paga a menor.
  const maquina = produto === 'bk-maquinas', menor = maquina && UF_NORTE_NORDESTE.includes(j.uf)
  const r = evaluateColumn(coluna, comumDaJornada(j, hoje), { produto, ...(menor && { porteTaxa: 'mpme-nne' }) })
  if (!r.ok) return { id, estado: 'erro', erro: r.error }
  const notas = maquina ? [`Taxa do BNDES de ${menor ? '0,75' : '0,95'}% a.a.${j.uf ? '' : ' (estado não informado; no Norte e Nordeste é 0,75% a.a.)'}, para máquina e equipamento. Caminhão e ônibus têm outra taxa e não entram nesta conta.`] : []
  return { id, estado: 'ok', r: { ...r, label: nomeCurto(id), notes: [...notas, ...r.notes] } }
}
// Ressalvas que mudam a leitura do número (carência, câmbio constante, imposto): vão junto dele na tela, na proposta e no e-mail.
export function ressalvas({ op, estado, r }) {
  return [...(estado === 'ok' ? [r.graceNote, ...(r.notes ?? [])] : []), ...op.avisosPerfil].filter(Boolean)
}
export const calcularJornada = (j, hoje) => linhasEscolhidas(j).map(op => ({ op, ...calcularLinha(j, op.id, hoje) }))

// Referências que o Painel já coleta, oferecidas só em campo ainda não tocado: TFB do prazo e câmbio de compra na tela.
const pt = (v, casas) => v.toFixed(casas).replace('.', ',')
export function referencias(j, { bndes, quotes } = {}) {
  const prazo = inteiro(j.prazo), out = {}
  if (prazo) {
    const ponto = pointsOf(bndes, keyOf(faixaTfb(prazo), 90)).at(-1)
    if (Number.isFinite(ponto?.[1])) out.bCost = { valor: pt(ponto[1], 2), fonte: `BNDES, ${ponto[0].slice(0, 10).split('-').reverse().join('/')}` }
  }
  out.cambio = Object.fromEntries(['USD', 'EUR'].filter(m => quotes?.[m]?.bid > 0 && quotes[m].timestamp > 0).map(m => [m, {
    valor: pt(quotes[m].bid, 4), fonte: `Painel, ${new Date(quotes[m].timestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}`,
  }]))
  return out
}
export function referenciaDoCampo(refs, campoId, valores) {
  if (campoId === 'bCost') return refs.bCost ?? null
  if (campoId === 'xFx') return refs.cambio[valores.xCurrency] ?? null
  if (campoId === 'fFx') return refs.cambio[valores.fCurrency] ?? null
  return null
}

// ---- Gravação neste navegador. Nada sai do aparelho; o nome do cliente nunca é gravado. ----
export const CHAVE = 'painel-jornada-credito'
export const MAX_GUARDADAS = 30
// Mais rígido que o filtro geral: num apelido, oito algarismos ou formato de CNPJ (também o alfanumérico) já são demais.
const sensivel = t => typeof t === 'string' && (temDadoSensivel(t) || t.replace(/\D/g, '').length >= 8 || /[a-z\d]{2}\.?[a-z\d]{3}\.?[a-z\d]{3}\/?[a-z\d]{4}-?\d{2}/i.test(t))
export function erroDoApelido(apelido) {
  if (!apelido.trim()) return 'Dê um apelido para guardar.'
  return sensivel(apelido) ? 'Use só um apelido: sem CPF, CNPJ, telefone ou e-mail.' : null
}
const texto = (v, max = 40) => (typeof v === 'string' ? v.slice(0, max) : '')
const umDe = (v, lista) => (lista.some(([id]) => id === v) ? v : '')
const mapaTexto = (v, chaves) => Object.fromEntries(chaves.filter(k => typeof v?.[k] === 'string').map(k => [k, texto(v[k])]))
export function sanear(bruto) {
  const n = novaJornada()
  if (!bruto || typeof bruto !== 'object') return n
  const lista = (v, permitidos) => (Array.isArray(v) ? permitidos.filter(x => v.includes(x)) : null)
  const perguntas = [...NECESSIDADES.flatMap(x => x.perguntas ?? []), ...PERGUNTAS_CG].map(p => p.id)
  for (const k of ['valor', 'prazo', 'carencia', 'receita']) if (/^[\d.,\s]*$/.test(bruto[k] ?? '')) n[k] = texto(bruto[k] ?? n[k])
  for (const k of ['exporta', 'importa', 'notasFiname', 'notasCpr', 'maquinaCredenciada']) if (typeof bruto[k] === 'boolean') n[k] = bruto[k]
  return {
    ...n, apelido: sensivel(bruto.apelido) ? '' : texto(bruto.apelido), necessidade: necessidadePorId(bruto.necessidade) ? bruto.necessidade : '',
    origem: umDe(bruto.origem, ORIGENS), ritmo: umDe(bruto.ritmo, RITMOS), regime: umDe(bruto.regime, REGIMES), tipo: umDe(bruto.tipo, TIPOS),
    uf: /^[A-Z]{2}$/.test(bruto.uf) ? bruto.uf : '', cnae: texto(bruto.cnae, 12).replace(/[^\d./-]/g, ''),
    garantias: lista(bruto.garantias, GARANTIAS.map(([id]) => id)) ?? [], respostas: mapaTexto(bruto.respostas, perguntas),
    triagem: mapaTexto(bruto.triagem, CRITERIOS_4131.map(([id]) => id)), ciclo: { ...n.ciclo, ...mapaTexto(bruto.ciclo, ['pmr', 'pme', 'pmp']) },
    selecionadas: lista(bruto.selecionadas, Object.keys(OPERACOES)),
    taxas: Object.fromEntries(Object.keys(COLUNA).filter(id => bruto.taxas?.[id]).map(id => [id, mapaTexto(bruto.taxas[id], camposDaLinha(id).map(c => c.id))])),
    taxasEm: Object.fromEntries(Object.entries(mapaTexto(bruto.taxasEm, Object.keys(COLUNA))).filter(([, d]) => /^\d{4}-\d{2}-\d{2}$/.test(d))), blocos: lista(bruto.blocos, BLOCOS.map(([id]) => id)) ?? n.blocos,
  }
}
const loja = () => { try { return globalThis.localStorage ?? null } catch { return null } }
export function lerGravado(storage = loja()) {
  try {
    const v = JSON.parse(storage?.getItem(CHAVE) ?? 'null')
    const guardadas = (Array.isArray(v?.guardadas) ? v.guardadas : []).slice(0, MAX_GUARDADAS)
      .map(g => ({ em: /^\d{4}-\d{2}-\d{2}$/.test(g?.em) ? g.em : '', jornada: sanear(g?.jornada) })).filter(g => g.jornada.apelido)
    return { atual: sanear(v?.atual), guardadas }
  } catch { return { atual: novaJornada(), guardadas: [] } }
}
// Devolve false quando o navegador não deixa gravar, para a tela avisar.
export function gravar(dados, storage = loja()) {
  try {
    if (!storage) return false
    const atual = sensivel(dados.atual?.apelido) ? { ...dados.atual, apelido: '' } : dados.atual
    storage.setItem(CHAVE, JSON.stringify({ ...dados, atual })); return true
  } catch { return false }
}
const mesmo = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
// Mesmo apelido atualiza a guardada. Cheia, não apaga nada sozinha: devolve null.
export function guardar(guardadas, jornada, hoje) {
  const resto = guardadas.filter(g => !mesmo(g.jornada.apelido, jornada.apelido))
  return resto.length >= MAX_GUARDADAS ? null : [{ em: hoje, jornada }, ...resto]
}
