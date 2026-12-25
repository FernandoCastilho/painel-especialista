// Leitura executiva da aba Juros: a lâmpada e o rodapé de cada gráfico e as leituras de Brasil e Mundo.
// Tudo sai dos arquivos que a tela já carrega. Regras de conteúdo: número só com data; sem dado, sem frase; variação é a
// diferença entre os números exibidos (duas casas); "Como costuma reagir" é explicação de mercado, não fato do dia.
// Nenhuma conta financeira nova: o CDI futuro vem de cdiFuturo.js; a desvalorização implícita e o prêmio, de cupom.js.
import { horizonTable } from './cdiFuturo.js'
import { interp, leitura as leituraCupom, matchUsDate } from './cupom.js'
import { historicoNtnb, rotuloVenc, vencPadrao } from './ntnb.js'

const DIA = 864e5
const VELHO = 7 // dias corridos: cobre feriado prolongado; acima disso o dado sai das leituras cruzadas
const FOLGA = 10 // dias corridos aceitos entre a data pedida e a observação usada

const cent = (v) => Math.round(v * 100)
export const dif = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? (cent(a) - cent(b)) / 100 : null)
const n2 = (v) => (cent(v) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (v) => `${n2(v)}%`
const pp = (v) => `${n2(Math.abs(v))} p.p.`
export const comSinal = (v) => (v == null ? '—' : v === 0 ? 'Estável' : `${v > 0 ? '+' : '−'}${pp(v)}`)
const dia = (iso) => iso.split('-').reverse().join('/')
// Dia no fuso de quem usa, como o período dos gráficos (rangeFor, em Macro.jsx).
const diaLocal = (t) => { const x = new Date(t); return [x.getFullYear(), x.getMonth() + 1, x.getDate()].map((n) => String(n).padStart(2, '0')).join('-') }
const isoMenos = (iso, dias) => new Date(Date.parse(`${iso}T12:00:00Z`) - dias * DIA).toISOString().slice(0, 10)
const entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA)
const mov = (d) => (d > 0 ? `subiu ${pp(d)}` : d < 0 ? `caiu ${pp(d)}` : 'ficou estável')
const posicao = (d, alvo) => (d === 0 ? `no mesmo nível ${alvo}` : `${pp(d)} ${d > 0 ? 'acima' : 'abaixo'} ${alvo}`)
// Abreviação no fim da frase ("p.p.", "a.a.") já traz o ponto final.
const limpa = (t) => t.replace(/\.\.(?=\s|$)/g, '.')
const lista = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`)
const vezes = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const NOTA = 'Contas feitas com os dados desta aba. Não é previsão nem recomendação de investimento.'
const REAGE = 'Como costuma reagir'

// ---- Entrada: arquivos já carregados pela tela -> séries [{ d, v }] e curvas, cada uma com data-base e estado ----

const serieDe = (pontos, pendente) => {
  const pts = (pontos ?? []).filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.d) && Number.isFinite(p.v)).sort((a, b) => a.d.localeCompare(b.d))
  return pts.length ? { pts, base: pts.at(-1).d, pendente: !!pendente } : null
}
const deMacro = (linhas) => (Array.isArray(linhas) ? linhas : []).map(([t, v]) => ({ d: new Date(t).toISOString().slice(0, 10), v }))
const curvaDe = (set, pendente) => {
  const base = set?.compare?.[0]?.date
  return base && set.curves?.[base]?.length ? { set, base, pendente: !!pendente } : null
}

// `macro`, `curves`, `estr`, `policy`, `euro`: { data, stale } como vêm dos leitores; `ntnb`: ntnbView já conferido (ou null).
export function dadosJuros({ macro, curves, estr, policy, euro, ntnb, now = Date.now() }) {
  const hoje = diaLocal(now)
  const comIdade = (x, ref = x?.base) => (x ? { ...x, antigo: entre(ref, hoje) > VELHO, inicio: isoMenos(hoje, 365) } : null)
  const m = macro?.data, c = curves?.data
  const daSerie = (k) => comIdade(serieDe(deMacro(m?.[k]), macro?.stale || m?.stale?.[k]))
  // Juro de política: só há registro no dia da mudança; a idade é a da última conferência da fonte, não a da decisão.
  const politica = (k) => {
    const s = policy?.data?.series?.[k]
    if (!s || s.usagePending) return null
    const conferido = Number.isFinite(Date.parse(s.checkedAt)) || Number.isFinite(s.checkedAt) ? diaLocal(s.checkedAt) : null
    const x = serieDe((s.points ?? []).map((p) => ({ d: p.date, v: p.upper ?? p.value, piso: p.lower })), policy.stale || s.stale)
    return x && conferido ? comIdade({ ...x, conferido }, conferido) : null
  }
  const daCurva = (k) => comIdade(curvaDe(c?.[k], curves?.stale || c?.stale?.[k]))
  const venc = ntnb ? vencPadrao(ntnb) : null
  const e = estr?.data?.series
  return {
    cdi: daSerie('cdi'), selic: daSerie('selic'), sofr: daSerie('sofr'),
    estr: comIdade(serieDe((e?.points ?? []).map((p) => ({ d: p.date, v: p.value })), estr?.stale || e?.stale)),
    fed: politica('FED'), ecb: politica('ECB'), boj: politica('BOJ'),
    br: daCurva('br'), cc: daCurva('cc'), us: daCurva('us'), eu: comIdade(curvaDe(euro?.data, euro?.stale)),
    ntnb: venc && comIdade({ view: ntnb, venc, rotulo: rotuloVenc(venc), ...serieDe(historicoNtnb(ntnb, venc).map((p) => ({ d: new Date(p.t).toISOString().slice(0, 10), v: p.bid })), ntnb.atrasado) }),
  }
}

// ---- Medidas ----

// Série diária: última observação até a data, sem atravessar buraco maior que a folga.
const em = (s, d) => { const p = s?.pts.findLast((q) => q.d <= d); return p && entre(p.d, d) <= FOLGA ? p : null }
// Série em degraus (política): o nível vigente na data; antes do primeiro registro, nada.
const vigente = (s, d) => s?.pts.findLast((q) => q.d <= d) ?? null
// 12 meses começa no primeiro ponto do gráfico, para a lâmpada e o "no período" do gráfico darem o mesmo número.
const doInicio = (s) => { const p = s?.pts.find((q) => q.d >= s.inicio); return p && entre(s.inicio, p.d) <= FOLGA ? p : null }
const contra = (s, a) => (a ? { de: a, d: dif(s.pts.at(-1).v, a.v) } : null)
const emUmMes = (s) => contra(s, em(s, isoMenos(s.base, 30))), emUmAno = (s) => contra(s, doInicio(s))
const politicaEmUmMes = (s) => contra(s, vigente(s, isoMenos(s.conferido, 30))), politicaEmUmAno = (s) => contra(s, vigente(s, s.inicio))
// Série de apoio (a meta da Selic na lâmpada do CDI, por exemplo): velha ou pendente, a comparação não aparece.
const apoio = (s) => (s && !s.antigo && !s.pendente ? s : null)
// Mudanças de nível depois da data: { altas, quedas, ultima }.
const mudancas = (pts, desde, minimo = 0.005) => pts.reduce((r, p, i) => {
  const d = i && p.d > desde ? p.v - pts[i - 1].v : 0
  return Math.abs(d) < minimo ? r : { altas: r.altas + (d > 0), quedas: r.quedas + (d < 0), ultima: p.d }
}, { altas: 0, quedas: 0, ultima: null })
const extremos = (s) => {
  const pts = s.pts.filter((p) => p.d >= s.inicio)
  if (!pts.length) return null
  return { min: pts.reduce((a, b) => (b.v < a.v ? b : a)), max: pts.reduce((a, b) => (b.v > a.v ? b : a)) }
}
// Correlação de Pearson. Devolve null com poucos pontos ou série sem variação.
export function correlacao(pares, minimo = 60) {
  const n = pares.length
  if (n < minimo) return null
  const media = (i) => pares.reduce((s, p) => s + p[i], 0) / n
  const ma = media(0), mb = media(1)
  let ab = 0, aa = 0, bb = 0
  for (const [a, b] of pares) { ab += (a - ma) * (b - mb); aa += (a - ma) ** 2; bb += (b - mb) ** 2 }
  return aa > 0 && bb > 0 ? { r: ab / Math.sqrt(aa * bb), n } : null
}

// Curva: taxa num prazo e a comparação com 1 mês e 1 ano antes, só com as datas que a tela mostra.
const compara = (c, id) => c?.set.compare.find((x) => x.id === id && c.set.curves[x.date]?.length)?.date ?? null
const lerBr = (c, d, du) => (d ? interp(c.set.curves[d], du) : null)
const lerVenc = (c, d, anos) => (d ? c.set.curves[d]?.find((p) => p[0] === anos)?.[1] ?? null : null)
const noPrazo = (c, ler, prazo) => {
  if (!c) return null
  const v = ler(c, c.base, prazo)
  if (!Number.isFinite(v)) return null
  const delta = (id) => dif(v, ler(c, compara(c, id), prazo))
  return { v, mes: delta('m1'), ano: delta('y1'), semana: delta('w1') }
}
const inclinacao = (curto, longo, a, b) => {
  const d = dif(longo.v, curto.v)
  return `${Math.abs(d) < 0.25 ? 'quase plana' : `${Math.abs(d) < 0.5 ? 'levemente ' : ''}${d > 0 ? 'inclinada para cima' : 'invertida'}`}: a taxa de ${b} está ${posicao(d, `da de ${a}`)}`
}
// O que aconteceu com a distância entre o prazo curto e o longo. `agora`: taxa longa menos a curta, hoje.
const formato = (dCurto, dLongo, agora) => {
  if (dCurto == null || dLongo == null) return null
  const d = dif(dLongo, dCurto), antes = dif(agora, d)
  if (Math.abs(d) < 0.1) return 'A distância entre prazo curto e longo quase não mudou'
  if (agora < 0) return antes >= 0 ? 'A curva passou a ficar invertida' : `A curva ficou ${d > 0 ? 'menos' : 'mais'} invertida`
  return antes < 0 ? 'A curva deixou de ser invertida' : `A curva ficou ${d > 0 ? 'mais inclinada: a distância entre prazo curto e longo aumentou' : 'menos inclinada: a distância entre prazo curto e longo diminuiu'}`
}
// "em 1 mês, as taxas caíram mais em 5 anos (1,67 p.p.) que em 1 ano (1,08 p.p.)".
const doisPrazos = (a, da, b, db) => {
  if (Math.sign(da) !== Math.sign(db) || da === 0) return `a taxa de ${a} ${mov(da)} e a de ${b} ${mov(db)}`
  const verbo = da > 0 ? 'subiram' : 'caíram'
  if (da === db) return `as taxas de ${a} e de ${b} ${verbo} ${pp(da)}`
  const [mais, x, menos, y] = Math.abs(da) > Math.abs(db) ? [a, da, b, db] : [b, db, a, da]
  return `as taxas ${verbo} mais em ${mais} (${pp(x)}) que em ${menos} (${pp(y)})`
}
// Juro de um dia contra o juro básico que ele segue, em 12 meses.
const foiJunto = (d, dChefe) => d !== 0 && Math.sign(d) === Math.sign(dChefe) && Math.abs(d - dChefe) <= 0.25 && Math.abs(d) >= Math.abs(dChefe) * 0.7
const seguiu = (nome, d, chefe, dChefe) => (foiJunto(d, dChefe)
  ? `${nome} acompanhou ${chefe}: ${mov(d)} em 12 meses, contra ${pp(dChefe)}`
  : `em 12 meses, ${nome} ${mov(d)} e ${chefe} ${mov(dChefe)}`)
const contagem = (m) => lista([m.altas && vezes(m.altas, 'alta', 'altas'), m.quedas && vezes(m.quedas, 'corte', 'cortes')].filter(Boolean))
// Correlação em palavras, sempre com a medida, o número de dias e o período. Não diz "na mesma direção": a conta é de ligação, não de contagem de dias.
const medida = ({ r, n }, de = 'correlação') => `(${de} de ${r < 0 ? '−' : ''}${n2(Math.abs(r))} em ${n} dias úteis, 12 meses)`
// Variações diárias dos dois títulos.
const ligacaoDiaria = (x) => `têm ${x.r >= 0.8 ? 'ligação forte' : x.r >= 0.5 ? 'ligação moderada' : x.r > -0.5 ? 'pouca ligação' : 'ligação inversa'} ${medida(x)}`
// Nível da taxa de um dia contra o nível do juro básico.
const nivelContra = (x, chefe) => `${x.r >= 0.8 ? `acompanhou de perto ${chefe}` : x.r >= 0.5 ? `acompanhou em parte ${chefe}` : x.r > -0.5 ? `teve pouca ligação com ${chefe}` : `andou ao contrário de ${chefe}`} ${medida(x, 'correlação dos níveis')}`
// Dólar embutido na curva, com o antes: a direção vai na palavra, nunca num número negativo solto.
const dolar = (v) => `${v < 0 ? 'queda' : 'alta'} do dólar de ${pct(Math.abs(v))} a.a.`
const dolarAntes = (v, antes, d) => `Em ${dia(d)}, embutiam ${(antes < 0) === (v < 0) ? pct(Math.abs(antes)) : dolar(antes)}`
const desde = (v) => `${dia(v.de.d)} (${pct(v.de.v)})`
const aviso = (x) => (x.pendente || x.antigo) && { rotulo: 'Atenção', texto: `atualização pendente. Os números valem para ${dia(x.conferido ?? x.base)}.` }
const rodape = (ultimo, leia) => [ultimo, leia]

const FONTE = { cdi: 'Banco Central', br: 'B3', cc: 'B3', ntnb: 'Tesouro Transparente (Tesouro Direto)', sofr: 'Fed de Nova York', estr: 'Banco Central Europeu', fed: 'Federal Reserve', ecb: 'Banco Central Europeu', boj: 'Banco do Japão, compilado pelo BIS', us: 'Tesouro dos EUA', eu: 'Banco Central Europeu' }

// ---- Um gráfico por vez: resumo e pontos vão para a lâmpada; rodape é o comentário no pé do gráfico ----

const GRAFICO = {
  cdi({ cdi, selic }) {
    if (!cdi) return null
    const u = cdi.pts.at(-1), a = emUmAno(cdi), meta = vigente(apoio(selic), u.d), m = a && mudancas(cdi.pts, a.de.d)
    return {
      base: u.d, titulo: 'CDI',
      resumo: a && (m.ultima ? `o CDI não muda desde ${dia(m.ultima)}, depois de ${contagem(m)} em 12 meses.` : 'o CDI não mudou em 12 meses.'),
      pontos: [
        { rotulo: 'Nível', texto: `${pct(u.v)} a.a. em ${dia(u.d)}${meta ? `, ${posicao(dif(u.v, meta.v), 'da meta da Selic')} (${pct(meta.v)})` : ''}.` },
        a && { rotulo: '12 meses', texto: `${mov(a.d)} desde ${desde(a)}.` },
        { rotulo: REAGE, texto: 'o CDI acompanha a meta da Selic. Quando o Copom muda a meta, o crédito pós-fixado e as aplicações em CDI mudam de taxa logo em seguida.' },
      ],
      rodape: rodape(`Último dado: ${pct(u.v)} a.a. em ${dia(u.d)}. Fonte: ${FONTE.cdi}.`, 'Taxa de um dia, mostrada ao ano.'),
    }
  },
  cdif({ br, cdi }) {
    const um = noPrazo(br, lerBr, 252), h = br && horizonTable(br.set.curves[br.base])
    if (!um) return null
    const mes = compara(br, 'm1'), c = apoio(cdi), cdiHoje = c && em(c, br.base), cdiAntes = mes && c && em(c, mes) // CDI sempre na data da curva
    const agora = cdiHoje && dif(um.v, cdiHoje.v), antes = cdiAntes && dif(lerBr(br, mes, 252), cdiAntes.v)
    // Taxa embutida em cada trecho da curva; o primeiro vai de hoje ao primeiro prazo.
    const trechos = h.map((x, i) => (i ? { v: x.fwd, nome: `${h[i - 1].label} e ${x.label} à frente` } : { v: x.avg, nome: `hoje e ${x.label} à frente` }))
    const menor = trechos.length > 1 && trechos.reduce((a, b) => (cent(b.v) < cent(a.v) ? b : a)), fim = trechos.at(-1)
    return {
      base: br.base, titulo: 'CDI futuro',
      resumo: agora == null ? null : cdiHoje.v !== c.pts.at(-1).v ? `em ${dia(br.base)}, a média embutida para os 12 meses seguintes estava ${posicao(agora, 'do CDI daquele dia')}. O CDI mudou depois.` : agora && antes ? `a média embutida para os próximos 12 meses está ${posicao(agora, 'do CDI')}. Em ${dia(mes)}, estava ${posicao(antes, 'dele')}.` : `a média embutida para os próximos 12 meses está ${posicao(agora, 'do CDI')}.`,
      pontos: [
        { rotulo: 'O que a curva embute', texto: `CDI médio de ${pct(um.v)} a.a. nos próximos 12 meses${agora == null ? '' : `, contra CDI de ${pct(cdiHoje.v)}${cdiHoje.v === c.pts.at(-1).v ? '' : ` em ${dia(cdiHoje.d)}`}`}.${um.mes != null ? ` Em ${dia(mes)}, embutia ${pct(lerBr(br, mes, 252))}.` : ''}` },
        menor && { rotulo: `Além do gráfico, até ${h.at(-1).label}`, texto: trechos.every((t) => Math.abs(dif(t.v, menor.v)) < 0.05) ? `a taxa embutida é praticamente a mesma em todos os trechos, perto de ${pct(menor.v)} a.a.` : menor === fim ? `a menor taxa embutida está no fim da curva: ${pct(fim.v)} a.a., entre ${fim.nome}.` : `a menor taxa embutida é ${pct(menor.v)} a.a., entre ${menor.nome}. Entre ${fim.nome}, é de ${pct(fim.v)}.` },
        { rotulo: REAGE, texto: 'essa curva muda todo dia com inflação, contas públicas, dólar e sinais do Copom. Ela inclui prêmio de risco (um extra cobrado pela incerteza), por isso pode ficar acima do CDI que os analistas esperam.' },
      ],
      rodape: rodape(`Base: DI x pré de ${dia(br.base)}. CDI médio embutido em 12 meses: ${pct(um.v)} a.a. Fonte: ${FONTE.br}.`, 'O eixo mostra datas futuras. É o preço do mercado, não uma projeção oficial.'),
    }
  },
  'curva-br'({ br }) {
    const p = (du) => noPrazo(br, lerBr, du), um = p(252), dois = p(504), cinco = p(1260), dez = p(2520)
    if (!um || !cinco) return null
    const f = formato(um.mes, cinco.mes, dif(cinco.v, um.v))
    return {
      base: br.base, titulo: 'DI x pré',
      resumo: f && `desde ${dia(compara(br, 'm1'))}, ${doisPrazos('1 ano', um.mes, '5 anos', cinco.mes)}. ${f}.`,
      pontos: [
        { rotulo: 'Níveis', texto: `${lista([[um, '1 ano'], [dois, '2 anos'], [cinco, '5 anos'], [dez, '10 anos']].filter(([x]) => x).map(([x, t]) => `${pct(x.v)} em ${t}`))}.` },
        { rotulo: 'Formato', texto: `curva ${inclinacao(um, cinco, '1 ano', '5 anos')}.` },
        { rotulo: REAGE, texto: 'o crédito prefixado parte desta curva, no prazo da operação. Quando ela cai, o custo de base do prefixado costuma cair junto; quando sobe, encarece.' },
      ],
      rodape: rodape(`Última curva: ${dia(br.base)}. Fonte: ${FONTE.br}, ajustes dos futuros de DI.`, 'O eixo é o prazo de vencimento, não a data.'),
    }
  },
  'curva-cc'({ br, cc, us }) {
    const um = noPrazo(cc, lerBr, 252), cinco = noPrazo(cc, lerBr, 1260)
    if (!um) return null
    const mes = compara(cc, 'm1'), di = br?.base === cc.base ? noPrazo(br, lerBr, 252) : null, eua = us?.antigo ? null : us
    const l = cupomDe({ br, cc, us: eua }, cc.base), antes = cupomDe({ br, cc, us: eua }, mes)
    const passou = l?.depreciacao > 0 && antes?.depreciacao > 0 && di?.mes != null && um.mes != null
    return {
      base: cc.base, titulo: 'Cupom cambial',
      resumo: passou ? `a alta do dólar embutida em 1 ano ${cent(l.depreciacao) === cent(antes.depreciacao) ? `segue em ${pct(l.depreciacao)}` : `passou de ${pct(antes.depreciacao)} para ${pct(l.depreciacao)}`} a.a. desde ${dia(mes)}: o cupom (o juro em dólar no Brasil) ${mov(um.mes)} e o DI ${mov(di.mes)}.` : um.mes != null ? `desde ${dia(mes)}, o cupom de 1 ano ${mov(um.mes)}.` : null,
      pontos: [
        { rotulo: 'Nível', texto: `${pct(um.v)} a.a. em 1 ano${cinco ? ` e ${pct(cinco.v)} em 5 anos` : ''}${l?.premio ? `. Em 1 ano, está ${posicao(dif(l.premio.spread, 0), 'do Treasury de mesmo prazo')}, com os dois convertidos para taxa efetiva anual` : ''}.` },
        !passou && l?.depreciacao != null && { rotulo: 'Dólar embutido', texto: `DI e cupom de 1 ano, juntos, embutem ${dolar(l.depreciacao)}${antes?.depreciacao != null ? ` ${dolarAntes(l.depreciacao, antes.depreciacao, mes)}.` : ''}` },
        { rotulo: REAGE, texto: 'com o DI parado, cupom maior reduz o dólar a termo (o preço combinado hoje para uma data futura) e cupom menor o aumenta. Os prazos curtos oscilam mais, sobretudo na virada do ano.' },
      ],
      rodape: rodape(`Última curva: ${dia(cc.base)}. Fonte: ${FONTE.cc}, ajustes dos futuros.`, 'O eixo é o prazo de vencimento, não a data. Prazos com menos de 3 meses ficam fora da escala e seguem na tabela.'),
    }
  },
  ntnb({ ntnb }) {
    if (!ntnb) return null
    const u = ntnb.pts.at(-1), a = emUmAno(ntnb), m = emUmMes(ntnb), x = extremos(ntnb)
    return {
      base: u.d, titulo: `${ntnb.rotulo} (juro real)`,
      resumo: x && `o juro real ${m ? `${mov(m.d)} em 1 mês e ` : ''}está ${posicao(dif(u.v, x.max.v), 'do pico de 12 meses')}.`,
      pontos: [
        { rotulo: 'Nível', texto: `IPCA + ${pct(u.v)} a.a. em ${dia(u.d)}.` },
        x && { rotulo: '12 meses', texto: `${a ? `${mov(a.d)} desde ${desde(a)}. V` : 'v'}ariou de ${pct(x.min.v)} (${dia(x.min.d)}) a ${pct(x.max.v)} (${dia(x.max.d)}).` },
        { rotulo: REAGE, texto: 'taxa e preço andam em sentidos opostos: se a taxa sobe, o título já comprado passa a valer menos antes do vencimento. A taxa costuma subir quando pioram as contas públicas ou o juro externo.' },
      ],
      rodape: rodape(`Última taxa: IPCA + ${pct(u.v)} a.a. em ${dia(u.d)}. Vence em ${dia(ntnb.venc)}. Fonte: ${FONTE.ntnb}, taxa de compra da manhã.`, 'É o juro acima da inflação para quem compra nessa taxa e leva até o vencimento.'),
    }
  },
  'ntnb-curva'({ ntnb }) {
    const c = ntnb && curvaNtnb(ntnb)
    if (!c) return null
    const { pts, curto, longo, topo, piso, r } = c, mes = c.mes ?? [], n = mes.length
    const quedas = mes.filter((p) => p.d < 0).length, altas = mes.filter((p) => p.d > 0).length, faixa = mes.map((p) => Math.abs(p.d)).sort((a, b) => a - b)
    const emUm = !n ? '' : quedas === n || altas === n ? ` Em 1 mês, ${quedas ? 'caiu' : 'subiu'} em todos os ${n} vencimentos, entre ${pp(faixa[0])} e ${pp(faixa.at(-1))}.` : !quedas && !altas ? ` Em 1 mês, nenhum dos ${n} vencimentos mudou.` : ` Em 1 mês, dos ${n} vencimentos, ${altas} subiram e ${quedas} caíram.`
    return {
      base: ntnb.view.ref, titulo: 'Curva da NTN-B',
      resumo: `o juro real ${dif(topo.v, piso) <= 0.5 ? 'é parecido em todos os prazos' : 'muda conforme o prazo'}, entre ${pct(piso)} e ${pct(topo.v)}.${emUm}`,
      pontos: [
        { rotulo: 'Formato', texto: `de ${pct(curto[1])} (${curto[2]}) a ${pct(longo[1])} (${longo[2]}). A taxa mais alta é ${pct(topo.v)}, em ${lista(topo.anos)}.` },
        r && { rotulo: 'Curto e longo', texto: `as variações diárias das taxas de ${curto[2]} e ${longo[2]} ${ligacaoDiaria(r)}.` },
        { rotulo: REAGE, texto: 'os vencimentos curtos reagem mais ao Copom e à inflação próxima. Os longos reagem mais às contas públicas e ao juro externo.' },
      ],
      rodape: rodape(`${pts.length} vencimentos em ${dia(ntnb.view.ref)}. Fonte: ${FONTE.ntnb}, taxa de compra da manhã.`, 'O eixo é o ano de vencimento. As outras linhas mostram os mesmos títulos em datas anteriores.'),
    }
  },
  sofr({ sofr, fed: bruto }) {
    if (!sofr) return null
    const fed = apoio(bruto), u = sofr.pts.at(-1), a = emUmAno(sofr), x = extremos(sofr), f = vigente(fed, u.d), f0 = a && vigente(fed, a.de.d), r = correlacaoCom(sofr, fed)
    const dentro = f && Number.isFinite(f.piso) && (u.v < f.piso ? 'abaixo da' : u.v > f.v ? 'acima da' : 'dentro da')
    return {
      base: u.d, titulo: 'SOFR',
      resumo: a && (f && f0 ? `${seguiu('a SOFR', a.d, 'o teto da faixa do Fed', dif(f.v, f0.v))}.` : `a SOFR ${mov(a.d)} em 12 meses.`),
      pontos: [
        { rotulo: 'Nível', texto: `${pct(u.v)} em ${dia(u.d)}${dentro ? `, ${dentro} faixa do Fed (${pct(f.piso)} a ${pct(f.v)})` : ''}.` },
        x && { rotulo: 'Faixa de 12 meses', texto: `de ${pct(x.min.v)} (${dia(x.min.d)}) a ${pct(x.max.v)} (${dia(x.max.d)}).` },
        r && { rotulo: 'Relação com o Fed', texto: `o nível da SOFR ${nivelContra(r, 'o teto da faixa')}.` },
        { rotulo: REAGE, texto: 'é a base de muitos empréstimos em dólar com taxa flutuante. Quando sobe, a parcela de juros em dólar sobe junto. Fim de mês e de trimestre costumam ter picos curtos.' },
      ],
      rodape: rodape(`Último dado: ${pct(u.v)} em ${dia(u.d)}. Fonte: ${FONTE.sofr}.`, 'Taxa do dia. As médias e a faixa de negócios podem ser ligadas na legenda.'),
    }
  },
  estr({ estr, ecb: bruto }) {
    if (!estr) return null
    const ecb = apoio(bruto), u = estr.pts.at(-1), a = emUmAno(estr), x = vigente(ecb, u.d), x0 = a && vigente(ecb, a.de.d), depois = ecb?.pts.at(-1).d > u.d && ecb.pts.at(-1), r = correlacaoCom(estr, ecb)
    return {
      base: u.d, titulo: '€STR',
      resumo: a && (x && x0 ? `${seguiu('o €STR', a.d, 'a taxa do BCE', dif(x.v, x0.v))}.` : `o €STR ${mov(a.d)} em 12 meses.`),
      pontos: [
        { rotulo: 'Nível', texto: `${pct(u.v)} em ${dia(u.d)}${x ? `, ${posicao(dif(u.v, x.v), 'da taxa de depósito do BCE')} naquele dia (${pct(x.v)})` : ''}.` },
        depois && { rotulo: 'Ainda não aparece aqui', texto: `a taxa do BCE passou a ${pct(depois.v)} em ${dia(depois.d)}, depois do último dado do €STR.` },
        r && { rotulo: 'Relação com o BCE', texto: `o nível do €STR ${nivelContra(r, 'a taxa de depósito')}.` },
        { rotulo: REAGE, texto: 'acompanha a taxa de depósito do BCE quase no mesmo dia da mudança. É uma das referências para dívida em euro com taxa flutuante; muitos empréstimos a empresas usam a Euribor, que não está nesta aba.' },
      ],
      rodape: rodape(`Último dado: ${pct(u.v)} em ${dia(u.d)}. Fonte: ${FONTE.estr}.`, 'Média das operações de um dia em euro, sem garantia.'),
    }
  },
  fed({ fed, us }) {
    if (!fed) return null
    const u = fed.pts.at(-1), dois = us && !us.antigo && noPrazo(us, lerVenc, 2)
    return politica(fed, {
      titulo: 'Fed (faixa-alvo)', quem: 'o Fed', alvo: 'O teto da faixa', nivel: Number.isFinite(u.piso) ? `faixa de ${pct(u.piso)} a ${pct(u.v)}` : pct(u.v), fonte: FONTE.fed,
      extra: dois && { rotulo: 'Comparação com o mercado', texto: `o Treasury de 2 anos paga ${pct(dois.v)} em ${dia(us.base)}, ${posicao(dif(dois.v, u.v), 'do teto da faixa')}.` },
      reage: 'juro maior nos EUA costuma fortalecer o dólar e puxar para cima os juros longos de outros países, inclusive o Brasil.',
      leia: 'A linha é o teto da faixa.',
    })
  },
  ecb: ({ ecb }) => ecb && politica(ecb, { titulo: 'BCE (depósito)', quem: 'o BCE', alvo: 'A taxa', nivel: pct(ecb.pts.at(-1).v), fonte: FONTE.ecb, reage: 'juro maior na zona do euro costuma ajudar o euro diante do dólar e encarecer a dívida em euro.', leia: 'Cada degrau marca o dia em que a nova taxa passou a valer.' }),
  boj: ({ boj }) => boj && politica(boj, { titulo: 'Japão (meta overnight)', quem: 'o Banco do Japão', alvo: 'A meta aproximada', nivel: `cerca de ${pct(boj.pts.at(-1).v)}`, fonte: FONTE.boj, reage: 'juro maior no Japão encarece tomar dinheiro em iene para aplicar em outros países. Quando essas posições são desfeitas, moedas como o real podem oscilar mais.', leia: 'Alvo aproximado; cada degrau é a primeira data em que o nível aparece na série.' }),
  'curva-us': ({ us }) => curvaExterna(us, { titulo: 'Treasuries', fonte: FONTE.us, reage: 'o Treasury de 10 anos é referência para o custo longo no mundo. Alta forte costuma pressionar juros longos e moedas de países emergentes.', leia: 'O eixo é o prazo do título, não a data.' }),
  'curva-eu': ({ eu }) => curvaExterna(eu, { titulo: 'Curva do euro (AAA)', fonte: FONTE.eu, reage: 'quando sobe, captar em euro a prazo longo costuma ficar mais caro. Costuma andar na mesma direção dos Treasuries, com força diferente.', leia: 'O eixo é o prazo, não a data. São títulos soberanos com nota AAA. O cálculo é diferente do usado nos Treasuries: compare o formato, não o nível.' }),
}

const politica = (s, { titulo, quem, alvo, nivel, fonte, extra, reage, leia }) => {
  const u = s.pts.at(-1), a = politicaEmUmAno(s), m = a && mudancas(s.pts, s.inicio)
  const fez = m?.ultima && (m.altas && m.quedas ? `fez ${contagem(m)}` : `${m.altas ? 'subiu' : 'cortou'} o juro ${vezes(m.altas + m.quedas, 'vez', 'vezes')}`)
  return {
    base: u.d, titulo,
    resumo: a && (fez ? `${quem} ${fez} em 12 meses. ${alvo} ${a.d === 0 ? `terminou no mesmo nível, ${pct(u.v)}` : `foi de ${pct(a.de.v)} para ${pct(u.v)}`}.` : `${quem} não mudou o juro em 12 meses.`),
    pontos: [{ rotulo: 'Nível', texto: `${nivel}, desde ${dia(u.d)}.` }, extra, { rotulo: REAGE, texto: reage }],
    rodape: rodape(`Nível atual: ${nivel}, desde ${dia(u.d)}. Conferido em ${dia(s.conferido)}. Fonte: ${fonte}.`, leia),
  }
}

const curvaExterna = (c, { titulo, fonte, reage, leia }) => {
  const dois = noPrazo(c, lerVenc, 2), dez = noPrazo(c, lerVenc, 10), tr = noPrazo(c, lerVenc, 30)
  if (!dois || !dez) return null
  const f = formato(dois.ano, dez.ano, dif(dez.v, dois.v))
  return {
    base: c.base, titulo,
    resumo: f && `desde ${dia(compara(c, 'y1'))}, ${doisPrazos('2 anos', dois.ano, '10 anos', dez.ano)}. ${f}.`,
    pontos: [
      { rotulo: 'Níveis', texto: `${lista([[dois, 2], [dez, 10], [tr, 30]].filter(([x]) => x).map(([x, a]) => `${pct(x.v)} em ${a} anos`))}.` },
      { rotulo: 'Formato', texto: `curva ${inclinacao(dois, dez, '2 anos', '10 anos')}.` },
      dois.mes != null && dez.mes != null && { rotulo: '1 mês', texto: `${doisPrazos('2 anos', dois.mes, '10 anos', dez.mes)}, desde ${dia(compara(c, 'm1'))}.` },
      { rotulo: REAGE, texto: reage },
    ],
    rodape: rodape(`Última curva: ${dia(c.base)}. Fonte: ${fonte}.`, leia),
  }
}

// O Treasury só entra na conta com data até 7 dias anterior à do cupom.
const cupomDe = ({ br, cc, us }, d) => {
  if (!br || !cc || !d) return null
  const dUs = us && matchUsDate(us.set, d), perto = dUs && dUs <= d && entre(dUs, d) <= VELHO
  return leituraCupom({ br: br.set, cc: cc.set, us: perto ? us.set : undefined }, d, perto ? dUs : d).find((r) => r.du === 252) ?? null
}

// Correlação de níveis entre uma taxa diária e o juro de política vigente em cada dia, nos 12 meses do gráfico.
const correlacaoCom = (diaria, politica) => (diaria && politica
  ? correlacao(diaria.pts.filter((p) => p.d >= diaria.inicio).map((p) => [p.v, vigente(politica, p.d)?.v]).filter((x) => Number.isFinite(x[1])))
  : null)

function curvaNtnb(ntnb) {
  const { view } = ntnb, pts = view.curve?.curves?.[view.ref]
  if (!pts || pts.length < 2) return null
  const taxas = pts.map((p) => cent(p[1])), max = Math.max(...taxas)
  const mesD = view.curve.compare.find((c) => c.id === 'mes')?.date, antes = mesD && new Map(view.curve.curves[mesD].map((p) => [p[2], p[1]]))
  const [a, b] = [view.vencimentos[0], view.vencimentos.at(-1)].map((v) => view.series[v]), de = isoMenos(view.ref, 365)
  // variação de um dia de coleta para o seguinte, só quando os dois títulos têm taxa nos dois dias
  const pares = view.dates.flatMap((d, i) => (i && d > de && [a[i], a[i - 1], b[i], b[i - 1]].every(Number.isFinite) ? [[a[i] - a[i - 1], b[i] - b[i - 1]]] : []))
  return {
    pts, curto: pts[0], longo: pts.at(-1), piso: Math.min(...taxas) / 100, topo: { v: max / 100, anos: pts.filter((p) => cent(p[1]) === max).map((p) => p[2]) },
    mes: antes && pts.filter((p) => antes.has(p[2])).map((p) => ({ ano: p[2], d: dif(p[1], antes.get(p[2])) })), r: correlacao(pares),
  }
}

// O que a tela usa: propriedades da lâmpada e linhas do rodapé. Sem dado, null (o gráfico já avisa que está indisponível).
const ORIGEM = { cdi: 'cdi', cdif: 'br', 'curva-br': 'br', 'curva-cc': 'cc', ntnb: 'ntnb', 'ntnb-curva': 'ntnb', sofr: 'sofr', estr: 'estr', fed: 'fed', ecb: 'ecb', boj: 'boj', 'curva-us': 'us', 'curva-eu': 'eu' }
// Fonte de tudo o que entra na lâmpada, inclusive das séries de comparação.
const FONTE_DA_LAMPADA = { cdif: 'B3 e Banco Central', 'curva-cc': 'B3 e Tesouro dos EUA', sofr: 'Fed de Nova York e Federal Reserve', fed: 'Federal Reserve e Tesouro dos EUA' }
export function analiseGrafico(kind, dados) {
  const a = GRAFICO[kind]?.(dados)
  if (!a) return null
  const origem = dados[ORIGEM[kind]]
  const pontos = [aviso(origem), a.resumo && { rotulo: 'Em resumo', texto: a.resumo }, ...a.pontos].filter(Boolean)
  return {
    leitura: { titulo: `${a.titulo}: o que os números mostram`, periodo: `Dados até ${dia(origem.conferido ?? a.base)}`, pontos: pontos.map((p) => ({ ...p, texto: limpa(p.texto) })), nota: `Fonte: ${FONTE_DA_LAMPADA[kind] ?? FONTE[ORIGEM[kind]]}. ${NOTA}` },
    rodape: a.rodape.map(limpa),
  }
}

// ---- Leitura executiva: Brasil e Mundo ----

const usavel = (x) => (x && !x.antigo ? x : null)
const card = (nome, naFrase, valor, x) => x && { nome, naFrase, valor: valor(x), mes: x.mes ?? null, ano: x.ano ?? null }
const taxa = (x) => pct(x.v), acimaDoIpca = (x) => `IPCA + ${pct(x.v)}`
const doDia = (s) => s && { v: s.pts.at(-1).v, mes: emUmMes(s)?.d, ano: emUmAno(s)?.d }
const daPolitica = (s) => s && { v: s.pts.at(-1).v, mes: politicaEmUmMes(s)?.d, ano: politicaEmUmAno(s)?.d }
const ligacao = (titulo, fato, leitura) => fato && { titulo, fato: limpa(fato), leitura }
const PARADO = 0.05 // até 0,05 p.p. conta como "quase sem mudança"
const parado = (d) => d != null && Math.abs(d) < PARADO
const direcao = (ds) => (ds.every((d) => d >= PARADO) ? 1 : ds.every((d) => d <= -PARADO) ? -1 : 0) // todos na mesma direção?

// Abertura quando os gráficos andaram misturados: "Em queda em 1 mês: A e B. Em alta: C. Quase sem mudança: D."
const quemAndou = (cards, campo, periodo) => {
  const com = cards.filter((c) => c[campo] != null)
  const partes = [['Em queda', (d) => d <= -PARADO], ['Em alta', (d) => d >= PARADO], ['Quase sem mudança', parado]]
    .map(([nome, teste]) => [nome, com.filter((c) => teste(c[campo])).map((c) => c.naFrase)]).filter(([, g]) => g.length)
  return partes.length ? partes.map(([nome, g], i) => `${nome}${i ? '' : ` em ${periodo}`}: ${lista(g)}.`).join(' ') : null
}
const estado = (fontes) => {
  const datas = fontes.filter(([, x]) => usavel(x)).map(([, x]) => x.conferido ?? x.base).sort()
  const nomes = (teste) => lista(fontes.filter(([, x]) => teste(x)).map(([nome, x]) => (x ? `${nome} (${dia(x.conferido ?? x.base)})` : nome)))
  const falta = nomes((x) => !x), antigo = nomes((x) => x?.antigo), pendente = nomes((x) => x?.pendente && !x.antigo)
  return {
    data: !datas.length ? null : datas[0] === datas.at(-1) ? `Dados de ${dia(datas[0])}` : `Último dado de cada gráfico, entre ${dia(datas[0])} e ${dia(datas.at(-1))}`,
    avisos: [falta && `Sem dado agora: ${falta}.`, antigo && `Dado antigo, fora desta leitura: ${antigo}.`, pendente && `Atualização pendente, com o último dado disponível: ${pendente}.`].filter(Boolean),
  }
}

function brasil(d) {
  const [cdi, br, cc, ntnb] = [d.cdi, d.br, d.cc, d.ntnb].map(usavel), us = usavel(d.us)
  const di = (du) => noPrazo(br, lerBr, du), um = di(252), dois = di(504), cinco = di(1260), cupom = noPrazo(cc, lerBr, 252)
  const real = doDia(ntnb), nc = ntnb && curvaNtnb(ntnb), mesBr = compara(br, 'm1')
  // CDI contra a curva: as mesmas duas datas da B3, para os dois lados da comparação.
  const cdiFim = cdi && br && em(cdi, br.base), cdiDe = cdiFim && mesBr && em(cdi, mesBr), cdiMes = cdiDe ? dif(cdiFim.v, cdiDe.v) : null
  const cdiMudou = cdiFim && cdiFim.v !== cdi.pts.at(-1).v // o CDI mudou depois da última curva
  const cards = [
    card('CDI', 'CDI', taxa, doDia(cdi)),
    card('CDI futuro, 1 ano', 'CDI futuro', taxa, um),
    card('DI x pré, 5 anos', 'DI de 5 anos', taxa, cinco),
    card('Cupom cambial, 1 ano', 'cupom cambial', taxa, cupom),
    card(ntnb?.rotulo, ntnb?.rotulo, acimaDoIpca, real),
    card(`NTN-B ${nc?.longo[2]}`, `NTN-B ${nc?.longo[2]}`, acimaDoIpca, nc && { v: nc.longo[1], mes: nc.mes?.find((p) => p.ano === nc.longo[2])?.d, ano: vencAno(ntnb) }),
  ].filter(Boolean)
  // Abertura: CDI parado e taxas de mercado todas na mesma direção; senão, a lista de quem andou.
  const mercado = cinco?.mes != null && real?.mes != null ? direcao([cinco.mes, real.mes]) : 0
  const doCupom = cupom?.mes == null ? '' : parado(cupom.mes) ? ' O cupom cambial, que é o juro em dólar no Brasil, quase não mudou.' : ` O cupom cambial, que é o juro em dólar no Brasil, ${mov(cupom.mes)}.`
  const resumo = mercado && parado(cdiMes) && !cdiMudou ? `O mercado passou a negociar juros ${mercado > 0 ? 'maiores' : 'menores'} em 1 mês, mesmo com o CDI parado: o DI de 5 anos ${mov(cinco.mes)} e a ${ntnb.rotulo}, ${pp(real.mes)}.${doCupom}` : quemAndou(cards, 'mes', '1 mês')
  // Nominal e real no mesmo prazo: subtração simples entre as taxas exibidas, sem virar inflação implícita.
  const du = ntnb && br && (entre(br.base, ntnb.venc) / 365) * 252, nom = du && di(du), realAntes = mesBr && ntnb && em(ntnb, mesBr)
  const dist = nom && dif(nom.v, real.v), distAntes = nom?.mes != null && realAntes ? dif(lerBr(br, mesBr, du), realAntes.v) : null
  const mesCc = compara(cc, 'm1'), l = cupom && cupomDe({ br, cc, us }, cc.base), l1 = cupom && cupomDe({ br, cc, us }, mesCc)
  const incl = um && cinco && dif(cinco.v, um.v), inclAntes = um?.mes != null && cinco?.mes != null ? dif(incl, dif(cinco.mes, um.mes)) : null
  const dias = br?.set.historyDays
  return {
    cards, resumo: resumo && limpa(resumo),
    ligacoes: [
      ligacao('CDI, CDI futuro e DI x pré: hoje e o que o mercado espera', cdiFim && um && cinco && `${cdiMudou ? `Em ${dia(br.base)}, o CDI estava` : 'O CDI está'} em ${pct(cdiFim.v)}. A curva embute média de ${pct(um.v)} em 1 ano${dois ? ` e de ${pct(dois.v)} em 2 anos` : ''}.${cdiMes != null && cinco.mes != null ? ` ${cdiMudou ? `Entre ${dia(mesBr)} e ${dia(br.base)}` : `Desde ${dia(mesBr)}`}, o CDI ${mov(cdiMes)} e o DI de 5 anos ${mov(cinco.mes)}.` : ''}`,
        parado(cdiMes) && cinco?.mes != null && !parado(cinco.mes) ? 'quando o CDI está parado e o DI longo anda, o que mudou costuma ser a expectativa ou o prêmio de risco, não o juro do dia.' : 'o CDI muda com o Copom; o DI muda antes, com a expectativa. Por isso os dois podem andar em ritmos diferentes.'),
      ligacao('DI x pré e NTN-B: juro nominal e juro real', dist != null && `No prazo da ${ntnb.rotulo}, o DI está ${posicao(dist, 'do juro real')} (${pct(nom.v)} contra IPCA + ${pct(real.v)}).${distAntes != null ? ` Em ${dia(mesBr)}, estava ${posicao(distAntes, 'dele')}.` : ''} É uma conta simples, não a inflação que o mercado projeta.`,
        distAntes == null || parado(dif(dist, distAntes)) ? 'a distância entre os dois costuma acompanhar a inflação esperada e o prêmio de risco.' : dist < distAntes ? 'distância menor costuma vir de inflação esperada ou prêmio de risco menores.' : 'distância maior costuma vir de inflação esperada ou prêmio de risco maiores.'),
      ligacao('DI x pré e cupom cambial: o dólar embutido', l?.depreciacao != null && `Juntos, DI e cupom de 1 ano embutem ${dolar(l.depreciacao)}${l1?.depreciacao != null ? ` ${dolarAntes(l.depreciacao, l1.depreciacao, mesCc)}.${um.mes != null && cupom.mes != null ? ` O DI de 1 ano ${mov(um.mes)} e o cupom ${mov(cupom.mes)}.` : ''}` : ''}`,
        l1?.depreciacao == null || l.depreciacao < 0 || l1.depreciacao < 0 || parado(dif(l.depreciacao, l1.depreciacao)) ? 'essa diferença define a distância entre o dólar a termo e o dólar à vista.' : l.depreciacao < l1.depreciacao ? 'com menos alta embutida, o dólar a termo fica mais perto do dólar à vista e proteger uma dívida em dólar tende a custar menos em reais.' : 'com mais alta embutida, o dólar a termo se afasta do dólar à vista e proteger uma dívida em dólar tende a custar mais em reais.'),
      ligacao('Curvas do DI e da NTN-B: curto e longo', incl != null && nc && `No DI, a taxa de 5 anos está ${posicao(incl, 'da de 1 ano')}.${inclAntes != null ? ` Em ${dia(mesBr)}, estava ${posicao(inclAntes, 'dela')}.` : ''} Na NTN-B, a de ${nc.longo[2]} está ${posicao(dif(nc.longo[1], nc.curto[1]), `da de ${nc.curto[2]}`)}.`,
        incl < 0 ? 'prazo longo pagando menos que o curto costuma indicar espera de juro menor à frente.' : inclAntes == null || parado(dif(incl, inclAntes)) ? 'prazo longo pagando mais costuma indicar prêmio por incerteza, sobretudo com as contas públicas.' : incl < inclAntes ? 'diferença menor entre longo e curto costuma indicar menos prêmio por incerteza ou espera de juro menor.' : 'diferença maior entre longo e curto costuma indicar mais prêmio por incerteza, sobretudo com as contas públicas.'),
    ].filter(Boolean),
    correlacao: nc?.r ? `na NTN-B, as variações diárias das taxas de ${nc.curto[2]} e ${nc.longo[2]} ${ligacaoDiaria(nc.r)}. ${dias && dias < 60 ? `DI, CDI futuro e cupom ainda têm só ${dias} dias de curva guardados; por isso são comparados pela variação.` : 'DI, CDI futuro e cupom são comparados pela variação entre as datas da tela.'} O CDI só muda com o Copom.` : null,
    mesa: cdiFim && um && dois && `antes do spread do banco, a base do prefixado está em ${pct(um.v)} em 1 ano e ${pct(dois.v)} em 2 anos, contra CDI de ${pct(cdiFim.v)}${cdiMudou ? ` em ${dia(br.base)}` : ''}. No pós-fixado, o custo muda com o CDI até o fim do contrato. No prefixado, a taxa fica travada na contratação. Qual dos dois custa menos no fim depende do caminho do CDI.`,
    observar: 'decisões do Copom, IPCA, contas públicas e dólar. Eles podem mexer em todos estes gráficos.',
    ...estado([['CDI', d.cdi], ['DI x pré', d.br], ['cupom cambial', d.cc], ['NTN-B', d.ntnb]]),
  }
}
const vencAno = (ntnb) => {
  const c = ntnb.view.curve, id = c.compare.find((x) => x.id === 'ano')?.date, [, v, ano] = c.curves[ntnb.view.ref].at(-1)
  return id ? dif(v, c.curves[id].find((p) => p[2] === ano)?.[1]) : null
}

function mundo(d) {
  const [sofr, fed, estr, ecb, boj, us, eu, cdi, br] = [d.sofr, d.fed, d.estr, d.ecb, d.boj, d.us, d.eu, d.cdi, d.br].map(usavel)
  const us2 = noPrazo(us, lerVenc, 2), us10 = noPrazo(us, lerVenc, 10), eu10 = noPrazo(eu, lerVenc, 10), di5 = noPrazo(br, lerBr, 1260)
  const S = doDia(sofr), E = doDia(estr), F = daPolitica(fed), B = daPolitica(ecb), J = daPolitica(boj)
  const cards = [
    card('SOFR', 'SOFR', taxa, S), card('Fed, teto da faixa', 'Fed', taxa, F), card('€STR', '€STR', taxa, E), card('BCE, depósito', 'BCE', taxa, B), card('Japão, meta', 'Japão', taxa, J),
    card('Treasury de 10 anos', 'Treasury de 10 anos', taxa, us10), card('Curva do euro, 10 anos', 'juro de 10 anos do euro', taxa, eu10),
  ].filter(Boolean)
  const bcs = [['do Fed', F, 'nos EUA'], ['do BCE', B, 'na zona do euro'], ['do Banco do Japão', J, 'no Japão']].filter(([, x]) => x?.ano != null)
  const basico = bcs.length === 3 ? direcao(bcs.map(([, x]) => x.ano)) : 0
  const cdiAno = cdi && fed && doInicio(cdi), hojeBr = cdi && F && dif(cdi.pts.at(-1).v, vigente(fed, cdi.base)?.v), antesBr = cdiAno && dif(cdiAno.v, vigente(fed, cdiAno.d)?.v)
  // Juro básico no mesmo intervalo da taxa de um dia: uma decisão posterior ao último €STR não entra na comparação.
  const noIntervalo = (s, banco) => { const de = s && banco && vigente(banco, doInicio(s)?.d ?? ''); return de && dif(vigente(banco, s.base).v, de.v) }
  const fedDia = noIntervalo(sofr, fed), bceDia = noIntervalo(estr, ecb), bceDepois = ecb && estr && ecb.pts.at(-1).d > estr.base && ecb.pts.at(-1)
  const umDia = S?.ano != null && E?.ano != null && direcao([S.ano, E.ano]) === basico
  const deUmDia = !umDia ? '' : foiJunto(S.ano, fedDia) && foiJunto(E.ano, bceDia) ? ` As taxas de um dia foram junto: ${pp(S.ano)} em dólar (SOFR) e ${pp(E.ano)} em euro (€STR).` : ` As taxas de um dia ${basico > 0 ? 'subiram' : 'caíram'} ${pp(S.ano)} em dólar (SOFR) e ${pp(E.ano)} em euro (€STR).`
  const doBrasil = hojeBr > 0 && antesBr > 0 && hojeBr !== antesBr ? ` A distância entre o CDI e o teto do Fed ${hojeBr < antesBr ? 'caiu' : 'subiu'} de ${n2(antesBr)} para ${n2(hojeBr)} p.p.` : ''
  const resumo = basico ? `Em 12 meses, o juro básico ${basico > 0 ? 'subiu' : 'caiu'} ${lista(bcs.map(([, , onde]) => onde))}.${deUmDia}${doBrasil}` : quemAndou(cards, 'ano', '12 meses')
  const dia1 = [S?.ano != null && fedDia != null && `a SOFR ${mov(S.ano)} e o teto do Fed ${mov(fedDia)}`, E?.ano != null && bceDia != null && `${bceDepois ? `até ${dia(estr.base)}, ` : ''}o €STR ${mov(E.ano)} e a taxa do BCE ${mov(bceDia)}${bceDepois ? ` sem contar a mudança de ${dia(bceDepois.d)}` : ''}`].filter(Boolean)
  const incl = us2 && us10 && dif(us10.v, us2.v), ano = us && compara(us, 'y1'), inclAno = incl != null && ano ? dif(lerVenc(us, ano, 10), lerVenc(us, ano, 2)) : null
  const longe = us10?.ano != null && eu10?.ano != null, aquiEla = us10?.mes != null && di5?.mes != null
  const correl = [[correlacaoCom(sofr, fed), 'o nível da SOFR', 'o teto do Fed'], [correlacaoCom(estr, ecb), 'o nível do €STR', 'a taxa do BCE']].filter(([r]) => r)
  return {
    cards, resumo: resumo && limpa(resumo),
    ligacoes: [
      ligacao('Fed, BCE e Japão: juro básico', bcs.length > 1 && `Em 12 meses, ${lista(bcs.map(([n, x]) => `o juro ${n} ${mov(x.ano)}`))}.`,
        basico > 0 ? 'alta em vários países ao mesmo tempo costuma encarecer a captação em dólar, euro e iene.' : basico < 0 ? 'queda em vários países ao mesmo tempo costuma baratear a captação em dólar, euro e iene.' : 'quando os bancos centrais andam em ritmos diferentes, a moeda do país que sobe mais o juro costuma ganhar força.'),
      ligacao('SOFR e €STR: o repasse para o juro do dia', dia1.length > 0 && `Em 12 meses, ${dia1.join('; ')}.`,
        'as taxas de um dia seguem a decisão quase na hora. Dívida atrelada a elas sente primeiro.'),
      ligacao('Fed e Treasuries: curto e longo nos EUA', F && incl != null && `O Treasury de 2 anos paga ${pct(us2.v)}, ${posicao(dif(us2.v, F.v), 'do teto do Fed')}. O de 10 anos está ${posicao(incl, 'do de 2 anos')}.${inclAno != null ? ` Há 12 meses, estava ${posicao(inclAno, 'dele')}.` : ''}`,
        us2 && F && doisAnos(us2.v, fed.pts.at(-1))),
      ligacao('Treasuries e curva do euro: juro longo', longe && `Em 12 meses, o juro de 10 anos ${mov(us10.ano)} nos EUA e ${mov(eu10.ano)} na zona do euro.${us10.mes != null && eu10.mes != null ? ` Em 1 mês, ${mov(us10.mes)} nos EUA e ${mov(eu10.mes)} na zona do euro.` : ''}`,
        'os juros longos dos dois lados costumam andar juntos. Quando um sobe mais, a moeda desse lado costuma ganhar força.'),
      ligacao('Mundo e Brasil: a diferença de juros', hojeBr != null && `O CDI está ${posicao(hojeBr, 'do teto do Fed')}.${antesBr != null ? ` Há 12 meses, estava ${posicao(antesBr, 'dele')}.` : ''}${aquiEla ? ` Em 1 mês, o Treasury de 10 anos ${mov(us10.mes)} e o DI de 5 anos ${mov(di5.mes)}.` : ''}`,
        `${antesBr == null || hojeBr === antesBr ? 'a diferença de juros é um dos fatores que atraem dinheiro de fora para o real.' : hojeBr < antesBr ? 'diferença menor costuma reduzir o interesse de fora pelo real e enfraquecê-lo diante do dólar.' : 'diferença maior costuma aumentar o interesse de fora pelo real e fortalecê-lo diante do dólar.'}${aquiEla && !parado(us10.mes) && !parado(di5.mes) && Math.sign(us10.mes) !== Math.sign(di5.mes) ? ' Quando o juro longo anda para um lado aqui e para o outro lá fora, o motivo costuma ser mais local do que externo.' : ''}`),
    ].filter(Boolean),
    correlacao: correl.length ? `${correl.map(([r, nome, chefe]) => `${nome} ${nivelContra(r, chefe)}`).join('; ')}. As curvas são comparadas pela variação entre as datas da tela.` : null,
    mesa: (S || E) && `antes do spread e do custo da proteção cambial, ${lista([S && `a SOFR, base de muitos empréstimos em dólar, está em ${pct(S.v)}`, E && `o €STR, referência de um dia em euro, está em ${pct(E.v)}`].filter(Boolean))}.${E ? ' Muitos empréstimos em euro usam a Euribor, que não está nesta aba.' : ''}`,
    observar: 'reuniões do Fed, do BCE e do Banco do Japão, e os dados de inflação e emprego nos EUA.',
    ...estado([['SOFR', d.sofr], ['Fed', d.fed], ['€STR', d.estr], ['BCE', d.ecb], ['Japão', d.boj], ['Treasuries', d.us], ['curva do euro', d.eu], ['CDI', d.cdi]]),
  }
}
// Treasury de 2 anos contra a faixa do Fed: acima do teto, abaixo do piso ou dentro dela.
const doisAnos = (v, { v: teto, piso = teto }) => (cent(v) > cent(teto) ? 'título de 2 anos acima do teto do Fed costuma indicar que o mercado espera juro igual ou maior à frente, sem corte por perto.'
  : cent(v) < cent(piso) ? 'título de 2 anos abaixo da faixa do Fed costuma indicar que o mercado espera corte.'
    : 'título de 2 anos dentro da faixa do Fed costuma indicar que o mercado espera juro parecido à frente.')

export const leituraExecutiva = (regiao, dados) => (regiao === 'brasil' ? brasil : mundo)(dados)
