import './CetExemplo.css'
import { CET_EXEMPLOS } from './cetExemplos.js'

const O_QUE_E = 'uma taxa só, que soma aos juros os outros custos do crédito, como IOF e tarifas. Serve para comparar propostas pelo custo, e não só pelos juros.'

// Explicação do CET para dentro do "?": o que é, como se calcula e um exemplo com a conta da própria tela.
// `indice`: o que o CET deixa de fora na linha (ex.: 'O CDI'), quando o exemplo não traz.
// É função, e não componente, porque a prévia da ajuda lê o texto direto dos elementos.
export function cetExplica(id, { indice: indiceDaLinha } = {}) {
  const { cena, linhas, conta, cet, nota, oQueE = O_QUE_E, resultado = 'CET', parcelas, indice = indiceDaLinha } = CET_EXEMPLOS[id]
  return <>
    <p><strong>O que é{resultado === 'CET' ? ' o Custo Efetivo Total (CET)' : ''}:</strong> {indice ? `uma taxa só, que junta a parte fixa dos juros, o IOF e as tarifas. ${indice} não entra.` : oQueE}</p>
    <p><strong>Como se calcula:</strong> compara o dinheiro que entra no caixa com o dinheiro que sai, cada um na sua data. A taxa que iguala os dois é o {resultado === 'CET' ? 'CET' : 'custo efetivo'}.</p>
    <div className="cet-ex">
      <p><strong>Exemplo:</strong> {cena}</p>
      <dl>{linhas.map(([rotulo, valor, total]) => <div key={rotulo} className={total ? 'cet-ex-total' : undefined}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>
      <p>{conta}</p>
      <p className="cet-ex-final"><span>{resultado}</span> <b>{cet}</b></p>
    </div>
    {nota && <p>{nota}</p>}
    {indice && <p>{indice} fica fora do CET pela regra do Banco Central, mas o cliente paga. Por isso, compare este número só com o de linhas do mesmo tipo, nunca com o CET de uma linha prefixada.</p>}
    {parcelas && <p>Com mais parcelas, a ideia é a mesma: cada pagamento conta na sua data.</p>}
  </>
}
