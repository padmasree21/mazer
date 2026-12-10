/**
 * Card grid for catalogue-style resources.
 *
 * { "type": "cardGrid", "resource": "products", "itemCol": "col-12 col-sm-6 col-xxl-4",
 *   "chipsFrom": "categories", "chipKey": "category",
 *   "titleKey": "name", "metaKey": "sku", "priceKey": "price", "statusKey": "stockStatus",
 *   "badges": { "In stock": "success", "Low stock": "warning", "Out of stock": "danger" },
 *   "edit": { "fields": [ ... form fields ... ] } }
 */
import { h, clear, icon, debounce, toast, skeleton } from '../render/dom.js'
import { cardFrame } from '../render/renderer.js'
import { format } from '../core/format.js'
import { getPath } from '../core/query.js'
import { buildForm } from './form.js'
import { showModal } from './views.js'

export async function renderCardGrid(config, ctx) {
    const state = { q: '', chip: '', sortBy: config.sort?.by, order: config.sort?.order || 'asc' }
    const grid = h('div', { class: 'row g-3' })
    const count = h('small', { class: 'text-muted' })

    const chipSource = config.chipsFrom ? (await ctx.source.list(config.chipsFrom, { limit: 100 })).items : []
    const chips = h('div', { class: 'd-flex flex-wrap gap-2', role: 'group', 'aria-label': 'Filter' })
    const chipButtons = []
    const addChip = (value, label) => {
        const b = h('button', { type: 'button', class: 'btn btn-sm rounded-pill', 'aria-pressed': 'false', onclick: () => {
            state.chip = value
            paintChips()
            refresh()
        } }, label)
        chipButtons.push({ b, value })
        chips.append(b)
    }
    const paintChips = () => chipButtons.forEach(({ b, value }) => {
        const on = value === state.chip
        b.className = `btn btn-sm rounded-pill ${on ? 'btn-primary' : 'btn-light-secondary'}`
        b.setAttribute('aria-pressed', String(on))
    })
    if (chipSource.length) {
        addChip('', 'All')
        chipSource.forEach((c) => addChip(c.id, c.name))
        paintChips()
    }
    const categoryName = Object.fromEntries(chipSource.map((c) => [c.id, c.name]))

    async function openEditor(item) {
        let modal = null
        const form = await buildForm({
            ctx,
            fields: config.edit.fields,
            values: item,
            submitLabel: 'Save changes',
            onSubmit: async (values) => {
                await ctx.source.update(config.resource, item.id, values)
                ctx.invalidate()
                toast(`${getPath(item, config.titleKey)} updated`)
                modal?.instance.hide()
                refresh()
            },
        })
        modal = showModal({ title: `Edit ${getPath(item, config.titleKey)}`, body: form })
    }

    function card(item) {
        const status = getPath(item, config.statusKey)
        const tone = config.badges?.[status] || 'secondary'
        const stock = Number(item.stock) || 0
        const pct = Math.min(100, Math.round((stock / Math.max(1, item.reorderLevel * 3)) * 100))
        return h('div', { class: config.itemCol || 'col-12 col-sm-6 col-xl-4' },
            h('div', { class: 'card h-100 mb-0 ss-product shadow-sm' },
                h('div', { class: 'card-body d-flex flex-column' },
                    h('div', { class: 'd-flex flex-wrap justify-content-between align-items-start gap-1 mb-2' },
                        h('span', { class: 'badge bg-light-primary text-primary' }, categoryName[item.category] || item.category),
                        h('span', { class: `badge bg-light-${tone} ss-badge` }, status)),
                    h('h6', { class: 'mb-1' }, getPath(item, config.titleKey)),
                    h('small', { class: 'text-muted mb-3' }, getPath(item, config.metaKey), ' · ', icon('bi-star-fill text-warning'), ` ${item.rating}`),
                    h('div', { class: 'mt-auto' },
                        h('div', { class: 'd-flex justify-content-between align-items-baseline' },
                            h('span', { class: 'fs-5 fw-bold' }, format(getPath(item, config.priceKey), 'currency')),
                            h('small', { class: 'text-muted' }, `${stock} in stock`)),
                        h('div', { class: 'progress progress-sm my-2', role: 'progressbar', 'aria-label': 'Stock level', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
                            h('div', { class: `progress-bar bg-${tone}`, style: { width: `${pct}%` } })),
                        config.edit && h('button', { type: 'button', class: 'btn btn-sm btn-outline-primary w-100 mt-1', onclick: () => openEditor(item) },
                            icon('bi-pencil-square me-1'), 'Edit / restock')))))
    }

    let requestId = 0
    async function refresh() {
        const id = ++requestId
        grid.classList.add('opacity-50')
        try {
            const res = await ctx.source.list(config.resource, {
                q: state.q, filters: { [config.chipKey]: state.chip }, sortBy: state.sortBy, order: state.order, limit: 500,
            })
            if (id !== requestId) return
            clear(grid)
            res.items.forEach((item) => grid.append(card(item)))
            if (!res.items.length) grid.append(h('div', { class: 'col-12 text-center text-muted py-5' }, 'No products match.'))
            count.textContent = `${res.total} product${res.total === 1 ? '' : 's'}`
        } finally {
            grid.classList.remove('opacity-50')
        }
    }

    const search = h('input', { type: 'search', class: 'form-control', placeholder: 'Search name or SKU…', 'aria-label': 'Search products',
        oninput: debounce((e) => { state.q = e.target.value; refresh() }) })
    const sortSelect = h('select', { class: 'form-select', 'aria-label': 'Sort products', onchange: (e) => {
        const [by, order] = e.target.value.split(':')
        state.sortBy = by
        state.order = order
        refresh()
    } },
    (config.sortOptions || []).map((o) => h('option', { value: o.value }, o.label)))

    // Refresh when something else on the page (e.g. the add-product form) creates a record
    document.addEventListener('storesight:changed', (e) => {
        if (e.detail?.resource === config.resource && grid.isConnected) refresh()
    })

    grid.append(h('div', { class: 'col-12' }, skeleton(4)))
    refresh()

    return cardFrame(config, [
        h('div', { class: 'row g-2 mb-3' },
            h('div', { class: 'col-12 col-md' }, search),
            config.sortOptions && h('div', { class: 'col-12 col-md-auto' }, sortSelect)),
        h('div', { class: 'd-flex flex-wrap justify-content-between align-items-center gap-2 mb-3' }, chips, count),
        grid,
    ])
}
