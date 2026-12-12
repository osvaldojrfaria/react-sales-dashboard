# React Sales Dashboard

A production-style sales dashboard for a fictitious e-commerce company: server-side
filtering, sorting and paging, state in the URL, charts with table views, light/dark
theme, English/Portuguese, and tests at every level (unit, component, end-to-end,
accessibility).

**Live demo:** https://osvaldojrfaria.github.io/react-sales-dashboard/ (no backend needed:
the API runs in your browser through a service worker).

![Demo: overview, period switch, orders filtered and searched, order detail, dark theme, Portuguese](docs/demo.gif)

| Overview (light)                                                                    | Overview (dark)                                                           |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Overview, light theme](docs/screenshots/overview-light.png)                       | ![Overview, dark theme](docs/screenshots/overview-dark.png)               |
| **Orders with detail panel**                                                        | **Phone**                                                                 |
| ![Orders list with the order detail panel open](docs/screenshots/orders-detail.png) | ![Orders list on a phone, dark theme](docs/screenshots/mobile-orders.png) |

## Features

- **Overview:** revenue, orders, average order value and cancellation rate, each compared
  with the previous period of the same length; revenue over time (days, weeks or months,
  depending on the period); revenue by region; top products.
- **Orders:** 5,000+ orders with search (debounced), status, region and date filters,
  sortable columns, paging, CSV export of every filtered row, and a detail panel.
- **Customers:** searchable, sortable list and a page per customer with order history.
- **Shareable URLs:** filters, sorting, page, period and the open order all live in the
  URL. Reload, back button and copied links restore the exact screen.
- **Loading, empty and error states** everywhere, with retry. The mock API adds
  250–650 ms of latency so they are real, not theoretical.
- **Light/dark theme** (follows the OS, remembers your choice, no flash on load) and
  **English/Portuguese** with locale-aware numbers, currency and dates.
- **Responsive:** sidebar on desktop, top navigation and stacked filters on phones.

## Stack

React 19 · TypeScript 7 (strict) · Vite 8 · React Router 8 · TanStack Query 5 ·
TanStack Table 9 · Recharts 3 · MSW 3 · Vitest 5 + Testing Library · Playwright + axe-core ·
oxlint · Prettier

## Architecture decisions

- **The URL is the state.** Pages read their filters from the URL with the same parser
  the API uses (`src/api/query.ts`), so the client and the server always agree on
  defaults and on what is valid. Invalid values fall back to defaults instead of breaking.
- **Server-side everything.** Filtering, sorting, paging and the CSV export run in the
  API, as they would against a real database. The table only shows the state and asks
  for changes. `keepPreviousData` keeps the old page on screen while the next one loads.
- **A mock API that behaves like a real one.** MSW intercepts `fetch` in a service
  worker; the same handlers run in Node for the tests. Data comes from a seeded
  generator (24 months, growth trend, holiday peak, repeat customers), so every run and
  every test sees the same numbers. Swapping in a real backend means changing nothing
  but the base URL.
- **Typed translations.** Portuguese is typed against the English messages, so a missing
  key is a compile error, not a blank label. No i18n library needed for two locales.
- **Accessible by default.** Charts have a text summary and a table view; status is never
  color alone; the detail panel traps focus, closes with Esc and returns focus; sortable
  headers expose `aria-sort`; there is a skip link. axe runs in the end-to-end tests in
  both themes.
- **Small first load.** Each page is its own chunk; the chart library loads only on the
  overview, and the mock API is a separate chunk.
- **oxlint instead of ESLint**, because typescript-eslint does not support TypeScript 7 yet.

## Quality

| Check                                           | Command                 |
| ----------------------------------------------- | ----------------------- |
| Formatting                                      | `npm run format:check`  |
| Lint                                            | `npm run lint`          |
| Types                                           | `npm run typecheck`     |
| Unit + component tests, coverage ≥ 85%          | `npm run test:coverage` |
| End-to-end + accessibility (desktop and phone)  | `npm run test:e2e`      |
| All of the above, plus a build with no warnings | `scripts/verify.sh`     |

`scripts/verify.sh` must pass before every push: `.githooks/pre-push` refuses a commit
that did not pass it (enable with `git config core.hooksPath .githooks`). The GitHub
workflow runs the same checks, only when started by hand.

## Run it

Requires Node.js 22 or later.

```sh
npm ci
npm run dev          # http://localhost:5173
npx playwright install chromium   # once, for the end-to-end tests
scripts/verify.sh
```

## Project layout

```
src/
  api/          types, query parser, fetch client, TanStack Query hooks
  app/          routes, layout, providers
  components/   table, pager, drawer, filters, states, KPI card
  features/     overview (charts), orders, customers
  i18n/ theme/  translations and formatting; light/dark theme
  mocks/        seeded data generator, in-memory "database", MSW handlers
e2e/            Playwright tests with axe
scripts/        verify.sh, screenshots, demo GIF
```

## Data

All names, emails (`@example.com`), products and numbers are fictitious and generated
from a fixed seed. Any resemblance to real companies or people is coincidental.

## License

MIT
