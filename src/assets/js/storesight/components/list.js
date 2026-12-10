/**
 * Ranked list with progress bars (top products, top cities, ...).
 *
 * { "type": "list", "data": "topProducts", "args": { "limit": 5 },
 *   "label": "name", "meta": "sku", "value": "unitsSold", "format": "number", "suffix": " sold" }
 */
import { h } from '../render/dom.js'
import { cardFrame } from '../render/renderer.js'
import { format } from '../core/format.js'
import { getPath } from '../core/query.js'

export async function renderList(config, ctx) {
    const rows = await ctx.bind(config.data, config.args)
    const max = Math.max(1, ...rows.map((r) => Number(getPath(r, config.value)) || 0))

    const body = rows.length === 0
        ? h('p', { class: 'text-muted mb-0' }, config.emptyText || 'Nothing to show yet.')
        : h('ol', { class: 'list-unstyled mb-0 ss-rank' }, rows.map((row, i) => {
            const value = Number(getPath(row, config.value)) || 0
            return h('li', { class: 'mb-3' },
                h('div', { class: 'd-flex justify-content-between align-items-baseline gap-2' },
                    h('div', { class: 'text-truncate' },
                        h('span', { class: 'ss-rank-no' }, i + 1),
                        h('span', { class: 'fw-bold' }, getPath(row, config.label)),
                        config.meta && h('small', { class: 'text-muted ms-2' }, getPath(row, config.meta))),
                    h('span', { class: 'text-nowrap fw-semibold' }, format(value, config.format), config.suffix || '')),
                h('div', { class: 'progress progress-sm mt-1', role: 'progressbar', 'aria-valuenow': value, 'aria-valuemin': 0, 'aria-valuemax': max },
                    h('div', { class: 'progress-bar bg-primary', style: { width: `${(value / max) * 100}%` } })))
        }))

    return cardFrame(config, body)
}
