export const OFERTA_DEMANDA_FILE = 'commodities-oferta-demanda.json'

const OFFICIAL = {
  'usda-wasde': row => row.hostname === 'esmis.nal.usda.gov' && row.pathname.startsWith('/sites/default/release-files/'),
  conab: row => row.hostname === 'www.gov.br' && row.pathname.startsWith('/conab/'),
}
const texto = value => typeof value === 'string' && !!value.trim()
const data = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
export function validarOfertaDemanda(input) {
  if (input?.schemaVersion !== 1 || !Array.isArray(input.reports) || !input.reports.length) throw new Error('Quadros de oferta e demanda indisponíveis.')
  const ids = new Set()
  for (const report of input.reports) {
    const { id, name, scope, cropYear, publishedAt, sourceUrl, rows, note } = report ?? {}
    if (!Object.hasOwn(OFFICIAL, id) || ids.has(id) || ![name,scope,note].every(texto) ||
      !/^\d{4}\/\d{2}$/.test(cropYear ?? '') || !data(publishedAt) ||
      !Array.isArray(rows) || !rows.length ||
      rows.some(row => !texto(row?.commodity) || !texto(row?.measure) || !Number.isFinite(row?.value) || row.value < 0)) {
      throw new Error('Boletim de oferta e demanda inválido.')
    }
    const url = new URL(sourceUrl)
    if (url.protocol !== 'https:' || url.username || url.password || !OFFICIAL[id](url)) throw new Error('Fonte oficial não reconhecida.')
    ids.add(id)
  }
  return input.reports
}
