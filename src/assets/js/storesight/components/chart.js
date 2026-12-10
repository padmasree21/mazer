/**
 * ApexCharts wrapper (Apex is already shipped with Mazer, loaded as a global).
 *
 * Cartesian:
 * { "type": "chart", "chart": "area", "data": "salesTrend", "x": "month", "xFormat": "month",
 *   "series": [ { "key": "revenue", "name": "Revenue", "format": "compactCurrency" },
 *               { "key": "orders",  "name": "Orders",  "format": "number" } ],
 *   "switchable": true }
 *
 * Donut / pie:
 * { "type": "chart", "chart": "donut", "data": "categoryRevenue", "label": "label", "value": "value", "format": "currency" }
 *
 * Charts re-render when the dark mode switch flips so axis/grid colours stay readable.
 */
import { h } from '../render/dom.js'
import { cardFrame } from '../render/renderer.js'
import { format } from '../core/format.js'
import { getPath } from '../core/query.js'

const BRAND = ['#0e7c7b', '#f59f00', '#4263eb', '#e8590c', '#868e96', '#12b886']

const isDark = () => document.documentElement.getAttribute('data-bs-theme') === 'dark'

function baseOptions(config) {
    const dark = isDark()
    return {
        chart: {
            type: config.chart,
            height: config.height || 320,
            toolbar: { show: false },
            fontFamily: 'Nunito, sans-serif',
            foreColor: dark ? '#c2c7d0' : '#607080',
            background: 'transparent',
            animations: { speed: 400 },
        },
        theme: { mode: dark ? 'dark' : 'light' },
        grid: { borderColor: dark ? '#2b2f3a' : '#e9eef3', strokeDashArray: 4 },
        dataLabels: { enabled: false },
        legend: { position: 'bottom' },
        noData: { text: 'No data for this period' },
    }
}

function cartesianOptions(config, rows, seriesDefs) {
    const xFmt = config.xFormat || 'text'
    // Partial periods (e.g. current month to date) get a marker in the label
    const categories = rows.map((r) => format(getPath(r, config.x), xFmt) + (r.partial ? '*' : ''))
    const multiAxis = seriesDefs.length > 1 && config.chart !== 'bar'

    return {
        ...baseOptions(config),
        // distributed bars colour each category, so they need one colour per row
        colors: config.distributed ? rows.map((r, i) => r.color || BRAND[i % BRAND.length]) : seriesDefs.map((s, i) => s.color || BRAND[i % BRAND.length]),
        legend: { position: 'bottom', show: !config.distributed },
        series: seriesDefs.map((s) => ({ name: s.name, data: rows.map((r) => getPath(r, s.key)) })),
        xaxis: { categories, axisBorder: { show: false }, axisTicks: { show: false } },
        yaxis: seriesDefs.map((s, i) => ({
            seriesName: s.name,
            opposite: multiAxis && i > 0,
            show: !multiAxis || i < 2,
            labels: { formatter: (v) => format(v, s.format || 'number') },
        })),
        stroke: { curve: 'smooth', width: config.chart === 'bar' ? 0 : 3 },
        fill: config.chart === 'area'
            ? { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.35, opacityTo: 0.02, stops: [0, 95] } }
            : { opacity: 1 },
        plotOptions: { bar: { borderRadius: 6, columnWidth: '45%', distributed: !!config.distributed } },
        tooltip: { shared: config.chart !== 'bar', intersect: false, y: { formatter: (v, { seriesIndex }) => format(v, seriesDefs[seriesIndex]?.format || 'number') } },
    }
}

function radialOptions(config, rows) {
    const fmt = config.format || 'number'
    const total = rows.reduce((s, r) => s + (Number(getPath(r, config.value)) || 0), 0)
    return {
        ...baseOptions(config),
        series: rows.map((r) => Number(getPath(r, config.value)) || 0),
        labels: rows.map((r) => getPath(r, config.label)),
        colors: rows.map((r, i) => r.color || BRAND[i % BRAND.length]),
        stroke: { width: 2, colors: [isDark() ? '#1e1e2d' : '#fff'] },
        tooltip: { y: { formatter: (v) => `${format(v, fmt)} (${total ? ((v / total) * 100).toFixed(1) : 0}%)` } },
        plotOptions: {
            pie: {
                donut: {
                    size: '68%',
                    labels: {
                        show: true,
                        total: { show: true, label: config.totalLabel || 'Total', formatter: () => format(total, config.totalFormat || fmt) },
                        value: { formatter: (v) => format(Number(v), config.totalFormat || fmt) },
                    },
                },
            },
        },
    }
}

export async function renderChart(config, ctx) {
    if (typeof window.ApexCharts !== 'function') {
        throw new Error('ApexCharts is not loaded on this page')
    }
    const rows = await ctx.bind(config.data, config.args)
    const target = h('div', { class: 'ss-chart', role: 'img', 'aria-label': config.title || 'Chart' })
    const radial = ['donut', 'pie', 'radialBar'].includes(config.chart)
    const allSeries = config.series || []
    let visible = config.switchable ? allSeries.slice(0, 1) : allSeries
    let chart = null

    const draw = () => {
        chart?.destroy()
        const options = radial ? radialOptions(config, rows) : cartesianOptions(config, rows, visible)
        chart = new window.ApexCharts(target, options)
        chart.render()
    }

    // Series switcher (Revenue / Orders) - a Bootstrap button group built from the spec
    let switcher = null
    if (config.switchable && allSeries.length > 1) {
        switcher = h('div', { class: 'btn-group btn-group-sm', role: 'group', 'aria-label': 'Series' },
            allSeries.map((s, i) => h('button', {
                type: 'button',
                class: `btn ${i === 0 ? 'btn-primary' : 'btn-outline-primary'}`,
                onclick: (e) => {
                    visible = [s]
                    switcher.querySelectorAll('button').forEach((b) => b.classList.replace('btn-primary', 'btn-outline-primary'))
                    e.currentTarget.classList.replace('btn-outline-primary', 'btn-primary')
                    draw()
                },
            }, s.name)))
    }

    const footnote = rows.some((r) => r.partial)
        ? h('small', { class: 'text-muted d-block mt-1' }, '* current month, to date')
        : null

    const frame = cardFrame(config, [target, footnote], switcher)

    // Draw once the element is in the document (Apex needs real dimensions)
    requestAnimationFrame(draw)
    const observer = new MutationObserver(() => {
        // Widget was removed (e.g. the playground re-rendered) - stop listening
        if (!target.isConnected) {
            observer.disconnect()
            chart?.destroy()
            return
        }
        draw()
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme'] })
    return frame
}
