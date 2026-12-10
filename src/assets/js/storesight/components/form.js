/**
 * Forms generated from a field list.
 *
 * { "type": "form", "title": "Add product", "resource": "products", "mode": "create",
 *   "fields": [
 *     { "name": "name", "label": "Product name", "type": "text", "required": true, "col": "col-12" },
 *     { "name": "category", "label": "Category", "type": "select", "optionsFrom": "categories", "required": true },
 *     { "name": "price", "label": "Price (₹)", "type": "number", "min": 1, "required": true }
 *   ],
 *   "submitLabel": "Save product" }
 *
 * Uses native constraint validation + Bootstrap's .was-validated styling, so
 * the rules live in the spec and the browser enforces them.
 */
import { h, icon, toast } from '../render/dom.js'
import { cardFrame } from '../render/renderer.js'
import { getPath } from '../core/query.js'

let uid = 0

async function fieldOptions(field, ctx) {
    if (!field.optionsFrom) return field.options || []
    const res = await ctx.source.list(field.optionsFrom, { limit: 1000 })
    return res.items.map((o) => ({ value: getPath(o, field.valueKey || 'id'), label: getPath(o, field.labelKey || 'name') }))
}

/** Read values back with the right types (numbers stay numbers). */
export function readForm(form, fields) {
    const data = {}
    for (const f of fields) {
        const el = form.elements.namedItem(f.name)
        if (!el) continue
        if (f.type === 'checkbox') data[f.name] = el.checked
        else if (f.type === 'number') data[f.name] = el.value === '' ? null : Number(el.value)
        else data[f.name] = el.value.trim()
    }
    return data
}

/**
 * Build a <form> element. `onSubmit(values)` may return a promise; the submit
 * button shows a spinner meanwhile and errors are shown under the form.
 */
export async function buildForm({ fields = [], values = {}, submitLabel = 'Save', onSubmit, ctx, resetOnSuccess = false }) {
    const id = `ssf${++uid}`
    const feedback = h('div', { class: 'text-danger small mt-2', role: 'alert' })

    const controls = await Promise.all(fields.map(async (f) => {
        const inputId = `${id}-${f.name}`
        const common = {
            id: inputId,
            name: f.name,
            required: !!f.required,
            'aria-describedby': f.help ? `${inputId}-help` : null,
        }
        const value = getPath(values, f.name) ?? f.default ?? ''
        let control
        if (f.type === 'select') {
            const options = await fieldOptions(f, ctx)
            control = h('select', { ...common, class: 'form-select' },
                h('option', { value: '' }, f.placeholder || `Choose ${f.label.toLowerCase()}…`),
                options.map((o) => {
                    const opt = typeof o === 'string' ? { value: o, label: o } : o
                    return h('option', { value: opt.value, selected: String(opt.value) === String(value) }, opt.label)
                }))
        } else if (f.type === 'textarea') {
            control = h('textarea', { ...common, class: 'form-control', rows: f.rows || 3, placeholder: f.placeholder }, value)
        } else {
            control = h('input', {
                ...common,
                type: f.type || 'text',
                class: 'form-control',
                value,
                min: f.min, max: f.max, step: f.step,
                minlength: f.minLength, maxlength: f.maxLength, pattern: f.pattern,
                placeholder: f.placeholder,
            })
        }
        return h('div', { class: f.col || 'col-12 col-md-6' },
            h('label', { class: 'form-label', for: inputId }, f.label, f.required && h('span', { class: 'text-danger' }, ' *')),
            control,
            h('div', { class: 'invalid-feedback' }, f.invalidText || `Please enter a valid ${f.label.toLowerCase()}.`),
            f.help && h('div', { id: `${inputId}-help`, class: 'form-text' }, f.help))
    }))

    const submit = h('button', { type: 'submit', class: 'btn btn-primary' }, icon('bi-check2 me-1'), submitLabel)

    const form = h('form', { class: 'row g-3', novalidate: true },
        controls,
        h('div', { class: 'col-12 d-flex justify-content-end gap-2' }, submit),
        h('div', { class: 'col-12' }, feedback))

    form.addEventListener('submit', async (e) => {
        e.preventDefault()
        feedback.textContent = ''
        form.classList.add('was-validated')
        if (!form.checkValidity()) {
            form.querySelector(':invalid')?.focus()
            return
        }
        submit.disabled = true
        const original = [...submit.childNodes]
        submit.replaceChildren(h('span', { class: 'spinner-border spinner-border-sm me-2', 'aria-hidden': 'true' }), 'Saving…')
        try {
            await onSubmit?.(readForm(form, fields))
            if (resetOnSuccess) {
                form.reset()
                form.classList.remove('was-validated')
            }
        } catch (err) {
            feedback.textContent = err.message
        } finally {
            submit.disabled = false
            submit.replaceChildren(...original)
        }
    })
    return form
}

export async function renderForm(config, ctx) {
    const form = await buildForm({
        ctx,
        fields: config.fields,
        submitLabel: config.submitLabel,
        resetOnSuccess: config.mode !== 'update',
        onSubmit: async (values) => {
            if (!config.resource) {
                // Playground / preview: just show what would be sent
                toast(`Form valid: ${JSON.stringify(values)}`, 'info')
                return
            }
            const saved = await ctx.source.create(config.resource, { ...(config.defaults || {}), ...values })
            ctx.invalidate()
            toast(`${config.successText || 'Saved'} (${saved.id})`)
            document.dispatchEvent(new CustomEvent('storesight:changed', { detail: { resource: config.resource, record: saved } }))
        },
    })
    return cardFrame(config, form)
}
