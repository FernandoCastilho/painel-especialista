import { NEWS_WINDOW_DAYS, recentNews } from '../src/newsWindow.js'
// Utilitários da coleta de notícias (sem dependências).

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decode(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .trim()
}

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
  return m ? decode(m[1]) : ''
}

export function parseRss(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
    const src = item.match(/<source(?:\s+url="([^"]*)")?[^>]*>([\s\S]*?)<\/source>/i)
    const sourceName = src ? decode(src[2]) : ''
    let title = tag(item, 'title')
    if (sourceName && title.endsWith(` - ${sourceName}`)) title = title.slice(0, -(sourceName.length + 3))
    const t = Date.parse(tag(item, 'pubDate'))
    return { title, link: tag(item, 'link'), source: sourceName, sourceUrl: src?.[1] ?? '', t: Number.isNaN(t) ? 0 : t }
  })
}

export const canonicalSource = (item) => {
  const u = `${item.sourceUrl} ${item.source}`.toLowerCase()
  if (u.includes('valor.globo') || u.includes('valor econômico') || u.includes('valor econ')) return 'Valor Econômico'
  if (u.includes('investing.com')) return 'Investing.com'
  return item.source || 'Google Notícias'
}

// Registros de órgão regulador (Form 4, 13F, 8-K…) não são notícia de mercado: ficam de fora.
export const FILING = /^(form|formul[aá]rio)\s+(3|4|5|13f|8-k|10-q|10-k|sc 13[dg]|144)\b/i
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim()

