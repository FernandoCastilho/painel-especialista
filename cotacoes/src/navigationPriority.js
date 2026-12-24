import { APP_SECTIONS } from './appSections.js'
// Visual order is independent of the historical Alt+1…0 contract.
export const DESKTOP_PRIMARY = ['rpn', 'lousa', 'resumo', 'cenarios', 'juros', 'calculadora', 'setores', 'ma', 'noticias', 'podcast']
export const MOBILE_PRIMARY = ['resumo', 'juros', 'calculadora', 'setores']
export const MORE_GROUPS = [
  { label: 'Trabalhar', ids: ['cenarios', 'rpn', 'lousa'] },
  { label: 'Acompanhar', ids: ['ma', 'noticias', 'podcast'] },
  { label: 'Consultar', ids: ['bancos', 'feriados', 'novidades', 'mapa'] },
  { label: 'Aprender', ids: ['aprender', 'historias'] },
]
export const shortcutTitle = id => {
  const index = APP_SECTIONS.filter(t => !t.oculto).findIndex(t => t.id === id)
  return index >= 0 && index < 10 ? 'Alt+' + ((index + 1) % 10) : undefined
}
