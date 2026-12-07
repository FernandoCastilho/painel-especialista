// Usado pela coleta de cotações (quotes.yml): sai com 0 se o câmbio brasileiro está aberto agora (dia de pregão da B3, 9h05 às 18h de Brasília).
// Com --antes-da-abertura: sai com 0 se é dia de pregão e são de 4h a 9h04 (a partida espera a abertura em vez de terminar).
import { antesDaAbertura, fxSessionOpen } from './data-schedules.mjs'
process.exit((process.argv.includes('--antes-da-abertura') ? antesDaAbertura() : fxSessionOpen()) ? 0 : 1)
