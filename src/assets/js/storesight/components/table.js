/**
 * Data table driven entirely by the spec.
 *
 * Two ways to feed it:
 *   "data": "recentOrders"   -> rows from a binding, queried in the browser
 *   "resource": "orders"     -> rows from the data source's list() (REST: GET /api/orders?q=&status=&page=)
 *
 * Column options:
 *   { "key": "customer.name", "label": "Customer", "cell": "person", "meta": "customer.city",
 *     "format": "currency", "sortable": true, "align": "end", "hideBelow": "md" }
 * Cell types: text (default), badge, person, mono.
 *
 * Toolbar: "search", "filters" (static options or "optionsFrom" a resource), "export" (CSV), "pageSizes".
 * Row click: "rowAction": { "view": "orderDetail" } opens a registered detail view in a modal.
 */
import { h, clear, icon, debounce, skeleton, errorBox } from '../render/dom.js'
import { cardFrame } from '../render/renderer.js'
import { format } from '../core/format.js'
import { getPath, runQuery } from '../core/query.js'
import { openView } from './views.js'

const initials = (name = '') => name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()

function renderCell(col, row, config) {
    const value = getPath(row, col.key)
    switch (col.cell) {
        case 'badge': {
            const tone = config.badges?.[value] || 'secondary'
            return h('span', { class: `badge bg-light-${tone} ss-badge` }, value)
        }
        case 'person':
            return h('div', { class: 'd-flex align-items-center gap-2' },
                h('div', { class: 'avatar avatar-md bg-light-primary' }, h('span', { class: 'avatar-content text-primary fw-bold' }, initials(value))),
                h('div', { class: 'lh-sm' },
                    h('div', { class: 'fw-bold text-nowrap' }, value),
                    col.meta && h('small', { class: 'text-muted' }, getPath(row, col.meta))))
        case 'mono':
            return h('code', { class: 'ss-mono' }, format(value, col.format))
        default:
            return format(value, col.format)
    }
}

const hideClass = (col) => (col.hideBelow ? `d-none d-${col.hideBelow}-table-cell` : '')
const alignClass = (col) => (col.align ? `text-${col.align}` : '')

