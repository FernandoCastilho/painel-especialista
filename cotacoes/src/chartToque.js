import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// Apoio ao toque nos gráficos. Só interação e posição do balão: não altera pontos nem cálculos financeiros.

// O foco veio do teclado (Tab)? Toque e clique também dão foco ao gráfico, mas não podem levar o cursor ao primeiro ponto.
export function focoPorTeclado(e) {
  try { return e.currentTarget.matches(':focus-visible') } catch { return true }
}

// Dedo levantado dispara "saída" do ponteiro; o balão deve continuar à mostra até tocar fora ou em outro ponto.
export const saidaDeToque = (e) => e?.pointerType === 'touch'

// Centro do balão (px) para que ele caiba inteiro no contêiner, com folga nas duas bordas. Balão maior que o contêiner fica centralizado.
export function limitarBalao(centro, larguraBalao, larguraConteiner, folga = 4) {
  const metade = larguraBalao / 2
  const min = folga + metade
  const max = larguraConteiner - folga - metade
  if (!(min <= max)) return larguraConteiner / 2
  return Math.min(Math.max(centro, min), max)
}

// Margem esquerda do eixo vertical pelo maior rótulo (algarismos tabulares de 12 px ocupam até cerca de 7 px), nunca menor que a margem padrão.
export function margemEixo(rotulos, minimo = 58, larguraChar = 7, respiro = 9) {
  const maior = Math.max(0, ...rotulos.map((r) => String(r).length))
  return Math.max(minimo, Math.ceil(maior * larguraChar + respiro))
}

// Rótulo do eixo em formato brasileiro, com sinal de menos tipográfico.
export const rotuloEixo = (v, casas) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).replace('-', '−')

// Fora do navegador (testes que montam a página em texto) não há o que medir.
const useMedir = typeof window === 'undefined' ? useEffect : useLayoutEffect

// Largura real do balão, medida depois de desenhar. `ponto` é o ponto à mostra: o texto (e a largura) muda com ele.
export function useLarguraBalao(ponto) {
  const ref = useRef(null)
  const [largura, setLargura] = useState(0)
  useMedir(() => {
    setLargura(ref.current?.offsetWidth ?? 0)
  }, [ponto])
  return [ref, largura]
}

// Com o balão à mostra, tocar ou clicar fora do gráfico o esconde.
export function useTocarFora(ativo, limpar) {
  const ref = useRef(null)
  useEffect(() => {
    if (!ativo) return
    const fora = (e) => { if (ref.current && !((typeof Node === 'undefined' || e.target instanceof Node) && ref.current.contains(e.target))) limpar(null) }
    document.addEventListener('pointerdown', fora)
    return () => document.removeEventListener('pointerdown', fora)
  }, [ativo, limpar])
  return ref
}

// A âncora é a base do mastro, em coordenadas da tela. O balão mostra a notícia inteira: fica abaixo da bandeira
// se couber, senão acima; se não couber em nenhum lado, encosta na borda e cobre a bandeira, sempre dentro da tela.
// Só passa a rolar se for mais alto que a tela toda.
export function posicaoBalaoNoticia(ancora, tela, movimento = false, altura = 0) {
  const folga = 8
  const width = Math.min(340, Math.max(0, tela.w - 2 * folga))
  const left = Math.max(folga, Math.min(ancora.left - width / 2, tela.w - folga - width))
  const abaixo = ancora.top + folga
  const acima = ancora.top - (movimento ? 30 : 25) - folga
  const maxHeight = Math.max(0, tela.h - 2 * folga)
  const h = Math.min(altura, maxHeight)
  const livreAbaixo = tela.h - folga - abaixo
  const livreAcima = acima - folga
  const top = h <= livreAbaixo ? abaixo
    : h <= livreAcima ? acima - h
      : Math.max(folga, Math.min(livreAbaixo >= livreAcima ? abaixo : acima - h, tela.h - folga - h))
  return { position: 'fixed', left, width, top, maxHeight }
}

// Balão da notícia preso à tela (e não à caixa do gráfico), medido depois de desenhar e refeito ao rolar ou redimensionar.
// `ancoraNoGrafico` é a base do mastro em relação ao contêiner `conteinerRef`.
export function useBalaoNaTela(chave, ancoraNoGrafico, conteinerRef, movimento) {
  const ref = useRef(null)
  const [estilo, setEstilo] = useState(null)
  const x = ancoraNoGrafico?.left
  const y = ancoraNoGrafico?.top
  useMedir(() => {
    if (!chave || x == null) return undefined
    const medir = () => {
      const el = ref.current
      const conteiner = conteinerRef.current
      if (!el || !conteiner) return
      const caixa = conteiner.getBoundingClientRect()
      const tela = { w: document.documentElement.clientWidth || window.innerWidth, h: window.innerHeight }
      const { width } = posicaoBalaoNoticia({ left: 0, top: 0 }, tela)
      el.style.width = `${width}px`
      const altura = el.scrollHeight + el.offsetHeight - el.clientHeight
      setEstilo(posicaoBalaoNoticia({ left: caixa.left + x, top: caixa.top + y }, tela, movimento, altura))
    }
    medir()
    window.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    return () => {
      window.removeEventListener('resize', medir)
      window.removeEventListener('scroll', medir, true)
    }
  }, [chave, x, y, movimento, conteinerRef])
  return [ref, estilo ?? { position: 'fixed', left: 0, top: 0, visibility: 'hidden' }]
}
