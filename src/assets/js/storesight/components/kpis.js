/**
 * KPI cards, styled like Mazer's original "Profile Statistics" tiles but
 * with a period-over-period change indicator.
 *
 * { "type": "kpis", "data": "kpis", "args": { "windowDays": 30 } }
 *
 * Laid out with an auto-fit CSS grid rather than col-* classes, so the cards
 * respond to the width of their container (e.g. the playground preview), not
 * just the viewport.
 */
import { h, icon } from '../render/dom.js'
import { format, formatChange } from '../core/format.js'

export async function renderKpis(config, ctx) {
    const items = await ctx.bind(config.data || 'kpis', config.args)
    const period = config.args?.windowDays || 30

    return h('div', { class: 'ss-kpi-grid', style: config.minWidth ? { '--ss-kpi-min': config.minWidth } : null }, items.map((kpi) => {
        const up = kpi.change != null && kpi.change >= 0
        const trendClass = kpi.change == null ? 'text-muted' : up ? 'text-success' : 'text-danger'
        return h('div', {},
            h('div', { class: 'card ss-kpi h-100 mb-0' },
                h('div', { class: 'card-body px-4 py-4-5' },
                    h('div', { class: 'd-flex align-items-center gap-3' },
                        h('div', { class: `stats-icon ss-tone-${kpi.tone} flex-shrink-0` }, icon(kpi.icon)),
                        h('div', { class: 'min-w-0' },
                            h('h6', { class: 'text-muted font-semibold mb-1 text-truncate' }, kpi.label),
                            h('h5', { class: 'font-extrabold mb-0' }, format(kpi.value, kpi.format)))),
                    h('div', { class: 'small mt-3 d-flex align-items-center gap-1' },
                        h('span', { class: `fw-bold ${trendClass}` },
                            kpi.change != null && icon(up ? 'bi-arrow-up-right' : 'bi-arrow-down-right'),
                            ' ', formatChange(kpi.change)),
                        h('span', { class: 'text-muted' }, `vs previous ${period} days`)))))
    }))
}
