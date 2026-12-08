// Usado pela coleta de cotações (quotes.yml): sai com 0 quando é hora de disparar a atualização das bases e notícias (pages.yml).
// ULTIMA_COLETA: data (ISO) da última execução de pages.yml que não foi só publicação de código.
import { dadosHorariosDecision } from './data-schedules.mjs'
const d = dadosHorariosDecision({ ultimaColeta: process.env.ULTIMA_COLETA })
console.log('Bases e notícias:', d.reason)
process.exit(d.run ? 0 : 1)
