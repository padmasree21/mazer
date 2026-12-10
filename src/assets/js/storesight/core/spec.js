/**
 * UI spec helpers that don't touch the DOM: validation and string templates.
 *
 * A page spec looks like:
 * {
 *   "page": { "title": "Dashboard", "subtitle": "..." },
 *   "rows": [
 *     { "items": [ { "col": "col-12 col-xl-8", "type": "chart", "data": "salesTrend", ... } ] }
 *   ]
 * }
 */
import { getPath } from './query.js'

/**
 * Replace {path} placeholders with values from `data`.
 *   interpolate("Order {id} - {customer.name}", order) -> "Order SS-24001 - Diya Rao"
 * Unknown paths become an empty string; "{{" escapes a literal brace.
 */
export function interpolate(template, data = {}) {
    if (typeof template !== 'string') return template
    return template
        .replace(/\{\{/g, '\u0000')
        .replace(/\{([\w.]+)\}/g, (_, path) => {
            const v = getPath(data, path)
            return v == null ? '' : String(v)
        })
        .replace(/\u0000/g, '{')
}

/**
 * Returns a list of human-readable problems. Empty list = valid.
 * The renderer still draws what it can; this is for the playground and tests.
 */
export function validateSpec(spec, knownTypes = []) {
    const errors = []
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
        return ['Spec must be a JSON object']
    }
    if (spec.page && typeof spec.page.title !== 'string') errors.push('page.title should be a string')
    if (!Array.isArray(spec.rows)) {
        errors.push('"rows" must be an array')
        return errors
    }
    spec.rows.forEach((row, r) => {
        if (!row || !Array.isArray(row.items)) {
            errors.push(`rows[${r}].items must be an array`)
            return
        }
        row.items.forEach((item, i) => {
            const at = `rows[${r}].items[${i}]`
            if (!item || typeof item.type !== 'string') errors.push(`${at}: missing "type"`)
            else if (knownTypes.length && !knownTypes.includes(item.type)) {
                errors.push(`${at}: unknown component type "${item.type}"`)
            }
            if (item && item.data && item.resource) errors.push(`${at}: use either "data" or "resource", not both`)
        })
    })
    return errors
}
