/**
 * Spec playground: edit a UI spec as JSON and see it rendered live.
 *
 * Uses the Monaco editor (loaded from jsDelivr) when the network allows it and
 * falls back to a plain <textarea> otherwise, so the page still works offline.
 */
import './registry.js'
import { renderPage, createContext, componentTypes } from './render/renderer.js'
import { createSource, getSourceMode } from './data/sources.js'
import { validateSpec } from './core/spec.js'
import { bindings } from './data/bindings.js'
import { h, clear, debounce } from './render/dom.js'

const MONACO = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.0/min/vs'

const presets = {
    'Form from JSON': {
        page: { title: 'Generated form', subtitle: 'Submit to see the parsed values (nothing is saved).' },
        rows: [{ items: [{
            col: 'col-12', type: 'form', title: 'Customer feedback', submitLabel: 'Send',
            fields: [
                { name: 'name', label: 'Name', type: 'text', required: true },
                { name: 'email', label: 'Email', type: 'email', required: true },
                { name: 'city', label: 'City', type: 'select', options: ['Mumbai', 'Pune', 'Bengaluru', 'Hyderabad'] },
                { name: 'rating', label: 'Rating (1-5)', type: 'number', min: 1, max: 5, required: true },
                { name: 'comments', label: 'Comments', type: 'textarea', col: 'col-12' },
            ],
        }] }],
    },
    'KPIs + chart': {
        page: { title: 'Mini dashboard' },
        rows: [
            { items: [{ col: 'col-12', type: 'kpis', data: 'kpis', card: false, args: { windowDays: 14 } }] },
            { items: [{ col: 'col-12', type: 'chart', chart: 'bar', title: 'Revenue by city', data: 'topCities', x: 'label', series: [{ key: 'value', name: 'Revenue', format: 'compactCurrency' }] }] },
        ],
    },
    'Customers table': {
        page: { title: 'Customers' },
        rows: [{ items: [{
            col: 'col-12', type: 'table', title: 'Customers', resource: 'customers', pageSize: 8,
            search: { placeholder: 'Name, email or city' }, export: true,
            columns: [
                { key: 'name', label: 'Name', cell: 'person', meta: 'email', sortable: true },
                { key: 'city', label: 'City', sortable: true },
                { key: 'joinedOn', label: 'Customer since', format: 'date', sortable: true },
            ],
        }] }],
    },
}

const pretty = (obj) => JSON.stringify(obj, null, 2)

async function loadPageSpecs() {
    for (const [name, url] of [['Dashboard page', 'ui/dashboard.json'], ['Orders page', 'ui/orders.json'], ['Products page', 'ui/products.json']]) {
        try {
            presets[name] = await (await fetch(url)).json()
        } catch { /* skip if missing */ }
    }
}

function loadMonaco() {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('timeout')), 6000)
        const s = document.createElement('script')
        s.src = `${MONACO}/loader.js`
        s.onerror = () => reject(new Error('Monaco unavailable'))
        s.onload = () => {
            window.require.config({ paths: { vs: MONACO } })
            window.require(['vs/editor/editor.main'], () => {
                clearTimeout(timeout)
                resolve(window.monaco)
            }, reject)
        }
        document.head.append(s)
    })
}

async function init() {
    const editorHost = document.getElementById('ss-editor')
    const preview = document.getElementById('ss-preview')
    const problems = document.getElementById('ss-problems')
    const presetSelect = document.getElementById('ss-preset')
    const status = document.getElementById('ss-editor-status')
    document.getElementById('ss-catalog').textContent =
        `Components: ${componentTypes().join(', ')}\nBindings: ${Object.keys(bindings).join(', ')}\nResources: orders, products, customers, categories`

    await loadPageSpecs()
    Object.keys(presets).forEach((name) => presetSelect.append(h('option', { value: name }, name)))
    presetSelect.value = 'Form from JSON'

    // Editor: Monaco if possible, textarea if not
    let getValue
    let setValue
    let onChange = () => {}
    try {
        const monaco = await loadMonaco()
        const editor = monaco.editor.create(editorHost, {
            value: pretty(presets[presetSelect.value]),
            language: 'json',
            minimap: { enabled: false },
            automaticLayout: true,
            fontSize: 13,
            tabSize: 2,
            scrollBeyondLastLine: false,
            theme: document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'vs-dark' : 'vs',
        })
        getValue = () => editor.getValue()
        setValue = (v) => editor.setValue(v)
        editor.onDidChangeModelContent(() => onChange())
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => run())
        status.textContent = 'Monaco editor'
    } catch {
        const ta = h('textarea', { class: 'form-control font-monospace h-100', spellcheck: 'false', wrap: 'off', 'aria-label': 'Spec JSON' })
        ta.value = pretty(presets[presetSelect.value])
        ta.addEventListener('input', () => onChange())
        ta.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') run()
        })
        clear(editorHost).append(ta)
        getValue = () => ta.value
        setValue = (v) => { ta.value = v }
        status.textContent = 'Plain editor (Monaco CDN not reachable)'
    }

    const ctx = createContext(createSource(getSourceMode()))

    function run() {
        let spec
        clear(problems)
        try {
            spec = JSON.parse(getValue())
        } catch (err) {
            problems.append(h('div', { class: 'alert alert-light-danger py-2 mb-0 small' }, `JSON syntax error: ${err.message}`))
            return
        }
        const errors = validateSpec(spec, componentTypes())
        problems.append(errors.length
            ? h('div', { class: 'alert alert-light-warning py-2 mb-0 small' }, h('ul', { class: 'mb-0 ps-3' }, errors.map((e) => h('li', {}, e))))
            : h('div', { class: 'text-success small' }, 'Spec is valid'))
        renderPage(spec, preview, ctx)
        document.title = 'Spec Playground - StoreSight'
    }

    onChange = debounce(run, 600)
    presetSelect.addEventListener('change', () => {
        setValue(pretty(presets[presetSelect.value]))
        run()
    })
    document.getElementById('ss-run').addEventListener('click', run)
    run()
}

init()