function toCsv(rows, columns) {
    const esc = (v) => {
        const s = v == null ? '' : String(v)
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const header = columns.map((c) => esc(c.label)).join(',')
    // Raw values in the CSV (no currency symbols) so it opens cleanly in a spreadsheet
    const lines = rows.map((r) => columns.map((c) => esc(getPath(r, c.key))).join(','))
    return [header, ...lines].join('\n')
}

function download(filename, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
    const a = h('a', { href: url, download: filename })
    document.body.append(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
}

/** Page numbers with gaps: 1 … 4 5 [6] 7 8 … 16 */
export function pageWindow(current, pages, span = 2) {
    const set = new Set([1, pages])
    for (let p = current - span; p <= current + span; p++) if (p >= 1 && p <= pages) set.add(p)
    const sorted = [...set].sort((a, b) => a - b)
    const out = []
    sorted.forEach((p, i) => {
        if (i && p - sorted[i - 1] > 1) out.push('…')
        out.push(p)
    })
    return out
}

export async function renderTable(config, ctx) {
    const columns = config.columns || []
    const state = {
        q: '',
        filters: {},
        sortBy: config.sort?.by,
        order: config.sort?.order || 'asc',
        page: 1,
        limit: config.pageSize || 10,
    }

    // Static rows from a binding are loaded once; resource rows are fetched per query
    const staticRows = config.data ? await ctx.bind(config.data, config.args) : null

    async function query(overrides = {}) {
        const params = { ...state, ...overrides }
        if (staticRows) {
            return runQuery(staticRows, { ...params, searchFields: config.searchFields || columns.map((c) => c.key) })
        }
        return ctx.source.list(config.resource, params)
    }

    const tbody = h('tbody')
    const summary = h('small', { class: 'text-muted' })
    const pager = h('ul', { class: 'pagination pagination-primary mb-0' })
    const headCells = []

    const thead = h('thead', {}, h('tr', {}, columns.map((col) => {
        const th = h('th', { scope: 'col', class: [hideClass(col), alignClass(col), 'text-nowrap'] })
        if (col.sortable) {
            const btn = h('button', { type: 'button', class: 'btn btn-link p-0 ss-sort', onclick: () => {
                state.order = state.sortBy === col.key && state.order === 'asc' ? 'desc' : 'asc'
                state.sortBy = col.key
                state.page = 1
                refresh()
            } }, col.label, icon('bi-arrow-down-up ms-1 ss-sort-icon'))
            th.append(btn)
            headCells.push({ th, col })
        } else {
            th.textContent = col.label
        }
        return th
    })))

    function paintSort() {
        headCells.forEach(({ th, col }) => {
            const active = state.sortBy === col.key
            th.setAttribute('aria-sort', active ? (state.order === 'asc' ? 'ascending' : 'descending') : 'none')
            const i = th.querySelector('.ss-sort-icon')
            i.className = `bi ms-1 ss-sort-icon ${active ? (state.order === 'asc' ? 'bi-sort-up' : 'bi-sort-down') : 'bi-arrow-down-up opacity-50'}`
        })
    }

    function paintRows(result) {
        clear(tbody)
        if (result.items.length === 0) {
            tbody.append(h('tr', {}, h('td', { colspan: columns.length, class: 'text-center text-muted py-5' },
                icon('bi-search fs-3 d-block mb-2'), config.emptyText || 'No matching records')))
        }
        result.items.forEach((row) => {
            const tr = h('tr', {}, columns.map((col) =>
                h('td', { class: [hideClass(col), alignClass(col)] }, renderCell(col, row, config))))
            if (config.rowAction?.view) {
                tr.classList.add('ss-clickable')
                tr.tabIndex = 0
                tr.setAttribute('aria-label', `Open ${getPath(row, 'id') || 'details'}`)
                const open = () => openView(config.rowAction.view, row, ctx, { onChange: refresh })
                tr.addEventListener('click', open)
                tr.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()))
            }
            tbody.append(tr)
        })

        const from = result.total ? (result.page - 1) * result.limit + 1 : 0
        const to = Math.min(result.page * result.limit, result.total)
        summary.textContent = `Showing ${from}–${to} of ${result.total}`

        clear(pager)
        if (config.paginate === false || result.pages <= 1) return
        const item = (label, page, { disabled, active, aria } = {}) =>
            h('li', { class: ['page-item', disabled && 'disabled', active && 'active'] },
                h('button', { type: 'button', class: 'page-link', 'aria-label': aria, 'aria-current': active ? 'page' : null, disabled,
                    onclick: () => { state.page = page; refresh() } }, label))
        pager.append(item(icon('bi-chevron-left'), result.page - 1, { disabled: result.page === 1, aria: 'Previous page' }))
        pageWindow(result.page, result.pages).forEach((p) =>
            pager.append(p === '…'
                ? h('li', { class: 'page-item disabled' }, h('span', { class: 'page-link' }, '…'))
                : item(p, p, { active: p === result.page })))
        pager.append(item(icon('bi-chevron-right'), result.page + 1, { disabled: result.page === result.pages, aria: 'Next page' }))
    }

    let requestId = 0
    async function refresh() {
        const id = ++requestId
        tbody.setAttribute('aria-busy', 'true')
        tbody.classList.add('opacity-50')
        try {
            const result = await query()
            if (id !== requestId) return // a newer request already finished - ignore stale result
            state.page = result.page
            paintSort()
            paintRows(result)
        } catch (err) {
            clear(tbody).append(h('tr', {}, h('td', { colspan: columns.length }, errorBox(err.message, refresh))))
        } finally {
            tbody.classList.remove('opacity-50')
            tbody.removeAttribute('aria-busy')
        }
    }

    // ---- toolbar -------------------------------------------------------
    const toolbar = h('div', { class: 'row g-2 align-items-center mb-3' })
    if (config.search) {
        const input = h('input', { type: 'search', class: 'form-control', placeholder: config.search.placeholder || 'Search…',
            'aria-label': config.search.placeholder || 'Search',
            oninput: debounce((e) => { state.q = e.target.value; state.page = 1; refresh() }, 250) })
        toolbar.append(h('div', { class: 'col-12 col-md' },
            h('div', { class: 'input-group' }, h('span', { class: 'input-group-text' }, icon('bi-search')), input)))
    }
    for (const f of config.filters || []) {
        let options = f.options || []
        if (f.optionsFrom) {
            const res = await ctx.source.list(f.optionsFrom, { limit: 1000 })
            options = res.items.map((o) => ({ value: getPath(o, f.valueKey || 'id'), label: getPath(o, f.labelKey || 'name') }))
        }
        const select = h('select', { class: 'form-select', 'aria-label': f.label,
            onchange: (e) => { state.filters = { ...state.filters, [f.key]: e.target.value }; state.page = 1; refresh() } },
            h('option', { value: '' }, `All ${f.label.toLowerCase()}`),
            options.map((o) => (typeof o === 'string' ? h('option', { value: o }, o) : h('option', { value: o.value }, o.label))))
        toolbar.append(h('div', { class: 'col-6 col-md-auto' }, select))
    }
    if (config.pageSizes) {
        toolbar.append(h('div', { class: 'col-6 col-md-auto' },
            h('select', { class: 'form-select', 'aria-label': 'Rows per page',
                onchange: (e) => { state.limit = Number(e.target.value); state.page = 1; refresh() } },
                config.pageSizes.map((n) => h('option', { value: n, selected: n === state.limit }, `${n} / page`)))))
    }
    if (config.export) {
        toolbar.append(h('div', { class: 'col-12 col-md-auto' },
            h('button', { type: 'button', class: 'btn btn-outline-primary w-100', onclick: async () => {
                const all = await query({ page: 1, limit: 100000 })
                const name = `${config.resource || config.data}-${new Date().toISOString().slice(0, 10)}.csv`
                download(name, toCsv(all.items, columns))
            } }, icon('bi-download me-1'), 'Export CSV')))
    }

    const table = h('div', { class: 'table-responsive' },
        h('table', { class: `table table-hover align-middle mb-0 ${config.tableClass || ''}` }, thead, tbody))

    const footer = h('div', { class: 'd-flex flex-column flex-md-row gap-2 justify-content-between align-items-center mt-3' }, summary, h('nav', { 'aria-label': 'Table pages' }, pager))

    const headerLink = config.link && h('a', { href: config.link.href, class: 'btn btn-sm btn-outline-primary' }, config.link.text, icon('bi-arrow-right ms-1'))

    tbody.append(h('tr', {}, h('td', { colspan: columns.length }, skeleton(5))))
    refresh()

    return cardFrame(config, [toolbar.childElementCount ? toolbar : null, table, config.footer === false ? null : footer], headerLink)
}
