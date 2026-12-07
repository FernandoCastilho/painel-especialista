import CalcBack from './CalcBack.jsx'
import CalculatorHelp from './CalculatorHelp.jsx'
import InvestmentWorkspace from './InvestmentWorkspace.jsx'
import { FONTE_CVM, LICENCA_CVM } from './fundosCvm.js'
import './Investimentos.css'

const SERIES_URL = "https://www3.bcb.gov.br/sgspub/"

export default function Investimentos({ onBack, comparisonLink }) {
  return <section className="cx bw calc-workspace inv-workspace" aria-labelledby="inv-titulo">
    <div className="bw-heading calc-workspace-heading">
      <div className="calc-title-row"><CalcBack onBack={onBack}/><h2 id="inv-titulo">Investimentos</h2></div>
      <CalculatorHelp title="Investimentos">
        <p>Para estudo. Rentabilidade passada e projeções não garantem resultados futuros. Não é recomendação de investimento.</p>
        <p>O gráfico usa a última observação disponível até a data-base. A variação do dia exige observações consecutivas.
          O CDI da data é valorizado pela taxa do dia útil anterior e o IPCA tem observações mensais. O traço indica valor indisponível.
          O valor aplicado mostra o resultado bruto, antes de impostos, taxas e custos.</p>
        <p>Retorno e risco usa os meses fechados em comum. A volatilidade anualizada usa retornos mensais e a maior queda é medida nos fechamentos mensais.
          A variação da cota do fundo não inclui distribuições, aportes, resgates nem impostos do cotista.</p>
        <p>CDI, IPCA e câmbio vêm das <a href={SERIES_URL} target="_blank" rel="noreferrer">séries do Banco Central</a>.
          Dados dos fundos adaptados do <a href={FONTE_CVM} target="_blank" rel="noreferrer">Informe Diário da CVM</a> sob <a href={LICENCA_CVM} target="_blank" rel="noreferrer">licença ODbL</a>.</p>
      </CalculatorHelp>
    </div>
    <div className="inv-corpo"><InvestmentWorkspace link={comparisonLink} mode="comparar" visible /></div>
  </section>
}
