/**
 * Resource definitions shared by both data sources.
 * `prepare` turns the raw dataset into the rows a resource exposes, so
 * GET /api/orders and the data.json source both return enriched orders.
 */
import { enrichOrders, withStockStatus } from './transforms.js'

export const resources = {
    orders: {
        searchFields: ['id', 'customer.name', 'customer.city', 'payment'],
        defaultSort: { sortBy: 'placedAt', order: 'desc' },
        prepare: (data) => enrichOrders(data),
        editable: ['status'],
    },
    products: {
        searchFields: ['name', 'sku', 'category'],
        defaultSort: { sortBy: 'name', order: 'asc' },
        prepare: (data) => withStockStatus(data.products),
        editable: ['name', 'category', 'price', 'stock', 'reorderLevel'],
    },
    customers: {
        searchFields: ['name', 'email', 'city'],
        defaultSort: { sortBy: 'name', order: 'asc' },
        prepare: (data) => data.customers,
        editable: ['name', 'email', 'city'],
    },
    categories: {
        searchFields: ['name'],
        prepare: (data) => data.categories,
        editable: [],
    },
}

/** Which raw collection a resource writes to. */
export const RAW_KEYS = { orders: 'orders', products: 'products', customers: 'customers', categories: 'categories' }

export const ORDER_STATUSES = ['Processing', 'Shipped', 'Delivered', 'Returned', 'Cancelled']

/**
 * Minimal validation for writes. Returns an error message or null.
 * Kept deliberately small - enough to show the API rejecting bad input.
 */
export function validatePatch(resource, patch) {
    const def = resources[resource]
    if (!def) return `Unknown resource "${resource}"`
    const keys = Object.keys(patch || {})
    if (keys.length === 0) return 'Request body is empty'
    const notAllowed = keys.filter((k) => !def.editable.includes(k))
    if (notAllowed.length) return `Field(s) not editable: ${notAllowed.join(', ')}`
    if ('status' in patch && !ORDER_STATUSES.includes(patch.status)) return `Invalid status "${patch.status}"`
    for (const k of ['price', 'stock', 'reorderLevel']) {
        if (k in patch && (!Number.isFinite(Number(patch[k])) || Number(patch[k]) < 0)) {
            return `${k} must be a non-negative number`
        }
    }
    return null
}
