import { lazy, Suspense, useState } from 'react'
import { CALCULATOR_CATALOG, CALCULATOR_GROUPS } from './calculatorGroups.js'
import * as CalculatorIcons from './CalculatorIcons.jsx'
import './CalculatorStandard.css'
import './Calculadora.css'
import './CalculatorWorkspace.css'
import './CalculatorLayout.css'
import './CalculatorTheme.css'
import './CalcUnificado.css'
import './CalcCatalogo.css'
import { AVISO_SIMULACAO, useModoCliente } from './modoCliente.js'

const CapitalDeGiro = lazy(() => import('./CapitalDeGiro.jsx'))
  const CicloFinanceiro = lazy(() => import('./CicloFinanceiro.jsx'))
const Cdc = lazy(() => import('./Cdc.jsx'))
const CprCotacao = lazy(() => import('./CprCotacao.jsx'))
const FinimpComparacao = lazy(() => import('./FinimpComparacao.jsx'))
const BndesWorkspace = lazy(() => import('./BndesWorkspace.jsx'))
const Investimentos = lazy(() => import('./Investimentos.jsx'))
const ContaGarantida = lazy(() => import('./ContaGarantida.jsx'))
const AnaliseDesconto = lazy(() => import('./AnaliseDesconto.jsx'))
const CreditComparison = lazy(() => import('./CreditComparison.jsx'))
const CbsCaixa = lazy(() => import('./CbsCaixa.jsx'))
const Emprestimo4131 = lazy(() => import('./Emprestimo4131.jsx'))
const Faturamento = lazy(() => import('./Faturamento.jsx'))
const ArvoreCredito = lazy(() => import('./ArvoreCredito.jsx'))
const JornadaCredito = lazy(() => import('./JornadaCredito.jsx'))
const CambioFuturoFluxo = lazy(() => import('./CambioFuturoFluxo.jsx'))
const CambioFuturoJornada = lazy(() => import('./CambioFuturoJornada.jsx'))
const CambioFuturo = lazy(() => import('./CambioFuturo.jsx'))
const CambioFuturoCenario = lazy(() => import('./CambioFuturoCenario.jsx'))
const DividendosEmprestimo = lazy(() => import('./DividendosEmprestimo.jsx'))

const telas = {
  CapitalDeGiro, CicloFinanceiro, Cdc, CprCotacao, FinimpComparacao, BndesWorkspace, Investimentos, ContaGarantida,
  AnaliseDesconto, CreditComparison, CbsCaixa, Emprestimo4131, Faturamento, CambioFuturoFluxo, DividendosEmprestimo,
}
const EM_CONSTRUCAO = new Set(['cbs-caixa', 'emprestimo-4131', 'finimp'])
export const CALCS = CALCULATOR_CATALOG.map(calc => ({
  ...calc, ...(EM_CONSTRUCAO.has(calc.id) ? { emConstrucao: true } : {}), Icon: CalculatorIcons[calc.icon], Tela: telas[calc.component],
}))

const perfisBndes = new Set(['finame-materiais', 'bndes-tlp-exigivel', 'bndes-credito-tfb', 'bndes-selic-lcd'])
const telasCambio = new Map([
  ['cambio-futuro/euro-yuan', CambioFuturoJornada],
  ['cambio-futuro/cenarios', CambioFuturoCenario],
  ['cambio-futuro/tir-usd', CambioFuturo],
])

// Aba Calculadoras: lista de calculadoras (ícones) e a calculadora aberta, com endereço próprio (#calculadora/giro).
function formulario({ view, onView, quotes, apresentacao = false }) {
  const onBack = () => onView('')
  if (perfisBndes.has(view)) {
    return <BndesWorkspace profile={view} onView={onView} onBack={onBack} apresentacao={view === 'finame-materiais' ? apresentacao : undefined} />
  }
  if (view === 'investimentos' || view?.startsWith('investimentos?')) {
    return <Investimentos key={view} comparisonLink={view.slice('investimentos?'.length)} onBack={onBack} />
  }
  const TelaCambio = telasCambio.get(view)
  if (TelaCambio) return <TelaCambio onBack={() => onView('cambio-futuro')} quotes={quotes} />
  // Árvore de Crédito: fora do menu e da busca (decisão de Fernando, 18/11/2026); abre só pelo endereço #calculadora/arvore-credito ou pelo atalho ARVORE.
  if (view === 'arvore-credito') return <ArvoreCredito onBack={onBack} onView={onView} />
  // Da necessidade à proposta: rascunho fora do menu e da busca; abre só pelo endereço #calculadora/jornada-credito.
  if (view === 'jornada-credito') return <JornadaCredito onBack={onBack} quotes={quotes} />
  const Tela = byId(view)?.Tela
  return Tela ? <Tela onBack={onBack} quotes={quotes} apresentacao={apresentacao} /> : null
}

