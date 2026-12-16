import { useMemo, useState } from 'react'
import { ATRIBUICOES, BASE_DADOS } from './baseDados.js'
import { useDataFile } from './useDataFile.js'

const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const link = (url) => /^https:\/\//.test(url)

// Configurações › Base de dados: de onde vem cada referência (órgão, API, página pública, arquivo e série), por grupo, com busca.
// Saúde da coleta: idade de cada dado, último deploy, tabela da Receita e uso do Fredix.
// O arquivo é gerado a cada deploy (scripts/saude-coleta.mjs); se faltar, a tela segue normal.
const NOMES_ARQUIVOS = { quotes: 'Cotações', macro: 'Indicadores', curves: 'Curvas de juros', news: 'Notícias', indexadores: 'Indexadores', bndes: 'BNDES', moedas: 'Moedas (BNDES)' }
const idadeTexto = (idadeMin) => idadeMin == null ? 'desconhecida' : idadeMin < 60 ? `há ${idadeMin} min` : `há ${(idadeMin / 60).toFixed(1).replace('.', ',')} h`

export default function BaseDados() {
  const [q, setQ] = useState('')
  const saude = useDataFile('saude.json')
  const grupos = useMemo(() => {
    const palavras = plain(q).split(/\s+/).filter(Boolean)
    return BASE_DADOS.map((g) => ({ ...g, itens: g.itens.filter((i) => { const t = plain([g.grupo, i.nome, i.orgao, i.api, i.arquivo, i.serie, i.freq].join(' ')); return palavras.every((w) => t.includes(w)) }) })).filter((g) => g.itens.length)
  }, [q])
  const total = grupos.reduce((n, g) => n + g.itens.length, 0)
  // Os grupos abrem por clique; com busca, abrem sozinhos para mostrar o que foi achado (a lista inteira passava de 25 telas no celular).
  const buscando = q.trim() !== ''
  return (
    <>
      <section aria-label="Saúde da coleta">
        <h3 className="config-sub">Saúde da coleta</h3>
        {saude.status === 'loading' && <p className="config-note" role="status">Carregando a saúde da coleta…</p>}
        {saude.status === 'error' && <p className="config-note" role="status">Saúde da coleta indisponível no momento.</p>}
        {saude.data && (
          <>
            <p className="config-note">
              Último deploy: {saude.data.deploy ? `${saude.data.deploy.curto} (execução ${saude.data.deploy.runId})` : 'desconhecido'} · gerado em {saude.data.geradoEm ? new Date(saude.data.geradoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'desconhecido'}.
            </p>
            <ul className="config-list">
              {Object.entries(saude.data.coleta ?? {}).map(([arquivo, info]) => (
                <li key={arquivo}><b>{NOMES_ARQUIVOS[arquivo] ?? arquivo}:</b> última coleta {idadeTexto(info?.idadeMin)}.</li>
              ))}
            </ul>
            {saude.data.desatualizados?.length > 0 && (
              <p className="config-note" role="status">Desatualizados: {saude.data.desatualizados.map((i) => i.detail).join('; ')}</p>
            )}
            {saude.data.reformaTributaria && (
              <p className="config-note">
                Reforma tributária: painel {saude.data.reformaTributaria.painel?.calculadora ?? '?'} / {saude.data.reformaTributaria.painel?.tabela ?? '?'}
                {saude.data.reformaTributaria.oficial ? ` · oficial ${saude.data.reformaTributaria.oficial.calculadora} / ${saude.data.reformaTributaria.oficial.tabela}` : ' · versão oficial desconhecida'}
                {saude.data.reformaTributaria.desatualizada ? ' · desatualizada (ver issue #586).' : ' · em dia.'}
              </p>
            )}
            {saude.data.fredix && (
              <p className="config-note">
                Fredix: {saude.data.fredix.ok ? 'no ar' : 'fora do ar'}
                {saude.data.fredix.uso ? ` · hoje US$ ${Number(saude.data.fredix.uso.custoDia ?? 0).toFixed(2)} de US$ ${saude.data.fredix.uso.tetoDiarioUsd} · mês US$ ${Number(saude.data.fredix.uso.custoMes ?? 0).toFixed(2)} de US$ ${saude.data.fredix.uso.tetoMensalUsd} · ${saude.data.fredix.uso.perguntasDia ?? 0} perguntas hoje.` : ' · uso indisponível.'}
              </p>
            )}
          </>
        )}
      </section>
      <div className="base-busca">
        <label>Buscar na base de dados
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: Selic, SGS, EIA, quotes.json" />
        </label>
        <span role="status">{total} {total === 1 ? 'referência' : 'referências'}</span>
      </div>
      {grupos.length === 0 && <p className="config-note" role="status">Nenhuma referência encontrada para essa busca.</p>}
      {grupos.map((g) => (
        <details key={g.grupo} className="base-grupo" open={buscando || undefined} aria-label={g.grupo}>
          <summary><h3 className="config-sub">{g.grupo}</h3><small>{g.itens.length} {g.itens.length === 1 ? 'referência' : 'referências'}</small></summary>
          <div className="config-scroll" role="region" aria-label={`Fontes de ${g.grupo}`} tabIndex={0}>
            <table className="config-table config-gov config-base">
              <thead><tr><th scope="col">Referência</th><th scope="col">Quem publica</th><th scope="col">API ou endereço consultado</th><th scope="col">Série</th><th scope="col">Arquivo no app</th><th scope="col">Coleta</th></tr></thead>
              <tbody>
                {g.itens.map((i) => (
                  <tr key={i.nome}>
                    <th scope="row">{i.nome}</th>
                    <td data-label="Quem publica">{link(i.pagina) ? <a href={i.pagina} target="_blank" rel="noopener noreferrer">{i.orgao} ↗</a> : i.orgao}</td>
                    <td data-label="API ou endereço"><code className="base-api">{i.api}</code></td>
                    <td data-label="Série">{i.serie}</td>
                    <td data-label="Arquivo no app"><code>{i.arquivo}</code></td>
                    <td data-label="Coleta">{i.freq}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
      <h3 className="config-sub">Atribuições e termos de uso</h3>
      <ul className="config-list">
        {ATRIBUICOES.map((a) => (
          <li key={a.fonte}><b>{a.fonte}.</b> {a.texto}{a.links.map(([rot, href]) => <span key={href}> · <a href={href} target="_blank" rel="noopener noreferrer">{rot}</a></span>)}</li>
        ))}
      </ul>
      <p className="config-note">Os painéis mostram só a data e a hora da última atualização. Tudo o que diz respeito à origem do dado (órgão, API, série e frequência) fica aqui.</p>
    </>
  )
}
