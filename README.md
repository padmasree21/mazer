# StoreSight: a JSON-driven admin built on Mazer

StoreSight is my submission for the **Front-End Skill Assessment (Task 3)**. I forked
[Mazer](https://github.com/zuramai/mazer), the open-source Bootstrap 5 admin template, and
turned it into a store operations dashboard for a small D2C brand (orders, products, stock, revenue).

I didn't hard-code new widgets into Mazer's HTML. I added a small rendering layer instead:
**every StoreSight page is described by a JSON spec**, and a renderer turns that spec into Bootstrap 5
components bound to data. The data can come from a static `data.json` file or from a mock
REST API, and the components behave the same with both.

| | |
|---|---|
| **Pages** | Overview dashboard · Orders · Products · Spec Playground |
| **Stack** | Mazer 2.3 (Bootstrap 5.3, Vite, Nunjucks), vanilla ES modules, ApexCharts, Express for the mock API |
| **Data** | `src/static/data/data.json` (static mode) or `GET/PATCH/POST /api/...` (API mode) |
| **Tests** | 23 tests with Node's built-in runner: query logic, data transforms, spec validation, formatters and the REST API |

### Screenshots

| Overview (light) | Overview (dark) |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Dashboard dark](docs/screenshots/dashboard-dark.png) |
| **Orders: detail modal, status update via PATCH** | **Products: card grid + form generated from JSON** |
| ![Orders](docs/screenshots/orders-modal.png) | ![Products](docs/screenshots/products.png) |
| **Spec Playground** | **Mobile (390 px)** |
| ![Playground](docs/screenshots/playground.png) | <img src="docs/screenshots/mobile.png" width="260" alt="Mobile"> |

---

## Quick start

```bash
git clone https://github.com/<your-username>/mazer.git storesight
cd storesight
yarn install          # Mazer ships a yarn.lock; `npm install --legacy-peer-deps` also works
yarn dev              # http://localhost:5173 (uses data.json by default)
```

To use the REST API instead, open a second terminal:

```bash
npm run api           # mock API on http://localhost:3001 (Vite proxies /api to it)
```

Then switch **Data source → REST API** in the top-right of any page, or add `?source=api` to the URL.

Other commands:

```bash
npm test              # run the test suite
yarn build            # production build into dist/
npm start             # serves dist/ and the API together on :3001
npm run data          # regenerate data.json (Python 3, fixed seed)
```

---

## What changed compared to Mazer

### 1. Theme and branding
- I added a brand palette in `src/assets/scss/_variables.scss` (`$brand` teal `#0e7c7b` and an amber accent) and pointed
  `$primary` at it. Because Mazer derives buttons, links, the active sidebar item, alerts and the
  auth gradient from `$primary`, one change re-themes the whole template, dark mode included.
- New logo and favicon, with a separate light-text logo for dark mode (`logo-dark.svg`).
- All my extra styles are in **one partial**, `_storesight.scss`, so the diff against upstream stays easy to review.
  Mazer's dark theme re-declares some selectors inside `html[data-bs-theme=dark]`, so a few of my rules are scoped under `#app`
  to keep their colours in dark mode.

### 2. Layout and navigation
- `sidebar-items.json` now starts with the StoreSight pages (Overview, Orders, Products, Spec Playground).
  All original Mazer pages are still built and listed under a "Mazer Template" heading, so nothing was deleted.
- `index.html`, `orders.html` and `products.html` are now thin Nunjucks templates. Each one only holds
  `<div id="ss-root" data-spec="ui/<page>.json">` plus a skeleton placeholder.
- The footer and page title (`web_title` in `vite.config.js`) are updated.

### 3. New components (all responsive, and all usable from JSON)

