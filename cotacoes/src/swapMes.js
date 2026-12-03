const calendarioBrasilia = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function leiloesDoMes(itens, agora = Date.now()) {
  if (!Array.isArray(itens) || !Number.isFinite(agora)) return []
  const dia = calendarioBrasilia.format(agora)
  return itens.filter(e => e && /^\d{1,4}\/\d{4}$/.test(e.leilao)
    && /^\d{4}-\d{2}-\d{2}$/.test(e.dataLeilao)
    && e.dataLeilao.startsWith(dia.slice(0, 7) + '-') && e.dataLeilao <= dia
    && /^\d+$/.test(e.comunicadoAbertura) && /^\d+$/.test(e.comunicadoResultado))
}
