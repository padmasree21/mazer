/**
 * Detail views opened from a table row ("rowAction": { "view": "orderDetail" }).
 * A single Bootstrap modal is reused for every view.
 */
import { h, icon, clear, toast } from '../render/dom.js'
import { format } from '../core/format.js'
import { ORDER_STATUSES } from '../core/resources.js'

let modal = null

function getModal() {
    if (modal) return modal
    const title = h('h5', { class: 'modal-title', id: 'ss-modal-title' })
    const body = h('div', { class: 'modal-body' })
    const footer = h('div', { class: 'modal-footer' })
    const el = h('div', { class: 'modal fade', id: 'ss-modal', tabindex: '-1', 'aria-labelledby': 'ss-modal-title', 'aria-hidden': 'true' },
        h('div', { class: 'modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg' },
            h('div', { class: 'modal-content' },
                h('div', { class: 'modal-header' }, title,
                    h('button', { type: 'button', class: 'btn-close', 'data-bs-dismiss': 'modal', 'aria-label': 'Close' })),
                body, footer)))
    document.body.append(el)
    modal = { el, title, body, footer, instance: window.bootstrap.Modal.getOrCreateInstance(el) }
    return modal
}

function show({ title, body, footer }) {
    const m = getModal()
    m.title.replaceChildren(...[title].flat())
    clear(m.body).append(...[body].flat().filter(Boolean))
    clear(m.footer).append(...[footer].flat().filter(Boolean))
    m.footer.hidden = !footer
    m.instance.show()
    return m
}

const views = {
    orderDetail(order, ctx, { onChange }) {
        const select = h('select', { class: 'form-select form-select-sm w-auto', 'aria-label': 'Order status' },
            ORDER_STATUSES.map((s) => h('option', { value: s, selected: s === order.status }, s)))
        const save = h('button', { type: 'button', class: 'btn btn-primary btn-sm' }, 'Update status')

        save.addEventListener('click', async () => {
            if (select.value === order.status) return
            save.disabled = true
            try {
                await ctx.source.update('orders', order.id, { status: select.value })
                ctx.invalidate()
                toast(`${order.id} marked as ${select.value}`)
                m.instance.hide()
                onChange?.()
            } catch (err) {
                toast(err.message, 'danger')
            } finally {
                save.disabled = false
            }
        })

        const m = show({
            title: [`Order ${order.id} `, h('small', { class: 'text-muted fw-normal' }, format(order.placedAt, 'datetime'))],
            body: [
                h('div', { class: 'row g-3 mb-3' },
                    h('div', { class: 'col-sm-6' },
                        h('div', { class: 'text-muted small' }, 'Customer'),
                        h('div', { class: 'fw-bold' }, order.customer.name),
                        h('div', { class: 'small' }, order.customer.email),
                        h('div', { class: 'small' }, icon('bi-geo-alt me-1'), order.customer.city)),
                    h('div', { class: 'col-sm-6' },
                        h('div', { class: 'text-muted small' }, 'Payment'),
                        h('div', { class: 'fw-bold' }, order.payment),
                        h('div', { class: 'text-muted small mt-2' }, 'Status'),
                        h('div', { class: 'd-flex gap-2 align-items-center' }, select, save))),
                h('div', { class: 'table-responsive' },
                    h('table', { class: 'table table-sm align-middle mb-0' },
                        h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', { class: 'text-end' }, 'Qty'),
                            h('th', { class: 'text-end' }, 'Price'), h('th', { class: 'text-end' }, 'Total'))),
                        h('tbody', {}, order.lines.map((l) => h('tr', {},
                            h('td', {}, h('div', { class: 'fw-semibold' }, l.name), h('small', { class: 'text-muted' }, l.sku)),
                            h('td', { class: 'text-end' }, l.qty),
                            h('td', { class: 'text-end' }, format(l.price, 'currency')),
                            h('td', { class: 'text-end' }, format(l.lineTotal, 'currency'))))),
                        h('tfoot', {}, h('tr', {},
                            h('th', { colspan: 3, class: 'text-end' }, 'Order total'),
                            h('th', { class: 'text-end' }, format(order.total, 'currency')))))),
            ],
            footer: h('small', { class: 'text-muted me-auto' }, icon('bi-database me-1'), `Source: ${ctx.source.name}`),
        })
    },
}

export function registerView(name, fn) {
    views[name] = fn
}

export function openView(name, row, ctx, options = {}) {
    const view = views[name]
    if (!view) {
        toast(`No view called "${name}"`, 'danger')
        return
    }
    view(row, ctx, options)
}

export { show as showModal }
