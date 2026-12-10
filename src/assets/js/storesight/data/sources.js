/**
 * Two interchangeable data sources with the same async interface:
 *
 *   dataset()                 -> whole normalised dataset (dashboard aggregates)
 *   list(resource, params)    -> { items, total, page, pages, limit }
 *   get(resource, id)         -> single record
 *   update(resource, id, patch)
 *   create(resource, body)
 *
 * JsonFileSource reads static/data/data.json and does everything in the browser
 * (works on GitHub Pages / any static host). ApiSource talks to the Express
 * mock API in /server. UI code only ever sees the interface.
 */
import { runQuery } from '../core/query.js'
import { resources, RAW_KEYS, validatePatch } from '../core/resources.js'
import { enrichOrders } from '../core/transforms.js'

const definedOnly = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null))
const clone = (v) => (typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v)))

export class JsonFileSource {
    constructor(url = 'data/data.json') {
        this.url = url
        this.name = 'data.json'
        this._raw = null
        this._loading = null
    }

    async _load() {
        if (this._raw) return this._raw
        // Several components ask for data at the same time - share one request.
        this._loading ??= fetch(this.url, { cache: 'no-cache' }).then(async (res) => {
            if (!res.ok) throw new Error(`Could not load ${this.url} (HTTP ${res.status})`)
            this._raw = await res.json()
            return this._raw
        })
        return this._loading
    }

    async dataset() {
        const raw = await this._load()
        return { ...raw, orders: enrichOrders(raw) }
    }

    async list(resource, params = {}) {
        const def = resources[resource]
        if (!def) throw new Error(`Unknown resource "${resource}"`)
        const rows = def.prepare(await this._load())
        return runQuery(rows, { searchFields: def.searchFields, ...def.defaultSort, ...definedOnly(params) })
    }

    async get(resource, id) {
        const rows = resources[resource].prepare(await this._load())
        const row = rows.find((r) => r.id === id)
        if (!row) throw new Error(`${resource} ${id} not found`)
        return row
    }

    // Writes only live in memory for this tab - there is no server to persist to.
    async update(resource, id, patch) {
        const error = validatePatch(resource, patch)
        if (error) throw new Error(error)
        const raw = await this._load()
        const row = raw[RAW_KEYS[resource]].find((r) => r.id === id)
        if (!row) throw new Error(`${resource} ${id} not found`)
        Object.assign(row, patch)
        return this.get(resource, id)
    }

    async create(resource, body) {
        const raw = await this._load()
        const list = raw[RAW_KEYS[resource]]
        const record = { id: nextId(list), ...clone(body) }
        list.unshift(record)
        return record
    }
}

export class ApiSource {
    constructor(base = '/api') {
        this.base = base.replace(/\/$/, '')
        this.name = 'REST API'
    }

    async _request(path, options = {}) {
        let res
        try {
            res = await fetch(`${this.base}${path}`, {
                headers: { 'Content-Type': 'application/json' },
                ...options,
            })
        } catch {
            throw new Error(`Mock API is not reachable at ${this.base}. Start it with "npm run api".`)
        }
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error || `Request failed (HTTP ${res.status})`)
        return body
    }

    async dataset() {
        return this._request('/dataset')
    }

    list(resource, params = {}) {
        const qs = new URLSearchParams()
        const { filters = {}, ...rest } = params
        Object.entries(rest).forEach(([k, v]) => v !== undefined && v !== '' && qs.set(k, v))
        // filters go as plain query params: ?status=Shipped
        Object.entries(filters).forEach(([k, v]) => v !== undefined && v !== '' && qs.set(k, v))
        return this._request(`/${resource}?${qs}`)
    }

    get(resource, id) {
        return this._request(`/${resource}/${encodeURIComponent(id)}`)
    }

    update(resource, id, patch) {
        return this._request(`/${resource}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
    }

    create(resource, body) {
        return this._request(`/${resource}`, { method: 'POST', body: JSON.stringify(body) })
    }
}

/** "P116" -> "P117", "C2036" -> "C2037". Falls back to a timestamp id. */
export function nextId(list) {
    const ids = list.map((r) => /^([A-Z]+-?)(\d+)$/.exec(r.id)).filter(Boolean)
    if (!ids.length) return `ID${Date.now()}`
    const prefix = ids[0][1]
    const max = Math.max(...ids.map((m) => Number(m[2])))
    return `${prefix}${max + 1}`
}

const STORAGE_KEY = 'storesight:source'

/** ?source=api in the URL wins, then the saved choice, then data.json. */
export function getSourceMode() {
    const fromUrl = new URLSearchParams(location.search).get('source')
    if (fromUrl === 'api' || fromUrl === 'json') {
        try { localStorage.setItem(STORAGE_KEY, fromUrl) } catch { /* private mode */ }
        return fromUrl
    }
    try { return localStorage.getItem(STORAGE_KEY) || 'json' } catch { return 'json' }
}

export function setSourceMode(mode) {
    try { localStorage.setItem(STORAGE_KEY, mode) } catch { /* ignore */ }
}

export function createSource(mode = getSourceMode()) {
    return mode === 'api' ? new ApiSource('/api') : new JsonFileSource('data/data.json')
}
