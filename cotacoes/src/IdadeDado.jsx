import { useEffect, useState } from 'react'
import registro from './idadeSetores.json'
import { dataLegivel, graficoComColeta, idadeDoItem, periodoLegivel, proximaDivulgacao, ROTULO } from './idadeDado.js'
import { useDataFile } from './useDataFile.js'
import './IdadeDado.css'

export function SeloIdade({ idade }) {
  return <span className={`idade-selo idade-${idade.faixa}`}>{ROTULO[idade.faixa]}</span>
}

export function explicaIdade(idade) {
  if (idade.motivo) return idade.motivo
  if (idade.coletaAtrasada) return `A fonte marcou ${periodoLegivel(idade.novo)} para ${dataLegivel(idade.desde)}, e o Painel ainda não recebeu.`
  if (idade.novo) return `A fonte já publicou ${periodoLegivel(idade.novo)}. Este número foi superado em ${dataLegivel(idade.desde)}.`
  return null
}

// Estudo com os gráficos na versão coletada, e a idade de cada gráfico e de cada frase com número.
export function useIdadeDoEstudo(study) {
  const coleta = useDataFile('setores.json').data?.series ?? {}
  const itens = registro.estudos[`${study.group}-${study.topicIndex}`] ?? []
  const idadeDe = (item, id) => idadeDoItem(item, { serie: coleta[id], agenda: registro.series[id]?.agenda, conferidoEm: registro.conferidoEm })
  const graficos = study.charts.map((chart) => {
    const item = itens.find((i) => i.grafico === chart.id)
    if (!item) return { chart }
    const id = item.vivo?.serie
    const r = graficoComColeta(chart, item, coleta[id], registro.series[id])
    return { ...r, idade: idadeDe(r.item, id) }
  })
  const textos = itens.filter((i) => !i.grafico).map((item) => ({ item, idade: idadeDe(item, item.serie) }))
  // O gráfico andou sozinho e ninguém releu a frase que o comenta: a frase leva a idade do número que ela cita.
  for (const { item } of graficos) {
    const andou = item?.periodoDoTexto && item.periodo > item.periodoDoTexto
    const texto = andou ? idadeDe({ ...item, periodo: item.periodoDoTexto }, item.vivo.serie).faixa : 'em-dia'
    if (texto === 'em-dia' && !item?.corrigido) continue
    const motivo = andou ? `O gráfico já está em ${periodoLegivel(item.periodo)}, mas o texto ainda comenta ${periodoLegivel(item.periodoDoTexto)}.` : 'A fonte corrigiu números deste gráfico. O texto pode citar o valor antigo.'
    textos.push({ item: { oQue: `Texto do gráfico “${item.oQue}”`, periodo: item.periodoDoTexto }, idade: { faixa: texto === 'em-dia' ? 'atualizar' : texto, motivo } })
  }
  return { graficos, avisos: [...textos, ...graficos].filter((x) => x.idade && x.idade.faixa !== 'em-dia').sort((a, b) => (b.idade.faixa === 'antigo') - (a.idade.faixa === 'antigo')) }
}

export function AvisoIdade({ avisos }) {
  if (!avisos.length) return null
  const antigos = avisos.filter((a) => a.idade.faixa === 'antigo').length
  const outros = avisos.length - antigos
  const partes = [antigos && `${antigos} ${antigos === 1 ? 'dado antigo' : 'dados antigos'}`, outros && `${outros} a atualizar`].filter(Boolean)
  return <details className="idade-aviso"><summary>Este estudo tem {partes.join(' e ')}</summary>
    <ul>{avisos.map(({ item, idade }) => <li key={item.oQue}><SeloIdade idade={idade} /> <span><strong>{item.oQue}</strong>, no estudo: {periodoLegivel(item.periodo)}. {explicaIdade(idade)}</span></li>)}</ul>
  </details>
}

const COLUNAS = ['Histórico desde', 'Frequência', 'Último', 'Próxima divulgação', 'Atualização']
const COLETA = { testada: 'Automática', 'a-testar': 'Manual, mas pode virar automática', leitura: 'Manual', link: 'Só link' }
export function FontesDoSetor({ group }) {
  const [aberto, setAberto] = useState(false), [base, setBase] = useState(null)
  const coleta = useDataFile('setores.json').data?.series ?? {}
  useEffect(() => { if (aberto && !base) import('./fontesSetoriais.json').then((m) => setBase(m.default)) }, [aberto, base])
  const linhas = base?.linhas.filter((l) => l.grupos.includes(group) || l.grupos.includes('*')) ?? []
  return <details className="study-section" onToggle={(e) => setAberto(e.currentTarget.open)}><summary>Quando cada fonte deste setor publica</summary>
    {base ? <>
      <p>Calendário lido em {dataLegivel(base.lidoEm)}. “Só link”: a entidade proíbe reproduzir ou restringe a associados. Asterisco (*): ficha conferida só em parte.</p>
      <div className="study-table-wrap"><table className="idade-fontes"><thead><tr>{['Fonte', ...COLUNAS].map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l) => <tr key={l.orgao + l.serie}>
          <th scope="row"><a href={l.link} target="_blank" rel="noopener noreferrer">{l.orgao}</a>{l.conferencia !== 'sim' && '*'}<small>{l.serie}</small></th>
          {[l.desde ?? 'não confirmado', l.frequencia, coleta[l.coletaId] ? periodoLegivel(coleta[l.coletaId].ultimo) : l.ultimo ?? 'não confirmado', proximaDivulgacao(l, registro.series[l.coletaId]?.agenda), COLETA[l.coleta]].map((v, i) => <td key={COLUNAS[i]} data-coluna={COLUNAS[i]}>{v}</td>)}
        </tr>)}</tbody></table></div>
    </> : <p role="status">Carregando…</p>}
  </details>
}
