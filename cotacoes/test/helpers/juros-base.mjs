// Dados de teste da aba Juros: níveis publicados em 23 e 24/12/2026 nos vértices usados pelas frases; histórico fictício.
const DIA = 864e5
export const NOW = Date.parse('2026-12-24T21:00:00Z')
const iso = (t) => new Date(t).toISOString().slice(0, 10)
const t = (d) => Date.parse(`${d}T12:00:00Z`)
const uteis = (de, ate) => { const o = []; for (let x = t(de); x <= t(ate); x += DIA) if (new Date(x).getUTCDay() % 6) o.push(x); return o }
const cmp = (id, date) => ({ id, label: id, date })
export const KINDS = ['cdi', 'cdif', 'curva-br', 'curva-cc', 'ntnb', 'ntnb-curva', 'sofr', 'fed', 'estr', 'ecb', 'boj', 'curva-us', 'curva-eu']

// Níveis reais publicados em 23 e 24/12/2026 nos vértices usados pelas frases.
export function base() {
  const dias = uteis('2025-11-03', '2026-12-23')
  const cdi = dias.map((x) => [x, iso(x) < '2026-09-17' ? 13.9 : 13.65])
  const sofr = dias.map((x) => [x, iso(x) < '2026-12-10' ? 3.9 : 4.19])
  const hoje = '2026-12-23', mes = '2026-11-23'
  const br = { compare: [cmp('hoje', hoje), cmp('m1', mes)], curves: { [hoje]: [[1, 13.65], [63, 13.67], [126, 13.64], [252, 13.49], [504, 13.35], [756, 13.47], [1260, 13.66], [2520, 13.77]], [mes]: [[1, 13.65], [63, 13.83], [126, 14.12], [252, 14.57], [504, 15.04], [756, 15.22], [1260, 15.33], [2520, 15.3]] } }
  const cc = { compare: br.compare, curves: { [hoje]: [[63, 6.62], [252, 6.33], [1260, 7.14]], [mes]: [[63, 3.61], [252, 5.87], [1260, 7.32]] } }
  const us = { compare: [cmp('hoje', '2026-12-24'), cmp('m1', '2026-11-24'), cmp('y1', '2025-12-24')], curves: { '2026-12-24': [[1, 4.77, '1 Yr'], [2, 4.85, '2 Yr'], [10, 5.04, '10 Yr'], [30, 5.43, '30 Yr']], '2026-11-24': [[1, 4.59, '1 Yr'], [2, 4.63, '2 Yr'], [10, 4.91, '10 Yr'], [30, 5.3, '30 Yr']], '2025-12-24': [[1, 3.5, '1 Yr'], [2, 3.47, '2 Yr'], [10, 4.15, '10 Yr'], [30, 4.79, '30 Yr']] } }
  const eu = { compare: [cmp('hoje', hoje), cmp('m1', mes), cmp('y1', '2025-12-23')], curves: { [hoje]: [[2, 3.03, '2A'], [10, 3.3, '10A'], [30, 3.68, '30A']], [mes]: [[2, 3.03, '2A'], [10, 3.32, '10A'], [30, 3.7, '30A']], '2025-12-23': [[2, 2.12, '2A'], [10, 2.96, '10A'], [30, 3.4, '30A']] } }
  const serie = (points) => ({ checkedAt: '2026-12-24T02:00:00Z', points })
  const policy = { data: { series: {
    FED: serie([{ date: '2025-12-11', lower: 3.5, upper: 3.75, value: 3.75 }, { date: '2026-09-17', lower: 3.75, upper: 4, value: 4 }, { date: '2026-12-10', lower: 4, upper: 4.25, value: 4.25 }]),
    ECB: serie([{ date: '2025-06-11', value: 2 }, { date: '2026-06-17', value: 2.25 }, { date: '2026-09-16', value: 2.5 }, { date: '2026-12-23', value: 2.75 }]),
    BOJ: serie([{ date: '2025-12-22', value: 0.75 }, { date: '2026-06-17', value: 1 }, { date: '2026-12-21', value: 1.5 }]),
  } } }
  const diasEstr = uteis('2025-11-03', '2026-12-22')
  const estr = { data: { series: { points: diasEstr.map((x) => ({ date: iso(x), value: iso(x) < '2026-06-17' ? 1.93 : iso(x) < '2026-09-16' ? 2.18 : 2.45 })) } } }
  const vencimentos = ['2030-08-15', '2035-05-15', '2060-08-15'], dates = dias.map(iso)
  const onda = (i) => (dias.length - 1 - i) / 100
  const series = Object.fromEntries(vencimentos.map((v, k) => [v, dates.map((_, i) => Math.round(([7.08, 7.33, 7.18][k] + onda(i) * (k + 1) / 2 + (i === dates.length - 1 ? 0 : 0.03 * Math.sin(i))) * 100) / 100)]))
  const pontos = (d) => vencimentos.map((v) => [Number(v.slice(0, 4)) + 0.4, series[v][dates.indexOf(d)], v.slice(0, 4)])
  const ntnb = { schemaVersion: 1, ref: hoje, vencimentos, dates, series, atrasado: false, curve: { compare: [cmp('hoje', hoje), cmp('mes', mes), cmp('ano', '2025-12-23')], curves: { [hoje]: pontos(hoje), [mes]: pontos(mes), '2025-12-23': pontos('2025-12-23') } } }
  return { macro: { data: { cdi, selic: [[t('2025-11-03'), 14], [t('2026-09-17'), 13.75], [t('2026-12-23'), 13.75]], sofr } }, curves: { data: { br, cc, us } }, estr, policy, euro: { data: eu }, ntnb, now: NOW }
}

// Os mesmos dados no formato dos arquivos publicados, para a conferência no navegador (scripts/smoke-juros-leitura.cjs).
export function arquivos(b = base()) {
  const conferido = '2026-12-24T02:00:00.000Z'
  const completa = (set, meio) => ({ ...set, curves: Object.fromEntries(Object.entries(set.curves).map(([d, pts]) => [d, [...pts, ...meio.map(([anos, nome]) => [anos, pts[1][1], nome])].sort((x, y) => x[0] - y[0])])) })
  return {
    'macro.json': { generatedAt: NOW, stale: {}, sofrAvg: [], ptax: [], ...b.macro.data },
    'curves.json': { generatedAt: NOW, stale: {}, ...b.curves.data },
    'estr.json': { generatedAt: NOW, series: { id: 'estr', checkedAt: conferido, sourceName: 'BCE', points: b.estr.data.series.points } },
    'policy-rates.json': { generatedAt: NOW, series: Object.fromEntries(Object.entries(b.policy.data.series).map(([id, s]) => [id, { id, sourceName: id, sourceUrl: 'https://example.org/', ...s }])) },
    'euro-curve.json': { generatedAt: NOW, curve: { id: 'euro-curve', checkedAt: conferido, ...completa(b.euro.data, [[3, '3A'], [5, '5A']]) } },
    'ntnb.json': b.ntnb,
  }
}
