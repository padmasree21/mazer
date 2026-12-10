import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getPath, search, filter, sort, paginate, runQuery } from '../src/assets/js/storesight/core/query.js'

const rows = [
    { id: 'A', total: 300, customer: { name: 'Diya Rao', city: 'Pune' }, status: 'Shipped' },
    { id: 'B', total: 1200, customer: { name: 'Kabir Khan', city: 'Mumbai' }, status: 'Delivered' },
    { id: 'C', total: 50, customer: { name: 'Meera Nair', city: 'Pune' }, status: 'Shipped' },
    { id: 'D', total: null, customer: { name: 'Arjun Das', city: 'Kochi' }, status: 'Cancelled' },
]

test('getPath reads nested values and tolerates missing parents', () => {
    assert.equal(getPath(rows[0], 'customer.city'), 'Pune')
    assert.equal(getPath(rows[0], 'customer.address.pin'), undefined)
    assert.equal(getPath(null, 'a.b'), undefined)
})

test('search is case-insensitive across several fields', () => {
    assert.deepEqual(search(rows, 'pune', ['customer.city']).map((r) => r.id), ['A', 'C'])
    assert.deepEqual(search(rows, 'KHAN', ['id', 'customer.name']).map((r) => r.id), ['B'])
    assert.equal(search(rows, '   ', ['id']).length, 4, 'blank term returns everything')
})

test('filter ignores empty values and matches on dot paths', () => {
    assert.equal(filter(rows, { status: '' }).length, 4)
    assert.deepEqual(filter(rows, { status: 'Shipped', 'customer.city': 'Pune' }).map((r) => r.id), ['A', 'C'])
})

test('sort is numeric for numbers, keeps nulls last, and is stable', () => {
    assert.deepEqual(sort(rows, 'total', 'asc').map((r) => r.id), ['C', 'A', 'B', 'D'])
    assert.deepEqual(sort(rows, 'total', 'desc').map((r) => r.id), ['B', 'A', 'C', 'D'])
    assert.deepEqual(sort(rows, 'status', 'asc').map((r) => r.id), ['D', 'B', 'A', 'C'])
    assert.notEqual(sort(rows, 'total'), rows, 'does not mutate the input')
})

test('paginate clamps out-of-range pages', () => {
    const many = Array.from({ length: 23 }, (_, i) => i)
    assert.deepEqual(paginate(many, 3, 10), { items: [20, 21, 22], total: 23, page: 3, pages: 3, limit: 10 })
    assert.equal(paginate(many, 99, 10).page, 3)
    assert.equal(paginate(many, -1, 10).page, 1)
    assert.equal(paginate([], 1, 10).pages, 1)
})

test('runQuery chains search -> filter -> sort -> paginate', () => {
    const res = runQuery(rows, { q: 'pune', searchFields: ['customer.city'], filters: { status: 'Shipped' }, sortBy: 'total', order: 'desc', limit: 1 })
    assert.equal(res.total, 2)
    assert.deepEqual(res.items.map((r) => r.id), ['A'])
})
