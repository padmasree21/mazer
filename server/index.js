import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.PORT) || 3001

const app = createApp({
    dataFile: path.join(root, 'src/static/data/data.json'),
    staticDir: path.join(root, 'dist'),
    latency: Number(process.env.LATENCY) || 0,
})

app.listen(port, () => {
    console.log(`StoreSight mock API  -> http://localhost:${port}/api/health`)
    console.log(`Built app (if dist/) -> http://localhost:${port}/?source=api`)
})