| Type | What it does |
|---|---|
| `kpis` | KPI cards with change vs. the previous period (up/down colour + arrow) |
| `chart` | ApexCharts area / bar / donut, with an optional series switcher; re-themes when dark mode is toggled |
| `table` | Search (debounced), filter dropdowns, sortable columns (`aria-sort`), pagination with gaps, page-size picker, CSV export, keyboard-accessible clickable rows |
| `cardGrid` | Product cards with category chips, search, sort options, stock badges/bars and an edit modal |
| `form` | Form generated from a field list, using native constraint validation (`required`, `min`, `pattern`…) with Bootstrap's validation styling |
| `list` | Ranked list with progress bars (best sellers, top cities) |
| `notice` | Alert that only appears when its data binding returns something (e.g. low stock) |

Order rows open a **detail modal** with line items and a status dropdown. Saving sends a `PATCH` in API mode.

### 4. Spec Playground (`spec-playground.html`)
This page has a JSON editor on the left and a live preview on the right. You can load the real page specs or a few presets
(a generated form, a mini dashboard, a customers table), edit them, and see validation errors as you type.
It uses the **Monaco editor** from jsDelivr when the CDN can be reached, and falls back to a plain textarea if not.

---

## How it works

```
 src/static/ui/orders.json          (what to show)
           │
           ▼
 main.js ─ fetch spec ─► renderer.js ─► registry: type → component
                               │              (kpis, chart, table, form …)
                               ▼
                         ctx.bind("kpis") / ctx.source.list("orders", {q, filters, sortBy, page})
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
   JsonFileSource                           ApiSource
   fetch data/data.json,                    fetch /api/orders?status=Shipped&page=2
   query in the browser                     Express server (server/app.js)
            │                                     │
            └────────── core/query.js ────────────┘
                        core/transforms.js
              (the same modules run on both sides)
```

Key decisions:

- **One interface, two data sources.** Both sources implement `dataset()`, `list()`, `get()`,
  `update()` and `create()`. Components never know where their rows come from, so moving to a real backend
  only means writing another source class.
- **Shared logic between browser and server.** The search/filter/sort/paginate code (`core/query.js`) and the
  joins/aggregations (`core/transforms.js`) are plain functions with no DOM access. The Express server imports the same files,
  so static mode and API mode give the same results. The tests check both.
- **Store raw data, derive the rest.** Orders only store `customerId` and `productId`. Order totals, KPIs,
  category revenue and stock status are all computed when needed, so the dashboard numbers can't disagree with the Orders table.
- **No `innerHTML` with data.** All DOM is built through a small `h()` helper that inserts values as text nodes,
  so values from JSON or the API cannot inject markup.
- **Failure stays local.** Each component renders inside its own slot: a skeleton while loading, and an inline error with a
  *Retry* button if it fails. If one widget breaks (for example, the API is down), the rest of the page still works.
  The table also ignores out-of-order responses when you type quickly in the search box.
- **No new front-end dependencies.** I only used what Mazer already ships (Bootstrap JS, ApexCharts, Bootstrap Icons).
  Express is a dev dependency used only by the mock API.

### Spec format (short reference)

```jsonc
{
  "page": { "title": "Orders", "subtitle": "…" },
  "rows": [
    { "items": [
      {
        "col": "col-12 col-xl-8",            // Bootstrap grid classes
        "type": "table",                      // registered component
        "resource": "orders",                 // or "data": "<binding>" for derived data
        "search": { "placeholder": "Order ID, customer…" },
        "filters": [ { "key": "status", "label": "Statuses", "options": ["Shipped", "Delivered"] } ],
        "badges": { "Delivered": "success", "Cancelled": "danger" },
        "columns": [
          { "key": "customer.name", "label": "Customer", "cell": "person", "meta": "customer.city", "sortable": true },
          { "key": "total", "label": "Amount", "format": "currency", "align": "end", "hideBelow": "md" }
        ],
        "rowAction": { "view": "orderDetail" }
      }
    ]}
  ]
}
```

- **Bindings** (`"data": …`): `kpis`, `salesTrend`, `categoryRevenue`, `statusCounts`, `topProducts`, `topCities`, `recentOrders`, `lowStock`, `meta`.
- **Resources** (`"resource": …`): `orders`, `products`, `customers`, `categories`.
- **Formats**: `currency`, `compactCurrency`, `number`, `percent`, `date`, `datetime`, `month` (Indian locale, so `₹2,50,000`).
- Strings can use `{path}` templates, e.g. `"item": "{name} ({stock} left)"`.

