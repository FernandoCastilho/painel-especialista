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
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const NOTA = 'Conta feita sobre os dados do gráfico. Não é previsão nem recomendação de investimento.'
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
    const conferido = Number.isFinite(Date.parse(s.checkedAt)) || Number.isFinite(s.checkedAt) ? new Date(s.checkedAt).toISOString().slice(0, 10) : null
    const x = serieDe((s.points ?? []).map((p) => ({ d: p.date, v: p.upper ?? p.value, piso: p.lower })), policy.stale || s.stale)
    return x && conferido ? comIdade({ ...x, conferido }, conferido) : null
  }
  const daCurva = (k) => comIdade(curvaDe(c?.[k], curves?.stale || c?.stale?.[k]))
  const venc = ntnb ? vencPadrao(ntnb) : null
  const e = estr?.data?.series
  return {
    cdi: daSerie('cdi'), selic: serieDe(deMacro(m?.selic)), sofr: daSerie('sofr'),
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
// Mudanças de nível depois da data: { altas, quedas, ultima }.
const mudancas = (pts, desde, minimo = 0.005) => pts.reduce((r, p, i) => {
  const d = i && p.d > desde ? p.v - pts[i - 1].v : 0
  return Math.abs(d) < minimo ? r : { altas: r.altas + (d > 0), quedas: r.quedas + (d < 0), ultima: p.d }
}, { altas: 0, quedas: 0, ultima: null })
const extremos = (s) => {
  const pts = s.pts.filter((p) => p.d >= s.inicio)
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
const forca = (r) => (Math.abs(r) >= 0.8 ? 'forte' : Math.abs(r) >= 0.5 ? 'moderada' : 'fraca')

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
  return `${Math.abs(d) < 0.25 ? 'quase plana' : d > 0 ? 'inclinada para cima' : 'invertida'}: a taxa de ${b} está ${posicao(d, `da de ${a}`)}`
}
// O que aconteceu com a distância entre o prazo curto e o longo.
const formato = (dCurto, dLongo) => {
  if (dCurto == null || dLongo == null) return null
  const d = dif(dLongo, dCurto)
  if (Math.abs(d) < 0.1) return 'Curto e longo andaram quase igual'
  const [mais, menos] = dCurto > 0 && dLongo > 0 ? ['O longo subiu mais que o curto', 'O curto subiu mais que o longo'] : dCurto < 0 && dLongo < 0 ? ['O curto caiu mais que o longo', 'O longo caiu mais que o curto'] : []
  return `${mais ? `${d > 0 ? mais : menos}: a` : 'A'} curva ficou ${d > 0 ? 'mais' : 'menos'} inclinada`
}
// Dólar embutido na curva, com o antes: a direção vai na palavra, nunca num número negativo solto.
const dolar = (v) => `${v < 0 ? 'queda' : 'alta'} do dólar de ${pct(Math.abs(v))} a.a.`
const dolarAntes = (v, antes, d) => `Em ${dia(d)} ${(antes < 0) === (v < 0) ? `eram ${pct(Math.abs(antes))}` : `era ${dolar(antes)}`}`
const desde = (v) => `${dia(v.de.d)} (${pct(v.de.v)})`
const aviso = (x) => (x.pendente || x.antigo) && { rotulo: 'Atenção', texto: `atualização pendente. Os números valem para ${dia(x.conferido ?? x.base)}.` }
const rodape = (ultimo, ...resto) => [ultimo, resto.filter(Boolean).join(' ')].filter(Boolean)
const nota = (fonte) => `Fonte: ${fonte}. ${NOTA}`

const FONTE = { cdi: 'Banco Central', br: 'B3', cc: 'B3', ntnb: 'Tesouro Transparente (Tesouro Direto)', sofr: 'Fed de Nova York', estr: 'Banco Central Europeu', fed: 'Federal Reserve', ecb: 'Banco Central Europeu', boj: 'Banco do Japão, compilado pelo BIS', us: 'Tesouro dos EUA', eu: 'Banco Central Europeu' }

// ---- Um gráfico por vez: { leitura (lâmpada), rodape (comentário) } ----

const GRAFICO = {
  cdi({ cdi, selic }) {
    if (!cdi) return null
    const u = cdi.pts.at(-1), a = emUmAno(cdi), meta = vigente(selic, u.d)
    const m = a && mudancas(cdi.pts, a.de.d)
    const passos = m && [m.quedas && vezes(m.quedas, 'corte', 'cortes'), m.altas && vezes(m.altas, 'alta', 'altas')].filter(Boolean)
    return {
      base: u.d, titulo: 'CDI',
      pontos: [
        { rotulo: 'Nível', texto: `${pct(u.v)} a.a. em ${dia(u.d)}${meta ? `, ${posicao(dif(u.v, meta.v), 'da meta da Selic')} (${pct(meta.v)})` : ''}.` },
        a && { rotulo: '12 meses', texto: `${mov(a.d)} desde ${desde(a)}${passos.length ? `, em ${lista(passos)}. A última mudança foi em ${dia(m.ultima)}` : ', sem mudança de nível'}.` },
        { rotulo: REAGE, texto: 'o CDI acompanha a meta da Selic. Quando o Copom muda a meta, o crédito pós-fixado e as aplicações em CDI mudam de taxa logo em seguida.' },
      ],
      rodape: rodape(`Último dado: ${pct(u.v)} a.a. em ${dia(u.d)}. Fonte: ${FONTE.cdi}.`, 'Taxa de um dia, mostrada ao ano.'),
    }
  },
  cdif({ br, cdi }) {
    const um = noPrazo(br, lerBr, 252), h = br && horizonTable(br.set.curves[br.base])
    if (!um) return null
    const mes = compara(br, 'm1')
    const trechos = h.filter((r) => r.fwd != null), menor = trechos.length > 1 && trechos.reduce((a, b) => (cent(b.fwd) < cent(a.fwd) ? b : a))
    const i = menor ? h.indexOf(menor) : 0, fim = trechos.at(-1)
    const agora = cdi && !cdi.antigo && dif(um.v, cdi.pts.at(-1).v)
    return {
      base: br.base, titulo: 'CDI futuro',
      pontos: [
        { rotulo: 'O que a curva embute', texto: `CDI médio de ${pct(um.v)} a.a. em 1 ano${Number.isFinite(agora) ? `, ${posicao(agora, 'do CDI de hoje')} (${pct(cdi.pts.at(-1).v)})` : ''}.` },
        menor && { rotulo: 'Caminho', texto: menor === fim ? `a taxa cai até o fim da curva: ${pct(menor.fwd)} a.a. no trecho de ${h[i - 1].label} a ${menor.label}.` : `o ponto mais baixo é ${pct(menor.fwd)} a.a., no trecho de ${h[i - 1].label} a ${menor.label}. No trecho de ${h.at(-2).label} a ${h.at(-1).label}, ${cent(fim.fwd) === cent(menor.fwd) ? 'repete' : 'sobe para'} ${pct(fim.fwd)}.` },
        um.mes != null && { rotulo: '1 mês', texto: `o CDI médio embutido para 1 ano ${mov(um.mes)}. Era ${pct(lerBr(br, mes, 252))} a.a. em ${dia(mes)}.` },
        { rotulo: REAGE, texto: 'essa curva muda todo dia com inflação, contas públicas, dólar e sinais do Copom. Ela inclui prêmio de risco, por isso pode ficar acima do CDI que os analistas esperam.' },
      ],
      rodape: rodape(`Base: DI x pré de ${dia(br.base)}. CDI médio embutido em 1 ano: ${pct(um.v)} a.a. Fonte: ${FONTE.br}.`, 'O eixo mostra datas futuras. É o preço do mercado, não uma projeção oficial.'),
    }
  },
  'curva-br'({ br }) {
    const p = (du) => noPrazo(br, lerBr, du), um = p(252), dois = p(504), cinco = p(1260), dez = p(2520)
    if (!um || !cinco) return null
    const f = formato(um.mes, cinco.mes)
    return {
      base: br.base, titulo: 'DI x pré',
      pontos: [
        { rotulo: 'Níveis', texto: `${lista([[um, '1 ano'], [dois, '2 anos'], [cinco, '5 anos'], [dez, '10 anos']].filter(([x]) => x).map(([x, t]) => `${pct(x.v)} em ${t}`))}.` },
        { rotulo: 'Formato', texto: `curva ${inclinacao(um, cinco, '1 ano', '5 anos')}.` },
        um.mes != null && cinco.mes != null && { rotulo: '1 mês', texto: `a taxa de 1 ano ${mov(um.mes)} e a de 5 anos ${mov(cinco.mes)} desde ${dia(compara(br, 'm1'))}. ${f}.` },
        { rotulo: REAGE, texto: 'o crédito prefixado parte desta curva, no prazo da operação. Quando ela cai, o custo de base do prefixado costuma cair junto; quando sobe, encarece.' },
      ],
      rodape: rodape(`Última curva: ${dia(br.base)}. Fonte: ${FONTE.br}, ajustes dos futuros de DI.`, 'O eixo é o prazo de vencimento, não a data.'),
    }
  },
  'curva-cc'({ br, cc, us }) {
    const um = noPrazo(cc, lerBr, 252), cinco = noPrazo(cc, lerBr, 1260)
    if (!um) return null
    const l = cupomDe({ br, cc, us }, cc.base), antes = cupomDe({ br, cc, us }, compara(cc, 'm1'))
    return {
      base: cc.base, titulo: 'Cupom cambial',
      pontos: [
        { rotulo: 'Nível', texto: `${pct(um.v)} a.a. em 1 ano${cinco ? ` e ${pct(cinco.v)} em 5 anos` : ''}${l?.premio ? `. Em 1 ano, está ${posicao(dif(l.premio.spread, 0), 'do Treasury de mesmo prazo')}, os dois em taxa efetiva anual` : ''}.` },
        um.mes != null && { rotulo: '1 mês', texto: `o cupom de 1 ano ${mov(um.mes)} desde ${dia(compara(cc, 'm1'))}.` },
        l?.depreciacao != null && { rotulo: 'Dólar embutido', texto: `DI e cupom de 1 ano, juntos, embutem ${dolar(l.depreciacao)}${antes?.depreciacao != null ? ` ${dolarAntes(l.depreciacao, antes.depreciacao, compara(cc, 'm1'))}.` : ''}` },
        { rotulo: REAGE, texto: 'com o DI parado, cupom maior reduz o dólar a termo e cupom menor aumenta. Os prazos curtos oscilam mais, sobretudo na virada do ano.' },
      ],
      rodape: rodape(`Última curva: ${dia(cc.base)}. Fonte: ${FONTE.cc}, ajustes dos futuros.`, 'O eixo é o prazo de vencimento, não a data. Prazos com menos de 3 meses ficam fora da escala e seguem na tabela.'),
    }
  },
  ntnb({ ntnb }) {
    if (!ntnb) return null
    const u = ntnb.pts.at(-1), a = emUmAno(ntnb), m = emUmMes(ntnb), x = extremos(ntnb)
    return {
      base: u.d, titulo: `${ntnb.rotulo} (juro real)`,
      pontos: [
        { rotulo: 'Nível', texto: `IPCA + ${pct(u.v)} a.a. em ${dia(u.d)}.` },
        (m || a) && { rotulo: 'Movimento', texto: `${[m && `${mov(m.d)} em 1 mês`, a && `${mov(a.d)} em 12 meses`].filter(Boolean).join(' e ')}.` },
        { rotulo: 'Faixa de 12 meses', texto: `de ${pct(x.min.v)} (${dia(x.min.d)}) a ${pct(x.max.v)} (${dia(x.max.d)}). Hoje está ${posicao(dif(u.v, x.max.v), 'do pico')}.` },
        { rotulo: REAGE, texto: 'taxa e preço andam em sentidos opostos: se a taxa sobe, o título já comprado passa a valer menos antes do vencimento. A taxa costuma subir quando pioram as contas públicas ou o juro externo.' },
      ],
      rodape: rodape(`Última taxa: IPCA + ${pct(u.v)} a.a. em ${dia(u.d)}. Vence em ${dia(ntnb.venc)}. Fonte: ${FONTE.ntnb}, taxa de compra da manhã.`, 'É o juro acima da inflação para quem compra hoje e leva até o vencimento.'),
    }
  },
  'ntnb-curva'({ ntnb }) {
    const c = ntnb && curvaNtnb(ntnb)
    if (!c) return null
    const { pts, curto, longo, topo, mes, r } = c
    const quedas = mes && mes.filter((p) => p.d < 0).length, altas = mes && mes.filter((p) => p.d > 0).length
    const faixa = mes && mes.map((p) => Math.abs(p.d)).sort((a, b) => a - b)
    return {
      base: ntnb.view.ref, titulo: 'Curva da NTN-B',
      pontos: [
        { rotulo: 'Formato', texto: `de ${pct(curto[1])} (${curto[2]}) a ${pct(longo[1])} (${longo[2]}). A taxa mais alta é ${pct(topo.v)}, em ${lista(topo.anos)}.` },
        mes?.length > 0 && { rotulo: '1 mês', texto: quedas === mes.length || altas === mes.length ? `todos os ${mes.length} vencimentos ${quedas ? 'caíram' : 'subiram'}, entre ${pp(faixa[0])} e ${pp(faixa.at(-1))}.` : `${vezes(altas, 'vencimento subiu', 'vencimentos subiram')} e ${vezes(quedas, 'caiu', 'caíram')}, de ${mes.length} no total.` },
        r && { rotulo: 'Andam juntos', texto: `correlação ${forca(r.r)} (${n2(r.r)}) entre as variações diárias de ${curto[2]} e ${longo[2]}, em ${r.n} dias úteis dos últimos 12 meses.` },
        { rotulo: REAGE, texto: `os vencimentos curtos reagem mais ao Copom e à inflação próxima. Os longos reagem mais às contas públicas e ao juro externo.` },
      ],
      rodape: rodape(`${pts.length} vencimentos em ${dia(ntnb.view.ref)}. Fonte: ${FONTE.ntnb}, taxa de compra da manhã.`, 'O eixo é o ano de vencimento. As outras linhas mostram os mesmos títulos em datas anteriores.'),
    }
  },
  sofr({ sofr, fed }) {
    if (!sofr) return null
    const u = sofr.pts.at(-1), a = emUmAno(sofr), x = extremos(sofr), f = vigente(fed, u.d)
    const dentro = f && Number.isFinite(f.piso) && (u.v < f.piso ? 'abaixo da' : u.v > f.v ? 'acima da' : 'dentro da')
    const r = correlacaoCom(sofr, fed)
    return {
      base: u.d, titulo: 'SOFR',
      pontos: [
        { rotulo: 'Nível', texto: `${pct(u.v)} em ${dia(u.d)}${dentro ? `, ${dentro} faixa do Fed (${pct(f.piso)} a ${pct(f.v)})` : ''}.` },
        a && { rotulo: '12 meses', texto: `${mov(a.d)}. Variou de ${pct(x.min.v)} (${dia(x.min.d)}) a ${pct(x.max.v)} (${dia(x.max.d)}).` },
        r && { rotulo: 'Relação com o Fed', texto: `correlação ${forca(r.r)} (${n2(r.r)}) entre a SOFR e o teto da faixa do Fed, em ${r.n} dias úteis dos últimos 12 meses.` },
        { rotulo: REAGE, texto: 'é a base de muitos empréstimos em dólar com taxa flutuante. Quando sobe, a parcela de juros em dólar sobe junto. Fim de mês e de trimestre costumam ter picos curtos.' },
      ],
      rodape: rodape(`Último dado: ${pct(u.v)} em ${dia(u.d)}. Fonte: ${FONTE.sofr}.`, 'Taxa do dia. As médias e a faixa de negócios podem ser ligadas na legenda.'),
    }
  },
  estr({ estr, ecb }) {
    if (!estr) return null
    const u = estr.pts.at(-1), a = emUmAno(estr), x = vigente(ecb, u.d), depois = ecb?.pts.at(-1).d > u.d && ecb.pts.at(-1)
    const r = correlacaoCom(estr, ecb)
    return {
      base: u.d, titulo: '€STR',
      pontos: [
        { rotulo: 'Nível', texto: `${pct(u.v)} em ${dia(u.d)}${x ? `, ${posicao(dif(u.v, x.v), 'da taxa de depósito do BCE')} naquele dia (${pct(x.v)})` : ''}.` },
        depois && { rotulo: 'Ainda não aparece aqui', texto: `o BCE foi a ${pct(depois.v)} em ${dia(depois.d)}, depois do último dado do €STR.` },
        a && { rotulo: '12 meses', texto: `${mov(a.d)} desde ${desde(a)}.` },
        r && { rotulo: 'Relação com o BCE', texto: `correlação ${forca(r.r)} (${n2(r.r)}) entre o €STR e a taxa de depósito, em ${r.n} dias úteis dos últimos 12 meses.` },
        { rotulo: REAGE, texto: 'acompanha a taxa de depósito do BCE quase no mesmo dia da mudança. É a base de dívidas em euro com taxa flutuante.' },
      ],
      rodape: rodape(`Último dado: ${pct(u.v)} em ${dia(u.d)}. Fonte: ${FONTE.estr}.`, 'Média das operações de um dia em euro, sem garantia.'),
    }
  },
  fed({ fed, us }) {
    if (!fed) return null
    const u = fed.pts.at(-1), dois = us && !us.antigo && noPrazo(us, lerVenc, 2)
    return politica(fed, {
      titulo: 'Fed (faixa-alvo)', nivel: Number.isFinite(u.piso) ? `faixa de ${pct(u.piso)} a ${pct(u.v)}` : pct(u.v), fonte: FONTE.fed,
      extra: dois && { rotulo: 'O que o mercado cobra', texto: `o Treasury de 2 anos paga ${pct(dois.v)}, ${posicao(dif(dois.v, u.v), 'do teto da faixa')}.` },
      reage: 'juro maior nos EUA costuma fortalecer o dólar e puxar para cima os juros longos de outros países, inclusive o Brasil.',
      leia: 'A linha é o teto da faixa.',
    })
  },
  ecb: ({ ecb }) => ecb && politica(ecb, { titulo: 'BCE (depósito)', nivel: pct(ecb.pts.at(-1).v), fonte: FONTE.ecb, reage: 'juro maior na zona do euro costuma ajudar o euro diante do dólar e encarecer a dívida em euro.', leia: 'Cada degrau é uma decisão do BCE.' }),
  boj: ({ boj }) => boj && politica(boj, { titulo: 'Japão (meta overnight)', nivel: `cerca de ${pct(boj.pts.at(-1).v)}`, fonte: FONTE.boj, reage: 'juro maior no Japão encarece tomar dinheiro em iene para aplicar em outros países. Quando essas posições são desfeitas, moedas como o real podem oscilar mais.', leia: 'Alvo aproximado; cada degrau é a primeira data em que o nível aparece na série.' }),
  'curva-us': ({ us }) => curvaExterna(us, { titulo: 'Treasuries', fonte: FONTE.us, trinta: 30, reage: 'o Treasury de 10 anos é referência para o custo longo no mundo. Alta forte costuma pressionar juros longos e moedas de países emergentes.', leia: 'O eixo é o prazo do título, não a data.' }),
  'curva-eu': ({ eu }) => curvaExterna(eu, { titulo: 'Curva do euro (AAA)', fonte: FONTE.eu, trinta: 30, reage: 'orienta o custo de dívida em euro. Costuma andar na mesma direção dos Treasuries, com força diferente.', leia: 'O eixo é o prazo, não a data. São títulos soberanos com nota AAA; a taxa é calculada de outro jeito que a dos Treasuries, então compare o formato, não o nível exato.' }),
}

const politica = (s, { titulo, nivel, fonte, extra, reage, leia }) => {
  const u = s.pts.at(-1), a = politicaEmUmAno(s), m = a && mudancas(s.pts, s.inicio)
  const passos = m && [m.altas && vezes(m.altas, 'alta', 'altas'), m.quedas && vezes(m.quedas, 'corte', 'cortes')].filter(Boolean)
  return {
    base: u.d, titulo,
    pontos: [
      { rotulo: 'Nível', texto: `${nivel}, desde ${dia(u.d)}.` },
      a && { rotulo: '12 meses', texto: passos.length ? `${mov(a.d)}, em ${lista(passos)}.` : 'sem mudança.' },
      extra,
      { rotulo: REAGE, texto: reage },
    ],
    rodape: rodape(`Nível atual: ${nivel}, desde ${dia(u.d)}. Conferido em ${dia(s.conferido)}. Fonte: ${fonte}.`, leia),
  }
}

const curvaExterna = (c, { titulo, fonte, trinta, reage, leia }) => {
  const dois = noPrazo(c, lerVenc, 2), dez = noPrazo(c, lerVenc, 10), tr = noPrazo(c, lerVenc, trinta)
  if (!dois || !dez) return null
  const f = formato(dois.ano, dez.ano)
  return {
    base: c.base, titulo,
    pontos: [
      { rotulo: 'Níveis', texto: `${lista([[dois, 2], [dez, 10], [tr, 30]].filter(([x]) => x).map(([x, a]) => `${pct(x.v)} em ${a} anos`))}.` },
      { rotulo: 'Formato', texto: `curva ${inclinacao(dois, dez, '2 anos', '10 anos')}.` },
      dez.mes != null && { rotulo: '1 mês', texto: `a taxa de 2 anos ${dois.mes != null ? mov(dois.mes) : 'não tem comparação'} e a de 10 anos ${mov(dez.mes)} desde ${dia(compara(c, 'm1'))}.` },
      f && { rotulo: '12 meses', texto: `a taxa de 2 anos ${mov(dois.ano)} e a de 10 anos ${mov(dez.ano)} desde ${dia(compara(c, 'y1'))}. ${f}.` },
      { rotulo: REAGE, texto: reage },
    ],
    rodape: rodape(`Última curva: ${dia(c.base)}. Fonte: ${fonte}.`, leia),
  }
}

const cupomDe = ({ br, cc, us }, d) => (br && cc && d ? leituraCupom({ br: br.set, cc: cc.set, us: us?.set }, d, matchUsDate(us?.set, d)).find((r) => r.du === 252) ?? null : null)

// Correlação de níveis entre uma taxa diária e o juro de política vigente em cada dia, nos últimos 12 meses.
const correlacaoCom = (diaria, politica) => {
  if (!diaria || !politica) return null
  return correlacao(diaria.pts.filter((p) => p.d >= diaria.inicio).map((p) => [p.v, vigente(politica, p.d)?.v]).filter((x) => Number.isFinite(x[1])))
}

function curvaNtnb(ntnb) {
  const { view } = ntnb, pts = view.curve?.curves?.[view.ref]
  if (!pts || pts.length < 2) return null
  const max = Math.max(...pts.map((p) => cent(p[1])))
  const mesD = view.curve.compare.find((c) => c.id === 'mes')?.date, antes = mesD && new Map(view.curve.curves[mesD].map((p) => [p[2], p[1]]))
  const [a, b] = [view.vencimentos[0], view.vencimentos.at(-1)].map((v) => view.series[v]), de = isoMenos(view.ref, 365)
  // variação de um dia de coleta para o seguinte, só quando os dois títulos têm taxa nos dois dias
  const pares = view.dates.flatMap((d, i) => (i && d > de && [a[i], a[i - 1], b[i], b[i - 1]].every(Number.isFinite) ? [[a[i] - a[i - 1], b[i] - b[i - 1]]] : []))
  return {
    pts, curto: pts[0], longo: pts.at(-1), topo: { v: max / 100, anos: pts.filter((p) => cent(p[1]) === max).map((p) => p[2]) },
    mes: antes && pts.filter((p) => antes.has(p[2])).map((p) => ({ ano: p[2], d: dif(p[1], antes.get(p[2])) })), r: correlacao(pares),
  }
}

// O que a tela usa: propriedades da lâmpada e linhas do rodapé. Sem dado, null (o gráfico já avisa que está indisponível).
const ORIGEM = { cdi: 'cdi', cdif: 'br', 'curva-br': 'br', 'curva-cc': 'cc', ntnb: 'ntnb', 'ntnb-curva': 'ntnb', sofr: 'sofr', estr: 'estr', fed: 'fed', ecb: 'ecb', boj: 'boj', 'curva-us': 'us', 'curva-eu': 'eu' }
const FONTE_DE = { ...FONTE, cdif: FONTE.br, 'curva-br': FONTE.br, 'curva-cc': FONTE.cc, 'ntnb-curva': FONTE.ntnb, 'curva-us': FONTE.us, 'curva-eu': FONTE.eu }
export function analiseGrafico(kind, dados) {
  const a = GRAFICO[kind]?.(dados)
  if (!a) return null
  const origem = dados[ORIGEM[kind]]
  return {
    leitura: { titulo: `${a.titulo}: o que os números mostram`, periodo: `Dados até ${dia(origem.conferido ?? a.base)}`, pontos: [aviso(origem), ...a.pontos].filter(Boolean).map((p) => ({ ...p, texto: limpa(p.texto) })), nota: nota(FONTE_DE[kind]) },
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

// "Em 1 mês: em queda, A e B; em alta, C; praticamente parado, D." Só entra quem tem a variação do período.
const PARADO = 0.05
const quemAndou = (cards, campo, periodo) => {
  const com = cards.filter((c) => c[campo] != null)
  const grupo = (texto, teste) => { const g = com.filter((c) => teste(c[campo])).map((c) => c.naFrase); return g.length ? `${texto}, ${lista(g)}` : null }
  const partes = [grupo('em queda', (d) => d <= -PARADO), grupo('em alta', (d) => d >= PARADO), grupo('praticamente parado', (d) => Math.abs(d) < PARADO)].filter(Boolean)
  return partes.length ? `${periodo}: ${partes.join('; ')}.` : null
}
const estado = (fontes) => {
  const datas = fontes.filter(([, x]) => usavel(x)).map(([, x]) => x.conferido ?? x.base).sort()
  const nomes = (teste) => lista(fontes.filter(([, x]) => teste(x)).map(([nome, x]) => (x ? `${nome} (${dia(x.conferido ?? x.base)})` : nome)))
  const falta = nomes((x) => !x), antigo = nomes((x) => x?.antigo), pendente = nomes((x) => x?.pendente && !x.antigo)
  return {
    data: !datas.length ? null : datas[0] === datas.at(-1) ? `Dados de ${dia(datas[0])}` : `Dados de ${dia(datas[0])} a ${dia(datas.at(-1))}`,
    avisos: [falta && `Sem dado agora: ${falta}.`, antigo && `Dado antigo, fora desta leitura: ${antigo}.`, pendente && `Atualização pendente, com o último dado disponível: ${pendente}.`].filter(Boolean),
  }
}

function brasil(d) {
  const [cdi, br, cc, ntnb] = [d.cdi, d.br, d.cc, d.ntnb].map(usavel), us = usavel(d.us)
  const di = (du) => noPrazo(br, lerBr, du), um = di(252), dois = di(504), cinco = di(1260), cupom = noPrazo(cc, lerBr, 252)
  const real = doDia(ntnb), nc = ntnb && curvaNtnb(ntnb), noCdi = doDia(cdi), mesBr = compara(br, 'm1')
  const cards = [
    card('CDI', 'CDI', taxa, noCdi),
    card('CDI futuro, 1 ano', 'CDI futuro', taxa, um),
    card('DI x pré, 5 anos', 'DI de 5 anos', taxa, cinco),
    card('Cupom cambial, 1 ano', 'cupom cambial', taxa, cupom),
    card(ntnb?.rotulo, ntnb?.rotulo, acimaDoIpca, real),
    card(`NTN-B ${nc?.longo[2]}`, `NTN-B ${nc?.longo[2]}`, acimaDoIpca, nc && { v: nc.longo[1], mes: nc.mes?.find((p) => p.ano === nc.longo[2])?.d, ano: vencAno(ntnb) }),
  ].filter(Boolean)
  // Nominal e real no mesmo prazo: subtração simples entre as taxas exibidas, sem virar inflação implícita.
  const du = ntnb && br && (entre(br.base, ntnb.venc) / 365) * 252, nom = du && di(du), realAntes = mesBr && ntnb && em(ntnb, mesBr)
  const dist = nom && dif(nom.v, real.v), distAntes = nom?.mes != null && realAntes ? dif(lerBr(br, mesBr, du), realAntes.v) : null
  const l = cupom && cupomDe({ br, cc, us }, cc.base), l1 = cupom && cupomDe({ br, cc, us }, compara(cc, 'm1'))
  const incl = um && cinco && dif(cinco.v, um.v), inclAntes = um?.mes != null && cinco?.mes != null ? dif(lerBr(br, mesBr, 1260), lerBr(br, mesBr, 252)) : null
  return {
    cards, resumo: quemAndou(cards, 'mes', 'Em 1 mês'),
    ligacoes: [
      ligacao('CDI, CDI futuro e DI x pré: hoje e o que o mercado espera', cdi && um && cinco && `O CDI está em ${pct(noCdi.v)}. A curva embute média de ${pct(um.v)} em 1 ano${dois ? ` e de ${pct(dois.v)} em 2 anos` : ''}.${mesBr && noCdi.mes != null && cinco.mes != null ? ` Desde ${dia(mesBr)}, o CDI ${mov(noCdi.mes)} e o DI de 5 anos ${mov(cinco.mes)}.` : ''}`,
        noCdi?.mes != null && cinco?.mes != null && Math.abs(noCdi.mes) < PARADO && Math.abs(cinco.mes) >= PARADO ? 'quando o CDI está parado e o DI longo anda, o que mudou costuma ser a expectativa ou o prêmio de risco, não o juro do dia.' : 'o CDI muda com o Copom; o DI muda antes, com a expectativa. Por isso os dois podem andar em ritmos diferentes.'),
      ligacao('DI x pré e NTN-B: juro nominal e juro real', dist != null && `No prazo da ${ntnb.rotulo}, o DI está em ${pct(nom.v)} e a NTN-B em IPCA + ${pct(real.v)}, distância de ${n2(dist)} p.p.${distAntes != null ? ` Em ${dia(mesBr)} eram ${n2(distAntes)} p.p.: o DI ${mov(nom.mes)} e a NTN-B ${mov(dif(real.v, realAntes.v))}.` : ''}`,
        distAntes == null || dist === distAntes ? 'a distância entre os dois costuma acompanhar a inflação esperada e o prêmio de risco.' : dist < distAntes ? 'distância menor costuma vir de inflação esperada ou prêmio de risco menores.' : 'distância maior costuma vir de inflação esperada ou prêmio de risco maiores.'),
      ligacao('DI x pré e cupom cambial: o dólar embutido', l?.depreciacao != null && `Juntos, DI e cupom de 1 ano embutem ${dolar(l.depreciacao)}${l1?.depreciacao != null ? ` ${dolarAntes(l.depreciacao, l1.depreciacao, compara(cc, 'm1'))}: o DI de 1 ano ${mov(um.mes)} e o cupom ${mov(cupom.mes)}.` : ''}`,
        l1?.depreciacao == null || l.depreciacao < 0 || l1.depreciacao < 0 || dif(l.depreciacao, l1.depreciacao) === 0 ? 'essa diferença define a distância entre o dólar a termo e o dólar à vista.' : l.depreciacao < l1.depreciacao ? 'com menos alta embutida, o dólar a termo fica mais perto do dólar à vista e proteger uma dívida em dólar tende a custar menos em reais.' : 'com mais alta embutida, o dólar a termo se afasta do dólar à vista e proteger uma dívida em dólar tende a custar mais em reais.'),
      ligacao('Curvas do DI e da NTN-B: curto e longo', incl != null && nc && `No DI, a taxa de 5 anos está ${posicao(incl, 'da de 1 ano')}${inclAntes != null ? ` (em ${dia(mesBr)}, ${posicao(inclAntes, 'dela')})` : ''}. Na NTN-B, a de ${nc.longo[2]} está ${posicao(dif(nc.longo[1], nc.curto[1]), `da de ${nc.curto[2]}`)}.`,
        'prazo longo pagando mais costuma indicar prêmio por incerteza, sobretudo com as contas públicas. Diferença menor costuma indicar alívio nesse prêmio ou espera de juro menor.'),
    ].filter(Boolean),
    mesa: cdi && um && dois && `antes do spread do banco, a base do prefixado está ${posicao(dif(um.v, noCdi.v), 'do CDI de hoje')} em 1 ano e ${posicao(dif(dois.v, noCdi.v), 'dele')} em 2 anos. O pós-fixado acompanha o CDI até o fim do contrato; o prefixado trava a taxa do dia da contratação.`,
    observar: 'decisões do Copom, IPCA, contas públicas e dólar. Eles mexem em todos estes gráficos.',
    ...estado([['CDI', d.cdi], ['DI x pré e CDI futuro', d.br], ['cupom cambial', d.cc], ['NTN-B', d.ntnb]]),
  }
}
const vencAno = (ntnb) => {
  const c = ntnb.view.curve, id = c.compare.find((x) => x.id === 'ano')?.date, [ano, v] = [c.curves[ntnb.view.ref].at(-1)[2], c.curves[ntnb.view.ref].at(-1)[1]]
  return id ? dif(v, c.curves[id].find((p) => p[2] === ano)?.[1]) : null
}

function mundo(d) {
  const [sofr, fed, estr, ecb, boj, us, eu, cdi] = [d.sofr, d.fed, d.estr, d.ecb, d.boj, d.us, d.eu, d.cdi].map(usavel)
  const us2 = noPrazo(us, lerVenc, 2), us10 = noPrazo(us, lerVenc, 10), eu10 = noPrazo(eu, lerVenc, 10)
  const S = doDia(sofr), E = doDia(estr), F = daPolitica(fed), B = daPolitica(ecb), J = daPolitica(boj)
  const cards = [
    card('SOFR', 'SOFR', taxa, S), card('Fed, teto da faixa', 'Fed', taxa, F), card('€STR', '€STR', taxa, E), card('BCE, depósito', 'BCE', taxa, B), card('Japão, meta', 'Japão', taxa, J),
    card('Treasury de 10 anos', 'Treasury de 10 anos', taxa, us10), card('Curva do euro, 10 anos', 'juro de 10 anos do euro', taxa, eu10),
  ].filter(Boolean)
  const bcs = [['o Fed', F], ['o BCE', B], ['o Banco do Japão', J]].filter(([, x]) => x?.ano != null)
  const todos = (teste) => bcs.length > 1 && bcs.every(([, x]) => teste(x.ano))
  // BCE no mesmo intervalo do €STR: uma decisão posterior ao último €STR não entra na comparação.
  const bceAte = estr && ecb && vigente(ecb, estr.base), bceDe = estr && ecb && vigente(ecb, doInicio(estr)?.d ?? ''), fedAte = sofr && fed && vigente(fed, sofr.base), fedDe = sofr && fed && vigente(fed, doInicio(sofr)?.d ?? '')
  const dia1 = [
    S?.ano != null && fedDe && `em 12 meses, a SOFR ${mov(S.ano)} e o teto do Fed ${mov(dif(fedAte.v, fedDe.v))}`,
    E?.ano != null && bceDe && `${S?.ano != null && fedDe ? 'o' : 'em 12 meses, o'} €STR ${mov(E.ano)} e a taxa do BCE, no mesmo intervalo, ${mov(dif(bceAte.v, bceDe.v))}`,
  ].filter(Boolean)
  const incl = us2 && us10 && dif(us10.v, us2.v), ano = us && compara(us, 'y1'), inclAno = incl != null && ano ? dif(lerVenc(us, ano, 10), lerVenc(us, ano, 2)) : null
  const cdiAno = cdi && fed && doInicio(cdi), hojeBr = cdi && F && dif(cdi.pts.at(-1).v, vigente(fed, cdi.base)?.v), antesBr = cdiAno && dif(cdiAno.v, vigente(fed, cdiAno.d)?.v)
  const juntos = us10?.ano != null && eu10?.ano != null && Math.sign(us10.ano) === Math.sign(eu10.ano)
  return {
    cards, resumo: quemAndou(cards, 'ano', 'Em 12 meses'),
    ligacoes: [
      ligacao('Fed, BCE e Japão: juro de política', bcs.length > 1 && `Em 12 meses, ${lista(bcs.map(([n, x]) => `${n} ${mov(x.ano)}`))}.`,
        todos((x) => x > 0) ? 'alta em vários países ao mesmo tempo costuma encarecer captar fora do Brasil, em qualquer moeda.' : todos((x) => x < 0) ? 'queda em vários países ao mesmo tempo costuma baratear captar fora do Brasil.' : 'quando os bancos centrais andam em ritmos diferentes, a moeda do país que sobe mais o juro costuma ganhar força.'),
      ligacao('SOFR e €STR: o repasse para o juro do dia', dia1.length > 0 && `${maiuscula(dia1.join('; '))}.`,
        'as taxas de um dia seguem a decisão quase na hora. Dívida flutuante em dólar ou em euro sente primeiro.'),
      ligacao('Fed e Treasuries: curto e longo nos EUA', F && incl != null && `O Treasury de 2 anos paga ${pct(us2.v)}, ${posicao(dif(us2.v, F.v), 'do teto do Fed')}. O de 10 anos está ${posicao(incl, 'do de 2 anos')}${inclAno != null ? `; há 12 meses, ${posicao(inclAno, 'dele')}` : ''}.`,
        dif(us2?.v, F?.v) > 0 ? 'título de 2 anos acima do juro do Fed costuma indicar que o mercado não espera corte por perto.' : 'título de 2 anos abaixo do juro do Fed costuma indicar que o mercado espera corte.'),
      ligacao('Treasuries e curva do euro: juro longo', us10?.ano != null && eu10?.ano != null && `Em 12 meses, o juro de 10 anos ${mov(us10.ano)} nos EUA e ${mov(eu10.ano)} na zona do euro${juntos ? ', na mesma direção' : ''}.${us10.mes != null && eu10.mes != null ? ` Em 1 mês, ${mov(us10.mes)} e ${mov(eu10.mes)}.` : ''}`,
        'os juros longos dos dois lados costumam andar juntos. Quando se afastam, o euro contra o dólar costuma reagir.'),
      ligacao('Mundo e Brasil: a diferença de juros', hojeBr != null && `O CDI está ${posicao(hojeBr, 'do teto do Fed')}.${antesBr != null ? ` Há 12 meses estava ${posicao(antesBr, 'dele')}.` : ''}`,
        antesBr == null || hojeBr === antesBr ? 'a diferença de juros é um dos fatores que atraem dinheiro de fora para o real.' : hojeBr < antesBr ? 'diferença menor costuma reduzir o interesse de fora pelo real e tirar apoio do câmbio.' : 'diferença maior costuma aumentar o interesse de fora pelo real e dar apoio ao câmbio.'),
    ].filter(Boolean),
    mesa: (S || E) && `antes do spread e do custo da proteção cambial, a base flutuante está em ${lista([S && `${pct(S.v)} em dólar (SOFR)`, E && `${pct(E.v)} em euro (€STR)`].filter(Boolean))}.`,
    observar: 'reuniões do Fed, do BCE e do Banco do Japão, e os dados de inflação e emprego nos EUA.',
    ...estado([['SOFR', d.sofr], ['Fed', d.fed], ['€STR', d.estr], ['BCE', d.ecb], ['Japão', d.boj], ['Treasuries', d.us], ['curva do euro', d.eu]]),
  }
}

export const leituraExecutiva = (regiao, dados) => (regiao === 'brasil' ? brasil : mundo)(dados)
