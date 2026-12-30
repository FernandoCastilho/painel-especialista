import { useRef, useState } from 'react'
import Help from './Help.jsx'
import { nf } from './format.js'
import { PREGOES, VOL_TITULO } from './volDoDia.js'
import './VolDoDia.css'

// `por`: quantas unidades da moeda entram nos centavos e na faixa (o iene vale centavos: mostra 100). `lote`: milhões de unidades do peso em reais.
const NOME = {
  USD: { artigo: 'o dólar', em: 'em dólar', lote: 'US$ 1 milhão' },
  EUR: { artigo: 'o euro', em: 'em euro', lote: '€ 1 milhão' },
  JPY: { artigo: 'o iene', em: 'em iene', lote: '¥ 100 milhões', por: 100, milhoes: 100, cada: ' a cada 100 ienes' },
  CNH: { artigo: 'o yuan', em: 'em yuan', lote: '1 milhão de yuans', casas: 3, fino: true, nota: 'Yuan calculado: dólar em reais ÷ dólar em yuan. Por essa conta, os centavos podem sair um pouco altos.' },
}
const maiuscula = (s) => s[0].toUpperCase() + s.slice(1)
const centavos = (v, fino) => {
  const n = fino ? Math.round(v * 10) / 10 : Math.round(v)
  return n < (fino ? 0.1 : 1) ? `menos de ${fino ? '0,1' : '1'} centavo` : `${nf(n, fino ? 1 : 0)} ${n < 2 ? 'centavo' : 'centavos'}`
}
const diaDe = (t) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })

// O quadro ("Dia agitado") e a explicação, iguais no cartão e na linha da tabela.
function partes(code, vol, quote) {
  const { artigo, em, lote, por = 1, milhoes = 1, casas = 2, fino, nota, cada = '' } = NOME[code]
  const dia = diaDe(quote.timestamp) === diaDe(Date.now()) ? null : diaDe(quote.timestamp)
  const hoje = vol.motivo ? null : vol.centavos.hoje * por, normal = vol.centavos.normal * por
  const [preco, baixo, alto] = [vol.mes.preco, vol.mes.baixo, vol.mes.alto].map((v) => v * por)
  const peso = `R$ ${nf(Math.round(vol.mes.porMilhao * milhoes / 1000), 0)} mil`
  const barra = (rotulo, v, classe = '') => (
    <span className={`vol-barra ${classe}`}><span>{rotulo}</span><span className="vol-trilho"><span style={{ width: `${v / Math.max(hoje ?? 0, normal) * 100}%` }} /></span><b>{centavos(v, fino)}</b></span>
  )
  const semHoje = vol.motivo === 'sem-pregao'
    ? `${dia ? `Em ${dia}` : 'Hoje'} não há pregão na B3, então o dia não serve de comparação.`
    : `A fonte principal ${artigo.replace(/^o /, 'do ')} parou de atualizar, e o preço da tela é de reserva ou a última cotação válida. Comparar fontes diferentes daria resultado errado.`
  const quadro = (
    <span className={`vol-quadro is-${vol.estado}`}>
      <span className="vol-titulo">{VOL_TITULO[vol.estado]}</span>
      {vol.motivo
        ? <span>{semHoje} Num dia comum, {artigo} anda <b>{centavos(normal, fino)}</b>{cada}.</span>
        : <><span>Do menor ao maior preço {dia ? `de ${dia}` : 'de hoje'}, {artigo} andou <b>{centavos(hoje, fino)}</b>{cada}. Num dia comum, anda <b>{centavos(normal, fino)}</b>.</span>
          {barra(dia || 'Hoje', hoje, 'vol-hoje')}{barra('Dia comum', normal)}</>}
      <small>Dia comum: média dos últimos {PREGOES} pregões.{nota ? ` ${nota}` : ''}</small>
    </span>
  )
  const detalhe = (
    <span className="vol-detalhe">
      {!vol.motivo && <span><strong>O que está acontecendo</strong>{maiuscula(artigo)} balançou <b>{nf(vol.vezes, 1)} {vol.vezes >= 1.95 ? 'vezes' : 'vez'}</b> o que costuma balançar num dia{vol.completo ? '' : ', até agora'}. Isso mede o balanço do dia e não diz se ele vai subir ou cair.</span>}
      <span><strong>Se continuar no ritmo dos últimos {PREGOES} pregões</strong>Pela conta, em cerca de 2 de cada 3 vezes, {artigo} termina 1 mês nesta faixa{por > 1 ? ` (preço de ${por} ienes)` : ''}. No caminho, pode passar dela:
        <span className="vol-faixa"><span className="vol-regua" aria-hidden="true"><i style={{ left: `${(preco - baixo) / (alto - baixo) * 100}%` }} /></span>
          <span className="vol-pontas"><span><b>{nf(baixo, casas)}</b>mais baixo</span><span><b>{nf(preco, casas)}</b>{quote.stale ? 'última' : 'agora'}</span><span><b>{nf(alto, casas)}</b>mais alto</span></span></span>
      </span>
      <span><strong>O que isso pesa em {lote}</strong>Cerca de <b>{peso}</b> a mais ou a menos em 1 mês. Não é o limite: pode ser mais.<br /><b>Vai pagar {em}?</b> O risco é a alta.<br /><b>Vai receber {em}?</b> O risco é a queda.</span>
      <span><strong>O que fazer com isso</strong>Compare esses {peso} com a margem do negócio. Se a margem não aguenta, simule a proteção antes do vencimento.</span>
      <small>Na linguagem do mercado: volatilidade de {nf(vol.vol20, 1)}% ao ano ({PREGOES} pregões), estimada {quote.cross ? 'pela variação de um fechamento para o outro' : 'pela máxima e pela mínima de cada dia'}. Estimativa pelo passado, não previsão.</small>
    </span>
  )
  return { quadro, detalhe, label: `${VOL_TITULO[vol.estado]}: entenda quanto ${artigo} balança` }
}

// O cartão da moeda fica como é. Ao passar o mouse nele, ou pelo "?" (teclado e toque), abrem juntos o quadro
// "Dia agitado", embaixo do cartão, e a explicação, ao lado.
export default function VolDoDia({ code, vol, quote, ordem, children }) {
  const cartao = useRef(null)
  const [aberto, setAberto] = useState(false)
  const { quadro, detalhe, label } = partes(code, vol, quote)
  return (
    <div ref={cartao} className="kpi-cell kpi-com-vol" style={{ '--i': ordem }}>
      {children}
      {aberto && quadro}
      <span className="kpi-help"><Help wide areaRef={cartao} aoMudar={setAberto} label={label}>{quadro}{detalhe}</Help></span>
    </div>
  )
}

// Na tabela do Mercado hoje não cabe um quadro embaixo da linha: os dois abrem juntos ao lado da tabela.
// O clique no "?" ou no balão não sobe para a linha, que abre o gráfico.
export function VolDaLinha({ code, vol, quote, linha }) {
  const { quadro, detalhe, label } = partes(code, vol, quote)
  return <span className="market-vol" onClick={(e) => e.stopPropagation()}><Help wide areaRef={linha} label={label}><span className="vol-junto">{quadro}</span>{detalhe}</Help></span>
}
