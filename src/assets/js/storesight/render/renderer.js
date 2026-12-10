/**
 * Spec -> DOM renderer.
 *
 * Components register themselves by type. The renderer walks the spec,
 * lays rows/columns out with the Bootstrap grid, shows a skeleton for each
 * component while its data loads, then swaps in the real element. One broken
 * component shows an inline error instead of taking the whole page down.
 */
import { h, clear, skeleton, errorBox, icon } from './dom.js'
import { validateSpec, interpolate } from '../core/spec.js'
import { resolveBinding } from '../data/bindings.js'

const registry = new Map()

export function registerComponent(type, render) {
    registry.set(type, render)
}

export const componentTypes = () => [...registry.keys()]

/** Shared context handed to every component. */
export function createContext(source) {
    let datasetPromise = null
    const ctx = {
        source,
        /** Whole dataset, fetched once per render and shared by all widgets. */
        dataset() {
            datasetPromise ??= source.dataset()
            return datasetPromise
        },
        /** Resolve a named binding from the spec ("kpis", "topProducts", ...). */
        async bind(name, args) {
            return resolveBinding(name, await ctx.dataset(), args)
        },
        /** Drop cached data so the next render pulls fresh rows (after a write). */
        invalidate() {
            datasetPromise = null
        },
    }
    return ctx
}

export async function renderComponent(config, ctx) {
    const render = registry.get(config.type)
    if (!render) {
        return errorBox(`Unknown component type "${config.type}". Registered: ${componentTypes().join(', ')}`)
    }
    return render(config, ctx)
}

/** Wraps a component in a Mazer card unless the spec says card: false. */
export function cardFrame(config, body, extraHeader) {
    if (config.card === false) return body
    return h('div', { class: ['card', config.cardClass] },
        (config.title || extraHeader) && h('div', { class: 'card-header d-flex flex-wrap gap-2 justify-content-between align-items-center' },
            h('div', {},
                config.title && h('h4', { class: 'card-title mb-0' }, config.title),
                config.subtitle && h('small', { class: 'text-muted' }, config.subtitle)),
            extraHeader),
        h('div', { class: ['card-body', config.bodyClass] }, body))
}

function renderSlot(config, ctx) {
    const slot = h('div', { class: config.col || 'col-12', dataset: { component: config.type } })
    const load = async () => {
        clear(slot).append(cardFrame({ ...config, subtitle: null }, skeleton(config.skeletonLines || 4)))
        try {
            const el = await renderComponent(config, ctx)
            clear(slot).append(el)
        } catch (err) {
            console.error(`[storesight] ${config.type} failed`, err)
            clear(slot).append(cardFrame(config, errorBox(err.message, load)))
        }
    }
    load()
    return slot
}

function renderHeader(page = {}, ctx, headerExtras) {
    return h('div', { class: 'page-heading' },
        h('div', { class: 'page-title' },
            h('div', { class: 'row align-items-center g-3' },
                h('div', { class: 'col-12 col-md-7' },
                    h('h3', { class: 'mb-1' }, page.title || 'Untitled'),
                    page.subtitle && h('p', { class: 'text-subtitle text-muted mb-0' }, interpolate(page.subtitle, page))),
                h('div', { class: 'col-12 col-md-5 d-flex justify-content-md-end' }, headerExtras))))
}

/**
 * Render a whole page spec into `root`.
 * `headerExtras` lets the page add things like the data source switch.
 */
export function renderPage(spec, root, ctx, { headerExtras = null, showHeader = true } = {}) {
    clear(root)
    const problems = validateSpec(spec, componentTypes())
    if (problems.length) {
        root.append(h('div', { class: 'alert alert-light-warning' },
            h('div', { class: 'fw-bold mb-1' }, icon('bi-exclamation-circle me-1'), 'Spec has problems'),
            h('ul', { class: 'mb-0 small' }, problems.map((p) => h('li', {}, p)))))
        if (!Array.isArray(spec?.rows)) return
    }
    if (showHeader && spec.page) root.append(renderHeader(spec.page, ctx, headerExtras))
    if (spec.page?.title) document.title = `${spec.page.title} - StoreSight`

    const content = h('div', { class: 'page-content' })
    spec.rows.forEach((row) => {
        if (!row || !Array.isArray(row.items)) return
        content.append(h('section', { class: ['row', row.class] },
            row.items.filter(Boolean).map((item) => renderSlot(item, ctx))))
    })
    root.append(content)
}
