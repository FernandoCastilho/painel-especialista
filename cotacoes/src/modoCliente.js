import { useEffect, useState } from 'react'

// Modo cliente (pedido de Fernando em 21/12/2026): para mostrar o painel ao cliente sem os
// avisos internos — some o "Em construção, os cálculos podem conter erros", a faixa corrida,
// a TV e o Podcast; fica só um aviso discreto de simulação. A escolha fica neste navegador.
export const CHAVE_MODO_CLIENTE = 'painel-modo-cliente'
export const EVENTO_MODO_CLIENTE = 'painel:modo-cliente'
export const AVISO_SIMULACAO = 'Simulação para estudo. Confira as condições antes de contratar.'

export function lerModoCliente(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { return storage?.getItem(CHAVE_MODO_CLIENTE) === '1' } catch { return false }
}

export function definirModoCliente(ligado, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    if (ligado) storage?.setItem(CHAVE_MODO_CLIENTE, '1')
    else storage?.removeItem(CHAVE_MODO_CLIENTE)
  } catch { /* sem armazenamento: vale só nesta abertura, pelo evento */ }
  try { window.dispatchEvent(new CustomEvent(EVENTO_MODO_CLIENTE, { detail: !!ligado })) } catch { /* fora do navegador */ }
  return !!ligado
}

// Todas as telas que escondem algo no modo cliente leem daqui e acompanham a troca na hora,
// inclusive quando a troca vem de outra aba (evento "storage").
export function useModoCliente() {
  const [ligado, setLigado] = useState(() => lerModoCliente())
  useEffect(() => {
    const aoTrocar = (e) => setLigado(typeof e?.detail === 'boolean' ? e.detail : lerModoCliente())
    const aoGravar = (e) => { if (e.key === CHAVE_MODO_CLIENTE) setLigado(lerModoCliente()) }
    window.addEventListener(EVENTO_MODO_CLIENTE, aoTrocar)
    window.addEventListener('storage', aoGravar)
    return () => {
      window.removeEventListener(EVENTO_MODO_CLIENTE, aoTrocar)
      window.removeEventListener('storage', aoGravar)
    }
  }, [])
  return [ligado, (valor) => setLigado(definirModoCliente(valor))]
}
