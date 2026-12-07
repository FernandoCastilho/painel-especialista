import { CONCEITOS } from './educacao.js'
import { selecionarConceitoDoDia } from './insightAprender.js'

export { CONCEITO_DIA_KEY, conceitoVisto, marcarConceito } from './insightAprender.js'
export const conceitoDoDia = now => selecionarConceitoDoDia(CONCEITOS, now)
