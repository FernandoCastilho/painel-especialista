import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ErrorBoundary from './ErrorBoundary.jsx'
import App from './App.jsx'
import DynamicNotifications from './DynamicNotifications.jsx'
import AcessoPorEmail from './AcessoPorEmail.jsx'
import TelaTrava from './TelaTrava.jsx'
import { buscarEstadoTrava, estaTravado } from './travaPainel.js'
import './Fonts.css'
import './styles.css'
import './Terminal.css'
import './Abas.css'
import './Theme.css'
import './Direcao.css'
import './Paleta.css'
import './Toque.css'
import './DateBR.css'
import './Movimento.css'
import { iniciarContagem } from './acessos.js'

const root = createRoot(document.getElementById('root'))
let telaAtual = 'app'
let contagemIniciada = false

function renderizarApp() {
  telaAtual = 'app'
  root.render(
    <StrictMode>
      <ErrorBoundary><AcessoPorEmail registrarVisitaAtiva={!new URLSearchParams(window.location.search).has('cartao')}><DynamicNotifications><App /></DynamicNotifications></AcessoPorEmail></ErrorBoundary>
    </StrictMode>,
  )
}

function contarAcessoSeAberto() {
  // Contagem anônima de acessos (Umami): só no site publicado, e só quando o
  // painel abre de fato. Na tela de trava não há contagem nem busca de dados.
  if (telaAtual !== 'app' || contagemIniciada || new URLSearchParams(window.location.search).has('cartao')) return
  contagemIniciada = true
  iniciarContagem()
}

function renderizarTrava(mensagem) {
  telaAtual = 'trava'
  root.render(<TelaTrava mensagem={mensagem} />)
}

// Lê o estado da trava e troca a tela conforme ele. Se a leitura falhar, o
// painel abre normalmente (fail open — ver travaPainel.js).
async function verificarTrava() {
  const estado = await buscarEstadoTrava()
  if (estaTravado(estado)) {
    if (telaAtual !== 'trava') renderizarTrava(estado.mensagem)
    return true
  }
  if (telaAtual === 'trava') window.location.reload()
  return false
}

async function iniciar() {
  // Abre o painel na hora para a tela inicial não ficar em branco enquanto
  // a trava é lida. Se o arquivo indicar painel fechado, troca para o aviso.
  renderizarApp()
  const travado = await verificarTrava()
  if (!travado) contarAcessoSeAberto()
  // Abas já abertas travam sozinhas: re-verifica a cada 5 minutos e ao voltar o foco.
  window.setInterval(verificarTrava, 5 * 60 * 1000)
  window.addEventListener('focus', verificarTrava)
}

iniciar()

// Service worker só em produção (no desenvolvimento atrapalha o recarregamento).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Se uma versão nova assumir o controle enquanto o app está aberto, a tela avisa (evento "app-update").
  const hadController = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => hadController && window.dispatchEvent(new Event('app-update')))
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
