import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { interpolate, validateSpec } from '../src/assets/js/storesight/core/spec.js'
import { format, formatChange } from '../src/assets/js/storesight/core/format.js'
import { bindings } from '../src/assets/js/storesight/data/bindings.js'

const TYPES = ['kpis', 'chart', 'table', 'list', 'notice', 'form', 'cardGrid']

test('interpolate fills dot paths and escapes braces', () => {
    assert.equal(interpolate('Order {id} for {customer.name}', { id: 'SS-1', customer: { name: 'Diya' } }), 'Order SS-1 for Diya')
    assert.equal(interpolate('{missing} left', {}), ' left')
    assert.equal(interpolate('{{literal}', {}), '{literal}')
    assert.equal(interpolate(42, {}), 42)
})

test('validateSpec reports structural problems', () => {
    assert.deepEqual(validateSpec([], TYPES), ['Spec must be a JSON object'])
    assert.deepEqual(validateSpec({ rows: {} }, TYPES), ['"rows" must be an array'])
    const errors = validateSpec({ rows: [{ items: [{ type: 'pie' }, {}, { type: 'table', data: 'x', resource: 'y' }] }] }, TYPES)
    assert.equal(errors.length, 3)
    assert.match(errors[0], /unknown component type "pie"/)
})

test('every shipped page spec is valid and only uses known bindings', () => {
    for (const name of ['dashboard', 'orders', 'products']) {
        const spec = JSON.parse(fs.readFileSync(new URL(`../src/static/ui/${name}.json`, import.meta.url)))
        assert.deepEqual(validateSpec(spec, TYPES), [], `${name}.json`)
        spec.rows.flatMap((r) => r.items).forEach((item) => {
            if (item.data) assert.ok(item.data in bindings, `${name}.json uses unknown binding "${item.data}"`)
        })
    }
})

test('formatters use Indian number formatting', () => {
    assert.equal(format(1234567, 'number'), '12,34,567')
    assert.equal(format(250000, 'currency'), '₹2,50,000')
    assert.equal(format(3.456, 'percent'), '3.46%')
    assert.equal(formatChange(12.5), '+12.5%')
    assert.equal(formatChange(-3), '-3%')
    assert.equal(formatChange(null), '-')
})
