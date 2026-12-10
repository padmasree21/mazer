/**
 * Page entry point. Each StoreSight page just contains
 *   <div id="ss-root" data-spec="ui/dashboard.json"></div>
 * and this script fetches that spec and renders it.
 */
import './registry.js'
import { renderPage, createContext } from './render/renderer.js'
import { createSource, getSourceMode, setSourceMode } from './data/sources.js'
import { h, icon, errorBox } from './render/dom.js'

const root = document.getElementById('ss-root')

async function loadSpec(url) {
    const res = await fetch(url, { cache: 'no-cache' })
    if (!res.ok) throw new Error(`Could not load UI spec ${url} (HTTP ${res.status})`)
    try {
        return await res.json()
    } catch {
        throw new Error(`${url} is not valid JSON`)
    }
}

/** Small switch in the page header: data.json <-> REST API. */
function sourceSwitch(mode, onChange) {
    const select = h('select', { class: 'form-select form-select-sm', id: 'ss-source', 'aria-label': 'Data source',
        onchange: (e) => onChange(e.target.value) },
    h('option', { value: 'json', selected: mode === 'json' }, 'data.json (static)'),
    h('option', { value: 'api', selected: mode === 'api' }, 'REST API (npm run api)'))
    return h('div', { class: 'd-flex align-items-center gap-2 ss-source' },
        h('label', { for: 'ss-source', class: 'small text-muted text-nowrap mb-0' }, icon('bi-database me-1'), 'Data source'),
        select)
}

async function boot(spec) {
    const mode = getSourceMode()
    const ctx = createContext(createSource(mode))
    renderPage(spec, root, ctx, {
        headerExtras: sourceSwitch(mode, (next) => {
            setSourceMode(next)
            boot(spec) // re-render in place, no reload needed
        }),
    })
}

if (root) {
    loadSpec(root.dataset.spec)
        .then(boot)
        .catch((err) => {
            console.error(err)
            root.replaceChildren(errorBox(err.message, () => location.reload()))
        })
}
