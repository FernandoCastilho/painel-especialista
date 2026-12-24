import { createContext, useContext } from 'react'
import Lampada from './Lampada.jsx'

// Leitura executiva (lâmpada, no título) e comentário (rodapé) de um gráfico de juros. Quem monta a tela envolve o gráfico no
// Provider; sem ele (Mercado, calculadoras, apresentação) o gráfico sai como sempre.
export const GraficoExtras = createContext(null)
export const useRodape = () => useContext(GraficoExtras)?.rodape ?? null

export function LampadaDoGrafico() {
  const leitura = useContext(GraficoExtras)?.leitura
  return leitura ? <Lampada {...leitura} /> : null
}

export function RodapeDoGrafico() {
  const linhas = useRodape()
  return linhas ? <footer className="grafico-rodape">{linhas.map((t) => <p key={t}>{t}</p>)}</footer> : null
}
