/**
 * Conditional alert driven by a data binding - renders nothing when the
 * binding returns an empty list.
 *
 * { "type": "notice", "data": "lowStock", "tone": "warning", "icon": "bi-box-seam",
 *   "title": "{count} products need restocking", "item": "{name} ({stock} left)", "link": { "href": "products.html", "text": "Review stock" } }
 */
import { h, icon } from '../render/dom.js'
import { interpolate } from '../core/spec.js'

export async function renderNotice(config, ctx) {
    const rows = await ctx.bind(config.data, config.args)
    if (!rows.length) return h('div', { hidden: true })

    const shown = rows.slice(0, config.maxItems || 4)
    const rest = rows.length - shown.length

    return h('div', { class: `alert alert-light-${config.tone || 'info'} d-flex flex-column flex-md-row align-items-start align-items-md-center gap-2 gap-md-3 mb-4`, role: 'alert' },
        icon(`${config.icon || 'bi-info-circle'} fs-4 flex-shrink-0`),
        h('div', { class: 'flex-grow-1', style: { minWidth: 0 } },
            h('div', { class: 'fw-bold' }, interpolate(config.title, { count: rows.length })),
            h('small', {}, shown.map((r) => interpolate(config.item, r)).join(' · '), rest > 0 ? ` · +${rest} more` : '')),
        config.link && h('a', { class: `btn btn-sm btn-${config.tone || 'info'} flex-shrink-0`, href: config.link.href }, config.link.text))
}
