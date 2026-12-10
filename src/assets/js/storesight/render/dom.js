/**
 * Tiny element builder.
 *
 *   h('span', { class: 'badge bg-success' }, 'Delivered')
 *   h('button', { type: 'button', onclick: save }, h('i', { class: 'bi bi-check' }), ' Save')
 *
 * Text is always inserted as text nodes, never as HTML, so values coming from
 * JSON/API can't inject markup. That's the main reason this exists instead of
 * template strings + innerHTML.
 */
export function h(tag, attrs = {}, ...children) {
    const el = document.createElement(tag)

    for (const [key, value] of Object.entries(attrs || {})) {
        if (value == null || value === false) continue
        if (key.startsWith('on') && typeof value === 'function') {
            el.addEventListener(key.slice(2).toLowerCase(), value)
        } else if (key === 'class') {
            el.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : value
        } else if (key === 'style' && typeof value === 'object') {
            Object.assign(el.style, value)
        } else if (key === 'dataset') {
            Object.assign(el.dataset, value)
        } else if (value === true) {
            el.setAttribute(key, '')
        } else {
            el.setAttribute(key, value)
        }
    }

    append(el, children)
    return el
}

function append(parent, children) {
    for (const child of children.flat(Infinity)) {
        if (child == null || child === false) continue
        parent.append(child instanceof Node ? child : document.createTextNode(String(child)))
    }
}

export const clear = (el) => {
    el.replaceChildren()
    return el
}

export const icon = (name, extra = '') => h('i', { class: `bi ${name} ${extra}`.trim(), 'aria-hidden': 'true' })

/** Bootstrap placeholder block used while data is loading. */
export function skeleton(lines = 3) {
    return h('div', { class: 'placeholder-glow', 'aria-busy': 'true' },
        Array.from({ length: lines }, (_, i) =>
            h('span', { class: `placeholder col-${[12, 9, 7, 10, 6][i % 5]} rounded mb-2 d-block` })))
}

export function errorBox(message, onRetry) {
    return h('div', { class: 'alert alert-light-danger d-flex align-items-start gap-2 mb-0', role: 'alert' },
        icon('bi-exclamation-triangle-fill'),
        h('div', { class: 'flex-grow-1' },
            h('div', { class: 'fw-bold' }, 'Could not load this section'),
            h('small', {}, message)),
        onRetry && h('button', { type: 'button', class: 'btn btn-sm btn-outline-danger', onclick: onRetry }, 'Retry'))
}

/** Small toast in the corner, using Bootstrap's Toast plugin. */
export function toast(message, tone = 'success') {
    let host = document.getElementById('ss-toasts')
    if (!host) {
        host = h('div', { id: 'ss-toasts', class: 'toast-container position-fixed bottom-0 end-0 p-3' })
        document.body.append(host)
    }
    const el = h('div', { class: `toast align-items-center text-bg-${tone} border-0`, role: 'status', 'aria-live': 'polite' },
        h('div', { class: 'd-flex' },
            h('div', { class: 'toast-body' }, message),
            h('button', { type: 'button', class: 'btn-close btn-close-white me-2 m-auto', 'data-bs-dismiss': 'toast', 'aria-label': 'Close' })))
    host.append(el)
    const t = window.bootstrap.Toast.getOrCreateInstance(el, { delay: 3500 })
    el.addEventListener('hidden.bs.toast', () => el.remove())
    t.show()
}

export const debounce = (fn, ms = 250) => {
    let timer
    return (...args) => {
        clearTimeout(timer)
        timer = setTimeout(() => fn(...args), ms)
    }
}
