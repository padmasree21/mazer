import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createApp } from '../server/app.js'

const dataFile = fileURLToPath(new URL('../src/static/data/data.json', import.meta.url))
let server
let base

before(async () => {
    server = createApp({ dataFile }).listen(0)
    await new Promise((r) => server.once('listening', r))
    base = `http://127.0.0.1:${server.address().port}/api`
})
after(() => server.close())

const get = async (path) => {
    const res = await fetch(base + path)
    return { status: res.status, body: await res.json() }
}
const send = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return { status: res.status, body: await res.json() }
}

test('GET /orders returns an enriched, paginated page', async () => {
    const { status, body } = await get('/orders?limit=5')
    assert.equal(status, 200)
    assert.equal(body.items.length, 5)
    assert.ok(body.total > 100)
    assert.ok(body.items[0].customer?.name, 'orders are joined with customers')
    assert.ok(body.items[0].placedAt >= body.items[1].placedAt, 'newest first by default')
})

test('GET /orders supports filter + sort + search together', async () => {
    const { body } = await get('/orders?status=Shipped&sortBy=total&order=desc&limit=100')
    assert.ok(body.items.every((o) => o.status === 'Shipped'))
    assert.ok(body.items.every((o, i, a) => i === 0 || a[i - 1].total >= o.total))
    const searched = await get('/orders?q=pune&limit=100')
    assert.ok(searched.body.items.every((o) => JSON.stringify(o).toLowerCase().includes('pune')))
})

test('GET unknown resource / id gives 404 with a message', async () => {
    assert.equal((await get('/nope')).status, 404)
    const missing = await get('/orders/SS-0')
    assert.equal(missing.status, 404)
    assert.match(missing.body.error, /not found/)
})

test('PATCH validates input and updates the order', async () => {
    const first = (await get('/orders?limit=1')).body.items[0]
    assert.equal((await send('PATCH', `/orders/${first.id}`, { status: 'Teleported' })).status, 422)
    assert.equal((await send('PATCH', `/orders/${first.id}`, { total: 1 })).status, 422, 'total is derived, not editable')
    const ok = await send('PATCH', `/orders/${first.id}`, { status: 'Delivered' })
    assert.equal(ok.status, 200)
    assert.equal(ok.body.status, 'Delivered')
    assert.equal((await get(`/orders/${first.id}`)).body.status, 'Delivered')
})

test('POST creates a product with the next id, and _reset restores the file data', async () => {
    const before = (await get('/products?limit=1000')).body.total
    const created = await send('POST', '/products', { name: 'Test Lamp', sku: 'ELE-9999', category: 'electronics', price: 999, stock: 3, reorderLevel: 2 })
    assert.equal(created.status, 201)
    assert.match(created.body.id, /^P\d+$/)
    assert.equal((await get('/products?limit=1000')).body.total, before + 1)
    assert.equal((await send('POST', '/products', { price: 1 })).status, 422)
    await send('POST', '/_reset', {})
    assert.equal((await get('/products?limit=1000')).body.total, before)
})