export function pick(items, limit) {
  const seen = new Set()
  const out = []
  for (const it of [...items].sort((a, b) => b.t - a.t)) {
    const k = norm(it.title)
    if (!it.title || !/^https?:\/\//.test(it.link) || seen.has(k) || FILING.test(it.title)) continue
    seen.add(k)
    out.push(it)
    if (out.length >= limit) break
  }
  return out
}

// Etiqueta de moeda só quando a manchete fala da moeda ou de câmbio. A busca do Google devolve também matérias sem relação
// (balanço de empresa, política), que antes ganhavam a etiqueta da busca. Valor em dinheiro ("US$ 10 bi") não conta como
// assunto de câmbio. Termos em português e inglês; acentos ignorados.
// Palavra geral (câmbio, forex, moeda) só vale quando a manchete não cita outra moeda, e nunca para o yuan, que exige o próprio
// nome, "moeda chinesa" ou o banco central da China: "EUR/USD: forex de olho no BCE" entrava como notícia do yuan e fechava o alerta dele.
const CURRENCY_TERMS = {
  USD: /\b(dolar|dolares|dollar|dollars|usd|greenback|dxy|moeda (norte-?)?americana|moeda dos eua)\b/,
  EUR: /\b(euro|euros|eur|eurozone|bce|ecb|moeda (europeia|unica))\b/,
  JPY: /\b(iene|ienes|yen|jpy|boj|banco do japao|bank of japan|moeda (japonesa|do japao)|japanese currency)\b/,
  CNH: /\b(yuan|iuane|renminbi|rmb|cnh|cny|pboc|banco do povo da china|banco central (da china|chines)|people'?s bank of china|china'?s central bank|moeda (chinesa|da china)|chinese currency|china'?s currency)\b/,
}
const FX_TERMS = /\b(cambio|cambial|cambiais|forex|fx|moeda|moedas|currency|currencies|exchange rate)\b/
const OUTRAS_MOEDAS = /\b(libra|libras|esterlina|pound|sterling|gbp|franco|chf|peso|pesos|rublo|rublos|rupia|rupias|rupee|lira|coroa|coroas|krona|krone|won (sul-)?coreano|korean won|krw|aud|cad|nzd)\b/
const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export function mentionsCurrency(code, ...texts) {
  const terms = CURRENCY_TERMS[code]
  if (!terms) return true
  const x = plain(texts.join(' '))
  if (terms.test(x)) return true
  return code !== 'CNH' && FX_TERMS.test(x) && !OUTRAS_MOEDAS.test(x) && !Object.values(CURRENCY_TERMS).some((outra) => outra.test(x))
}

// Search hints do not replace the exact publication filter.
export const googleUrl = (q, lang, when = `${NEWS_WINDOW_DAYS}d`) => {
  const p = lang === 'en' ? 'hl=en-US&gl=US&ceid=US:en' : 'hl=pt-BR&gl=BR&ceid=BR:pt-419'
  return `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:${when}`)}&${p}`
}

// "Mercado hoje": o que está movendo o mercado financeiro (bolsa, dólar, juros, petróleo, Fed), não ligado a uma moeda só.
export const MARKET_QUERIES = ['mercado financeiro Ibovespa dólar juros', 'bolsa petróleo Fed dólar Treasuries', 'juros futuros Selic inflação Copom']

// Descarta o que é mais velho que maxAgeMs (a busca do Google às vezes devolve matérias antigas quando há pouco assunto novo).
export const freshOnly = recentNews

// ---- Tradução para português (Brasil) ----

// "as" existe nas duas línguas e por isso não conta para nenhuma: antes ele empatava manchetes como
// "GBP/USD Tests 2026 Lows as Fed Hike Bets Overpower Strong UK GDP", que ficavam sem tradução.
// Palavras comuns de manchete de mercado em inglês também contam.
const EN = /\b(the|and|of|to|in|for|on|with|at|by|from|is|are|was|be|its|it|this|that|after|over|amid|near|not|off|into|than|while|ahead|rises|rise|falls|fall|says|hit|hits|test|tests|lows|highs|bets|gains|slides|slips|jumps|edges|eyes|hovers|retreats|surges|drops|climbs|rate|rates|yields|bank|dollar|yen|euro|yuan|stocks|shares|strong|weak|higher|lower|hike|cut|cuts|cannot|can|will|would|could|should|warns|warn|policy|says|said|sees|seen|amid|despite|against|before|between|under|about|could|may|might|must|has|have|had|were|been|which|who|what|how|why|new|record|outlook|forecast|preview|week|weekly|month|year|tariff|tariffs|trade|inflation|growth|jobs|data)\b/gi
const PT = /\b(de|do|da|dos|das|em|para|com|que|os|um|uma|no|na|nos|nas|ao|aos|pelo|pela|mais|após|diante|sobre|alta|queda|é|e|se|sobe|cai|fecha|ações|juros|dólar|bolsa)\b/gi
// Sem palavra de nenhuma das listas, decide pela grafia: manchete sem nenhum acento nem ç, com 4+ palavras, é tratada como inglês.
const ACENTO_PT = /[ãõçáéíóúâêôàü]/i
export const isEnglish = (t) => {
  const en = (t.match(EN) ?? []).length, pt = (t.match(PT) ?? []).length
  if (en !== pt) return en > pt
  return en === 0 && !ACENTO_PT.test(t) && t.split(/\s+/).filter((w) => /[a-z]{2,}/i.test(w)).length >= 4
}

// A mesma matéria às vezes chega nas edições em inglês e em português da mesma fonte, com minutos de diferença.
// Depois da tradução, tira a versão traduzida quando há uma original em português muito parecida (mesma fonte, até 60 min).
const palavrasDe = (t) => new Set(String(t).toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{4,}/g) ?? [])
export function semTraducaoRepetida(items) {
  const nativas = items.filter((n) => !n.original)
  return items.filter((n) => {
    if (!n.original) return true
    const a = palavrasDe(n.title)
    return !nativas.some((m) => m.source === n.source && Math.abs((m.t ?? 0) - (n.t ?? 0)) <= 3600e3 && (() => {
      const b = palavrasDe(m.title), comuns = [...a].filter((w) => b.has(w)).length
      return comuns / Math.min(a.size, b.size || 1) >= 0.6
    })())
  })
}

// Google Tradutor (endpoint público, sem chave), vários títulos por chamada, um por linha.
export const GTX = 'https://translate.googleapis.com/translate_a/single'
export const gtxBody = (titles) =>
  new URLSearchParams({ client: 'gtx', sl: 'auto', tl: 'pt', dt: 't', q: titles.join('\n') }).toString()

// Resposta: [[[traduzido, original, ...], ...], null, idioma]. Reagrupa os trechos em uma linha por título.
export function splitBatch(data, count) {
  const segs = Array.isArray(data?.[0]) ? data[0] : []
  const lines = ['']
  for (const seg of segs) {
    const tr = String(seg?.[0] ?? '')
    const src = String(seg?.[1] ?? '')
    lines[lines.length - 1] += tr.replace(/\n+$/, '')
    if (/\n$/.test(src) || /\n$/.test(tr)) lines.push('')
  }
  while (lines.length > count && lines[lines.length - 1] === '') lines.pop()
  return lines.length === count && lines.every((l) => l.trim()) ? lines.map((l) => l.trim()) : null
}

// Reservas, uma manchete por vez.
export const lingvaUrl = (t) => `https://lingva.ml/api/v1/en/pt/${encodeURIComponent(t)}`
export const myMemoryUrl = (t) => `https://api.mymemory.translated.net/get?q=${encodeURIComponent(t)}&langpair=en|pt-BR`
export const fromLingva = (d) => String(d?.translation ?? '').trim()
export const fromMyMemory = (d) => (d?.responseStatus === 200 ? String(d?.responseData?.translatedText ?? '').trim() : '')

// Escolhe até `limit` manchetes alternando as fontes (Valor, Investing, demais), mais recentes primeiro.
export function balance(items, limit) {
  const kind = (s) => (s === 'Valor Econômico' ? 'valor' : s === 'Investing.com' ? 'investing' : 'outras')
  const queues = { valor: [], investing: [], outras: [] }
  for (const it of pick(items, items.length)) queues[kind(it.source)].push(it)
  const out = []
  while (out.length < limit && Object.values(queues).some((q) => q.length)) {
    for (const k of ['valor', 'investing', 'outras']) {
      const next = queues[k].shift()
      if (next && out.length < limit) out.push(next)
    }
  }
  return out.sort((a, b) => b.t - a.t)
}
