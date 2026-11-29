// Sonda temporária: confere o formato da API pública do DataJud. Não vai para o ramo principal.
const KEY = 'cDZHYzlZa0JadVREZDJCendQbXY6SkJlTzNjLV9TRENyQk1RdnFKZGRQdw==';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function q(trib, body, tries = 8) {
  for (let i = 1; i <= tries; i++) {
    const t = Date.now();
    try {
      const r = await fetch(`https://api-publica.datajud.cnj.jus.br/api_publica_${trib}/_search`, {
        method: 'POST', headers: { Authorization: `APIKey ${KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(60000),
      });
      const txt = await r.text();
      console.log(`[${trib}] tentativa ${i}: HTTP ${r.status} em ${Date.now() - t}ms`);
      if (r.ok) return JSON.parse(txt);
      console.log(txt.slice(0, 300));
    } catch (e) { console.log(`[${trib}] tentativa ${i}: erro ${e.message} em ${Date.now() - t}ms`); }
    await sleep(5000 * i);
  }
  return null;
}
const base = { bool: { filter: [{ match: { 'classe.codigo': 129 } }] } };
for (const trib of ['tjpr', 'tjsp']) {
  const s = await q(trib, { size: 2, query: base, track_total_hits: true });
  if (s) {
    console.log(trib, 'total', JSON.stringify(s.hits.total));
    for (const h of s.hits.hits) {
      const src = { ...h._source }; const mov = src.movimentos || []; delete src.movimentos;
      console.log(JSON.stringify(src).slice(0, 2500)); console.log('movimentos:', mov.length);
    }
  }
  const a = await q(trib, {
    size: 0, track_total_hits: true,
    query: { bool: { filter: [{ match: { 'classe.codigo': 129 } }, { range: { dataAjuizamento: { gte: '2024-01-01' } } }] } },
    aggs: {
      mes: { date_histogram: { field: 'dataAjuizamento', calendar_interval: 'month', format: 'yyyy-MM' } },
      grau: { terms: { field: 'grau.keyword', size: 5 } },
      vara: { terms: { field: 'orgaoJulgador.nome.keyword', size: 5 } },
      proc: { cardinality: { field: 'numeroProcesso.keyword' } },
    },
  });
  if (a) console.log(trib, 'aggs', JSON.stringify({ total: a.hits.total, aggs: a.aggregations }).slice(0, 4000));
}