// As três em destaque no topo (premissa: as primeiras da lista; ajustar quando houver dado de uso).
export const MAIS_USADAS = CALCS.filter(calc => calc.featured).map(calc => calc.id)
const semAcento = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const byId = id => CALCS.find(calc => calc.id === id)
// Grupos da primeira tela sem repetir as "Mais usadas"; grupo que ficar vazio sai da lista.
const GRUPOS_SEM_DESTAQUE = CALCULATOR_GROUPS
  .map(group => ({ ...group, calculators: group.calculators.filter(id => !MAIS_USADAS.includes(id)) }))
  .filter(group => group.calculators.length)

const STATUS_EM_CONSTRUCAO = 'Em construção'

function Tile({ calc: { id, title, sub, Icon, emConstrucao }, onView }) {
  const [modoCliente] = useModoCliente()
  const mostrarStatus = emConstrucao && !modoCliente
  return <button type="button" className="cx-tile" onClick={() => onView(id)} aria-label={`${title}: abrir calculadora`} aria-describedby={mostrarStatus ? `cx-status-${id}` : undefined}>
    <span className="cx-icon" aria-hidden="true"><Icon /></span>
    <span className="cx-tile-text"><b>{title}</b>{mostrarStatus && <span id={`cx-status-${id}`} className="cx-tile-status">{STATUS_EM_CONSTRUCAO}</span>}</span>
    <span className="cx-go" aria-hidden="true">›</span>
  </button>
}

// Lista da primeira tela, sem estado próprio: a busca filtra por nome e descrição, sem acento.
export function CatalogoLista({ query = '', onQuery = () => {}, onView }) {
  const [modoCliente] = useModoCliente()
  const term = semAcento(query.trim())
  const found = term ? CALCS.filter(calc => semAcento(`${calc.title} ${calc.sub}`).includes(term)) : []
  return (
    <section className="cx bw calc-workspace calc-catalog calc-catalog-v2" aria-labelledby="calc-title">
      <div className="bw-heading calc-workspace-heading calc-catalog-head">
        <h2 id="calc-title">Calculadoras</h2>
        <input className="calc-catalog-search" type="search" value={query} onChange={event => onQuery(event.target.value)}
          placeholder="Buscar calculadora (ex.: giro, 4131, câmbio)" aria-label="Buscar calculadora" autoComplete="off" />
      </div>
      {modoCliente
        ? <p className="cx-simulacao" role="note">{AVISO_SIMULACAO}</p>
        : <p className="cx-construcao" role="note"><strong>Em construção!</strong> Os cálculos podem conter erros. Use somente para estudo.</p>}
      {term ? <section className="calc-catalog-group calc-catalog-found" aria-labelledby="calc-group-busca">
        <h3 id="calc-group-busca">{found.length ? `Resultado da busca (${found.length})` : 'Nenhuma calculadora encontrada'}</h3>
        <div className="cx-tiles">{found.map(calc => <Tile key={calc.id} calc={calc} onView={onView} />)}</div>
      </section> : <div className="calc-catalog-groups">
        <section className="calc-catalog-group calc-catalog-top" aria-labelledby="calc-group-mais-usadas">
          <div className="calc-catalog-group-head"><h3 id="calc-group-mais-usadas">Mais usadas</h3><a className="calc-bndes-rates" aria-label="Taxas BNDES · consultar séries e históricos" href="#bndes">Taxas BNDES ›</a></div>
          <div className="cx-tiles">{MAIS_USADAS.map(id => <Tile key={id} calc={byId(id)} onView={onView} />)}</div>
        </section>
        {GRUPOS_SEM_DESTAQUE.map(group => (
          <section key={group.id} className="calc-catalog-group" aria-labelledby={`calc-group-${group.id}`}>
            <h3 id={`calc-group-${group.id}`}>{group.title}</h3>
            <div className="cx-tiles">{group.calculators.map(id => <Tile key={id} calc={byId(id)} onView={onView} />)}</div>
          </section>
        ))}
      </div>}
    </section>
  )
}

function Catalogo({ onView }) {
  const [query, setQuery] = useState('')
  return <CatalogoLista query={query} onQuery={setQuery} onView={onView} />
}

export default function Calculadora(props) {
  const form = formulario(props)
  if (form) return <Suspense fallback={<p className="status" role="status">Carregando calculadora…</p>}>{form}</Suspense>
  return <Catalogo onView={props.onView} />
}
