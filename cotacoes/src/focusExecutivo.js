import { INDICATORS, scenarioValue } from './scenarios.js'

const dayMs = 864e5
const rounded = (value) => Math.round(value * 100)
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / dayMs
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))

export function focusExecutive(focus, archive, year) {
  return INDICATORS.map(ind => {
    const median = scenarioValue('FOCUS', ind, year, focus)
    const current = median === null ? null : rounded(median) / 100
    const raw = archive?.series?.[ind.focus]?.[year]
    const points = (Array.isArray(raw) ? raw : []).filter(p => isDate(p?.d) && Number.isFinite(p?.v) && p.d <= focus?.date)
    const last = points.at(-1)
    const aligned = current !== null && last?.d === focus?.date && rounded(last.v) / 100 === current
    const prev = points.at(-2)
    const gap = prev && last ? days(prev.d, last.d) : null
    const week = aligned && gap >= 4 && gap <= 10 ? (rounded(last.v) - rounded(prev.v)) / 100 : null
    const window = points.slice(-52)
    const start = window[0]
    const complete = aligned && window.length === 52 && days(start.d, last.d) >= 350 && days(start.d, last.d) <= 366
      && window.every((p, i) => !i || (days(window[i-1].d, p.d) >= 4 && days(window[i-1].d, p.d) <= 10))
    const history = complete ? {
      start, count: window.length, end: last,
      delta: (rounded(last.v) - rounded(start.v)) / 100,
      min: Math.min(...window.map(p => rounded(p.v))) / 100,
      max: Math.max(...window.map(p => rounded(p.v))) / 100,
    } : null
    return { ...ind, current, week, history }
  })
}
