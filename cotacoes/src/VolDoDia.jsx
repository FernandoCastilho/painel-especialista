import { useRef, useState } from 'react'
import Help from './Help.jsx'
import { nf } from './format.js'
import { PREGOES, VOL_TITULO } from './volDoDia.js'
import './VolDoDia.css'

const NOME = { USD: { artigo: 'o dólar', em: 'em dólar', lote: 'US$ 1 milhão' }, EUR: { artigo: 'o euro', em: 'em euro', lote: '€ 1 milhão' } }
const maiuscula = (s) => s[0].toUpperCase() + s.slice(1)
const centavos = (v) => { const n = Math.round(v); return n < 1 ? 'menos de 1 centavo' : `${n} ${n === 1 ? 'centavo' : 'centavos'}` }

// O cartão da moeda fica como é. Ao passar o mouse nele, ou pelo "?" (teclado e toque), abrem juntos o quadro
// "Dia agitado", embaixo do cartão, e a explicação, ao lado. `dia`: data da cotação quando ela não é de hoje.
export default function VolDoDia({ code, vol, dia, ordem, children }) {
  const cartao = useRef(null)
  const [aberto, setAberto] = useState(false)
  const { artigo, em, lote } = NOME[code]
  const { hoje, normal } = vol.centavos
  const { preco, baixo, alto, porMilhao } = vol.mes
  const vezes = `${nf(vol.vezes, 1)} ${vol.vezes >= 1.95 ? 'vezes' : 'vez'}`
  const peso = `R$ ${nf(Math.round(porMilhao / 1000), 0)} mil`
  const barra = (rotulo, v, classe = '') => (
    <span className={`vol-barra ${classe}`}><span>{rotulo}</span><span className="vol-trilho"><span style={{ width: `${v / Math.max(hoje, normal) * 100}%` }} /></span><b>{centavos(v)}</b></span>
  )
  const quadro = (
    <span className={`vol-quadro is-${vol.estado}`}>
      <span className="vol-titulo">{VOL_TITULO[vol.estado]}</span>
      <span>Do menor ao maior preço {dia ? `de ${dia}` : 'de hoje'}, {artigo} andou <b>{centavos(hoje)}</b>. Num dia comum, anda <b>{centavos(normal)}</b>.</span>
      {barra(dia || 'Hoje', hoje, 'vol-hoje')}{barra('Dia comum', normal)}
      <small>Dia comum: média dos últimos {PREGOES} pregões.</small>
    </span>
  )
  return (
    <div ref={cartao} className="kpi-cell kpi-com-vol" style={{ '--i': ordem }}>
      {children}
      {aberto && quadro}
      <span className="kpi-help"><Help wide areaRef={cartao} aoMudar={setAberto} label={`${VOL_TITULO[vol.estado]}: entenda quanto ${artigo} balançou`}>
        {quadro}
      <span className="vol-detalhe">
        <span><strong>O que está acontecendo</strong>{maiuscula(artigo)} balançou <b>{vezes}</b> o que costuma balançar num dia{vol.completo ? '' : ', até agora'}. Isso mede o balanço do dia e não diz se ele vai subir ou cair.</span>
        <span><strong>Se continuar no ritmo dos últimos {PREGOES} pregões</strong>Pela conta, em cerca de 2 de cada 3 vezes, {artigo} termina 1 mês nesta faixa. No caminho, pode passar dela:
          <span className="vol-faixa"><span className="vol-regua" aria-hidden="true"><i style={{ left: `${(preco - baixo) / (alto - baixo) * 100}%` }} /></span>
            <span className="vol-pontas"><span><b>{nf(baixo, 2)}</b>mais baixo</span><span><b>{nf(preco, 2)}</b>agora</span><span><b>{nf(alto, 2)}</b>mais alto</span></span></span>
        </span>
        <span><strong>O que isso pesa em {lote}</strong>Cerca de <b>{peso}</b> a mais ou a menos em 1 mês. Não é o limite: pode ser mais.<br /><b>Vai pagar {em}?</b> O risco é a alta.<br /><b>Vai receber {em}?</b> O risco é a queda.</span>
        <span><strong>O que fazer com isso</strong>Compare esses {peso} com a margem do negócio. Se a margem não aguenta, simule a proteção antes do vencimento.</span>
        <small>Na linguagem do mercado: volatilidade de {nf(vol.vol20, 1)}% ao ano ({PREGOES} pregões), estimada pela máxima e pela mínima de cada dia. Estimativa pelo passado, não previsão.</small>
      </span>
      </Help></span>
    </div>
  )
}
