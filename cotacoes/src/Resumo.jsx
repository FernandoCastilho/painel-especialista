import { lazy, Suspense, useMemo, useState } from 'react'
import { normalizeIpca } from './ipca.js'
import { rateTiles } from './snapshot.js'
import { KpiRow } from './TerminalDesk.jsx'
import { useDataFile } from './useDataFile.js'
import FluxoCambial from './FluxoCambial.jsx'
import { MoedasPanel } from './ResumoPainel.jsx'

const RateModal = lazy(() => import('./RateModal.jsx'))

export { SPARK } from './resumoFormat.jsx'
export { ResumoChart } from './ResumoGrafico.jsx'
export { useCambio, CambioTabela } from './ResumoCambio.jsx'
export { RatesTop } from './ResumoPainel.jsx'

// Mercado: cards de câmbio e juros, tabela de pares com manchetes e referência do Brent. Juros, curvas e agenda ficam nas próprias abas.
export default function Resumo({ quotes, ptax, onOpen, colors, macro, curves, goto, status, aviso, loading, searchTarget, panorama, radarRoute }) {
  const rates = rateTiles(macro?.data, curves?.data)
  const [rateOpen, setRateOpen] = useState(null)
  useDataFile('oil.json')
  const ipcaFile = useDataFile('ipca.json')
  const indices = useDataFile('indices.json')
  const ipcaSeries = useMemo(() => { try { return ipcaFile.data ? normalizeIpca(ipcaFile.data) : null } catch { return null } }, [ipcaFile.data])
  return (
    <div className="terminal-desk">
      <KpiRow quotes={quotes} rates={rates} ipca={ipcaSeries} ibov={indices.data} macro={macro?.data} colors={colors} onOpen={onOpen} onRate={setRateOpen} goto={goto} aviso={aviso} loading={loading} />
      {rateOpen && <Suspense fallback={null}><RateModal kind={rateOpen} macro={macro} curves={curves} onClose={() => setRateOpen(null)} /></Suspense>}
      <div className="resumo desk-markets"><MoedasPanel searchTarget={searchTarget} quotes={quotes} ptax={ptax} onOpen={onOpen} colors={colors} panorama={panorama} status={status} radarRoute={radarRoute} /></div>
      {/* Fluxo cambial abaixo do quadro Mercado hoje (pedido de Fernando, 25/12/2026). */}
      <FluxoCambial />
    </div>
  )
}
