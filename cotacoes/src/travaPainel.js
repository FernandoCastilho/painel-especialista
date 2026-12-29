// Trava do painel ("Fredix está fora do ar").
//
// O estado vive em `cotacoes/public/manutencao.json` e é lido no boot do app
// (ver `main.jsx`). A trava é um aviso de "fechado", não uma barreira de
// segurança: se a leitura falhar por qualquer motivo, o painel abre
// normalmente (fail open) e o erro vai para o console. O controle real de
// acesso continua sendo o portão por e-mail (AcessoPorEmail).
//
// Não há bypass nem código secreto: o repositório é público, então nada fixo
// no código seria segredo. A trava bloqueia todo mundo, inclusive o Fernando;
// para voltar a entrar, é preciso destravar (botão no Actions ou pedido ao Nexo).

export const MENSAGEM_PADRAO_TRAVA = 'Fredix está fora do ar'
export const PRAZO_TRAVA_MS = 2500

export function urlManutencao(base = import.meta.env?.BASE_URL ?? './') {
  const prefixo = String(base || './').replace(/\/?$/, '/')
  return `${prefixo}manutencao.json`
}

export function estaTravado(estado) {
  return Boolean(estado && estado.travado === true)
}

export function mensagemTrava(estado) {
  const mensagem = estado && typeof estado.mensagem === 'string' ? estado.mensagem.trim() : ''
  return mensagem || MENSAGEM_PADRAO_TRAVA
}

// Lê o estado da trava. Recebe o `fetch` como parâmetro para poder testar sem rede.
// Retorna `{ travado, mensagem }` ou `null` quando não foi possível ler (fail open).
export async function buscarEstadoTrava(buscar = fetch, base, timeoutMs = PRAZO_TRAVA_MS) {
  const controller = timeoutMs > 0 ? new AbortController() : null
  let timer
  try {
    const pedido = buscar(urlManutencao(base), { cache: 'no-store', ...(controller ? { signal: controller.signal } : {}) })
    const resposta = controller
      ? await Promise.race([
        pedido,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            controller.abort()
            reject(new Error('timeout'))
          }, timeoutMs)
        }),
      ])
      : await pedido
    if (!resposta || !resposta.ok) return null
    const dados = await resposta.json()
    if (!dados || typeof dados !== 'object') return null
    return { travado: dados.travado === true, mensagem: mensagemTrava(dados) }
  } catch (erro) {
    console.warn('Não foi possível ler o estado da trava do painel; abrindo normalmente.', erro)
    return null
  } finally {
    clearTimeout(timer)
  }
}
