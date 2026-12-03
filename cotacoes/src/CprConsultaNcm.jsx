import { useMemo, useState } from 'react'
import { buscarClassificacao, lerClassificacao } from './cprClassificacoes.js'
import { CLASSIF_NCM } from './ncmClassif.js'

import './CprConsultaNcm.css'
const MAX_RESULTADOS = 10
const consultas = [
  { tipo: 'ncm', nome: 'NCM', fonte: 'Receita Federal · Classif', url: CLASSIF_NCM, exemplo: '1201.90.00 ou soja' },
  { tipo: 'cnae', nome: 'CNAE', fonte: 'IBGE · CONCLA', url: 'https://cnae.ibge.gov.br/', exemplo: '0115-6/00 ou cultivo de soja' },
]

function Consulta({ tipo, nome, fonte, url, exemplo }) {
  const [consulta, setConsulta] = useState('')
  const [tabela, setTabela] = useState(null)
  const [situacao, setSituacao] = useState('inicial')
  const encontrados = useMemo(() => tabela ? buscarClassificacao(tabela, consulta) : [], [tabela, consulta])
  const id = 'cpr-consulta-' + tipo

  async function carregarTabela() {
    if (tabela || situacao === 'carregando') return
    setSituacao('carregando')
    try {
      const resposta = await fetch(import.meta.env.BASE_URL + 'dados-cpr/' + tipo + '.json', { signal: AbortSignal.timeout(10_000) })
      if (!resposta.ok) throw Error('Tabela indisponível.')
      setTabela(lerClassificacao(await resposta.json(), tipo))
      setSituacao('pronta')
    } catch {
      setSituacao('erro')
    }
  }

  return <section aria-labelledby={id + '-titulo'}>
    <h4 id={id + '-titulo'}>Consultar {nome}</h4>
    <label className="cpr-campo" htmlFor={id}>Código ou descrição do {nome}
      <input id={id} type="search" placeholder={'Ex.: ' + exemplo} value={consulta} autoComplete="off"
        onChange={evento => {
          const texto = evento.target.value
          setConsulta(texto)
          if (texto.trim() && situacao === 'inicial') void carregarTabela()
        }} />
    </label>
    <p><a href={url} target="_blank" rel="noreferrer">{fonte}</a>{tabela ? ' · ' + tabela.referencia : ''}</p>

    {tipo === 'cnae' && <p><a href="https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_S.aspx" target="_blank" rel="noopener noreferrer">Consultar CNPJ na Receita Federal</a>. Depois, cole aqui o CNAE que consta no comprovante.</p>}
    {situacao === 'carregando' && <p role="status">Carregando tabela de {nome}…</p>}
    {situacao === 'erro' && <>
      <p role="alert">Não foi possível carregar a tabela de {nome}. Tente de novo ou consulte a fonte oficial acima.</p>
      <button className="cpr-acao" type="button" onClick={carregarTabela}>Carregar {nome} novamente</button>
    </>}
    {tabela && consulta.trim() && <>
      <p role="status">{encontrados.length
        ? `${encontrados.length} ${encontrados.length === 1 ? 'código encontrado' : 'códigos encontrados'}${encontrados.length > MAX_RESULTADOS ? ' · refine a busca para ver mais' : ''}.`
        : 'Nenhum código encontrado.'}</p>
      {encontrados.length > 0 && <ul>
        {encontrados.slice(0, MAX_RESULTADOS).map(item => <li key={item.numero}>
          <strong>{item.codigo}</strong> · {item.descricao}{item.contexto && <small> ({item.contexto})</small>}
        </li>)}
      </ul>}
    </>}
  </section>
}

export default function CprConsultaNcm() {
  return <section className="cpr-card" aria-labelledby="cpr-classificacoes-titulo">
    <h3 id="cpr-classificacoes-titulo">Consulta de NCM e CNAE</h3>
    <p>NCM identifica o produto; CNAE, a atividade da empresa. Encontrar um código não confirma elegibilidade para CPR.</p>
    <div className="cpr-classificacoes-grade">
      {consultas.map(item => <Consulta key={item.tipo} {...item} />)}
    </div>
  </section>
}
