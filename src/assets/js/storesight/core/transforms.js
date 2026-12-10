/**
 * Turns the raw, normalised data (orders only hold customerId / productId)
 * into the shapes the UI actually needs. Pure functions - easy to test and
 * shared with the mock API.
 */

const DAY = 24 * 60 * 60 * 1000

export const indexBy = (rows, key = 'id') => Object.fromEntries(rows.map((r) => [r[key], r]))

/** Join customers and products into each order and compute totals. */
export function enrichOrders({ orders = [], customers = [], products = [] }) {
    const customerById = indexBy(customers)
    const productById = indexBy(products)

    return orders.map((order) => {
        const lines = order.items.map((item) => {
            const product = productById[item.productId] || { name: 'Unknown product', price: 0 }
            return {
                ...item,
                name: product.name,
                sku: product.sku,
                price: product.price,
                lineTotal: product.price * item.qty,
            }
        })
        return {
            ...order,
            customer: customerById[order.customerId] || { name: 'Guest', city: '-' },
            lines,
            itemCount: lines.reduce((n, l) => n + l.qty, 0),
            total: lines.reduce((sum, l) => sum + l.lineTotal, 0),
        }
    })
}

/** Orders that count towards revenue. */
export const isBillable = (order) => order.status !== 'Cancelled' && order.status !== 'Returned'

function ordersInWindow(orders, asOf, fromDaysAgo, toDaysAgo) {
    const end = new Date(asOf).getTime() + DAY // include the whole "as of" day
    return orders.filter((o) => {
        const age = (end - new Date(o.placedAt).getTime()) / DAY
        return age > fromDaysAgo && age <= toDaysAgo
    })
}

/** Percentage change, rounded to one decimal. null when there is no baseline. */
export function percentChange(current, previous) {
    if (!previous) return null
    return Math.round(((current - previous) / previous) * 1000) / 10
}

/**
 * KPI cards: current window vs. the window just before it.
 * Values are derived from the order list rather than stored, so they can
 * never drift out of sync with the table on the Orders page.
 */
export function computeKpis({ orders, meta }, windowDays = 30) {
    const current = ordersInWindow(orders, meta.asOf, 0, windowDays).filter(isBillable)
    const previous = ordersInWindow(orders, meta.asOf, windowDays, windowDays * 2).filter(isBillable)

    const revenue = (list) => list.reduce((s, o) => s + o.total, 0)
    const aov = (list) => (list.length ? Math.round(revenue(list) / list.length) : 0)
    // Sessions are stored per 30 days; scale them to the requested window
    const scale = windowDays / 30
    const sessions = { last30: (meta.sessions?.last30 || 0) * scale, prev30: (meta.sessions?.prev30 || 0) * scale }
    const conv = (n, visits) => (visits ? Math.round((n / visits) * 10000) / 100 : 0)

    const make = (key, label, value, prev, format, icon, tone) => ({
        key, label, value, previous: prev, change: percentChange(value, prev), format, icon, tone,
    })

    return [
        make('revenue', 'Revenue', revenue(current), revenue(previous), 'currency', 'bi-currency-rupee', 'primary'),
        make('orders', 'Orders', current.length, previous.length, 'number', 'bi-bag-check-fill', 'warning'),
        make('aov', 'Avg. order value', aov(current), aov(previous), 'currency', 'bi-receipt', 'success'),
        make('conversion', 'Conversion rate', conv(current.length, sessions.last30), conv(previous.length, sessions.prev30),
            'percent', 'bi-graph-up-arrow', 'danger'),
    ]
}

/** Count of orders per status, in a fixed display order. */
export function statusCounts(orders) {
    const order = ['Processing', 'Shipped', 'Delivered', 'Returned', 'Cancelled']
    const counts = Object.fromEntries(order.map((s) => [s, 0]))
    orders.forEach((o) => { counts[o.status] = (counts[o.status] || 0) + 1 })
    return Object.entries(counts).map(([label, value]) => ({ label, value }))
}

/** Revenue share per category, using billable order lines. */
export function categoryRevenue({ orders, products, categories }) {
    const productById = indexBy(products)
    const totals = Object.fromEntries(categories.map((c) => [c.id, 0]))
    orders.filter(isBillable).forEach((o) =>
        o.lines.forEach((l) => {
            const cat = productById[l.productId]?.category
            if (cat in totals) totals[cat] += l.lineTotal
        })
    )
    return categories.map((c) => ({ label: c.name, value: totals[c.id], color: c.color }))
}

/** Best sellers by units sold (billable orders only). */
export function topProducts({ orders, products }, limit = 5) {
    const units = {}
    const revenue = {}
    orders.filter(isBillable).forEach((o) =>
        o.lines.forEach((l) => {
            units[l.productId] = (units[l.productId] || 0) + l.qty
            revenue[l.productId] = (revenue[l.productId] || 0) + l.lineTotal
        })
    )
    return products
        .map((p) => ({ ...p, unitsSold: units[p.id] || 0, revenue: revenue[p.id] || 0 }))
        .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
        .slice(0, limit)
}

/** Stock state used for badges and the low-stock alert. */
export function stockStatus(product) {
    if (product.stock <= 0) return 'Out of stock'
    if (product.stock <= product.reorderLevel) return 'Low stock'
    return 'In stock'
}

export function withStockStatus(products) {
    return products.map((p) => ({ ...p, stockStatus: stockStatus(p) }))
}
