import './CetExemplo.css'
import { CET_EXEMPLOS } from './cetExemplos.js'

// Explicação do CET para dentro do "?": o que é, como se calcula e um exemplo com a conta da própria tela.
// É função, e não componente, porque a prévia da ajuda lê o texto direto dos elementos.
export function cetExplica(id) {
  const { cena, linhas, conta, cet, nota, resultado = 'CET' } = CET_EXEMPLOS[id]
  return <>
    <p>{resultado === 'CET' ? 'O CET (Custo Efetivo Total)' : 'O custo efetivo'} é a taxa que junta tudo o que o crédito custa, não só os juros. Serve para comparar propostas pelo custo cheio.</p>
    <p><strong>Como se calcula:</strong> compara o dinheiro que entra no caixa com o dinheiro que sai, cada um na sua data. A taxa que iguala os dois é {resultado === 'CET' ? 'o CET' : 'o custo efetivo'}.</p>
    <div className="cet-ex">
      <p><strong>Exemplo:</strong> {cena}</p>
      <dl>{linhas.map(([rotulo, valor, total]) => <div key={rotulo} className={total ? 'cet-ex-total' : undefined}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>
      <p>{conta}</p>
      <p className="cet-ex-final"><span>{resultado}</span> <b>{cet}</b></p>
    </div>
    {nota && <p>{nota}</p>}
    {id !== 'tfb' && <p>Com mais parcelas, a ideia é a mesma: cada pagamento volta a valor de hoje pela taxa, e a soma tem que dar o que entrou no caixa.</p>}
  </>
}
