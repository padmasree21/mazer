import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
    enrichOrders, computeKpis, percentChange, statusCounts, topProducts, stockStatus, categoryRevenue,
} from '../src/assets/js/storesight/core/transforms.js'

const products = [
    { id: 'P1', name: 'Mat', price: 1000, category: 'wellness', stock: 0, reorderLevel: 5 },
    { id: 'P2', name: 'Pen', price: 200, category: 'stationery', stock: 4, reorderLevel: 5 },
    { id: 'P3', name: 'Lamp', price: 2500, category: 'electronics', stock: 40, reorderLevel: 5 },
]
const customers = [{ id: 'C1', name: 'Diya Rao', city: 'Pune' }]
const meta = { asOf: '2026-12-10', sessions: { last30: 100, prev30: 100 } }
const orders = [
    { id: 'O1', placedAt: '2026-12-09T10:00', customerId: 'C1', status: 'Delivered', items: [{ productId: 'P1', qty: 2 }, { productId: 'P2', qty: 1 }] },
    { id: 'O2', placedAt: '2026-12-01T10:00', customerId: 'C1', status: 'Cancelled', items: [{ productId: 'P3', qty: 1 }] },
    { id: 'O3', placedAt: '2026-11-01T10:00', customerId: 'C1', status: 'Shipped', items: [{ productId: 'P2', qty: 5 }] },
    { id: 'O4', placedAt: '2026-12-10T22:00', customerId: 'CX', status: 'Processing', items: [{ productId: 'P2', qty: 1 }] },
]

test('enrichOrders joins customers/products and computes totals', () => {
    const [o1, , , o4] = enrichOrders({ orders, customers, products })
    assert.equal(o1.total, 2200)
    assert.equal(o1.itemCount, 3)
    assert.equal(o1.customer.name, 'Diya Rao')
    assert.equal(o1.lines[0].lineTotal, 2000)
    assert.equal(o4.customer.name, 'Guest', 'unknown customer falls back gracefully')
})

test('percentChange handles a zero baseline', () => {
    assert.equal(percentChange(120, 100), 20)
    assert.equal(percentChange(5, 0), null)
    assert.equal(percentChange(50, 200), -75)
})

test('computeKpis compares the last window with the one before and skips cancelled orders', () => {
    const enriched = enrichOrders({ orders, customers, products })
    const kpis = Object.fromEntries(computeKpis({ orders: enriched, meta }, 30).map((k) => [k.key, k]))
    // window 1: O1 (2200) + O4 (200), O2 is cancelled. window 2: O3 (1000)
    assert.equal(kpis.revenue.value, 2400)
    assert.equal(kpis.revenue.previous, 1000)
    assert.equal(kpis.revenue.change, 140)
    assert.equal(kpis.orders.value, 2)
    assert.equal(kpis.aov.value, 1200)
    assert.equal(kpis.conversion.value, 2)
})

test('statusCounts always lists every status in display order', () => {
    const counts = statusCounts(orders)
    assert.deepEqual(counts.map((c) => c.label), ['Processing', 'Shipped', 'Delivered', 'Returned', 'Cancelled'])
    assert.equal(counts.find((c) => c.label === 'Returned').value, 0)
})

test('topProducts ranks by units sold from billable orders only', () => {
    const top = topProducts({ orders: enrichOrders({ orders, customers, products }), products }, 2)
    assert.deepEqual(top.map((p) => [p.id, p.unitsSold]), [['P2', 7], ['P1', 2]])
})

test('categoryRevenue keeps every category even with no sales', () => {
    const categories = [{ id: 'wellness', name: 'Wellness' }, { id: 'electronics', name: 'Electronics' }]
    const rev = categoryRevenue({ orders: enrichOrders({ orders, customers, products }), products, categories })
    assert.deepEqual(rev.map((r) => [r.label, r.value]), [['Wellness', 2000], ['Electronics', 0]])
})

test('stockStatus thresholds', () => {
    assert.equal(stockStatus(products[0]), 'Out of stock')
    assert.equal(stockStatus(products[1]), 'Low stock')
    assert.equal(stockStatus(products[2]), 'In stock')
})

test('the shipped data.json is internally consistent', () => {
    const data = JSON.parse(fs.readFileSync(new URL('../src/static/data/data.json', import.meta.url)))
    const productIds = new Set(data.products.map((p) => p.id))
    const customerIds = new Set(data.customers.map((c) => c.id))
    for (const o of data.orders) {
        assert.ok(customerIds.has(o.customerId), `${o.id} has unknown customer`)
        o.items.forEach((i) => assert.ok(productIds.has(i.productId), `${o.id} has unknown product`))
    }
    assert.equal(new Set(data.orders.map((o) => o.id)).size, data.orders.length, 'order ids are unique')
})
