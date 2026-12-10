/**
 * Named data bindings that a UI spec can refer to:
 *   { "type": "chart", "data": "categoryRevenue" }
 *   { "type": "list",  "data": "topProducts", "args": { "limit": 5 } }
 *
 * Each binding receives the full dataset plus optional args from the spec.
 * Adding a new widget source is a one-line change here.
 */
import {
    computeKpis, statusCounts, categoryRevenue, topProducts, withStockStatus, isBillable,
} from '../core/transforms.js'
import { sort } from '../core/query.js'

export const bindings = {
    meta: (ds) => ds.meta,
    kpis: (ds, { windowDays = 30 } = {}) => computeKpis(ds, windowDays),
    // completeOnly drops the current (partial) month so the chart doesn't show a fake dip
    salesTrend: (ds, { months = 12, completeOnly = false } = {}) =>
        ds.salesTrend.filter((m) => !(completeOnly && m.partial)).slice(-months),
    statusCounts: (ds) => statusCounts(ds.orders),
    categoryRevenue: (ds) => categoryRevenue(ds),
    topProducts: (ds, { limit = 5 } = {}) => topProducts(ds, limit),
    recentOrders: (ds, { limit = 6 } = {}) => sort(ds.orders, 'placedAt', 'desc').slice(0, limit),
    lowStock: (ds) => sort(withStockStatus(ds.products).filter((p) => p.stockStatus !== 'In stock'), 'stock', 'asc'),
    topCities: (ds, { limit = 5 } = {}) => {
        const totals = {}
        ds.orders.filter(isBillable).forEach((o) => {
            totals[o.customer.city] = (totals[o.customer.city] || 0) + o.total
        })
        return Object.entries(totals)
            .map(([label, value]) => ({ label, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, limit)
    },
}

export function resolveBinding(name, dataset, args) {
    const fn = bindings[name]
    if (!fn) throw new Error(`Unknown data binding "${name}". Available: ${Object.keys(bindings).join(', ')}`)
    return fn(dataset, args)
}
