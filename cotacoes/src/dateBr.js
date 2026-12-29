// Datas em dia/mês/ano, independentes do idioma do aparelho. O valor interno continua ISO (AAAA-MM-DD).
export function displayDateBr(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : ''
}

export function parseDateBr(value) {
  const clean = String(value ?? '').trim()
  if (!clean) return ''
  const match = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/) || clean.match(/^(\d{2})(\d{2})(\d{4})$/)
  const iso = match ? [match[3], match[2].padStart(2, '0'), match[1].padStart(2, '0')].join('-') : (/^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso))) return ''
  return new Date(iso + 'T12:00:00Z').toISOString().slice(0, 10) === iso ? iso : ''
}

export function maskDateBr(value) {
  const digits = String(value ?? '').replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/')
}
