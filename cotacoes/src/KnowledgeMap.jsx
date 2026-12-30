import { useEffect, useMemo, useRef, useState } from 'react'
import { canonicalNewsUrl } from './sectorNews.js'
import { useDataFile } from './useDataFile.js'
import { useNewsClock } from './useNewsClock.js'
import { buildKnowledgeGraph, getKnowledgeView } from './knowledgeGraph.js'
import { buildSectorKnowledgeGraph } from './sectorKnowledgeGraph.js'
import Help from './Help.jsx'
import './KnowledgeMap.css'
import { TYPES, nodeKind, canOpenRoute, MEMORY, short, date, knowledgePublicationLabel, savedView } from './knowledgeMapBase.js'
import { useReducedMotion, useMapFullscreen, useNodeLongPress } from './knowledgeMapHooks.js'
import { NodeContextMenu, contextPoint } from './KnowledgeMapMenu.jsx'
import { GraphSurface } from './KnowledgeMapGraph.jsx'

export { knowledgePublicationLabel } from './knowledgeMapBase.js'
export { NodeContextMenu, contextPosition } from './KnowledgeMapMenu.jsx'
export { GraphSurface } from './KnowledgeMapGraph.jsx'
export { useMapFullscreen } from './knowledgeMapHooks.js'

export default function KnowledgeMap({ goto, sectorContext, compact = false }) {
  const anchorId = sectorContext ? `subsector:${sectorContext.group}:${sectorContext.topicIndex}` : ''
  const memory = sectorContext ? `${MEMORY}:${anchorId}` : MEMORY
  const sectorNews = useDataFile('sector-news.json'), news = useDataFile('news.json'), temas = useDataFile('temas.json'), curadoria = useDataFile('curadoria-noticias.json'), archive = useDataFile('knowledge-news.json')
  const now = useNewsClock(), reduced = useReducedMotion()
  const [view, setView] = useState(() => savedView(memory, anchorId))
  const [paused, setPaused] = useState(false)
  const [restart, setRestart] = useState(0)
  const [cameraReset, setCameraReset] = useState(0)
  // mapa completo no celular (abaixo de 700 px): abre na Lista, mais legível que o grafo cheio numa tela estreita;
  // o Grafo continua a um toque. O recorte de um estudo setorial é pequeno e segue abrindo no grafo.
  const [list, setList] = useState(() => !sectorContext && typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 699px)').matches)
  const [labels, setLabels] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const container = useRef(null)
  const { expanded, toggleFullscreen, buttonRef } = useMapFullscreen(container)
  const detail = useRef(null)
  const [context, setContext] = useState(null)
  const fullGraph = useMemo(() => buildKnowledgeGraph({ sectorNews: sectorNews.data, news: news.data, temas: temas.data, curadoria: curadoria.data, archive: archive.data, now }), [sectorNews.data, news.data, temas.data, curadoria.data, archive.data, now])
  const graph = useMemo(() => sectorContext ? buildSectorKnowledgeGraph(fullGraph, sectorContext) : fullGraph, [fullGraph, sectorContext])
  const filtered = useMemo(() => getKnowledgeView(graph, { ...view, maxNews: list ? Number.MAX_SAFE_INTEGER : 36 }), [graph, view, list])
  const selected = filtered.nodes.find(n => n.id === view.selectedId)
  const relations = selected ? graph.links.filter(l => l.source === selected.id || l.target === selected.id).map(l => ({ ...l, node: graph.nodes.find(n => n.id === (l.source === selected.id ? l.target : l.source)) })).filter(l => l.node) : []
  const sources = [sectorNews, news, temas, curadoria, archive]
  const loading = sources.every(s => s.status === 'loading')
  const unavailable = sources.some(s => s.status === 'error' || s.stale)
  useEffect(() => {
    const timer = setTimeout(() => { try { sessionStorage.setItem(memory, JSON.stringify(view)) } catch { /* this visit still works */ } }, 100)
    return () => clearTimeout(timer)
  }, [view, memory])
  const contextNode = context && graph.nodes.find(node => node.id === context.id)
  function closeContext(restoreFocus = false) {
    const trigger = context?.trigger
    setContext(null)
    if (restoreFocus && trigger?.isConnected !== false) trigger?.focus?.({ preventScroll: true })
  }
  function openContext(id, point) {
    if (graph.nodes.some(node => node.id === id)) setContext({ id, ...point })
  }
  const cardHold = useNodeLongPress(openContext)
  function openPage(node) {
    if (!node) return
    // Save the map before an internal route can unmount it.
    try { sessionStorage.setItem(memory, JSON.stringify(view)) } catch { /* current visit remains usable */ }
    closeContext()
    if (node.type === 'news') {
      const href = canonicalNewsUrl(node.href)
      if (href) window.open(href, '_blank', 'noopener,noreferrer')
    } else if (canOpenRoute(node.route)) goto(node.route.tab, node.route.view)
  }
  function activate(id) {
    const node = graph.nodes.find(item => item.id === id)
    if (node?.type === 'news') openPage(node)
    else select(id)
  }
  function nodeActions(node) {
    return {
      'aria-haspopup': 'menu',
      onClick: () => { if (!cardHold.consume(node.id)) activate(node.id) },
      onContextMenu: e => { e.preventDefault(); openContext(node.id, contextPoint(e)) },
      onPointerDown: e => cardHold.start(node.id, e, e.currentTarget),
      onPointerMove: e => cardHold.move(e),
      onPointerUp: () => cardHold.cancel(),
      onPointerCancel: () => cardHold.cancel(),
      onKeyDown: e => { if (e.key === 'ContextMenu' || e.key === 'F10' && e.shiftKey) { e.preventDefault(); openContext(node.id, contextPoint(e)) } },
    }
  }
  function select(id) {
    setContext(null)
    setDetailOpen(false)
    setView(v => ({ ...v, selectedId: id, local: Boolean(id), query: '', types: TYPES.map(t => t.id) }))
  }
  function reset() {
    setContext(null)
    setView({ query: '', types: TYPES.map(t => t.id), selectedId: anchorId, local: false })
    setRestart(v => v + 1)
    setCameraReset(v => v + 1)
    setPaused(false)
  }
  function toggleType(id) {
    setContext(null)
    setView(v => ({ ...v, types: v.types.includes(id) ? v.types.filter(t => t !== id) : [...v.types, id], selectedId: '', local: false }))
  }
  return <section ref={container} className={`knowledge-map${sectorContext ? ' is-contextual' : ''}${compact ? ' is-compact' : ''}${expanded ? ' is-fullscreen' : ''}`} aria-labelledby="km-title" role={expanded ? 'dialog' : undefined} aria-modal={expanded || undefined}>
    <header className="km-heading"><div><p className="km-eyebrow">{sectorContext ? 'ESTUDO SETORIAL · EXPLORAR CONEXÕES' : 'APRENDER · EXPLORAR CONEXÕES'}</p><h2 id="km-title">{sectorContext ? `Conexões · ${sectorContext.study.title}` : 'Mapa do conhecimento'}</h2><p>{sectorContext ? 'Conexões do estudo com conteúdos do painel. Selecione um ponto para ver o vínculo e abrir a página.' : 'Setores, conceitos e as notícias que os conectam.'}</p></div><Help label="Como explorar o mapa" wide portalTarget={expanded ? container.current : undefined}><p>Arraste um ponto para reorganizar a rede. Arraste o fundo para mover o mapa. Use a roda do mouse, a pinça com dois dedos ou os botões de zoom.</p><p>Ao selecionar um ponto, suas conexões se organizam e o enquadramento se ajusta à área disponível. Use Tela cheia para ampliar o mapa e Sair da tela cheia ou Escape para voltar. Centralizar mapa recupera o enquadramento após arrastar ou dar zoom.</p><p>Clique em uma notícia para ler a matéria em outra aba. Nos demais pontos, o clique abre as conexões diretas. Use o botão direito, segure no celular ou pressione Shift+F10 para acessar Ir para a página e Ver conexões. Use {sectorContext ? 'Voltar ao setor para retornar ao recorte deste estudo' : 'Voltar à matriz para retornar à rede completa'}. As linhas indicam relações editoriais ou correspondências temáticas, não comprovam causalidade ou impacto financeiro.</p><p>Notícias válidas sem correspondência temática ficam ligadas a Outras notícias, sem associação setorial presumida. Notícias: publicação original nas últimas 168 horas. Sem horário confirmado, a inclusão é conservadora. A atualização da coleta não renova a publicação. A cobertura é parcial; a ausência de matéria não significa ausência de fatos.</p><p>Use Lista para navegar pelos nomes; no grafo, as setas percorrem os pontos e Enter realiza a mesma ação do clique. O movimento respeita a preferência do dispositivo.</p></Help></header>
    {compact ? <details className="km-controls"><summary>Opções do mapa</summary>
    <div className="km-toolbar"><label className="km-search"><span className="sr-only">Buscar no mapa</span><input aria-label="Buscar no mapa" type="search" placeholder={graph.meta.hasEntities ? 'Buscar setor, associação, player ou notícia…' : 'Buscar setor, conceito ou notícia…'} value={view.query} onChange={e => { setContext(null); setView(v => ({ ...v, query: e.target.value, local: false })) }} /></label><div className="km-switch" aria-label="Visualização"><button type="button" aria-pressed={!list} onClick={() => { setContext(null); setList(false) }}>Grafo</button><button type="button" aria-pressed={list} onClick={() => { setContext(null); setList(true) }}>Lista</button></div><button type="button" className="km-reset" onClick={reset}>{sectorContext ? 'Voltar ao setor' : 'Voltar à matriz'}</button><button ref={buttonRef} type="button" className="km-reset km-fullscreen" aria-label={expanded ? 'Sair da tela cheia' : 'Tela cheia'} aria-pressed={expanded} onClick={() => { setContext(null); toggleFullscreen() }}><span className="km-fullscreen-label">{expanded ? 'Sair da tela cheia' : 'Tela cheia'}</span><span className="km-fullscreen-short" aria-hidden="true">Sair</span></button></div>
    <div className="km-options"><div className="km-types" role="group" aria-label="Mostrar no mapa">{TYPES.filter(type => type.id !== 'entity' || graph.meta.hasEntities).map(type => <button key={type.id} type="button" className={`km-filter km-${type.id}`} aria-pressed={view.types.includes(type.id)} onClick={() => toggleType(type.id)}><i aria-hidden="true" />{type.label}</button>)}</div><div className="km-actions"><button type="button" aria-pressed={labels} onClick={() => setLabels(v => !v)}>Nomes</button><button type="button" aria-pressed={paused || reduced} disabled={reduced} onClick={() => { setPaused(v => !v); setRestart(v => v + 1) }}>{reduced ? 'Movimento reduzido' : paused ? 'Retomar movimento' : 'Pausar movimento'}</button></div></div>
    </details> : null}
    {!compact && <>
    <div className="km-toolbar"><label className="km-search"><span className="sr-only">Buscar no mapa</span><input aria-label="Buscar no mapa" type="search" placeholder={graph.meta.hasEntities ? 'Buscar setor, associação, player ou notícia…' : 'Buscar setor, conceito ou notícia…'} value={view.query} onChange={e => { setContext(null); setView(v => ({ ...v, query: e.target.value, local: false })) }} /></label><div className="km-switch" aria-label="Visualização"><button type="button" aria-pressed={!list} onClick={() => { setContext(null); setList(false) }}>Grafo</button><button type="button" aria-pressed={list} onClick={() => { setContext(null); setList(true) }}>Lista</button></div><button type="button" className="km-reset" onClick={reset}>{sectorContext ? 'Voltar ao setor' : 'Voltar à matriz'}</button><button ref={buttonRef} type="button" className="km-reset km-fullscreen" aria-label={expanded ? 'Sair da tela cheia' : 'Tela cheia'} aria-pressed={expanded} onClick={() => { setContext(null); toggleFullscreen() }}><span className="km-fullscreen-label">{expanded ? 'Sair da tela cheia' : 'Tela cheia'}</span><span className="km-fullscreen-short" aria-hidden="true">Sair</span></button></div>
    <div className="km-options"><div className="km-types" role="group" aria-label="Mostrar no mapa">{TYPES.filter(type => type.id !== 'entity' || graph.meta.hasEntities).map(type => <button key={type.id} type="button" className={`km-filter km-${type.id}`} aria-pressed={view.types.includes(type.id)} onClick={() => toggleType(type.id)}><i aria-hidden="true" />{type.label}</button>)}</div><div className="km-actions"><button type="button" aria-pressed={labels} onClick={() => setLabels(v => !v)}>Nomes</button><button type="button" aria-pressed={paused || reduced} disabled={reduced} onClick={() => { setPaused(v => !v); setRestart(v => v + 1) }}>{reduced ? 'Movimento reduzido' : paused ? 'Retomar movimento' : 'Pausar movimento'}</button></div></div>
    </>}
    <div className="km-workspace">
      <div className="km-visual">{list ? <div className="km-list" aria-label="Pontos do mapa">{filtered.nodes.length ? filtered.nodes.map(n => <button type="button" key={n.id} className={`km-list-item km-${n.type}${selected?.id === n.id ? ' is-selected' : ''}`} aria-pressed={selected?.id === n.id} {...nodeActions(n)}><span className="km-list-type">{nodeKind(n)}</span><strong>{n.label}</strong>{n.type === 'news' && <small>{n.source} · {knowledgePublicationLabel(n)}</small>}</button>) : <p className="km-empty-list">Nenhum ponto encontrado. Ajuste a busca ou os filtros.</p>}</div> : <GraphSurface graph={filtered} selectedId={selected?.id || ''} onSelect={select} onActivate={activate} onContextMenu={openContext} paused={paused || Boolean(contextNode)} reduced={reduced} restart={restart} cameraReset={cameraReset} labels={labels} />}
        <p className="km-count" role="status">{filtered.nodes.length} {filtered.nodes.length === 1 ? 'ponto' : 'pontos'} · {filtered.links.length} {filtered.links.length === 1 ? 'conexão' : 'conexões'} · {filtered.meta.visibleNews} de {graph.meta.newsCount} notícias · 7 dias{filtered.meta.hiddenNews > 0 && ' · use a busca ou Lista para explorar as demais'}</p>
      </div>
      <aside className={`km-detail${detailOpen ? ' is-open' : ''}`} ref={detail} aria-label="Detalhes do ponto selecionado" aria-live="polite">
        {selected && <button type="button" className="km-detail-toggle" aria-expanded={detailOpen} aria-controls="km-detail-content" onClick={() => setDetailOpen(v => !v)}>Detalhes · {short(selected.label, 28)} <span aria-hidden="true">{detailOpen ? '▾' : '▴'}</span></button>}
        <div className="km-detail-content" id="km-detail-content">
        {selected ? <><div className={`km-detail-type km-${selected.type}`}>{selected.type === 'news' ? 'NOTÍCIA · 7 DIAS' : nodeKind(selected).toUpperCase()}<button type="button" onClick={() => select('')} aria-label="Fechar detalhes">×</button></div><h3 aria-label={sectorContext ? `Detalhes: ${selected.label}` : undefined}>{selected.label}</h3><button type="button" className="km-more-options" aria-haspopup="menu" onClick={e => openContext(selected.id, contextPoint(e))}>Mais opções</button>{selected.type === 'news' && <p className="km-publication">{selected.source}<br /><time dateTime={selected.publishedAt}>{knowledgePublicationLabel(selected)}</time>{selected.datePrecision === 'day' && ' · horário não informado'}</p>}<p>{(selected.body || selected.glossaryBody) ? selected.summary.split('\n\n')[0] : selected.summary}</p>
          {canOpenRoute(selected.route) && <button type="button" className="km-open" onClick={() => openPage(selected)}>Abrir {selected.subtype === 'glossary' ? 'área relacionada' : selected.type === 'concept' ? 'conceito' : 'setor'} ↗</button>}
          {(selected.body || selected.glossaryBody) && <details><summary>Ler explicação completa</summary>{(selected.body || selected.glossaryBody).split('\n\n').map((paragraph, index) => <p key={index}>{paragraph}</p>)}</details>}
          {selected.subtype === 'glossary' && <p className="km-relation-note">{selected.route ? 'O botão abre a área do painel; a explicação completa está disponível aqui.' : 'A explicação está disponível aqui; não há atalho confirmado para uma página específica.'}</p>}
          {selected.href && <a className="km-open" href={selected.href} target="_blank" rel="noopener noreferrer">{selected.type === 'entity' ? 'Abrir site oficial ↗' : 'Ler na fonte ↗'}</a>}
          {selected.type === 'entity' && <p className="km-relation-note">Lista editorial revisada em {selected.reviewedAt.split('-').reverse().join('/')}. {selected.role ? 'O papel é leitura editorial: confirme com a empresa.' : 'Confira no site oficial: nomes e endereços mudam.'}</p>}{selected.type === 'entity' && !selected.href && <p className="km-relation-note">Sem site indicado nesta lista. Pesquise pelo nome para encontrar dados oficiais.</p>}
          {selected.licenseUrl && <a className="km-license" href={selected.licenseUrl} target="_blank" rel="noopener noreferrer">Licença de uso</a>}
          <div className="km-detail-divider"><h4>Conexões <span>{relations.length}</span></h4><span className="km-focus-label">Conexões diretas</span></div>
          {relations.length ? <ul className="km-relations">{relations.map(l => <li key={l.id}><span>{l.label}</span><button type="button" {...nodeActions(l.node)}>{l.node.label} ›</button><p>{l.reason}</p></li>)}</ul> : <p>Ainda não há conexões verificadas para este ponto.</p>}
          <p className="km-relation-note">As conexões indicam relações de conteúdo. Não comprovam causa ou impacto.</p>
        </> : <div className="km-welcome"><svg className="km-welcome-symbol" aria-hidden="true" viewBox="0 0 80 60" width="68" height="52"><path d="M14 38L38 12L66 32L42 50Z M38 12L42 50 M14 38L66 32" fill="none" stroke="currentColor" strokeWidth="1"/>{[[14,38],[38,12],[66,32],[42,50]].map(([x,y])=><circle key={x} cx={x} cy={y} r="4" fill="currentColor"/>)}</svg><h3>Uma rede para entender melhor</h3><p>Clique em uma notícia para ler. Nos demais pontos, explore as conexões. Botão direito ou toque prolongado abre as opções de cada ponto.</p><div className="km-welcome-legend"><span><i className="km-sector" />Setores e subsetores</span><span><i className="km-concept" />Conceitos e explicações</span><span><i className="km-news" />Notícias dos últimos 7 dias</span>{graph.meta.hasEntities && <span><i className="km-entity" />Associações, órgãos e players</span>}</div><p className="km-relation-note">Pontos redondos: conhecimento.<br />Losangos e linhas tracejadas: notícias.{graph.meta.hasEntities && <><br />Quadrados: associações, órgãos e players de referência.</>}</p></div>}
        </div>
      </aside>
    </div>
    <div className="km-news-state" role="status">{!sectorContext && graph.meta.pendingNewsCount > 0 && <span>Parte das notícias ainda não foi ligada a um setor; elas continuam na lista. </span>}{loading ? 'Carregando notícias…' : <>{unavailable ? 'Algumas fontes estão indisponíveis ou atrasadas. ' : 'Cobertura parcial das fontes disponíveis. '}{graph.meta.newsCount ? 'Só entram matérias com publicação válida nos últimos 7 dias.' : 'Nenhuma notícia dos últimos 7 dias disponível nesta seleção.'}</>}</div>
    {contextNode && <NodeContextMenu key={contextNode.id} node={contextNode} point={context} onClose={closeContext} onSelect={select} onOpen={openPage} portalTarget={expanded ? container.current : undefined} />}
    <details className="km-coverage"><summary>Fontes e atualização</summary>{graph.meta.hasEntities && <p>Associações, órgãos e players vêm de uma lista editorial revisada em {graph.meta.entitiesReviewedAt.split('-').reverse().join('/')}. Não é ranking, não mede participação de mercado e pode ficar desatualizada: confirme nos sites oficiais.</p>}<p>Janela de publicação: {date(now - 168 * 3600000)} a {date(now)} (168 horas corridas). O mapa reaproveita as bases de notícias do painel; não representa toda a imprensa.</p>{graph.meta.lastUpdatedAt && <p>Última geração de base disponível: {date(graph.meta.lastUpdatedAt)}. Essa data não confirma uma nova consulta a cada fonte.</p>}<ul>{graph.meta.coverageNotes?.map(note => <li key={note}>{note}</li>)}</ul><p>A retenção do mapa guarda matérias elegíveis por até sete dias. Na primeira execução, dias anteriores ausentes nas bases não são recuperados retroativamente.</p></details>
  </section>
}