To add a new widget: write `components/myWidget.js` exporting `render(config, ctx)`, register it in `registry.js`,
and use `{ "type": "myWidget" }` in any spec.

### REST API (`npm run api`)

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/api/health` | Record counts |
| GET | `/api/dataset` | Everything the dashboard aggregates need, in one request |
| GET | `/api/:resource` | `?q=` search, `?sortBy=&order=`, `?page=&limit=`; any other param is an exact filter (`?status=Shipped`). Returns `{ items, total, page, pages, limit }` plus an `X-Total-Count` header |
| GET | `/api/:resource/:id` | 404 with a message if missing |
| PATCH | `/api/:resource/:id` | Only whitelisted fields can be edited (e.g. order `status`); invalid values get a 422 |
| POST | `/api/:resource` | Creates a record with the next id (`P117`) |
| POST | `/api/_reset` | Reloads data from `data.json` |

Writes are kept in memory, so a restart (or `_reset`) restores the original data. Set `LATENCY=600 npm run api` to
simulate a slow network and see the loading states.

---

## Project structure (new files)

```
server/
  app.js                  Express app (exported for tests)
  index.js                starts it on :3001, also serves dist/
scripts/generate-data.py  seeded generator for data.json
src/
  index.html, orders.html, products.html, spec-playground.html
  static/
    data/data.json        sample dataset (16 products, 36 customers, 160 orders, 13 months of trend)
    ui/*.json             page specs
  assets/js/storesight/
    main.js               page entry: fetch spec → render
    playground.js         spec playground
    registry.js           component registration
    core/                 query, transforms, format, spec, resources (no DOM, shared with server)
    data/                 data sources + named bindings
    render/               h() DOM helper, renderer
    components/           kpis, chart, table, cardGrid, form, list, notice, views (modals)
  assets/scss/_storesight.scss
tests/                    node:test suites
.github/workflows/ci.yml  test + build on every push; deploys dist/ to GitHub Pages
```

## About the sample data

`data.json` is generated by `scripts/generate-data.py` with a fixed seed, so it is identical on every run. The names,
products and cities are fictional (Indian D2C store, prices in INR). The data is **internally consistent**: every
order references real customer and product ids, and a test checks this. The 13-month revenue trend is a separate
synthetic aggregate ("all channels") with a festive-season bump in Oct/Nov. The current, partial month is left out of
the chart so it doesn't show a false dip.

## Testing

```bash
npm test
```

- `query.test.js`: search, filtering, null-safe stable sorting, pagination edge cases
- `transforms.test.js`: joins, KPI windows (cancelled orders excluded), rankings, stock thresholds, data.json integrity
- `spec.test.js`: template interpolation, spec validation, **every shipped page spec is valid**, INR formatting
- `api.test.js`: starts the Express app on a random port and checks filtering, sorting, 404s, 422 validation, PATCH, POST and reset

I tested the UI by hand in Chrome at 1440 px and 390 px, in light and dark mode, in both data modes. I also checked the
keyboard flow on the orders table (Tab to a row, Enter to open the modal).

## Known limitations / what I'd do next

- API writes are in memory only. The next step would be a small persistence layer (lowdb or SQLite) behind the same endpoints.
- In static mode, edits only last for the current tab, because there is no server to save them to.
- The spec format is validated structurally. A JSON Schema would give editor autocompletion in Monaco as well.
- Component-level DOM tests (jsdom or Playwright) would be the next layer after the current logic and API tests.
- A WebSocket channel could push order-status changes to other open dashboards.

## Credits

Built on **Mazer** by Ahmad Saugi ([zuramai/mazer](https://github.com/zuramai/mazer)), MIT License. The original README is
kept at [`docs/MAZER_README.md`](docs/MAZER_README.md). StoreSight changes by Padmasree Banoth.
