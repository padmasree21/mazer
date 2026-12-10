/**
 * Display formatters. Specs refer to these by name, e.g.
 *   { "key": "total", "label": "Amount", "format": "currency" }
 * Intl formatters are created once and reused - creating them per cell is
 * surprisingly slow on large tables.
 */

const LOCALE = 'en-IN'

const inr = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrCompact = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 })
const num = new Intl.NumberFormat(LOCALE)
const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'short', year: '2-digit' })

export const formatters = {
    text: (v) => (v == null ? '' : String(v)),
    currency: (v) => inr.format(Number(v) || 0),
    compactCurrency: (v) => inrCompact.format(Number(v) || 0),
    number: (v) => num.format(Number(v) || 0),
    percent: (v) => `${Number(v || 0).toFixed(2)}%`,
    date: (v) => (v ? dateFmt.format(new Date(v)) : ''),
    datetime: (v) => (v ? dateTimeFmt.format(new Date(v)) : ''),
    // "2026-11" -> "Nov 26"
    month: (v) => (v ? monthFmt.format(new Date(`${v}-01T00:00:00`)) : ''),
}

export function format(value, type = 'text') {
    const fn = formatters[type] || formatters.text
    return fn(value)
}

/** "+12.4%" / "-3%" / "-" for display next to a KPI. */
export function formatChange(change) {
    if (change == null) return '-'
    const sign = change > 0 ? '+' : ''
    return `${sign}${change}%`
}
