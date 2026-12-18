// O canvas exige uma lista de famílias já resolvida, sem var() do CSS.
export function fonteImagem(tamanho) {
  const nome = tamanho >= 18 ? '--fonte-titulo' : '--fonte-texto'
  const raiz = globalThis.document?.documentElement
  const estilo = raiz && globalThis.getComputedStyle?.(raiz)
  return estilo?.getPropertyValue(nome).trim() || 'Arial, system-ui, sans-serif'
}
