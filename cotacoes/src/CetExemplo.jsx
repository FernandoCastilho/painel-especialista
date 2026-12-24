import './CetExemplo.css'
import { CET_EXEMPLOS } from './cetExemplos.js'

// Explicação do CET para dentro do "?": o que é, como se calcula e um exemplo com a conta da própria tela.
// É função, e não componente, porque a prévia da ajuda lê o texto direto dos elementos.
export function cetExplica(id) {
  const { cena, linhas, conta, cet, nota, resultado = 'CET' } = CET_EXEMPLOS[id]
  return <>
    <p><strong>O que é:</strong> uma taxa só, que junta tudo o que o crédito custa. Serve para comparar propostas pelo custo cheio, não só pelos juros.</p>
    <p><strong>Como se calcula:</strong> é a taxa que iguala o dinheiro que entra no caixa ao dinheiro que sai, cada um na sua data.</p>
    <div className="cet-ex">
      <p><strong>Exemplo:</strong> {cena}</p>
      <dl>{linhas.map(([rotulo, valor, total]) => <div key={rotulo} className={total ? 'cet-ex-total' : undefined}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>
      <p>{conta}</p>
      <p className="cet-ex-final"><span>{resultado}</span> <b>{cet}</b></p>
    </div>
    {nota && <p>{nota}</p>}
    {id !== 'tfb' && <p>Com mais parcelas a ideia é a mesma, com cada pagamento contado na sua data.</p>}
  </>
}
