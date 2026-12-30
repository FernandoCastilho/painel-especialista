export const TYPES = [{ id: 'sector', label: 'Setores' }, { id: 'concept', label: 'Conceitos' }, { id: 'news', label: 'Notícias · 7 dias' }, { id: 'entity', label: 'Associações e players' }]
export const nodeKind = node => node.subtype === 'classification' ? 'Classificação' : node.subtype === 'category' ? 'Grupo editorial' : node.type === 'news' ? 'Notícia' : node.type === 'entity' ? node.kindLabel : node.type === 'concept' ? 'Conceito' : node.subtype === 'subsector' ? 'Subsetor' : 'Setor'
export const canOpenRoute = route => Boolean(route && ['aprender', 'setores', 'resumo', 'juros', 'cenarios', 'noticias'].includes(route.tab) && typeof route.view === 'string')
export const MEMORY = 'painel-knowledge-map-v1'
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const short = (s, n = 28) => s.length > n ? `${s.slice(0, n - 1).trim()}…` : s
export const date = t => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
export const knowledgePublicationLabel = node => node.datePrecision === 'day' ? node.publishedAt.split('-').reverse().join('/') : date(node.t)
export function savedView(memory = MEMORY, initialId = '') {
  try {
    const v = JSON.parse(sessionStorage.getItem(memory))
    return { query: typeof v?.query === 'string' ? v.query.slice(0, 160) : '', types: Array.isArray(v?.types) ? [...new Set([...v.types.filter(t => TYPES.some(x => x.id === t)), 'entity'])] : TYPES.map(t => t.id), selectedId: typeof v?.selectedId === 'string' ? v.selectedId : initialId, local: v?.local === true }
  } catch { return { query: '', types: TYPES.map(t => t.id), selectedId: initialId, local: false } }
}
