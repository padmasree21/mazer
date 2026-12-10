/**
 * Collection querying: search, filter, sort, paginate.
 *
 * These are plain functions with no DOM or network access, so the exact same
 * code runs in the browser (when data comes from data.json) and inside the
 * Express mock API (server/app.js). That keeps both data sources behaving
 * identically - a table doesn't care where its rows came from.
 */

/** Read a nested value with a dot path: getPath(order, "customer.city") */
export function getPath(obj, path) {
    if (!path) return obj
    return String(path)
        .split('.')
        .reduce((acc, key) => (acc == null ? undefined : acc[key]), obj)
}

/** Case-insensitive "contains" search across the given fields. */
export function search(rows, term, fields = []) {
    const needle = String(term ?? '').trim().toLowerCase()
    if (!needle || fields.length === 0) return rows
    return rows.filter((row) =>
        fields.some((f) => String(getPath(row, f) ?? '').toLowerCase().includes(needle))
    )
}

/**
 * Exact-match filters. Empty values are ignored so a "All statuses" option
 * can simply send an empty string.
 *   filter(rows, { status: "Shipped", "customer.city": "Pune" })
 */
export function filter(rows, filters = {}) {
    const active = Object.entries(filters).filter(([, v]) => v !== '' && v != null)
    if (active.length === 0) return rows
    return rows.filter((row) =>
        active.every(([path, expected]) => String(getPath(row, path)) === String(expected))
    )
}

/** Stable sort by a path. Numbers compare numerically, strings with localeCompare. */
export function sort(rows, path, direction = 'asc') {
    if (!path) return rows
    const dir = direction === 'desc' ? -1 : 1
    return rows
        .map((row, index) => ({ row, index }))
        .sort((a, b) => {
            const x = getPath(a.row, path)
            const y = getPath(b.row, path)
            if (x == null && y == null) return a.index - b.index
            if (x == null) return 1 // nulls always last
            if (y == null) return -1
            const cmp =
                typeof x === 'number' && typeof y === 'number'
                    ? x - y
                    : String(x).localeCompare(String(y), undefined, { numeric: true })
            return cmp === 0 ? a.index - b.index : cmp * dir
        })
        .map(({ row }) => row)
}

/** Slice out one page. Page numbers start at 1 and are clamped to the valid range. */
export function paginate(rows, page = 1, limit = 10) {
    const total = rows.length
    const size = Math.max(1, Number(limit) || 10)
    const pages = Math.max(1, Math.ceil(total / size))
    const current = Math.min(Math.max(1, Number(page) || 1), pages)
    const start = (current - 1) * size
    return { items: rows.slice(start, start + size), total, page: current, pages, limit: size }
}

/**
 * One call that applies everything in the usual order.
 * Returns the same shape the REST API returns: { items, total, page, pages, limit }.
 */
export function runQuery(rows, { q, searchFields, filters, sortBy, order, page, limit } = {}) {
    let result = search(rows, q, searchFields)
    result = filter(result, filters)
    result = sort(result, sortBy, order)
    return paginate(result, page, limit)
}
