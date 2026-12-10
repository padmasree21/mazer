/**
 * Mock REST API for StoreSight.
 *
 * Serves the same data.json the static build uses, but over HTTP with
 * server-side search / filter / sort / pagination and real writes (kept in
 * memory until the process restarts or POST /api/_reset is called).
 *
 * The query and enrichment logic is imported from the front-end's
 * core/ modules, so both data sources are guaranteed to agree.
 */
import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { runQuery } from '../src/assets/js/storesight/core/query.js'
import { resources, RAW_KEYS, validatePatch } from '../src/assets/js/storesight/core/resources.js'
import { enrichOrders } from '../src/assets/js/storesight/core/transforms.js'
import { nextId } from '../src/assets/js/storesight/data/sources.js'

const RESERVED = new Set(['q', 'sortBy', 'order', 'page', 'limit'])

export function createApp({ dataFile, staticDir = null, latency = 0 } = {}) {
    const load = () => JSON.parse(fs.readFileSync(dataFile, 'utf8'))
    let db = load()

    const app = express()
    app.use(express.json({ limit: '100kb' }))

    // Allow the Vite dev server (or anything else) to call the API directly
    app.use('/api', (req, res, next) => {
        res.set('Access-Control-Allow-Origin', '*')
        res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS')
        res.set('Access-Control-Allow-Headers', 'Content-Type')
        if (req.method === 'OPTIONS') return res.sendStatus(204)
        if (latency) return setTimeout(next, latency) // simulate a slow network
        next()
    })

    const findResource = (req, res, next) => {
        const def = resources[req.params.resource]
        if (!def) return res.status(404).json({ error: `Unknown resource "${req.params.resource}"` })
        req.def = def
        next()
    }

    app.get('/api/health', (req, res) => res.json({ ok: true, records: Object.fromEntries(Object.entries(RAW_KEYS).map(([k, v]) => [k, db[v].length])) }))

    // Everything the dashboard aggregates need, in one round trip
    app.get('/api/dataset', (req, res) => res.json({ ...db, orders: enrichOrders(db) }))

    app.post('/api/_reset', (req, res) => {
        db = load()
        res.json({ ok: true })
    })

    // GET /api/orders?q=pune&status=Shipped&sortBy=total&order=desc&page=2&limit=10
    app.get('/api/:resource', findResource, (req, res) => {
        const { q, sortBy, order, page, limit } = req.query
        const filters = Object.fromEntries(Object.entries(req.query).filter(([k]) => !RESERVED.has(k)))
        const rows = req.def.prepare(db)
        const result = runQuery(rows, {
            searchFields: req.def.searchFields,
            ...req.def.defaultSort,
            ...(sortBy ? { sortBy, order } : {}),
            q,
            filters,
            page,
            limit: limit ? Math.min(Number(limit), 1000) : 10,
        })
        res.set('X-Total-Count', String(result.total))
        res.json(result)
    })

    app.get('/api/:resource/:id', findResource, (req, res) => {
        const row = req.def.prepare(db).find((r) => r.id === req.params.id)
        if (!row) return res.status(404).json({ error: `${req.params.resource} ${req.params.id} not found` })
        res.json(row)
    })

    app.patch('/api/:resource/:id', findResource, (req, res) => {
        const error = validatePatch(req.params.resource, req.body)
        if (error) return res.status(422).json({ error })
        const row = db[RAW_KEYS[req.params.resource]].find((r) => r.id === req.params.id)
        if (!row) return res.status(404).json({ error: `${req.params.resource} ${req.params.id} not found` })
        Object.assign(row, req.body)
        res.json(req.def.prepare(db).find((r) => r.id === row.id))
    })

    app.post('/api/:resource', findResource, (req, res) => {
        const body = req.body || {}
        if (!body.name || String(body.name).trim().length < 2) {
            return res.status(422).json({ error: 'name is required' })
        }
        const list = db[RAW_KEYS[req.params.resource]]
        const record = { id: nextId(list), ...body }
        list.unshift(record)
        res.status(201).json(record)
    })

    app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))

    // Optional: serve the production build so `npm run build && npm start` is a full app
    if (staticDir && fs.existsSync(staticDir)) {
        app.use(express.static(staticDir))
        app.get('/', (req, res) => res.sendFile(path.join(staticDir, 'index.html')))
    }

    // eslint-disable-next-line no-unused-vars
    app.use((err, req, res, next) => {
        if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Body is not valid JSON' })
        console.error(err)
        res.status(500).json({ error: 'Internal server error' })
    })

    return app
}
