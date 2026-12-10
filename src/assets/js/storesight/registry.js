/**
 * Registers every component type in one place. Adding a widget:
 *   1. write components/myWidget.js exporting a render(config, ctx) function
 *   2. register it here
 *   3. use { "type": "myWidget", ... } in any spec under src/static/ui/
 */
import { registerComponent } from './render/renderer.js'
import { renderKpis } from './components/kpis.js'
import { renderChart } from './components/chart.js'
import { renderTable } from './components/table.js'
import { renderList } from './components/list.js'
import { renderNotice } from './components/notice.js'
import { renderForm } from './components/form.js'
import { renderCardGrid } from './components/productGrid.js'

registerComponent('kpis', renderKpis)
registerComponent('chart', renderChart)
registerComponent('table', renderTable)
registerComponent('list', renderList)
registerComponent('notice', renderNotice)
registerComponent('form', renderForm)
registerComponent('cardGrid', renderCardGrid)
