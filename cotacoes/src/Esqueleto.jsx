// Forma da tela enquanto a seção carrega: título, três quadros, um gráfico e linhas de texto. Substitui o texto
// "Carregando…". O leitor de tela ouve o aviso em texto; o desenho fica escondido dele. Sem brilho em laço.
export default function Esqueleto({ texto = 'Carregando seção…', compacto = false }) {
  return (
    <div className={`esqueleto${compacto ? ' esqueleto-compacto' : ''}`} role="status">
      <span className="sr-only">{texto}</span>
      <div aria-hidden="true">
        {!compacto && <span className="esq esq-titulo" />}
        <div className="esq-quadros"><span className="esq" /><span className="esq" /><span className="esq" /></div>
        <span className="esq esq-grafico" />
        {!compacto && <><span className="esq esq-linha" /><span className="esq esq-linha" style={{ width: '82%' }} /><span className="esq esq-linha" style={{ width: '64%' }} /></>}
      </div>
    </div>
  )
}
